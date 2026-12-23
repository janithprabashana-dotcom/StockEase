import { useState, useEffect } from 'react';
import API from './services/api';
import './App.css';

function App() {
  const [activePage, setActivePage] = useState('Dashboard');
  const [suppliers, setSuppliers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingSupplierId, setEditingSupplierId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [formError, setFormError] = useState('');

  const [supplierName, setSupplierName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const fetchSuppliers = async () => {
  setLoading(true);
  setErrorMessage('');

  try {
    const response = await API.get('/suppliers');
    setSuppliers(response.data);
  } catch (error) {
  console.error('Error saving supplier:', error);
  setFormError(
    error.response?.data?.message || 'Failed to save supplier'
  );
}
 finally {
  setLoading(false);
}
};


  const resetForm = () => {
    setSupplierName('');
    setCompanyName('');
    setEmail('');
    setPhone('');
    setAddress('');
    setEditingSupplierId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const supplierData = {
      supplierName,
      companyName,
      email,
      phoneNumber: phone,
      address
    };

    try {
      if (editingSupplierId) {
        await API.put(`/suppliers/${editingSupplierId}`, supplierData);
        alert('Supplier updated successfully!');
      } else {
        await API.post('/suppliers', supplierData);
        alert('Supplier added successfully!');
      }

      await fetchSuppliers();
      resetForm();

    } catch (error) {
      console.error('Error saving supplier:', error);
      alert(error.response?.data?.message || 'Failed to save supplier');
    }
  };

  const handleEdit = (supplier) => {
    setSupplierName(supplier.supplierName);
    setCompanyName(supplier.companyName);
    setEmail(supplier.email);
    setPhone(supplier.phoneNumber);
    setAddress(supplier.address);
    setEditingSupplierId(supplier._id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    const confirmDelete = window.confirm(
      'Are you sure you want to delete this supplier?'
    );

    if (!confirmDelete) return;
        try {
      await API.delete(`/suppliers/${id}`);
      await fetchSuppliers();
      alert('Supplier deleted successfully!');
    } catch (error) {
      console.error('Error deleting supplier:', error);
      alert(error.response?.data?.message || 'Failed to delete supplier');
    }
  };

  const filteredSuppliers = suppliers.filter((supplier) =>
    supplier.supplierName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    supplier.companyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    supplier.email.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const menuItems = [
    { name: 'Dashboard', icon: '▦' },
    { name: 'Suppliers', icon: '♙' },
    { name: 'Products', icon: '▣' },
    { name: 'Orders', icon: '🛒' },
    { name: 'Reports', icon: '▤' },
    { name: 'Settings', icon: '⚙' }
  ];

  return (
    <div className="layout">

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">S</div>
          <h2>StockEase</h2>
        </div>

        <p className="menu-label">MAIN MENU</p>

        <nav>
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`menu-item ${
                activePage === item.name ? 'active' : ''
              }`}
              onClick={() => setActivePage(item.name)}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">A</div>
          <div>
            <strong>Admin</strong>
            <small>Administrator</small>
          </div>
        </div>
      </aside>

      <main className="main-content">

        <header className="topbar">
          <div>
            <h2>{activePage}</h2>
            <p>Welcome to StockEase Management System</p>
          </div>

          <div className="admin-profile">
            <span>●</span> Admin
          </div>
        </header>

        {activePage === 'Dashboard' ? (

          <section>
            <h2 className="section-title">Overview</h2>

            <div className="dashboard-grid">

              <div className="stat-card">
                <span className="stat-icon blue">♙</span>
                <p>Total Suppliers</p>
                <h2>{suppliers.length}</h2>
              </div>

              <div className="stat-card">
                <span className="stat-icon green">▣</span>
                <p>Total Products</p>
                <h2>0</h2>
              </div>

              <div className="stat-card">
                <span className="stat-icon orange">⚠</span>
                <p>Low Stock Items</p>
                <h2>0</h2>
              </div>

              <div className="stat-card">
                <span className="stat-icon purple">🛒</span>
                <p>Total Orders</p>
                <h2>0</h2>
              </div>

            </div>

            <div className="welcome-card">
              <h2>Welcome to StockEase!</h2>
              <p>
                Manage your suppliers, products and inventory
                easily from one place.
              </p>
            </div>
          </section>

        ) : activePage === 'Suppliers' ? (

          <section className="page-placeholder">

            <div className="content-card">

              <h2>Suppliers Management</h2>
              <p>Manage your suppliers easily</p>

              <button onClick={() => {
                resetForm();
                setShowForm(true);
              }}>
                + Add Supplier
              </button>

              {showForm && (
                <form onSubmit={handleSubmit}>
                  {formError && (
                 <p className="form-error">
                 {formError}
                 </p>
                )}

                  <input
                    placeholder="Supplier Name"
                    value={supplierName}
                    onChange={e => setSupplierName(e.target.value)}
                    required
                  />

                  <input
                    placeholder="Company Name"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    required
                  />

                  <input
                    type="email"
                    placeholder="Email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />

                  <input
                  type="tel"
                  placeholder="Phone Number"
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/[^0-9+]/g, ''))}
                  pattern="(\+94|0)[0-9]{9}"
                  title="Enter a valid Sri Lankan phone number (e.g. 0771234567 or +94771234567)"
                  maxLength={12}
                  required
                  />

                  <textarea
                    placeholder="Address"
                    value={address}
                    onChange={e => setAddress(e.target.value)}
                    required
                  />

                  <button type="submit">
                    {editingSupplierId ? 'Update Supplier' : 'Save Supplier'}
                  </button>

                  <button type="button" onClick={resetForm}>
                    Cancel
                  </button>

                </form>
              )}

              <h3>Supplier List ({suppliers.length})</h3>
              {loading && <p>Loading suppliers...</p>}

              {errorMessage && (
              <p className="form-error">{errorMessage}</p>
             )}
              <input
               type="text"
               placeholder="Search suppliers..."
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
              />
              {filteredSuppliers.length === 0 ? (
  <p>
    {suppliers.length === 0
      ? 'No suppliers available. Add your first supplier.'
      : 'No matching suppliers found.'}
  </p>
) : (
  filteredSuppliers.map(supplier => (
                  <div className="supplier-item" key={supplier._id}>

                    <h3>{supplier.supplierName}</h3>
                    <p>{supplier.companyName}</p>
                    <p>{supplier.email}</p>
                    <p>{supplier.phoneNumber}</p>
                    <p>{supplier.address}</p>

                    <button onClick={() => handleEdit(supplier)}>
                      Edit
                    </button>

                    <button onClick={() => handleDelete(supplier._id)}>
                      Delete
                    </button>

                  </div>
                ))

              )}

            </div>
          </section>

        ) : (

          <section className="page-placeholder">
            <h2>{activePage} Management</h2>
            <p>{activePage} page is ready for development.</p>
          </section>

        )}

      </main>
    </div>
  );
}

export default App;

