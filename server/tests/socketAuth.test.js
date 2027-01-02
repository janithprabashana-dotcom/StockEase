const User = require('../src/models/User');
require('dotenv').config({ quiet: true });

const { io } = require('socket.io-client');
const jwt = require('jsonwebtoken');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const socketAuth = require('../src/socket/socketAuth');

describe('Socket.IO Authentication', () => {
  let httpServer;
  let ioServer;
  let port;

  beforeAll(async () => {
    const app = express();

    httpServer = http.createServer(app);
    ioServer = new Server(httpServer);

    ioServer.use(socketAuth);

    ioServer.on('connection', (socket) => {
      socket.emit('authenticated', {
        id: socket.user.id,
        role: socket.user.role
      });
    });

    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', resolve);
    });

    port = httpServer.address().port;
  });

  afterAll(async () => {
    await ioServer.close();
  });

  test('rejects a connection without a token', async () => {
    const client = io(`http://127.0.0.1:${port}`, {
      autoConnect: false,
      reconnection: false
    });

    const error = await new Promise((resolve) => {
      client.on('connect_error', resolve);
      client.connect();
    });

    expect(error.message).toBe('Authentication required.');
    client.disconnect();
  });

  test('rejects an invalid token', async () => {
    const client = io(`http://127.0.0.1:${port}`, {
      auth: { token: 'invalid-token' },
      autoConnect: false,
      reconnection: false
    });

    const error = await new Promise((resolve) => {
      client.on('connect_error', resolve);
      client.connect();
    });

    expect(error.message).toBe('Invalid or expired token.');
    client.disconnect();
  });

  test('rejects an expired token', async () => {
    const token = jwt.sign(
      { sub: '507f1f77bcf86cd799439011' },
      process.env.JWT_SECRET,
      { expiresIn: -1 }
    );

    const client = io(`http://127.0.0.1:${port}`, {
      auth: { token },
      autoConnect: false,
      reconnection: false
    });

    const error = await new Promise((resolve) => {
      client.on('connect_error', resolve);
      client.connect();
    });

    expect(error.message).toBe('Invalid or expired token.');
    client.disconnect();
  });
  test('accepts a valid token from an active user', async () => {
  const userId = '507f1f77bcf86cd799439011';

  const findUser = jest.spyOn(User, 'findById').mockResolvedValue({
    _id: { toString: () => userId },
    role: 'customer',
    active: true
  });

  const token = jwt.sign(
    { sub: userId },
    process.env.JWT_SECRET,
    { expiresIn: '5m' }
  );

  const client = io(`http://127.0.0.1:${port}`, {
    auth: { token },
    autoConnect: false,
    reconnection: false
  });

  try {
    const authenticated = await new Promise((resolve, reject) => {
      client.on('authenticated', resolve);
      client.on('connect_error', reject);
      client.connect();
    });

    expect(authenticated.id).toBe(userId);
    expect(authenticated.role).toBe('customer');
  } finally {
    client.disconnect();
    findUser.mockRestore();
  }
});
});
