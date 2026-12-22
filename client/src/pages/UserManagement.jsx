
import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

function UserManagement() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'staff'
  });

  const currentUserId = currentUser?._id || currentUser?.id;

  // Load users for actions such as create, update and deactivate.
  const loadUsers = useCallback(async () => {
    try {
      const response = await api.get(
        `/users?page=${page}&limit=10`
      );

      const result = response.data;

      setUsers(result.users || []);
      setTotalPages(
        Math.max(1, result.pagination?.totalPages || 1)
      );
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  // Fetch users when the page changes.
  useEffect(() => {
    let cancelled = false;

    const fetchUsers = async () => {
      try {
        const response = await api.get(
          `/users?page=${page}&limit=10`
        );

        if (cancelled) return;

        const result = response.data;

        setUsers(result.users || []);
        setTotalPages(
          Math.max(1, result.pagination?.totalPages || 1)
        );
        setError('');
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load users.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchUsers();

    return () => {
      cancelled = true;
    };
  }, [page]);

  // Create a new user.
  const handleCreate = async (event) => {
    event.preventDefault();

    setError('');
    setMessage('');

    try {
      await api.post('/users', form);

      setMessage('User created successfully.');

      setForm({
        name: '',
        email: '',
        password: '',
        role: 'staff'
      });

      setShowForm(false);

      if (page !== 1) {
        setPage(1);
      } else {
        await loadUsers();
      }
    } catch (err) {
      setError(err.message || 'Unable to create user.');
    }
  };

  // Change a user's role.
  const handleRoleChange = async (targetUser, newRole) => {
    if (targetUser.role === newRole) return;

    setError('');
    setMessage('');

    try {
      await api.patch(`/users/${targetUser._id}`, {
        role: newRole
      });

      setMessage('User role updated successfully.');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Unable to update user role.');
      await loadUsers();
    }
  };

  // Deactivate a user.
  const handleDeactivate = async (targetUser) => {
    const confirmed = window.confirm(
      `Are you sure you want to deactivate ${targetUser.name}?`
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      await api.delete(`/users/${targetUser._id}`);

      setMessage('User deactivated successfully.');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Unable to deactivate user.');
    }
  };

  return (
    <section className="dashboard">
      <div className="dashboard-header">
        <h1>User Management</h1>
        <p>
          Manage StockEase customer, staff and admin accounts.
        </p>
      </div>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="user-success" role="status">
          {message}
        </div>
      )}

      <div className="user-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowForm(!showForm)}
        >
          {showForm ? 'Cancel' : 'Create User'}
        </button>
      </div>

      {showForm && (
        <div className="dashboard-card user-form-card">
          <h2>Create New User</h2>

          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label htmlFor="user-name">Full Name</label>
              <input
                id="user-name"
                type="text"
                value={form.name}
                onChange={(event) =>
                  setForm({
                    ...form,
                    name: event.target.value
                  })
                }
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="user-email">Email Address</label>
              <input
                id="user-email"
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm({
                    ...form,
                    email: event.target.value
                  })
                }
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="user-password">
                Temporary Password
              </label>
              <input
                id="user-password"
                type="password"
                minLength={8}
                value={form.password}
                onChange={(event) =>
                  setForm({
                    ...form,
                    password: event.target.value
                  })
                }
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="user-role">Account Role</label>
              <select
                id="user-role"
                value={form.role}
                onChange={(event) =>
                  setForm({
                    ...form,
                    role: event.target.value
                  })
                }
              >
                <option value="customer">Customer</option>
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
            >
              Create Account
            </button>
          </form>
        </div>
      )}

      <div className="dashboard-card users-table-card">
        <h2>Registered Users</h2>

        {loading ? (
          <p>Loading users...</p>
        ) : users.length === 0 ? (
          <p>No users found.</p>
        ) : (
          <div className="table-wrapper">
            <table className="users-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {users.map((item) => {
                  const isCurrentUser =
                    String(item._id) === String(currentUserId);

                  return (
                    <tr key={item._id}>
                      <td>{item.name}</td>
                      <td>{item.email}</td>

                      <td>
                        <select
                          className="user-role-select"
                          value={item.role || 'customer'}
                          disabled={isCurrentUser || !item.active}
                          onChange={(event) =>
                            handleRoleChange(
                              item,
                              event.target.value
                            )
                          }
                          aria-label={`Role for ${item.name}`}
                        >
                          <option value="customer">Customer</option>
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>

                      <td>
                        <span
                          className={
                            item.active
                              ? 'user-status active'
                              : 'user-status inactive'
                          }
                        >
                          {item.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td>
                        {item.active ? (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={isCurrentUser}
                            onClick={() => handleDeactivate(item)}
                          >
                            Deactivate
                          </button>
                        ) : (
                          <span>Deactivated</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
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

          <span>
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= totalPages || loading}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}

export default UserManagement;
