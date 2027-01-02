import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import StockLevelBadge from './StockLevelBadge';

describe('StockLevelBadge component', () => {
  it('shows out of stock at zero', () => {
    render(<StockLevelBadge quantity={0} reorderLevel={5} />);
    expect(screen.getByText('Out of stock')).toHaveClass('critical');
  });

  it('shows low stock at the reorder level', () => {
    render(<StockLevelBadge quantity={5} reorderLevel={5} />);
    expect(screen.getByText('Low stock')).toHaveClass('low');
  });

  it('shows in stock above the reorder level', () => {
    render(<StockLevelBadge quantity={6} reorderLevel={5} />);
    expect(screen.getByText('In stock')).toHaveClass('ok');
  });
});
