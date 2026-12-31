import { useEffect, useState, useCallback } from 'react';
import { getSocket } from '../services/socket';
import orderService from '../services/orderService';
import OrderTable from '../components/OrderTable';
import OrderDetail from '../components/OrderDetail';

function nextStatuses(currentStatus) {
  if (currentStatus === 'pending') return ['processing', 'cancelled'];
  if (currentStatus === 'processing') return ['completed', 'cancelled'];
  return [];
}

function canCancelOrder(order) {
  return order && (order.status === 'pending' || order.status === 'processing');
}

function StaffOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await orderService.getAllOrders();
      setOrders(response.data || []);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          'Unable to load orders. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await orderService.getAllOrders();
        if (!cancelled) {
          setOrders(response.data || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.error?.message ||
              'Unable to load orders. Please try again.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const refresh = () => {
      fetchOrders();
    };

    socket.on('order:created', refresh);
    socket.on('order:statusChanged', refresh);
    socket.on('connect', refresh);

    return () => {
      socket.off('order:created', refresh);
      socket.off('order:statusChanged', refresh);
      socket.off('connect', refresh);
    };
  }, [fetchOrders]);

  const handleView = async (order) => {
    try {
      setActionError('');
      const response = await orderService.getOrderById(order._id);
      setSelectedOrder(response.data);
    } catch (err) {
      setActionError(
        err.response?.data?.error?.message ||
          'Unable to load the order details.'
      );
    }
  };

  const handleAdvance = async (order) => {
    try {
      setActionError('');
      setActionMessage('');
      const options = nextStatuses(order.status).filter((s) => s !== 'cancelled');
      if (options.length === 0) return;
      await orderService.updateOrderStatus(order._id, options[0]);
      setActionMessage(`Order marked as ${options[0]}.`);
      if (selectedOrder && selectedOrder._id === order._id) {
        setSelectedOrder(null);
      }
      await fetchOrders();
    } catch (err) {
      setActionError(
        err.response?.data?.error?.message ||
          'Unable to update the order status.'
      );
    }
  };

  const handleCancel = async (order) => {
    try {
      setActionError('');
      setActionMessage('');
      await orderService.cancelOrder(order._id);
      setActionMessage('Order cancelled successfully.');
      if (selectedOrder && selectedOrder._id === order._id) {
        setSelectedOrder(null);
      }
      await fetchOrders();
    } catch (err) {
      setActionError(
        err.response?.data?.error?.message ||
          'Unable to cancel the order.'
      );
    }
  };

  const getActionLabel = (order) => {
    if (order.status === 'pending') return 'Start Processing';
    if (order.status === 'processing') return 'Mark Completed';
    return 'Completed';
  };

  const isActionDisabled = (order) => {
    return order.status === 'completed' || order.status === 'cancelled';
  };

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">ORDERS</span>
          <h1>Manage Orders</h1>
          <p>Review customer orders, advance their status, or cancel where eligible.</p>
        </div>
      </div>

      {actionMessage && (
        <p className="orders-message orders-success">{actionMessage}</p>
      )}
      {actionError && (
        <p className="orders-message orders-error">{actionError}</p>
      )}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>All Orders</h2>
            <p>Every order placed in the system</p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={fetchOrders}
            disabled={loading}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {loading ? (
          <p className="orders-message">Loading orders...</p>
        ) : error ? (
          <p className="orders-message orders-error">{error}</p>
        ) : (
          <OrderTable
            orders={orders}
            showCustomer={true}
            onView={handleView}
            onAction={handleAdvance}
            actionLabel={getActionLabel}
            isActionDisabled={isActionDisabled}
          />
        )}
      </section>

      {selectedOrder && (
        <OrderDetail
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onCancel={handleCancel}
          canCancel={canCancelOrder}
        />
      )}
    </section>
  );
}

export default StaffOrders;