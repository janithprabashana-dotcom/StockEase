
import Navbar from './Navbar';

function AppShell({ children }) {
  return (
    <div className="app-shell">
      <Navbar />

      <main className="main-content">
        {children}
      </main>

      <footer className="app-footer">
        <p>StockEase — Inventory Management System</p>
      </footer>
    </div>
  );
}

export default AppShell;
