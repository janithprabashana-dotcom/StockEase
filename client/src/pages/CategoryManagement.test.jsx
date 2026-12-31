import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CategoryManagement from './CategoryManagement';
import api from '../services/api';
import { getSocket } from '../services/socket';
import categoryService from '../services/categoryService';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

vi.mock('../services/socket', () => ({ getSocket: vi.fn() }));

const drinks = { _id: 'c1', name: 'Drinks', description: 'Cold', active: true, productCount: 0 };
const snacks = { _id: 'c2', name: 'Snacks', description: '', active: true, productCount: 3 };

// Answers list and single category requests from the given categories
function serve(categories, total = categories.length) {
  api.get.mockImplementation(async (endpoint) =>
    endpoint.includes('?')
      ? { data: categories, meta: { page: 1, limit: 10, total } }
      : { data: categories.find((category) => endpoint.endsWith(category._id)) }
  );
}

function clickInRow(name, button) {
  const row = screen.getByText(name).closest('tr');
  fireEvent.click(within(row).getByRole('button', { name: button }));
}

function submitForm(name) {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  fireEvent.submit(screen.getByLabelText('Name').closest('form'));
}

beforeEach(() => {
  vi.resetAllMocks();
  serve([drinks, snacks]);
});

describe('category list', () => {
  it('shows a loading message and then each category with its product count', async () => {
    render(<CategoryManagement />);
    expect(screen.getByText('Loading categories...')).toBeInTheDocument();

    const row = (await screen.findByText('Snacks')).closest('tr');
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
  });

  it('shows an empty message', async () => {
    serve([]);
    render(<CategoryManagement />);
    expect(await screen.findByText(/No categories yet/)).toBeInTheDocument();
  });

  it('shows a load error and can try again', async () => {
    api.get.mockRejectedValueOnce(new Error('Unable to connect to the server.'));
    render(<CategoryManagement />);
    expect(await screen.findByText('Unable to connect to the server.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('Drinks')).toBeInTheDocument();
  });

  it('asks for inactive categories only when the box is ticked', async () => {
    render(<CategoryManagement />);
    await screen.findByText('Drinks');
    expect(api.get).toHaveBeenLastCalledWith('/categories?page=1&limit=10&includeInactive=false');

    fireEvent.click(screen.getByLabelText('Show inactive categories'));
    await waitFor(() =>
      expect(api.get).toHaveBeenLastCalledWith('/categories?page=1&limit=10&includeInactive=true')
    );
    await screen.findByText('Drinks');
  });

  it('steps back when the current page no longer exists', async () => {
    serve([drinks], 11);
    render(<CategoryManagement />);
    await screen.findByText('Page 1 of 2');

    serve([drinks], 10);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 1 of 1')).toBeInTheDocument();
  });
});

describe('category form', () => {
  it('creates a category and reloads the list', async () => {
    api.post.mockResolvedValue({ data: {} });
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    fireEvent.click(screen.getByRole('button', { name: 'Add Category' }));
    submitForm('  Toys ');

    expect(await screen.findByText('Category created successfully.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/categories', { name: 'Toys', description: '' });
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    await screen.findByText('Drinks');
  });

  it.each([
    ['   ', 'Category name is required.'],
    ['a'.repeat(61), 'Category name must be 60 characters or fewer.']
  ])('does not send an invalid name', async (name, text) => {
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    fireEvent.click(screen.getByRole('button', { name: 'Add Category' }));
    submitForm(name);

    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('keeps the form open with its values when the server rejects it', async () => {
    api.post.mockRejectedValue(new Error('A category with this name already exists.'));
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    fireEvent.click(screen.getByRole('button', { name: 'Add Category' }));
    submitForm('drinks');

    expect(await screen.findByText('A category with this name already exists.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('drinks');
  });

  it('fills the form when editing and sends the changes', async () => {
    api.patch.mockResolvedValue({ data: {} });
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    clickInRow('Drinks', 'Edit');
    expect(await screen.findByLabelText('Description (optional)')).toHaveValue('Cold');
    submitForm('Beverages');

    expect(await screen.findByText('Category updated successfully.')).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith('/categories/c1', {
      name: 'Beverages',
      description: 'Cold'
    });
    await screen.findByText('Drinks');
  });
});

describe('deactivation', () => {
  it('asks first and then deactivates an unused category', async () => {
    api.delete.mockResolvedValue({ data: {} });
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    clickInRow('Drinks', 'Deactivate');
    const confirm = await screen.findByRole('button', { name: 'Confirm Deactivation' });
    expect(api.delete).not.toHaveBeenCalled();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByText('Drinks was deactivated.')).toBeInTheDocument();
    expect(api.delete).toHaveBeenCalledWith('/categories/c1');
    await screen.findByText('Snacks');
  });

  it('warns instead of asking when products use the category', async () => {
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    clickInRow('Snacks', 'Deactivate');

    expect(await screen.findByText('Snacks is in use')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm Deactivation' })).not.toBeInTheDocument();
  });

  it('shows the reason when the server refuses', async () => {
    api.delete.mockRejectedValue(new Error('This category is used by 1 product.'));
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    clickInRow('Drinks', 'Deactivate');
    const confirm = await screen.findByRole('button', { name: 'Confirm Deactivation' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByText('This category is used by 1 product.')).toBeInTheDocument();
    await screen.findByText('Snacks');
  });
});

describe('reactivation', () => {
  it('activates an inactive category', async () => {
    serve([{ ...drinks, active: false }]);
    api.patch.mockResolvedValue({ data: {} });
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    clickInRow('Drinks', 'Activate');

    expect(await screen.findByText('Drinks was reactivated.')).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith('/categories/c1', { active: true });
  });

  it('shows why the server refused', async () => {
    serve([{ ...drinks, active: false }]);
    api.patch.mockRejectedValue(new Error('A category with this name already exists.'));
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    clickInRow('Drinks', 'Activate');

    expect(await screen.findByText('A category with this name already exists.')).toBeInTheDocument();
  });
});

describe('live updates', () => {
  // A fake socket. emit() runs the listeners the page registered.
  function fakeSocket() {
    const listeners = [];
    const socket = {
      on: (event, listener) => listeners.push([event, listener]),
      off: (event, listener) => {
        const index = listeners.findIndex(([e, l]) => e === event && l === listener);
        if (index >= 0) listeners.splice(index, 1);
      }
    };
    getSocket.mockReturnValue(socket);
    return {
      listeners,
      emit: (name) => act(() => {
        listeners.filter(([event]) => event === name).forEach(([, listener]) => listener());
      })
    };
  }

  it.each(['category:changed', 'product:changed', 'connect'])(
    'reloads on %s and keeps the rows visible',
    async (event) => {
      const { emit } = fakeSocket();
      render(<CategoryManagement />);
      await screen.findByText('Active categories: 2');

      serve([drinks, snacks, { ...drinks, _id: 'c3', name: 'Toys' }]);
      emit(event);
      expect(screen.getByText('Drinks')).toBeInTheDocument();
      expect(await screen.findByText('Toys')).toBeInTheDocument();
      expect(screen.getByText('Active categories: 3')).toBeInTheDocument();
    }
  );

  it('shows when the connection is down, and removes its listeners', async () => {
    const { listeners, emit } = fakeSocket();
    const { unmount } = render(<CategoryManagement />);
    await screen.findByText('Drinks');

    emit('disconnect');
    expect(screen.getByText('Reconnecting...')).toBeInTheDocument();
    emit('connect');
    expect(screen.getByText('Live')).toBeInTheDocument();
    await screen.findByText('Drinks');

    unmount();
    expect(listeners).toEqual([]);
  });

  it('keeps the last rows when a refresh fails', async () => {
    const { emit } = fakeSocket();
    render(<CategoryManagement />);
    await screen.findByText('Drinks');

    api.get.mockRejectedValue(new Error('Unable to connect to the server.'));
    emit('category:changed');
    expect(await screen.findByText('Unable to connect to the server.')).toBeInTheDocument();
    expect(screen.getByText('Drinks')).toBeInTheDocument();
  });
});

describe('getActiveCategories', () => {
  it('collects every page', async () => {
    api.get
      .mockResolvedValueOnce({ data: [drinks], meta: { total: 2 } })
      .mockResolvedValueOnce({ data: [snacks], meta: { total: 2 } });

    expect(await categoryService.getActiveCategories()).toEqual([drinks, snacks]);
    expect(api.get).toHaveBeenLastCalledWith('/categories?page=2&limit=100');
  });
});
