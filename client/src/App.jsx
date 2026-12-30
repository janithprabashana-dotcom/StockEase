import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import orderService from './services/orderService';
import productService from './services/productService';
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

const inventoryData = [
  { month: 'Jan', stock: 38, sales: 25 },
  { month: 'Feb', stock: 48, sales: 32 },
  { month: 'Mar', stock: 43, sales: 35 },
  { month: 'Apr', stock: 60, sales: 39 },
  { month: 'May', stock: 53, sales: 43 },
  { month: 'Jun', stock: 69, sales: 48 },
  { month: 'Jul', stock: 64, sales: 45 },
  { month: 'Aug', stock: 79, sales: 57 },
  { month: 'Sep', stock: 72, sales: 54 },
  { month: 'Oct', stock: 88, sales: 62 },
  { month: 'Nov', stock: 82, sales: 68 },
  { month: 'Dec', stock: 96, sales: 73 },
];

const lowStockItems = [
  { name: 'Wireless Mouse', category: 'Accessories', stock: 4, status: 'Critical' },
  { name: 'USB-C Cable', category: 'Accessories', stock: 7, status: 'Low Stock' },
  { name: 'Laptop Stand', category: 'Office Equipment', stock: 3, status: 'Critical' },
  { name: 'Keyboard', category: 'Accessories', stock: 9, status: 'Low Stock' },
];

const activities = [
  { icon: '＋', title: 'New stock received', detail: 'Sample inventory activity', time: 'Recently', color: 'blue' },
  { icon: '✓', title: 'Order completed', detail: 'Sample order activity', time: 'Recently', color: 'green' },
  { icon: '!', title: 'Low stock alert', detail: 'Sample stock notification', time: 'Recently', color: 'orange' },
  { icon: '↗', title: 'Inventory updated', detail: 'Sample inventory activity', time: 'Recently', color: 'purple' },
];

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

