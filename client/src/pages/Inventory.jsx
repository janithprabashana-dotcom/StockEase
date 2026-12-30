import { useEffect, useState } from 'react';
import Input from '../components/Input';
import StockLevelBadge from '../components/StockLevelBadge';
import StockMovements from '../components/StockMovements';
import stockService from '../services/stockService';
import { getSocket } from '../services/socket';

const emptyAdjustment = { direction: 'add', amount: '', reason: '' };

function Inventory() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [selected, setSelected] = useState(null);
  const [adjustment, setAdjustment] = useState(emptyAdjustment);
  const [saving, setSaving] = useState(false);
  const [reversingId, setReversingId] = useState(null);

  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    let cancelled = false;

    const fetchStock = async () => {
      try {
        setLoading(true);
        const response = await stockService.getStock({ page, limit: 10, lowStock: lowStockOnly });

        if (!cancelled) {
          setItems(response.data || []);
          setTotalPages(Math.max(1, Math.ceil((response.meta?.total || 0) / 10)));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load stock.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchStock();

    return () => {
      cancelled = true;
    };
  }, [page, lowStockOnly, reloadKey]);

  // Orders placed or cancelled by others change stock too
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const refresh = () => setReloadKey((key) => key + 1);
    socket.on('stock:changed', refresh);
    socket.on('connect', refresh);

    return () => {
      socket.off('stock:changed', refresh);
      socket.off('connect', refresh);
    };
  }, []);

  const openAdjust = (item) => {
    setSelected(item);
    setAdjustment(emptyAdjustment);
    setMessage('');
    setError('');
  };

  const updateField = (event) => {
    setAdjustment({ ...adjustment, [event.target.name]: event.target.value });
  };

  const handleAdjust = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    const amount = Number(adjustment.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      setError('Enter a whole number greater than 0.');
      return;
    }

    const delta = adjustment.direction === 'add' ? amount : -amount;

    try {
      setSaving(true);
      const response = await stockService.adjustStock(selected._id, delta, adjustment.reason);
      setMessage(`${selected.name} now has ${response.data.product.quantity} in stock.`);
      setSelected(null);
      reload();
    } catch (err) {
      setError(err.message || 'Unable to adjust stock.');
    } finally {
      setSaving(false);
    }
  };

  const handleReverse = async (movement) => {
    const confirmed = window.confirm(
      `Reverse the ${movement.delta > 0 ? '+' : ''}${movement.delta} adjustment for ${movement.product?.name}?`
    );
    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      setReversingId(movement._id);
      await stockService.reverseMovement(movement._id);
      setMessage('Adjustment reversed.');
      reload();
    } catch (err) {
      setError(err.message || 'Unable to reverse the adjustment.');
    } finally {
      setReversingId(null);
    }
  };

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">INVENTORY</span>
          <h1>Stock Levels</h1>
          <p>Check stock, record deliveries or write off damaged items.</p>
        </div>
      </div>

      {error && <p className="orders-message orders-error">{error}</p>}
      {message && <p className="orders-message orders-success">{message}</p>}

      {selected && (
        <section className="panel product-form-panel">
          <div className="panel-heading">
            <div>
              <h2>Adjust {selected.name}</h2>
              <p>Currently {selected.quantity} in stock</p>
            </div>
          </div>

          <form onSubmit={handleAdjust} className="product-form">
            <div className="form-group">
              <label htmlFor="direction">Type</label>
              <select
                id="direction"
                name="direction"
                className="form-select"
                value={adjustment.direction}
                onChange={updateField}
              >
                <option value="add">Add stock</option>
                <option value="remove">Remove stock</option>
              </select>
            </div>
            <Input
              label="Quantity"
              type="number"
              name="amount"
              value={adjustment.amount}
              onChange={updateField}
              required
            />
            <div className="form-span">
              <Input
                label="Reason"
                name="reason"
                value={adjustment.reason}
                onChange={updateField}
                placeholder="e.g. Delivery from supplier, damaged items"
                required
              />
            </div>

            <div className="order-detail-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Adjustment'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>Current Stock</h2>
            <p>Low stock means the quantity is at or below the reorder level</p>
          </div>
          <label className="checkbox-filter">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(event) => {
                setLowStockOnly(event.target.checked);
                setPage(1);
              }}
            />
            Low stock only
          </label>
        </div>

        {loading ? (
          <p className="orders-message">Loading stock...</p>
        ) : items.length === 0 ? (
          <p className="orders-message">
            {lowStockOnly ? 'Nothing is running low.' : 'No products yet.'}
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>SKU</th>
                  <th>QUANTITY</th>
                  <th>REORDER LEVEL</th>
                  <th>STATUS</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id} className={item.active ? '' : 'row-inactive'}>
                    <td>
                      {item.name}
                      {!item.active && <span className="product-card-sku"> (inactive)</span>}
                    </td>
                    <td>{item.sku}</td>
                    <td><strong>{item.quantity}</strong></td>
                    <td>{item.reorderLevel}</td>
                    <td>
                      <StockLevelBadge quantity={item.quantity} reorderLevel={item.reorderLevel} />
                    </td>
                    <td>
                      <button type="button" className="btn btn-primary" onClick={() => openAdjust(item)}>
                        Adjust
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

      <StockMovements reloadKey={reloadKey} reversingId={reversingId} onReverse={handleReverse} />
    </section>
  );
}

export default Inventory;
