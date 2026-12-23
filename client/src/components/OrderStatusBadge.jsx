function OrderStatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase();
  const safeStatus = ['pending', 'processing', 'completed', 'cancelled'].includes(normalized)
    ? normalized
    : 'pending';

  return (
    <span className={`order-status ${safeStatus}`}>
      {status}
    </span>
  );
}

export default OrderStatusBadge;