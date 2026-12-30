import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import productService from '../services/productService';

function formatAmount(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;
}

function formatDate(date) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isCustomer = user?.role === 'customer';

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const fetchProduct = async () => {
      try {
        setLoading(true);
        const response = await productService.getProduct(id);

        if (!cancelled) {
          setProduct(response.data);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load product.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchProduct();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return <p className="orders-message">Loading product...</p>;
  }

  if (error || !product) {
    return (
      <section className="dashboard">
        <p className="orders-message orders-error">{error || 'Product not found.'}</p>
        <Link to="/products" className="btn btn-secondary">Back to products</Link>
      </section>
    );
  }

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">{product.sku}</span>
          <h1>{product.name}</h1>
          <p>{formatAmount(product.price)}</p>
        </div>
        {!isCustomer && (
          <span className={product.active ? 'user-status active' : 'user-status inactive'}>
            {product.active ? 'Active' : 'Inactive'}
          </span>
        )}
      </div>

      <section className="panel">
        <div className="profile-row">
          <span>Availability</span>
          <strong>{product.inStock ? 'In stock' : 'Out of stock'}</strong>
        </div>

        {!isCustomer && (
          <>
            <div className="profile-row">
              <span>Quantity</span>
              <strong>{product.quantity}</strong>
            </div>
            <div className="profile-row">
              <span>Reorder Level</span>
              <strong>{product.reorderLevel}</strong>
            </div>
            <div className="profile-row">
              <span>Category ID</span>
              <strong>{product.categoryId}</strong>
            </div>
            <div className="profile-row">
              <span>Supplier ID</span>
              <strong>{product.supplierId || '—'}</strong>
            </div>
            <div className="profile-row">
              <span>Last Updated</span>
              <strong>{formatDate(product.updatedAt)}</strong>
            </div>
          </>
        )}

        <div className="order-detail-actions">
          <Link to="/products" className="btn btn-secondary">Back to products</Link>
          {isCustomer && product.inStock && (
            <Link to="/checkout" className="btn btn-primary">Order Now</Link>
          )}
        </div>
      </section>
    </section>
  );
}

export default ProductDetail;
