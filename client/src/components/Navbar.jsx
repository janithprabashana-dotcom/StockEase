
import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function Navbar() {
  const { user, logout } = useAuth();

  if (!user) {
    return (
      <header className="auth-navbar">
        <Link to="/login" className="navbar-brand">
          <span className="brand-mark">S</span>
          StockEase
        </Link>

        <nav className="auth-navbar-links">
          <Link to="/login">Login</Link>
          <Link to="/register">Create Account</Link>
        </nav>
      </header>
    );
  }

  const navClass = ({ isActive }) =>
    `sidebar-link${isActive ? ' active' : ''}`;

  return (
    <aside className="sidebar">
      <Link to="/" className="sidebar-brand">
        <span className="brand-mark">S</span>
        <span>StockEase</span>
      </Link>

      <div className="sidebar-section">
        <p className="sidebar-label">MAIN MENU</p>

        <nav className="sidebar-nav">
          <NavLink to="/" end className={navClass}>
            <span className="sidebar-icon">▦</span>
            <span>Dashboard</span>
          </NavLink>

          <NavLink to="/products" className={navClass}>
            <span className="sidebar-icon">▣</span>
            <span>Products</span>
          </NavLink>

          {user.role !== 'customer' && (
            <NavLink to="/staff/categories" className={navClass}>
              <span className="sidebar-icon">◫</span>
              <span>Categories</span>
            </NavLink>
          )}

          <NavLink to="/orders" className={navClass}>
            <span className="sidebar-icon">▤</span>
            <span>{user.role === 'customer' ? 'My Orders' : 'Manage Orders'}</span>
          </NavLink>

          {user.role !== 'customer' && (
            <NavLink to="/staff/inventory" className={navClass}>
              <span className="sidebar-icon">▥</span>
              <span>Inventory</span>
            </NavLink>
          )}
        </nav>
      </div>

      {user.role === 'admin' && (
        <div className="sidebar-section">
          <p className="sidebar-label">ADMINISTRATION</p>

          <nav className="sidebar-nav">
            <NavLink to="/admin/users" className={navClass}>
              <span className="sidebar-icon">♙</span>
              <span>User Management</span>
            </NavLink>
          </nav>
        </div>
      )}

      <div className="sidebar-bottom">
        <NavLink to="/profile" className={navClass}>
          <span className="sidebar-icon">◎</span>
          <span>My Profile</span>
        </NavLink>

        <button
          type="button"
          className="sidebar-logout"
          onClick={logout}
        >
          <span className="sidebar-icon">↪</span>
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}

export default Navbar;
