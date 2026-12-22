
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const { Server } = require('socket.io');

const connectDB = require('./src/config/db');

const authRoutes = require('./src/routes/authRoutes');
const userRoutes = require('./src/routes/userRoutes');
const socketAuth = require('./src/socket/socketAuth');

const app = express();
const server = http.createServer(app);

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});
app.set('io', io);

// Authenticate every Socket.IO connection
io.use(socketAuth);

// Authenticated connections and protected room membership
io.on('connection', async (socket) => {
  try {
    const { id, role } = socket.user;

    // Join the authenticated user's private room
    await socket.join(`user:${id}`);

    // Join the authenticated user's role room
    await socket.join(`role:${role}`);

    // Verify room membership during development
    if (process.env.NODE_ENV === 'development') {
      console.log('Authenticated socket connected:', {
        userId: id,
        role: role,
        socketId: socket.id,
        rooms: [...socket.rooms]
      });
    }

    socket.on('disconnect', (reason) => {
      console.log(
        `Socket disconnected: ${id}. Reason: ${reason}`
      );
    });

  } catch (error) {
    console.error('Socket room setup failed:', error.message);
    socket.disconnect(true);
  }
});

// Security and middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'StockEase API is running.'
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// Start server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    server.listen(PORT, () => {
      console.log(`StockEase server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
};

startServer();
