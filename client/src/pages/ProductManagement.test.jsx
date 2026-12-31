import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductManagement from './ProductManagement';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));
vi.mock('../services/socket', () => ({ getSocket: () => null }));

const product = {
  _id: 'p1', name: 'Green Tea', sku: 'TEA-1', categoryId: 'c1', supplierId: null,
  price: 450, quantity: 0, reorderLevel: 0, active: true
};
const categories = [{ _id: 'c1', name: 'Drinks' }, { _id: 'c2', name: 'Snacks' }];

function serve(products) {
  api.get.mockImplementation(async (endpoint) => {
    const data = endpoint.startsWith('/categories') ? categories : products;
    return { data, meta: { total: data.length } };
  });
}

async function openForm(button) {
  render(<MemoryRouter><ProductManagement /></MemoryRouter>);
  await screen.findByText('Green Tea');
  fireEvent.click(screen.getByRole('button', { name: button }));
  await screen.findByRole('option', { name: 'Snacks' });
}

beforeEach(() => {
  vi.resetAllMocks();
  serve([product]);
});

describe('product category dropdown', () => {
  it('lists active categories and sends the chosen id', async () => {
    api.post.mockResolvedValue({ data: {} });
    await openForm('Add Product');

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Chips' } });
    fireEvent.change(screen.getByLabelText('SKU'), { target: { value: 'CHIPS' } });
    fireEvent.change(screen.getByLabelText('Price (Rs.)'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'c2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Product' }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/products', expect.objectContaining({ categoryId: 'c2' }))
    );
    await screen.findByText('Product created successfully.');
  });

  it('selects the current category when editing', async () => {
    await openForm('Edit');
    expect(screen.getByLabelText('Category')).toHaveValue('c1');
  });

  it('asks for a new category when the current one is not available', async () => {
    serve([{ ...product, categoryId: 'gone' }]);
    await openForm('Edit');
    expect(screen.getByLabelText('Category')).toHaveValue('');
    expect(screen.getByLabelText('Category')).toBeInvalid();
  });
});
