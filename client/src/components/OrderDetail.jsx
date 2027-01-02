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

function OrderDetail({ order, onClose, onCancel, canCancel }) {
  if (!order) {
    return null;
  }

  return (
    <div className="dashboard-card order-detail">
      <div className="panel-heading">
        <div>
          <h2>Order {formatOrderId(order._id)}</h2>
          <p>
            Placed on {formatDate(order.createdAt)}
          </p>
        </div>
        <div className="order-detail-header-actions">
          <OrderStatusBadge status={order.status} />
          {onClose && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div className="card-content">
        <div className="table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th>SKU</th>
                <th>QUANTITY</th>
                <th>UNIT PRICE</th>
                <th>LINE TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={`${item.productId}-${index}`}>
                  <td>{item.productName}</td>
                  <td>{item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{formatAmount(item.unitPrice)}</td>
                  <td className="order-amount">
                    {formatAmount(item.unitPrice * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="order-detail-total">
          <span>Total</span>
          <strong>{formatAmount(order.total)}</strong>
        </div>

        <div className="order-detail-meta">
          <span>Customer: {String(order.customerId || '—').slice(-8)}</span>
          <span>Last updated: {formatDate(order.updatedAt || order.createdAt)}</span>
        </div>

        {onCancel && canCancel && canCancel(order) && (
          <div className="order-detail-actions">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => onCancel(order)}
            >
              Cancel Order
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default OrderDetail;