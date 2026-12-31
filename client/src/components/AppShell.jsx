import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from './Navbar';

function AppShell({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const [search, setSearch] = useState('');

  const pageTitles = {
    '/': 'Dashboard',
    '/products': 'Products',
    '/staff/categories': 'Categories',
    '/orders': 'Orders',
    '/checkout': 'Place Order',
    '/my-orders': 'My Orders',
    '/staff/orders': 'Manage Orders',
    '/staff/inventory': 'Inventory',
    '/profile': 'My Profile',
    '/admin/users': 'User Management',
  };

  const pageTitle =
    pageTitles[location.pathname] ||
    (location.pathname.startsWith('/products/') ? 'Product Details' : 'StockEase');

  if (!user) {
    return (
      <div className="auth-layout">
        <Navbar />
        <main className="auth-main">{children}</main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Navbar />

      <div className="app-main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <span className="topbar-eyebrow">STOCKEASE WORKSPACE</span>
            <h1>{pageTitle}</h1>
          </div>

          <div className="topbar-actions">
            <div className="topbar-search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Search anything..."
                aria-label="Search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <button
              type="button"
              className="notification-button"
              aria-label="Notifications"
              title="Notifications"
            >
              ♧
              <span className="notification-dot" />
            </button>

            <div className="topbar-user">
              <div className="user-avatar">
                {(user.name || user.email || 'U').charAt(0).toUpperCase()}
              </div>

              <div className="topbar-user-info">
                <strong>{user.name || 'User'}</strong>
                <span>{user.role}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="main-content">
          {children}
        </main>

        <footer className="app-footer">
          StockEase — Inventory Management System
        </footer>
      </div>
    </div>
  );
}

export default AppShell;