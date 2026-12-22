
import { BrowserRouter, Routes, Route } from 'react-router-dom';

import AppShell from './components/AppShell';
import ProtectedRoute from './components/ProtectedRoute';
import Card from './components/Card';

import { AuthProvider } from './context/AuthContext';

import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import UserManagement from './pages/UserManagement';

import './App.css';

function Dashboard() {
  return (
    <section className="dashboard">
      <div className="dashboard-header">
        <h1>Welcome to StockEase</h1>
        <p>Inventory Management System</p>
      </div>

      <Card title="Dashboard">
        <p>Your workspace is ready.</p>
      </Card>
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

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell>
          <Routes>
            {/* Public pages */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Authenticated user pages */}
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<Dashboard />} />
              <Route
                path="/products"
                element={<Placeholder title="Products" />}
              />
              <Route
                path="/orders"
                element={<Placeholder title="Orders" />}
              />
              <Route path="/profile" element={<Profile />} />
            </Route>

            {/* Admin-only pages */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
             <Route
               path="/admin/users"
                  element={<UserManagement />}
              />
            </Route>

            {/* Unknown routes */}
            <Route
              path="*"
              element={<Placeholder title="Page Not Found" />}
            />
          </Routes>
        </AppShell>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
