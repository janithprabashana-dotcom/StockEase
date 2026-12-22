
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <Link to="/" className="navbar-brand">
        StockEase
      </Link>

      <nav className="navbar-links">
        {user ? (
          <>
            <Link to="/">Dashboard</Link>
            <Link to="/products">Products</Link>

            {user.role === 'customer' && (
              <Link to="/orders">My Orders</Link>
            )}

            {(user.role === 'staff' || user.role === 'admin') && (
              <Link to="/orders">Manage Orders</Link>
            )}

            {user.role === 'admin' && (
              <Link to="/admin/users">User Management</Link>
            )}

            <Link to="/profile">Profile</Link>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={logout}
            >
              Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </>
        )}
      </nav>
    </header>
  );
}

export default Navbar;
