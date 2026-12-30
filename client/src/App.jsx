import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import orderService from './services/orderService';
import productService from './services/productService';
import stockService from './services/stockService';
import { getSocket } from './services/socket';

import AppShell from './components/AppShell';
import ProtectedRoute from './components/ProtectedRoute';
import Card from './components/Card';

import { AuthProvider } from './context/AuthContext';

import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import UserManagement from './pages/UserManagement';
import Checkout from './pages/Checkout';
import MyOrders from './pages/MyOrders';
import StaffOrders from './pages/StaffOrders';
import ProductManagement from './pages/ProductManagement';
import ProductCatalogue from './pages/ProductCatalogue';
import ProductDetail from './pages/ProductDetail';
import Inventory from './pages/Inventory';

import './App.css';
import './styles/orders.css';
import './styles/products.css';
import './styles/stock.css';

function activityStyle(movement) {
  if (movement.sourceType === 'order') {
    return { icon: '↘', title: 'Order placed', color: 'green' };
  }
  if (movement.sourceType === 'cancellation') {
    return { icon: '↺', title: 'Order cancelled', color: 'orange' };
  }
  return movement.delta > 0
    ? { icon: '＋', title: 'Stock added', color: 'blue' }
    : { icon: '−', title: 'Stock removed', color: 'purple' };
}

const formatDay = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });

const formatTime = (date) =>
  new Date(date).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

function MetricCard({ title, value, subtitle, icon, color, trend }) {
  return (
    <article className={`metric-card metric-${color} card-3d`}>
      <div className="metric-top">
        <div>
          <p className="metric-title">{title}</p>
          <h2>{value}</h2>
        </div>
        <div className="metric-icon">{icon}</div>
      </div>
      <div className="metric-bottom">
        <span className="metric-trend">{trend}</span>
        <span>{subtitle}</span>
      </div>
      <div className="metric-decoration" />
    </article>
  );
}

