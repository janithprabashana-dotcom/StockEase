
import { io } from 'socket.io-client';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Remove /api to get the Socket.IO server URL.
const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, '');

let socket = null;

export const connectSocket = (token) => {
  if (!token) {
    return null;
  }

  // Reuse the existing connection when possible.
  if (socket) {
    if (socket.auth?.token !== token) {
      socket.disconnect();
      socket.auth = { token };
    }

    if (!socket.connected) {
      socket.connect();
    }

    return socket;
  }

  socket = io(SOCKET_URL, {
    autoConnect: false,
    auth: { token }
  });

  socket.connect();

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export const getSocket = () => socket;
