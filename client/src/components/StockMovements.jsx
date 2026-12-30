import { useEffect, useState } from 'react';
import stockService from '../services/stockService';

const SOURCE_LABELS = {
  manual: 'Manual',
  order: 'Order',
  cancellation: 'Cancellation'
};

function formatDateTime(date) {
  return new Date(date).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function canReverse(movement) {
  return movement.sourceType === 'manual' && !movement.sourceId;
}

function StockMovements({ reloadKey, reversingId, onReverse }) {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    let cancelled = false;

    const fetchMovements = async () => {
      try {
        setLoading(true);
        const response = await stockService.getMovements({ page, limit: 10, sourceType });

        if (!cancelled) {
          setMovements(response.data || []);
          setTotalPages(Math.max(1, Math.ceil((response.meta?.total || 0) / 10)));
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load stock movements.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchMovements();

    return () => {
      cancelled = true;
    };
  }, [page, sourceType, reloadKey]);

  return (
    <section className="panel orders-panel">
      <div className="panel-heading">
        <div>
          <h2>Movement History</h2>
          <p>Every change to stock, newest first</p>
        </div>
      </div>

      <div className="list-filters">
        <select
          aria-label="Filter by source"
          value={sourceType}
          onChange={(event) => {
            setSourceType(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All movements</option>
          <option value="manual">Manual adjustments</option>
          <option value="order">Orders</option>
          <option value="cancellation">Cancellations</option>
        </select>
      </div>

      {loading ? (
        <p className="orders-message">Loading movements...</p>
      ) : error ? (
        <p className="orders-message orders-error">{error}</p>
      ) : movements.length === 0 ? (
        <p className="orders-message">No stock movements yet.</p>
      ) : (
        <div className="table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>DATE</th>
                <th>PRODUCT</th>
                <th>CHANGE</th>
                <th>REASON</th>
                <th>SOURCE</th>
                <th>BY</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {movements.map((movement) => (
                <tr key={movement._id}>
                  <td>{formatDateTime(movement.createdAt)}</td>
                  <td>{movement.product?.name || '—'}</td>
                  <td className={movement.delta > 0 ? 'stock-delta up' : 'stock-delta down'}>
                    {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
                  </td>
                  <td>{movement.reason}</td>
                  <td>{SOURCE_LABELS[movement.sourceType]}</td>
                  <td>{movement.createdBy?.name || '—'}</td>
                  <td>
                    {canReverse(movement) && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onReverse(movement)}
                        disabled={reversingId === movement._id}
                      >
                        Reverse
                      </button>
                    )}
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
  );
}

export default StockMovements;
