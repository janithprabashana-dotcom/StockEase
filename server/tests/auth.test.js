
require('dotenv').config({ quiet: true });

const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../src/models/User');
const authRoutes = require('../src/routes/authRoutes');

const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);

describe('Authentication API', () => {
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

  // CURRENT USER TESTS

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

  // REGISTRATION TESTS

  test('rejects registration with missing fields', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Customer',
        email: 'test@example.com'
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('rejects passwords shorter than 8 bytes', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Customer',
        email: 'short@example.com',
        password: 'short'
      });

    expect(response.status).toBe(400);
  });

  test('rejects passwords exceeding 72 bytes', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Customer',
        email: 'long@example.com',
        password: 'a'.repeat(73)
      });

    expect(response.status).toBe(400);
  });

  test('rejects duplicate email registration', async () => {
    jest.spyOn(User, 'findOne').mockResolvedValue(mockUser);

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Another Customer',
        email: 'TEST@example.com',
        password: 'CustomerTest123!'
      });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_EMAIL');
  });

  test('registers public users as customers and does not expose passwordHash', async () => {
    const createdUser = {
      ...mockUser,
      name: 'New Customer',
      emailNormalized: 'newcustomer@example.com'
    };

    jest.spyOn(User, 'findOne').mockResolvedValue(null);

    const createSpy = jest.spyOn(User, 'create')
      .mockResolvedValue(createdUser);

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'New Customer',
        email: 'NewCustomer@Example.com',
        password: 'CustomerTest123!',
        role: 'admin'
      });

    expect(response.status).toBe(201);

    expect(createSpy).toHaveBeenCalledWith({
      name: 'New Customer',
      emailNormalized: 'newcustomer@example.com',
      passwordHash: 'CustomerTest123!',
      role: 'customer'
    });

    expect(response.body.data.user.role).toBe('customer');
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
  });
});
