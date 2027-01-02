import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import api from './services/api';

const { listeners } = vi.hoisted(() => ({ listeners: {} }));

vi.mock('./services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));
vi.mock('./services/socket', () => {
  const socket = {
    on: (event, listener) => (listeners[event] ??= new Set()).add(listener),
    off: (event, listener) => listeners[event].delete(listener)
  };
  return { getSocket: () => socket, connectSocket: vi.fn(), disconnectSocket: vi.fn() };
});

const emit = (event) => act(() => listeners[event].forEach((listener) => listener()));

// categories is a function returning { active, total }, so it can throw
let categories;
let role;

beforeEach(() => {
  vi.resetAllMocks();
  Object.keys(listeners).forEach((event) => delete listeners[event]);
  window.history.pushState({}, '', '/');
  localStorage.setItem('stockease_token', 'test');
  role = 'staff';

  api.get.mockImplementation(async (endpoint) => {
    if (endpoint === '/auth/me') return { data: { _id: 'u1', name: 'Test', role } };
    if (endpoint.startsWith('/categories')) {
      const { active, total } = await categories();
      return { data: [], meta: { total: endpoint.includes('includeInactive=true') ? total : active } };
    }
    // The other modules' panels are not part of these tests
    if (endpoint.startsWith('/stock')) throw new Error('not used');
    return { data: [], meta: { total: 0 } };
  });
});

async function findCard() {
  render(<App />);
  return within((await screen.findByText('Active Categories')).closest('article'));
}

describe('Active Categories card', () => {
  it('shows a dash until the totals arrive', async () => {
    let finish;
    categories = () => new Promise((resolve) => { finish = resolve; });
    const card = await findCard();
    expect(card.getByRole('heading')).toHaveTextContent('—');

    categories = () => ({ active: 1200, total: 1250 });
    finish({ active: 1200, total: 1250 });
    emit('category:changed');
    expect(await card.findByText('1,200')).toBeInTheDocument();
    expect(card.getByText('1,250 including inactive')).toBeInTheDocument();
  });

  it('shows a real zero as 0', async () => {
    categories = () => ({ active: 0, total: 0 });
    const card = await findCard();
    expect(await card.findByText('0')).toBeInTheDocument();
  });

  it.each(['category:changed', 'connect'])('loads the counts again on %s', async (event) => {
    categories = () => ({ active: 2, total: 3 });
    const card = await findCard();
    await card.findByText('2');

    categories = () => ({ active: 3, total: 4 });
    emit(event);
    expect(await card.findByText('3')).toBeInTheDocument();
  });

  it('shows an error with a retry when the first load fails', async () => {
    categories = () => { throw new Error('offline'); };
    const card = await findCard();
    expect(await card.findByText('Unavailable')).toBeInTheDocument();

    categories = () => ({ active: 5, total: 5 });
    fireEvent.click(card.getByRole('button', { name: 'Retry' }));
    expect(await card.findByText('5')).toBeInTheDocument();
    expect(card.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('keeps the last count when a refresh fails', async () => {
    categories = () => ({ active: 2, total: 3 });
    const card = await findCard();
    await card.findByText('2');

    categories = () => { throw new Error('offline'); };
    emit('category:changed');
    expect(await card.findByText('Retry')).toBeInTheDocument();
    expect(card.getByText('2')).toBeInTheDocument();
  });

  it('shows when the connection is down', async () => {
    categories = () => ({ active: 2, total: 3 });
    const card = await findCard();
    emit('disconnect');
    expect(card.getByText(/Reconnecting/)).toBeInTheDocument();
    emit('connect');
    expect(await card.findByText(/Live/)).toBeInTheDocument();
  });

  it('is not shown to customers, and never requests categories for them', async () => {
    role = 'customer';
    categories = vi.fn();
    render(<App />);
    await screen.findByText('Total Products');
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringMatching(/^\/products/)));

    expect(screen.queryByText('Active Categories')).not.toBeInTheDocument();
    expect(categories).not.toHaveBeenCalled();
  });
});
