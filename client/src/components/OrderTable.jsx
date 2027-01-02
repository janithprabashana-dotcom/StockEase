import OrderStatusBadge from './OrderStatusBadge';

function formatDate(date) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function formatAmount(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;
}

function formatOrderId(id) {
  return `#${String(id).slice(-8).toUpperCase()}`;
}

function resolveActionLabel(actionLabel, order) {
  if (typeof actionLabel === 'function') {
    return actionLabel(order);
  }
  return actionLabel || 'Action';
}

function OrderTable({
  orders,
  showCustomer = false,
  onView,
  onAction,
  actionLabel,
  isActionDisabled
}) {
  if (!orders || orders.length === 0) {
    return <p className="orders-message">No orders found yet.</p>;
  }

  return (
    <div className="table-wrapper">
      <table className="orders-table">
        <thead>
          <tr>
            <th>ORDER ID</th>
            {showCustomer && <th>CUSTOMER ID</th>}
            <th>DATE</th>
            <th>AMOUNT</th>
            <th>STATUS</th>
            {(onView || onAction) && <th>ACTIONS</th>}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order._id}>
              <td className="order-id">{formatOrderId(order._id)}</td>
              {showCustomer && (
                <td>{String(order.customerId || '—').slice(-8)}</td>
              )}
              <td>{formatDate(order.createdAt)}</td>
              <td className="order-amount">{formatAmount(order.total)}</td>
              <td>
                <OrderStatusBadge status={order.status} />
              </td>
              {(onView || onAction) && (
                <td>
                  {onView && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onView(order)}
                    >
                      View
                    </button>
                  )}
                  {onAction && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onAction(order)}
                      disabled={isActionDisabled ? isActionDisabled(order) : false}
                    >
                      {resolveActionLabel(actionLabel, order)}
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default OrderTable;