function InventoryChart() {
  const chartWidth = 660;
  const chartHeight = 220;
  const left = 35;
  const right = 12;
  const top = 15;
  const bottom = 25;
  const plotWidth = chartWidth - left - right;
  const plotHeight = chartHeight - top - bottom;
  const maxValue = 110;

  const makePoints = (key) =>
    inventoryData.map((item, index) => ({
      x: left + (index * plotWidth) / (inventoryData.length - 1),
      y: top + plotHeight - (item[key] / maxValue) * plotHeight,
    }));

  const stockPoints = makePoints('stock');
  const salesPoints = makePoints('sales');

  const line = (points) =>
    points.map((point, index) =>
      `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    ).join(' ');

  const area = (points) =>
    `${line(points)} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`;

  return (
    <div className="chart-container">
      <div className="chart-legend">
        <span><i className="legend-dot legend-stock" /> Stock level</span>
        <span><i className="legend-dot legend-sales" /> Stock movement</span>
      </div>

      <svg
        className="inventory-chart"
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label="Illustrative monthly stock level and stock movement chart"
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

        {[0, 25, 50, 75, 100].map((value) => {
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

        {inventoryData.map((item, index) => (
          <text
            key={item.month}
            x={stockPoints[index].x}
            y={chartHeight - 5}
            fill="#9aa6ba"
            fontSize="10"
            textAnchor="middle"
          >
            {item.month}
          </text>
        ))}
      </svg>
    </div>
  );
}

function StockDonut() {
  return (
    <div className="stock-donut-layout">
      <div className="donut-chart" role="img" aria-label="Illustrative stock distribution">
        <div className="donut-center">
          <strong>100%</strong>
          <span>Sample</span>
        </div>
      </div>

      <div className="donut-legend">
        <div><i className="legend-dot legend-available" /><span>Available</span><strong>68%</strong></div>
        <div><i className="legend-dot legend-low" /><span>Low stock</span><strong>22%</strong></div>
        <div><i className="legend-dot legend-out" /><span>Out of stock</span><strong>10%</strong></div>
      </div>
    </div>
  );
}

function Dashboard() {
  const { user } = useAuth();

  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState('');

  const loadOrders = async () => {
    try {
      setLoadingOrders(true);
      setOrdersError('');

      const response =
        user?.role === 'customer'
          ? await orderService.getMyOrders()
          : await orderService.getAllOrders();

      setOrders(response.data || []);
    } catch (error) {
      setOrdersError(
        error.response?.data?.error?.message ||
        'Unable to load orders. Please try again.'
      );
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const fetchOrders = async () => {
      try {
        const response =
          user?.role === 'customer'
            ? await orderService.getMyOrders()
            : await orderService.getAllOrders();

        if (!cancelled) {
          setOrders(response.data || []);
          setOrdersError('');
        }
      } catch (error) {
        if (!cancelled) {
          setOrdersError(
            error.response?.data?.error?.message ||
            'Unable to load orders. Please try again.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingOrders(false);
        }
      }
    };

    fetchOrders();

    return () => {
      cancelled = true;
    };
  }, [user?.role]);

  // Only meta.total is used, so one item per page is enough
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
        <span className="sample-label">ILLUSTRATIVE DEMO DATA</span>
      </div>

      <div className="metrics-grid">
        <MetricCard title="Total Products" value={formatCount(productTotal, productsFailed)} subtitle="Active in the catalogue" icon="▣" color="blue" trend="● Live" />
        <MetricCard title="Total Orders" value="356" subtitle="Illustrative order count" icon="▤" color="purple" trend="↗ Demo" />
        <MetricCard title="Low Stock Items" value="24" subtitle="Illustrative alert count" icon="⚠" color="orange" trend="! Attention" />
        <MetricCard title="Inventory Value" value="Rs. 2.4M" subtitle="Illustrative inventory value" icon="◇" color="green" trend="↗ Demo" />
      </div>

      <div className="dashboard-main-grid">
        <section className="panel inventory-panel">
          <div className="panel-heading">
            <div>
              <h2>Inventory Movement</h2>
              <p>Illustrative monthly overview</p>
            </div>
            <span className="panel-period">Jan – Dec</span>
          </div>
          <InventoryChart />
        </section>

        <section className="panel stock-panel">
          <div className="panel-heading">
            <div>
              <h2>Stock Status</h2>
              <p>Illustrative stock distribution</p>
            </div>
          </div>
          <StockDonut />
        </section>
      </div>

      <div className="dashboard-bottom-grid">
        <section className="panel low-stock-panel">
          <div className="panel-heading">
            <div>
              <h2>Low Stock Alerts</h2>
              <p>Example items requiring attention</p>
            </div>
            <span className="panel-count">04 items</span>
          </div>

          <div className="low-stock-list">
            {lowStockItems.map((item) => (
              <div className="low-stock-item" key={item.name}>
                <div className="product-mini-icon">▣</div>
                <div className="low-stock-info">
                  <strong>{item.name}</strong>
                  <span>{item.category}</span>
                </div>
                <div className="low-stock-quantity">
                  <strong>{item.stock}</strong>
                  <span>units</span>
                </div>
                <span className={`stock-status ${item.status === 'Critical' ? 'critical' : 'low'}`}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Recent Activity</h2>
              <p>Illustrative activity feed</p>
            </div>
            <span className="live-indicator"><i /> Demo</span>
          </div>

          <div className="activity-list">
            {activities.map((activity, index) => (
              <div className="activity-item" key={`${activity.title}-${index}`}>
                <div className={`activity-icon ${activity.color}`}>{activity.icon}</div>
                <div className="activity-info">
                  <strong>{activity.title}</strong>
                  <span>{activity.detail}</span>
                </div>
                <time>{activity.time}</time>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel orders-panel">
        <div className="panel-heading">
          <div>
            <h2>Recent Orders</h2>
            <p>Orders retrieved from StockEase database</p>
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={loadOrders}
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