import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Input from '../components/Input';
import orderService from '../services/orderService';
import productService from '../services/productService';

function formatAmount(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;
}

function Checkout() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [quantities, setQuantities] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const fetchProducts = async () => {
      try {
        const response = await productService.getProducts({ limit: 100 });
        if (!cancelled) {
          setProducts((response.data || []).filter((product) => product.inStock));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load products.');
        }
      } finally {
        if (!cancelled) {
          setLoadingProducts(false);
        }
      }
    };

    fetchProducts();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleQuantityChange = (productId, value) => {
    setQuantities((prev) => ({
      ...prev,
      [productId]: value
    }));
  };

  const buildItems = () => {
    const items = [];
    products.forEach((product) => {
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
    const product = products.find((p) => p._id === item.productId);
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
      </div>

      {error && <p className="orders-message orders-error">{error}</p>}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>Available Products</h2>
            <p>Products that are currently in stock.</p>
          </div>
        </div>

        {loadingProducts ? (
          <p className="orders-message">Loading products...</p>
        ) : products.length === 0 ? (
          <p className="orders-message">No products are available right now.</p>
        ) : (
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
                  {products.map((product) => (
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
        )}
      </section>
    </section>
  );
}

export default Checkout;