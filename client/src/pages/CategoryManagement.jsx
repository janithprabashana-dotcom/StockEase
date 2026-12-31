import { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button';
import Input from '../components/Input';
import useLiveRefresh from '../hooks/useLiveRefresh';
import categoryService from '../services/categoryService';

// Product changes can move products between categories, which changes the counts
const EVENTS = ['category:changed', 'product:changed'];
const PAGE_SIZE = 10;
const NAME_MAX = 60;
const DESCRIPTION_MAX = 300;
const emptyForm = { name: '', description: '' };

function productText(count) {
  return `${count} product${count === 1 ? '' : 's'}`;
}

// Used as a ref, so panels and errors opened from a row far down the table
// are visible when they appear
function scrollToElement(element) {
  element?.scrollIntoView?.({ block: 'center' });
}

function validateForm({ name, description }) {
  if (!name) return 'Category name is required.';
  if (name.length > NAME_MAX) {
    return `Category name must be ${NAME_MAX} characters or fewer.`;
  }
  if (description.length > DESCRIPTION_MAX) {
    return `Description must be ${DESCRIPTION_MAX} characters or fewer.`;
  }
  return '';
}

function CategoryManagement() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // panel is null, 'form' or 'deactivate'. selected is the category it is
  // about, or null when the form is creating a new one.
  const [panel, setPanel] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const connected = useLiveRefresh(EVENTS, reload);

  useEffect(() => {
    let cancelled = false;

    const fetchCategories = async () => {
      try {
        setLoading(true);
        const response = await categoryService.getCategories({
          page,
          limit: PAGE_SIZE,
          includeInactive
        });
        if (cancelled) return;

        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE));
        setCategories(response.data);
        setTotal(response.meta.total);
        setLoadError('');

        // Deactivating the only row on the last page leaves that page empty
        if (page > lastPage) setPage(lastPage);
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Unable to load categories.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchCategories();

    return () => {
      cancelled = true;
    };
  }, [page, includeInactive, reloadKey]);

  const openPanel = (name, category = null) => {
    setError('');
    setMessage('');
    setSelected(category);
    setForm(
      category
        ? { name: category.name, description: category.description }
        : emptyForm
    );
    setPanel(name);
  };

  const closePanel = () => {
    setPanel(null);
    setError('');
  };

  // Loads the latest version first, in case someone else changed it
  const openWithLatest = async (name, category) => {
    try {
      setBusy(true);
      const response = await categoryService.getCategory(category._id);
      openPanel(name, response.data);
    } catch (err) {
      setMessage('');
      setError(err.message || 'Unable to load the category.');
    } finally {
      setBusy(false);
    }
  };

  const updateField = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const data = { name: form.name.trim(), description: form.description.trim() };
    const invalid = validateForm(data);
    setError(invalid);
    if (invalid) return;

    try {
      setBusy(true);
      if (selected) {
        await categoryService.updateCategory(selected._id, data);
      } else {
        await categoryService.createCategory(data);
      }
      closePanel();
      setMessage(selected ? 'Category updated successfully.' : 'Category created successfully.');
      reload();
    } catch (err) {
      setError(err.message || 'Unable to save category.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async () => {
    try {
      setBusy(true);
      setError('');
      await categoryService.deactivateCategory(selected._id);
      closePanel();
      setMessage(`${selected.name} was deactivated.`);
    } catch (err) {
      setError(err.message || 'Unable to deactivate category.');
    } finally {
      setBusy(false);
      reload();
    }
  };

  const handleReactivate = async (category) => {
    try {
      setBusy(true);
      setPanel(null);
      setError('');
      setMessage('');
      await categoryService.reactivateCategory(category._id);
      setMessage(`${category.name} was reactivated.`);
    } catch (err) {
      setError(err.message || 'Unable to reactivate category.');
    } finally {
      setBusy(false);
      reload();
    }
  };

  const totalPages = Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE));
  const inUse = selected?.productCount > 0;

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">CATALOGUE</span>
          <h1>Categories</h1>
          <p>Group products into categories and see how many products use each one.</p>
        </div>
        <span className={`live-indicator${connected ? '' : ' category-offline'}`} role="status">
          <i /> {connected ? 'Live' : 'Reconnecting...'}
        </span>
      </div>

      {error && (
        <p className="orders-message orders-error" role="alert" ref={scrollToElement}>{error}</p>
      )}
      {message && <p className="orders-message orders-success" role="status">{message}</p>}

      {panel === 'form' && (
        <section
          className="panel"
          aria-label="Category form"
          key={selected?._id}
          ref={scrollToElement}
        >
          <div className="panel-heading">
            <div>
              <h2>{selected ? `Edit ${selected.name}` : 'New Category'}</h2>
              <p>
                {selected
                  ? `Used by ${productText(selected.productCount)}`
                  : 'Names must be unique. Capital letters and extra spaces are ignored.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="product-form">
            <Input label="Name" name="name" value={form.name} onChange={updateField} required />
            <Input
              label="Description (optional)"
              name="description"
              value={form.description}
              onChange={updateField}
            />

            <div className="order-detail-actions">
              <Button variant="secondary" onClick={closePanel} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving...' : selected ? 'Save Changes' : 'Create Category'}
              </Button>
            </div>
          </form>
        </section>
      )}

      {panel === 'deactivate' && (
        <section
          className="panel"
          aria-label="Deactivate category"
          key={selected._id}
          ref={scrollToElement}
        >
          <div className="panel-heading">
            <div>
              <h2>{inUse ? `${selected.name} is in use` : `Deactivate ${selected.name}?`}</h2>
            </div>
          </div>

          <p className="category-warning">
            {inUse
              ? `${productText(selected.productCount)} (active or inactive) still in this category. Move products to another category before deactivating it.`
              : 'It will no longer be offered when adding products. The record is kept.'}
          </p>

          <div className="order-detail-actions">
            <Button variant="secondary" onClick={closePanel} disabled={busy}>
              {inUse ? 'Close' : 'Cancel'}
            </Button>
            {!inUse && (
              <Button variant="danger" onClick={handleDeactivate} disabled={busy}>
                {busy ? 'Deactivating...' : 'Confirm Deactivation'}
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>All Categories</h2>
            <p>
              {includeInactive ? 'Active and inactive categories' : 'Active categories'}
              {total !== null && !loadError && `: ${total.toLocaleString()}`}
            </p>
          </div>
          {panel !== 'form' && (
            <Button onClick={() => openPanel('form')} disabled={busy}>Add Category</Button>
          )}
        </div>

        <div className="list-filters">
          <label className="category-toggle">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(event) => {
                setIncludeInactive(event.target.checked);
                setPage(1);
              }}
            />
            Show inactive categories
          </label>
        </div>

        {loadError && (
          <div className="orders-message orders-error" role="alert">
            <p>{loadError}</p>
            <Button variant="secondary" onClick={reload}>Try Again</Button>
          </div>
        )}

        {/* Rows stay visible during a refresh or after a failed one */}
        {categories.length === 0 ? (
          !loadError && (
            <p className="orders-message">
              {loading ? 'Loading categories...' : 'No categories yet. Add one to get started.'}
            </p>
          )
        ) : (
          <div className="table-wrapper">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>CATEGORY</th>
                  <th>DESCRIPTION</th>
                  <th>PRODUCTS</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category._id}>
                    <td className="category-name">{category.name}</td>
                    <td className="category-description">{category.description || '—'}</td>
                    <td>{category.productCount}</td>
                    <td>
                      <span className={`user-status ${category.active ? 'active' : 'inactive'}`}>
                        {category.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="table-actions">
                      <Button
                        variant="secondary"
                        onClick={() => openWithLatest('form', category)}
                        disabled={busy}
                      >
                        Edit
                      </Button>
                      {category.active ? (
                        <Button
                          variant="danger"
                          onClick={() => openWithLatest('deactivate', category)}
                          disabled={busy}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button onClick={() => handleReactivate(category)} disabled={busy}>
                          Activate
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loadError && (
          <div className="pagination-controls">
            <Button
              variant="secondary"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>Page {page} of {totalPages}</span>
            <Button
              variant="secondary"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </section>
    </section>
  );
}

export default CategoryManagement;
