import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../services/socket';
import orderService from '../services/orderService';
import OrderTable from '../components/OrderTable';
import OrderDetail from '../components/OrderDetail';

function canCancelOrder(order) {
  return order && (order.status === 'pending' || order.status === 'processing');
}

function MyOrders() {
  const { user } = useAuth();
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
      const response = await orderService.getMyOrders();
      setOrders(response.data || []);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          'Unable to load your orders. Please try again.'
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
        const response = await orderService.getMyOrders();
        if (!cancelled) {
          setOrders(response.data || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.error?.message ||
              'Unable to load your orders. Please try again.'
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
  }, [user?.id]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleOrderCreated = () => {
      fetchOrders();
    };
    const handleOrderStatusChanged = () => {
      fetchOrders();
    };

    socket.on('order:created', handleOrderCreated);
    socket.on('order:statusChanged', handleOrderStatusChanged);

    return () => {
      socket.off('order:created', handleOrderCreated);
      socket.off('order:statusChanged', handleOrderStatusChanged);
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

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">ORDERS</span>
          <h1>My Orders</h1>
          <p>View your orders and their current status.</p>
        </div>
        <Link to="/checkout" className="btn btn-primary">
          Place New Order
        </Link>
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
            <h2>Order History</h2>
            <p>All orders placed by your account</p>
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
            showCustomer={false}
            onView={handleView}
            onAction={handleCancel}
            actionLabel="Cancel"
            isActionDisabled={(order) => !canCancelOrder(order)}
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

export default MyOrders;