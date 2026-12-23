import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Input from '../components/Input';
import orderService from '../services/orderService';

const TEMP_PRODUCTS = [
  {
    _id: '507f1f77bcf86cd799439021',
    name: 'Wireless Mouse',
    sku: 'WM-001',
    price: 2500
  },
  {
    _id: '507f1f77bcf86cd799439022',
    name: 'USB-C Cable',
    sku: 'UC-002',
    price: 800
  },
  {
    _id: '507f1f77bcf86cd799439023',
    name: 'Laptop Stand',
    sku: 'LS-003',
    price: 4500
  }
];

function formatAmount(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;
}

function Checkout() {
  const navigate = useNavigate();
  const [quantities, setQuantities] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleQuantityChange = (productId, value) => {
    setQuantities((prev) => ({
      ...prev,
      [productId]: value
    }));
  };

  const buildItems = () => {
    const items = [];
    TEMP_PRODUCTS.forEach((product) => {
      const raw = quantities[product._id];
      const qty = Number(raw);
      if (Number.isInteger(qty) && qty > 0) {
        items.push({
          productId: product._id,
          quantity: qty
        });
      }
    });
    return items;
  };

  const selectedItems = buildItems();
  const totalPreview = selectedItems.reduce((sum, item) => {
    const product = TEMP_PRODUCTS.find((p) => p._id === item.productId);
    return sum + (product ? product.price * item.quantity : 0);
  }, 0);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (selectedItems.length === 0) {
      setError('Please enter a quantity for at least one product.');
      return;
    }

    try {
      setSubmitting(true);
      await orderService.placeOrder(selectedItems);
      navigate('/my-orders');
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          'Unable to place the order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">ORDERS</span>
          <h1>Place Order</h1>
          <p>Select products and quantities to create a new order.</p>
        </div>
        <span className="sample-label">TEMP PRODUCT LIST</span>
      </div>

      {error && <p className="orders-message orders-error">{error}</p>}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>Available Products</h2>
            <p>Product list will connect to the Products module when available.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="table-wrapper">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>SKU</th>
                  <th>UNIT PRICE</th>
                  <th>QUANTITY</th>
                </tr>
              </thead>
              <tbody>
                {TEMP_PRODUCTS.map((product) => (
                  <tr key={product._id}>
                    <td>{product.name}</td>
                    <td>{product.sku}</td>
                    <td>{formatAmount(product.price)}</td>
                    <td>
                      <Input
                        label={`Quantity for ${product.name}`}
                        type="number"
                        name={`qty-${product._id}`}
                        value={quantities[product._id] || ''}
                        onChange={(e) =>
                          handleQuantityChange(product._id, e.target.value)
                        }
                        placeholder="0"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="order-detail-total">
            <span>Estimated Total</span>
            <strong>{formatAmount(totalPreview)}</strong>
          </div>

          <div className="order-detail-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Placing Order...' : 'Place Order'}
            </button>
          </div>
        </form>
      </section>
    </section>
  );
}

export default Checkout;