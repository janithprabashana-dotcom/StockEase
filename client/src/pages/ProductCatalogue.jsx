import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import productService from '../services/productService';

function formatAmount(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;
}

function ProductCatalogue() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    let cancelled = false;

    const fetchProducts = async () => {
      try {
        setLoading(true);
        const response = await productService.getProducts({ page, limit: 12, search });

        if (!cancelled) {
          setProducts(response.data || []);
          setTotalPages(Math.max(1, Math.ceil((response.meta?.total || 0) / 12)));
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load products.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchProducts();

    return () => {
      cancelled = true;
    };
  }, [page, search]);

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">SHOP</span>
          <h1>Products</h1>
          <p>Browse our products and place an order.</p>
        </div>
        <Link to="/checkout" className="btn btn-primary">
          Place Order
        </Link>
      </div>

      <section className="panel orders-panel">
        <div className="list-filters">
          <input
            type="search"
            placeholder="Search products"
            aria-label="Search products"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>

        {loading ? (
          <p className="orders-message">Loading products...</p>
        ) : error ? (
          <p className="orders-message orders-error">{error}</p>
        ) : products.length === 0 ? (
          <p className="orders-message">No products found.</p>
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <Link to={`/products/${product._id}`} className="product-card" key={product._id}>
                <div className="product-mini-icon">▣</div>
                <strong>{product.name}</strong>
                <span className="product-card-sku">{product.sku}</span>
                <span className="order-amount">{formatAmount(product.price)}</span>
                <span className={`status-badge ${product.inStock ? 'status-success' : 'status-danger'}`}>
                  {product.inStock ? 'In stock' : 'Out of stock'}
                </span>
              </Link>
            ))}
          </div>
        )}

        <div className="pagination-controls">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page} of {totalPages}</span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= totalPages || loading}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </section>
    </section>
  );
}

export default ProductCatalogue;
