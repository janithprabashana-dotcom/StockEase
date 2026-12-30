function StockLevelBadge({ quantity, reorderLevel }) {
  if (quantity === 0) {
    return <span className="stock-status critical">Out of stock</span>;
  }

  if (quantity <= reorderLevel) {
    return <span className="stock-status low">Low stock</span>;
  }

  return <span className="stock-status ok">In stock</span>;
}

export default StockLevelBadge;
