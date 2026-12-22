
import { useAuth } from '../context/AuthContext';

function Profile() {
  const { user } = useAuth();

  if (!user) {
    return <p>Loading profile...</p>;
  }

  return (
    <section className="dashboard">
      <div className="dashboard-header">
        <h1>My Profile</h1>
        <p>View your StockEase account information.</p>
      </div>

      <div className="dashboard-card profile-card">
        <div className="profile-row">
          <strong>Full Name</strong>
          <span>{user.name}</span>
        </div>

        <div className="profile-row">
          <strong>Email Address</strong>
          <span>{user.email}</span>
        </div>

        <div className="profile-row">
          <strong>Account Role</strong>
          <span className="profile-role">{user.role}</span>
        </div>

        <div className="profile-row">
          <strong>Account Status</strong>
          <span>{user.active ? 'Active' : 'Inactive'}</span>
        </div>
      </div>
    </section>
  );
}

export default Profile;
