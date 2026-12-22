
import {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react';

import api from '../services/api';
import {
  connectSocket,
  disconnectSocket
} from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('stockease_token');

      if (!token) {
        disconnectSocket();
        setLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');

        setUser(response.data);
        connectSocket(token);
      } catch {
        localStorage.removeItem('stockease_token');
        disconnectSocket();
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    const response = await api.post('/auth/login', {
      email,
      password
    });

    const { token, user: loggedInUser } = response.data;

    localStorage.setItem('stockease_token', token);
    setUser(loggedInUser);

    connectSocket(token);

    return loggedInUser;
  };

  const register = async (name, email, password) => {
    const response = await api.post('/auth/register', {
      name,
      email,
      password
    });

    return response.data.user;
  };

  const logout = () => {
    disconnectSocket();
    localStorage.removeItem('stockease_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        isAuthenticated: Boolean(user)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// useAuth is a custom hook, not a component.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
