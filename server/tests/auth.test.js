
require('dotenv').config({ quiet: true });
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../src/models/User');
const authRoutes = require('../src/routes/authRoutes');



const app = express();

app.use(express.json());
app.use('/api/auth', authRoutes);

describe('Current User API', () => {
  const userId = '507f1f77bcf86cd799439011';

  const mockUser = {
    _id: { toString: () => userId },
    name: 'Test Customer',
    emailNormalized: 'test@example.com',
    role: 'customer',
    active: true
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('rejects requests without a JWT', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
  });

  test('returns the authenticated user profile', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(mockUser);

    const token = jwt.sign(
      { role: 'customer' },
      process.env.JWT_SECRET,
      {
        subject: userId,
        expiresIn: '5m'
      }
    );

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe('Test Customer');
    expect(response.body.data.email).toBe('test@example.com');
    expect(response.body.data.role).toBe('customer');
    expect(response.body.data).not.toHaveProperty('passwordHash');
  });
});