function InventoryChart({ trend }) {
  const chartWidth = 660;
  const chartHeight = 220;
  const left = 35;
  const right = 12;
  const top = 15;
  const bottom = 25;
  const plotWidth = chartWidth - left - right;
  const plotHeight = chartHeight - top - bottom;

  const highest = Math.max(...trend.map((day) => Math.max(day.stockIn, day.stockOut)));
  const maxValue = Math.max(4, Math.ceil((highest * 1.1) / 4) * 4);

  const makePoints = (key) =>
    trend.map((day, index) => ({
      x: left + (index * plotWidth) / (trend.length - 1),
      y: top + plotHeight - (day[key] / maxValue) * plotHeight,
    }));

  const stockPoints = makePoints('stockIn');
  const salesPoints = makePoints('stockOut');

  const line = (points) =>
    points.map((point, index) =>
      `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    ).join(' ');

  const area = (points) =>
    `${line(points)} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`;

  return (
    <div className="chart-container">
      <div className="chart-legend">
        <span><i className="legend-dot legend-stock" /> Stock in</span>
        <span><i className="legend-dot legend-sales" /> Stock out</span>
      </div>

      <svg
        className="inventory-chart"
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label="Units added to and removed from stock each day"
      >
        <defs>
          <linearGradient id="stockArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6688ed" stopOpacity=".23" />
            <stop offset="100%" stopColor="#6688ed" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="salesArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a38af0" stopOpacity=".15" />
            <stop offset="100%" stopColor="#a38af0" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 1, 2, 3, 4].map((step) => maxValue * step / 4).map((value) => {
          const y = top + plotHeight - (value / maxValue) * plotHeight;
          return (
            <g key={value}>
              <line
                x1={left}
                y1={y}
                x2={chartWidth - right}
                y2={y}
                stroke="#edf0f7"
                strokeDasharray="4 5"
              />
              <text x="3" y={y + 4} fill="#a0abc0" fontSize="10">
                {value}
              </text>
            </g>
          );
        })}

        <path d={area(stockPoints)} fill="url(#stockArea)" />
        <path d={area(salesPoints)} fill="url(#salesArea)" />

        <path d={line(stockPoints)} fill="none" stroke="#6688ed" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d={line(salesPoints)} fill="none" stroke="#a38af0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

        {stockPoints.map((point, index) => (
          <circle key={`stock-${index}`} cx={point.x} cy={point.y} r="3.5" fill="#6688ed" stroke="white" strokeWidth="2" />
        ))}

        {trend.map((day, index) => (trend.length - 1 - index) % 2 === 0 && (
          <text
            key={day.date}
            x={stockPoints[index].x}
            y={chartHeight - 5}
            fill="#9aa6ba"
            fontSize="10"
            textAnchor="middle"
          >
            {formatDay(day.date)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function StockDonut({ summary }) {
  const { products, inStock, lowStock, outOfStock } = summary;

  const availableEnd = products ? (inStock / products) * 100 : 0;
  const lowEnd = products ? availableEnd + (lowStock / products) * 100 : 0;
  const background = products
    ? `conic-gradient(#6688ed 0% ${availableEnd}%, #a58bea ${availableEnd}% ${lowEnd}%, #f1b66e ${lowEnd}% 100%)`
    : '#edf0f7';

  return (
    <div className="stock-donut-layout">
      <div className="donut-chart" style={{ background }} role="img" aria-label="Active products by stock status">
        <div className="donut-center">
          <strong>{products.toLocaleString()}</strong>
          <span>Products</span>
        </div>
      </div>

      <div className="donut-legend">
        <div><i className="legend-dot legend-available" /><span>Available</span><strong>{inStock}</strong></div>
        <div><i className="legend-dot legend-low" /><span>Low stock</span><strong>{lowStock}</strong></div>
        <div><i className="legend-dot legend-out" /><span>Out of stock</span><strong>{outOfStock}</strong></div>
      </div>
    </div>
  );
}

function Dashboard() {
  const { user } = useAuth();

  const [orders, setOrders] = useState([]);
  const [orderTotal, setOrderTotal] = useState(null);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [ordersFailed, setOrdersFailed] = useState(false);
  const [ordersReloadKey, setOrdersReloadKey] = useState(0);

  const fetchOrders = async () => {
    try {
      setLoadingOrders(true);
      setOrdersError('');

      const response =
        user?.role === 'customer'
          ? await orderService.getMyOrders()
          : await orderService.getAllOrders();

      const list = response.data || [];
      setOrders(list);
      const total =
        response.meta && Number.isFinite(response.meta.total)
          ? response.meta.total
          : list.length;
      setOrderTotal(total);
      setOrdersFailed(false);
    } catch (error) {
      setOrdersError(
        error.response?.data?.error?.message ||
          'Unable to load orders. Please try again.'
      );
      setOrdersFailed(true);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        setLoadingOrders(true);
        setOrdersError('');

        const response =
          user?.role === 'customer'
            ? await orderService.getMyOrders()
            : await orderService.getAllOrders();

        if (!cancelled) {
          const list = response.data || [];
          setOrders(list);
          const total =
            response.meta && Number.isFinite(response.meta.total)
              ? response.meta.total
              : list.length;
          setOrderTotal(total);
          setOrdersFailed(false);
        }
      } catch (error) {
        if (!cancelled) {
          setOrdersError(
            error.response?.data?.error?.message ||
              'Unable to load orders. Please try again.'
          );
          setOrdersFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoadingOrders(false);
        }
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [user?.role, ordersReloadKey]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const refresh = () => setOrdersReloadKey((key) => key + 1);
    socket.on('order:created', refresh);
    socket.on('order:statusChanged', refresh);
    socket.on('connect', refresh);

    return () => {
      socket.off('order:created', refresh);
      socket.off('order:statusChanged', refresh);
      socket.off('connect', refresh);
    };
  }, []);

  const [productTotal, setProductTotal] = useState(null);
  const [productsFailed, setProductsFailed] = useState(false);
  const [productsReloadKey, setProductsReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    productService.getProducts({ active: true, limit: 1 })
      .then((response) => {
        if (!cancelled) {
          setProductTotal(response.meta.total);
          setProductsFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setProductsFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [productsReloadKey]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const refresh = () => setProductsReloadKey((key) => key + 1);
    socket.on('product:changed', refresh);
    socket.on('connect', refresh);

    return () => {
      socket.off('product:changed', refresh);
      socket.off('connect', refresh);
    };
  }, []);

  const isStaff = user?.role === 'staff' || user?.role === 'admin';
  const [stock, setStock] = useState(null);
  const [stockFailed, setStockFailed] = useState(false);
  const [stockReloadKey, setStockReloadKey] = useState(0);

  useEffect(() => {
    if (!isStaff) return undefined;
    let cancelled = false;

    Promise.all([
      stockService.getSummary(),
      stockService.getTrend({ days: 14 }),
      stockService.getStock({ lowStock: true, active: true, limit: 4 }),
      stockService.getMovements({ limit: 4 })
    ])
      .then(([summary, trend, lowStock, movements]) => {
        if (!cancelled) {
          setStock({
            summary: summary.data,
            trend: trend.data,
            lowStock: lowStock.data,
            lowStockTotal: lowStock.meta.total,
            activity: movements.data
          });
          setStockFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setStockFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [isStaff, stockReloadKey]);

  useEffect(() => {
    const socket = getSocket();
    if (!isStaff || !socket) return undefined;

    const refresh = () => setStockReloadKey((key) => key + 1);
    socket.on('stock:changed', refresh);
    socket.on('product:changed', refresh);
    socket.on('connect', refresh);

    return () => {
      socket.off('stock:changed', refresh);
      socket.off('product:changed', refresh);
      socket.off('connect', refresh);
    };
  }, [isStaff]);

  const stockPlaceholder = stockFailed ? (
    <p className="orders-message orders-error">
      Unable to load stock data.{' '}
      <button type="button" className="btn btn-secondary" onClick={() => setStockReloadKey((key) => key + 1)}>
        Retry
      </button>
    </p>
  ) : (
    <p className="orders-message">Loading...</p>
  );

  const formatCount = (count, failed) => {
    if (count !== null) return count.toLocaleString();
    return failed ? 'Unavailable' : '...';
  };

  const formatDate = (date) => {
    if (!date) return '—';

    return new Date(date).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatAmount = (amount) =>
    `Rs. ${Number(amount || 0).toLocaleString('en-LK')}`;

  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">OVERVIEW</span>
          <h1>Welcome back!</h1>
          <p>Here's what's happening with your inventory today.</p>
        </div>
        <span className="sample-label">LIVE DATA</span>
      </div>

      <div className="metrics-grid">
        <MetricCard title="Total Products" value={formatCount(productTotal, productsFailed)} subtitle="Active in the catalogue" icon="▣" color="blue" trend="● Live" />
        <MetricCard
          title={isStaff ? 'Total Orders' : 'My Orders'}
          value={formatCount(orderTotal, ordersFailed)}
          subtitle={isStaff ? 'All orders in the system' : 'Orders placed by you'}
          icon="▤"
          color="purple"
          trend="● Live"
        />
        {isStaff && (
          <>
            <MetricCard
              title="Low Stock Items"
              value={formatCount(stock ? stock.summary.lowStock + stock.summary.outOfStock : null, stockFailed)}
              subtitle="At or below reorder level"
              icon="⚠"
              color="orange"
              trend="● Live"
            />
            <MetricCard
              title="Inventory Value"
              value={stock ? formatAmount(stock.summary.stockValue) : formatCount(null, stockFailed)}
              subtitle="Price × quantity in stock"
              icon="◇"
              color="green"
              trend="● Live"
            />
          </>
        )}
      </div>

      {isStaff && (
        <>
          <div className="dashboard-main-grid">
            <section className="panel inventory-panel">
              <div className="panel-heading">
                <div>
                  <h2>Inventory Movement</h2>
                  <p>Units in and out of stock each day</p>
                </div>
                <span className="panel-period">Last 14 days</span>
              </div>
              {stock ? <InventoryChart trend={stock.trend} /> : stockPlaceholder}
            </section>

            <section className="panel stock-panel">
              <div className="panel-heading">
                <div>
                  <h2>Stock Status</h2>
                  <p>Active products by stock level</p>
                </div>
              </div>
              {stock ? <StockDonut summary={stock.summary} /> : stockPlaceholder}
            </section>
          </div>

          <div className="dashboard-bottom-grid">
            <section className="panel low-stock-panel">
              <div className="panel-heading">
                <div>
                  <h2>Low Stock Alerts</h2>
                  <p>Products that need reordering</p>
                </div>
                {stock && <span className="panel-count">{stock.lowStockTotal} items</span>}
              </div>

              {!stock ? stockPlaceholder : stock.lowStock.length === 0 ? (
                <p className="orders-message">Nothing is running low.</p>
              ) : (
                <div className="low-stock-list">
                  {stock.lowStock.map((item) => (
                    <div className="low-stock-item" key={item._id}>
                      <div className="product-mini-icon">▣</div>
                      <div className="low-stock-info">
                        <strong>{item.name}</strong>
                        <span>{item.sku}</span>
                      </div>
                      <div className="low-stock-quantity">
                        <strong>{item.quantity}</strong>
                        <span>units</span>
                      </div>
                      <span className={`stock-status ${item.quantity === 0 ? 'critical' : 'low'}`}>
                        {item.quantity === 0 ? 'Out of Stock' : 'Low Stock'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel activity-panel">
              <div className="panel-heading">
                <div>
                  <h2>Recent Activity</h2>
                  <p>Latest stock movements</p>
                </div>
                <span className="live-indicator"><i /> Live</span>
              </div>

              {!stock ? stockPlaceholder : stock.activity.length === 0 ? (
                <p className="orders-message">No stock movements yet.</p>
              ) : (
                <div className="activity-list">
                  {stock.activity.map((movement) => {
                    const style = activityStyle(movement);

                    return (
                      <div className="activity-item" key={movement._id}>
                        <div className={`activity-icon ${style.color}`}>{style.icon}</div>
                        <div className="activity-info">
                          <strong>{style.title}</strong>
                          <span>
                            {movement.product?.name} · {movement.delta > 0 ? '+' : ''}{movement.delta}
                          </span>
                        </div>
                        <time dateTime={movement.createdAt}>{formatTime(movement.createdAt)}</time>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>Recent Orders</h2>
            <p>Orders retrieved from StockEase database</p>
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={fetchOrders}
            disabled={loadingOrders}
          >
            {loadingOrders ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {loadingOrders ? (
          <p className="orders-message">Loading orders...</p>
        ) : ordersError ? (
          <p className="orders-message orders-error">{ordersError}</p>
        ) : orders.length === 0 ? (
          <p className="orders-message">No orders found yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>ORDER ID</th>
                  <th>{user?.role === 'customer' ? 'CUSTOMER' : 'CUSTOMER ID'}</th>
                  <th>DATE</th>
                  <th>AMOUNT</th>
                  <th>STATUS</th>
                </tr>
              </thead>

              <tbody>
                {orders.slice(0, 5).map((order) => (
                  <tr key={order._id}>
                    <td className="order-id">
                      #{String(order._id).slice(-8).toUpperCase()}
                    </td>
                    <td>
                      {user?.role === 'customer'
                        ? 'You'
                        : String(order.customerId || '—').slice(-8)}
                    </td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td className="order-amount">
                      {formatAmount(order.total)}
                    </td>
                    <td>
                      <span className={`order-status ${String(order.status).toLowerCase()}`}>
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

function Placeholder({ title }) {
  return (
    <Card title={title}>
      <p>This section will be connected when its module is integrated.</p>
    </Card>
  );
}

function OrdersRedirect() {
  const { user } = useAuth();

  if (user?.role === 'customer') {
    return <Navigate to="/my-orders" replace />;
  }

  return <Navigate to="/staff/orders" replace />;
}

function ProductsPage() {
  const { user } = useAuth();

  if (user?.role === 'customer') {
    return <ProductCatalogue />;
  }

  return <ProductManagement />;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:id" element={<ProductDetail />} />
              <Route path="/orders" element={<OrdersRedirect />} />
              <Route path="/profile" element={<Profile />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/my-orders" element={<MyOrders />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['staff', 'admin']} />}>
              <Route path="/staff/orders" element={<StaffOrders />} />
              <Route path="/staff/inventory" element={<Inventory />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route path="/admin/users" element={<UserManagement />} />
            </Route>

            <Route path="*" element={<Placeholder title="Page Not Found" />} />
          </Routes>
        </AppShell>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;