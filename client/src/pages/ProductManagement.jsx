
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Input from '../components/Input';
import useLiveRefresh from '../hooks/useLiveRefresh';
import categoryService from '../services/categoryService';
import productService from '../services/productService';
import { getSocket } from '../services/socket';

const CATEGORY_EVENTS = ['category:changed'];

const emptyForm = {
  name: '',
  sku: '',
  categoryId: '',
  supplierId: '',
  price: '',
  reorderLevel: ''
};

function formatAmount(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;
}

function ProductManagement() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    let cancelled = false;

    const fetchProducts = async () => {
      try {
        setLoading(true);
        const response = await productService.getProducts({
          page,
          limit: 10,
          search,
          active: activeFilter
        });

        if (!cancelled) {
          setProducts(response.data || []);
          setTotalPages(Math.max(1, Math.ceil((response.meta?.total || 0) / 10)));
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
  }, [page, search, activeFilter, reloadKey]);

  // Pick up changes made by other staff
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const refresh = () => setReloadKey((key) => key + 1);
    socket.on('product:changed', refresh);
    socket.on('connect', refresh);

    return () => {
      socket.off('product:changed', refresh);
      socket.off('connect', refresh);
    };
  }, []);

  const [categories, setCategories] = useState([]);
  const [categoryKey, setCategoryKey] = useState(0);
  const reloadCategories = useCallback(() => setCategoryKey((key) => key + 1), []);
  useLiveRefresh(CATEGORY_EVENTS, reloadCategories);

  useEffect(() => {
    let cancelled = false;

    categoryService
      .getActiveCategories()
      .then((result) => {
        if (!cancelled) setCategories(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Unable to load categories.');
      });

    return () => {
      cancelled = true;
    };
  }, [categoryKey]);

  // Blank when the product's category is missing from the list, so the form
  // asks for a valid one
  const selectedCategoryId = categories.some((category) => category._id === form.categoryId)
    ? form.categoryId
    : '';

  const updateField = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (product) => {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku,
      categoryId: product.categoryId || '',
      supplierId: product.supplierId || '',
      price: String(product.price),
      reorderLevel: String(product.reorderLevel)
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    const data = {
      name: form.name,
      sku: form.sku,
      categoryId: selectedCategoryId,
      price: Number(form.price),
      reorderLevel: Number(form.reorderLevel || 0)
    };

    if (form.supplierId.trim()) {
      data.supplierId = form.supplierId.trim();
    } else if (editing?.supplierId) {
      data.supplierId = null;
    }

    try {
      setSaving(true);

      if (editing) {
        await productService.updateProduct(editing._id, data);
        setMessage('Product updated successfully.');
      } else {
        await productService.createProduct(data);
        setMessage('Product created successfully.');
      }

      closeForm();
      reload();
    } catch (err) {
      setError(err.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (product) => {
    setError('');
    setMessage('');

    if (product.active) {
      const confirmed = window.confirm(
        `Deactivate ${product.name}? Customers will no longer see it.`
      );
      if (!confirmed) return;
    }

    try {
      setTogglingId(product._id);

      if (product.active) {
        await productService.deactivateProduct(product._id);
        setMessage('Product deactivated.');
      } else {
        await productService.updateProduct(product._id, { active: true });
        setMessage('Product reactivated.');
      }
      reload();
    } catch (err) {
      setError(err.message || 'Unable to update product.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">CATALOGUE</span>
          <h1>Products</h1>
          <p>Add products, update their details or take them off the catalogue.</p>
        </div>
      </div>

      {error && <p className="orders-message orders-error">{error}</p>}
      {message && <p className="orders-message orders-success">{message}</p>}

      {showForm && (
        <section className="panel product-form-panel">
          <div className="panel-heading">
            <div>
              <h2>{editing ? `Edit ${editing.name}` : 'New Product'}</h2>
              <p>Stock quantity is managed from the Inventory page.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="product-form">
            <Input label="Name" name="name" value={form.name} onChange={updateField} required />
            <Input label="SKU" name="sku" value={form.sku} onChange={updateField} required />
            <div className="form-group">
              <label htmlFor="categoryId">Category</label>
              <select
                id="categoryId"
                name="categoryId"
                value={selectedCategoryId}
                onChange={updateField}
                required
              >
                <option value="">Select a category</option>
                {categories.map((category) => (
                  <option key={category._id} value={category._id}>{category.name}</option>
                ))}
              </select>
            </div>
            <Input
              label="Supplier ID (optional)"
              name="supplierId"
              value={form.supplierId}
              onChange={updateField}
            />
            <Input
              label="Price (Rs.)"
              type="number"
              name="price"
              value={form.price}
              onChange={updateField}
              required
            />
            <Input
              label="Reorder Level"
              type="number"
              name="reorderLevel"
              value={form.reorderLevel}
              onChange={updateField}
              placeholder="0"
            />
            {editing && (
              <Input
                label="Current Quantity"
                name="quantity"
                value={String(editing.quantity)}
                disabled
              />
            )}

            <div className="order-detail-actions">
              <button type="button" className="btn btn-secondary" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>All Products</h2>
            <p>Active and inactive products</p>
          </div>
          {!showForm && (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              Add Product
            </button>
          )}
        </div>

        <div className="list-filters">
          <input
            type="search"
            placeholder="Search by name or SKU"
            aria-label="Search products"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter by status"
            value={activeFilter}
            onChange={(event) => {
              setActiveFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All products</option>
            <option value="true">Active only</option>
            <option value="false">Inactive only</option>
          </select>
        </div>

        {loading ? (
          <p className="orders-message">Loading products...</p>
        ) : products.length === 0 ? (
          <p className="orders-message">No products found.</p>
        ) : (
          <div className="table-wrapper">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>SKU</th>
                  <th>PRICE</th>
                  <th>QUANTITY</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product._id}>
                    <td>
                      <Link to={`/products/${product._id}`}>{product.name}</Link>
                    </td>
                    <td>{product.sku}</td>
                    <td className="order-amount">{formatAmount(product.price)}</td>
                    <td>{product.quantity}</td>
                    <td>
                      <span className={product.active ? 'user-status active' : 'user-status inactive'}>
                        {product.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="table-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => openEdit(product)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={product.active ? 'btn btn-danger' : 'btn btn-primary'}
                        onClick={() => handleToggleActive(product)}
                        disabled={togglingId === product._id}
                      >
                        {product.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

export default ProductManagement;
