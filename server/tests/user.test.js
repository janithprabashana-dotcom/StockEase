
require('dotenv').config({ quiet: true });

const express = require('express');
const request = require('supertest');
const User = require('../src/models/User');

// Mock authentication for user-management tests.
jest.mock('../src/middleware/authenticateJWT', () => {
  return (req, res, next) => {
    req.user = {
      id: req.headers['x-test-user-id'] || '507f1f77bcf86cd799439011',
      role: req.headers['x-test-role'] || 'admin'
    };

    next();
  };
});

const userRoutes = require('../src/routes/userRoutes');

const app = express();
app.use(express.json());
app.use('/api/users', userRoutes);

describe('User Management API', () => {
  const userId = '507f1f77bcf86cd799439012';

  const mockUser = {
    _id: userId,
    name: 'Test Customer',
    emailNormalized: 'test@example.com',
    role: 'customer',
    active: true
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('blocks customers from admin user management', async () => {
    const response = await request(app)
      .get('/api/users')
      .set('x-test-role', 'customer');

    expect(response.status).toBe(403);
  });

  test('allows admins to retrieve users with pagination', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue([mockUser])
    };

    jest.spyOn(User, 'find').mockReturnValue(query);
    jest.spyOn(User, 'countDocuments').mockResolvedValue(1);

    const response = await request(app)
      .get('/api/users?page=1&limit=10');

    expect(response.status).toBe(200);
    expect(response.body.data.pagination.totalUsers).toBe(1);
    expect(response.body.data.pagination.currentPage).toBe(1);
    expect(response.body.data.pagination.limit).toBe(10);
    expect(response.body.data.users[0].email).toBe('test@example.com');
    expect(response.body.data.users[0]).not.toHaveProperty('passwordHash');

    expect(query.skip).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(10);
  });

  test('rejects an invalid user ID', async () => {
    const response = await request(app)
      .get('/api/users/invalid-id');

    expect(response.status).toBe(400);
  });

  test('returns a user by ID', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(mockUser);

    const response = await request(app)
      .get(`/api/users/${userId}`);

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe('Test Customer');
  });

  test('returns 404 when user does not exist', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(null);

    const response = await request(app)
      .get(`/api/users/${userId}`);

    expect(response.status).toBe(404);
  });

  test('deactivates a user without permanently deleting them', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(mockUser);

    jest.spyOn(User, 'findByIdAndUpdate').mockResolvedValue({
      ...mockUser,
      active: false
    });

    const response = await request(app)
      .delete(`/api/users/${userId}`);

    expect(response.status).toBe(200);
    expect(response.body.data.user.active).toBe(false);

    expect(User.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      { active: false },
      { new: true, runValidators: true }
    );
  });

  test('prevents deactivation of the last active admin', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue({
      ...mockUser,
      role: 'admin'
    });

    jest.spyOn(User, 'countDocuments').mockResolvedValue(1);

    const updateSpy = jest.spyOn(User, 'findByIdAndUpdate');

    const response = await request(app)
      .delete(`/api/users/${userId}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('LAST_ADMIN');
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
