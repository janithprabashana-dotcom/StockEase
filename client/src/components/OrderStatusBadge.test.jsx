import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import OrderStatusBadge from './OrderStatusBadge';

describe('OrderStatusBadge component', () => {
  it('renders the status text', () => {
    render(<OrderStatusBadge status="pending" />);

    expect(screen.getByText('pending')).toBeInTheDocument();
  });

  it('applies the pending class', () => {
    const { container } = render(<OrderStatusBadge status="pending" />);

    expect(container.firstChild).toHaveClass('order-status');
    expect(container.firstChild).toHaveClass('pending');
  });

  it('applies the completed class', () => {
    const { container } = render(<OrderStatusBadge status="completed" />);

    expect(container.firstChild).toHaveClass('completed');
  });

  it('falls back to pending for an unknown status', () => {
    const { container } = render(<OrderStatusBadge status="unknown" />);

    expect(container.firstChild).toHaveClass('pending');
  });
});