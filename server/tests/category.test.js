process.env.JWT_SECRET = process.env.JWT_SECRET || 'category-test-secret';

const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const { Server } = require('socket.io');
const { io: connect } = require('socket.io-client');
const db = require('./helpers/db');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const User = require('../src/models/User');
const { jsonErrorHandler, errorHandler } = require('../src/middleware/errorHandler');
const socketAuth = require('../src/socket/socketAuth');
const categoryRoutes = require('../src/routes/categoryRoutes');

const app = express();
app.use(express.json());
app.use('/api/categories', categoryRoutes);
app.use(jsonErrorHandler);
app.use(errorHandler);

const BASE = '/api/categories';
const tokens = {};

// Real users and tokens, so the shared auth middleware is tested too
async function createToken(role) {
  const user = await User.create({
    name: `Test ${role}`,
    emailNormalized: `${role}@example.com`,
    passwordHash: 'Password123',
    role
  });
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

function send(method, path = '', { role = 'staff', body } = {}) {
  const req = request(app)[method](`${BASE}${path}`);
  if (role) req.set('Authorization', `Bearer ${tokens[role]}`);
  return body === undefined ? req : req.send(body);
}

async function createCategory(name, description) {
  const res = await send('post', '', { body: { name, description } });
  return res.body.data;
}

function createProduct(categoryId, sku, fields = {}) {
  return Product.create({ name: sku, skuNormalized: sku, categoryId, price: 100, ...fields });
}

beforeAll(async () => {
  await db.connect();
  await Category.init();
  for (const role of ['customer', 'staff', 'admin']) {
    tokens[role] = await createToken(role);
  }
}, 120000);

afterEach(async () => {
  await Category.deleteMany({});
  await Product.deleteMany({});
});

afterAll(async () => {
  await db.disconnect();
});

describe('access', () => {
  const id = '507f1f77bcf86cd799439011';
  const endpoints = [
    ['get', ''],
    ['get', `/${id}`],
    ['post', ''],
    ['patch', `/${id}`],
    ['delete', `/${id}`]
  ];

  test.each(endpoints)('%s %s needs a token', async (method, path) => {
    const res = await send(method, path, { role: null });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test.each(endpoints)('%s %s is forbidden for customers', async (method, path) => {
    const res = await send(method, path, { role: 'customer' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('an invalid token is rejected', async () => {
    const res = await request(app).get(BASE).set('Authorization', 'Bearer nonsense');
    expect(res.status).toBe(401);
  });

  test('admins have the same access as staff', async () => {
    const res = await send('post', '', { role: 'admin', body: { name: 'Drinks' } });
    expect(res.status).toBe(201);
  });
});

describe('POST /api/categories', () => {
  test('creates a category and returns only the documented fields', async () => {
    const res = await send('post', '', { body: { name: '  Soft   Drinks ', description: ' Cold ' } });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      data: {
        _id: expect.stringMatching(/^[a-f\d]{24}$/),
        name: 'Soft Drinks',
        description: 'Cold',
        active: true,
        productCount: 0,
        createdAt: expect.stringMatching(/Z$/),
        updatedAt: expect.stringMatching(/Z$/)
      }
    });
  });

  test("treats 'Drinks' and ' drinks ' as duplicates", async () => {
    await createCategory('Drinks');
    const res = await send('post', '', { body: { name: ' drinks ' } });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'DUPLICATE_CATEGORY',
      message: 'A category with this name already exists.'
    });
  });

  test('the name of an inactive category can be used again', async () => {
    const { _id } = await createCategory('Drinks');
    await send('delete', `/${_id}`);
    const res = await send('post', '', { body: { name: 'Drinks' } });

    expect(res.status).toBe(201);
  });

  test('only one of several simultaneous requests for a name succeeds', async () => {
    const names = ['Drinks', 'drinks', ' DRINKS', 'Drinks ', 'dRinks'];
    const results = await Promise.all(names.map((name) => send('post', '', { body: { name } })));

    expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await Category.countDocuments()).toBe(1);
  });

  test('invalid input returns 400 with details and saves nothing', async () => {
    const res = await send('post', '', { body: { name: ' ', description: 5 } });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'name is required',
      details: ['name is required', 'description must be text']
    });
    expect(await Category.countDocuments()).toBe(0);
  });
});

describe('GET /api/categories', () => {
  beforeEach(async () => {
    const snacks = await createCategory('Snacks');
    await createCategory('drinks');
    const old = await createCategory('Old Stock');
    await send('delete', `/${old._id}`);
    await createProduct(snacks._id, 'CHIPS-1');
    await createProduct(snacks._id, 'CHIPS-2', { active: false });
  });

  test('lists active categories by name with product counts', async () => {
    const res = await send('get');

    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => [c.name, c.productCount])).toEqual([
      ['drinks', 0],
      ['Snacks', 2]
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 2 });
  });

  test('includeInactive=true adds inactive categories', async () => {
    const res = await send('get', '?includeInactive=true');

    expect(res.body.data.map((c) => [c.name, c.active])).toEqual([
      ['drinks', true],
      ['Old Stock', false],
      ['Snacks', true]
    ]);
  });

  test('paginates', async () => {
    const res = await send('get', '?includeInactive=true&page=2&limit=2');

    expect(res.body.data.map((c) => c.name)).toEqual(['Snacks']);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3 });
  });

  test('caps limit at 100', async () => {
    const res = await send('get', '?limit=5000');
    expect(res.body.meta.limit).toBe(100);
  });

  test.each([
    '?includeInactive=yes',
    '?includeInactive=true&includeInactive=false',
    '?page=99999999999999999999'
  ])('rejects %s', async (query) => {
    const res = await send('get', query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('returns an empty list when there are no categories', async () => {
    await Category.deleteMany({});
    const res = await send('get');
    expect(res.body).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0 } });
  });
});

describe('GET /api/categories/:id', () => {
  test('returns one category with its product count', async () => {
    const { _id } = await createCategory('Drinks');
    await createProduct(_id, 'COLA');
    const res = await send('get', `/${_id}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ _id, name: 'Drinks', productCount: 1 });
  });

  test('inactive categories stay readable', async () => {
    const { _id } = await createCategory('Drinks');
    await send('delete', `/${_id}`);
    const res = await send('get', `/${_id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.active).toBe(false);
  });
});

describe('PATCH /api/categories/:id', () => {
  test('updates the name and leaves the description alone', async () => {
    const { _id } = await createCategory('Drinks', 'Cold');
    const res = await send('patch', `/${_id}`, { body: { name: 'Beverages' } });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Beverages', description: 'Cold' });

    // The old name is free again and the new one is taken
    expect((await send('post', '', { body: { name: 'drinks' } })).status).toBe(201);
    expect((await send('post', '', { body: { name: 'beverages' } })).status).toBe(409);
  });

  test('can clear the description', async () => {
    const { _id } = await createCategory('Drinks', 'Cold');
    const res = await send('patch', `/${_id}`, { body: { description: '' } });
    expect(res.body.data).toMatchObject({ name: 'Drinks', description: '' });
  });

  test('can change only the case of its own name', async () => {
    const { _id } = await createCategory('drinks');
    const res = await send('patch', `/${_id}`, { body: { name: 'Drinks' } });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Drinks');
  });

  test("rejects another category's name", async () => {
    await createCategory('Drinks');
    const { _id } = await createCategory('Snacks');
    const res = await send('patch', `/${_id}`, { body: { name: 'DRINKS' } });

    expect(res.status).toBe(409);
    expect((await Category.findById(_id)).name).toBe('Snacks');
  });

  test.each([{}, { name: '' }, { active: false }])('rejects %j', async (body) => {
    const { _id } = await createCategory('Drinks');
    const res = await send('patch', `/${_id}`, { body });

    expect(res.status).toBe(400);
    expect((await Category.findById(_id)).active).toBe(true);
  });
});

describe('DELETE /api/categories/:id', () => {
  test('deactivates an unused category and keeps the record', async () => {
    const { _id } = await createCategory('Drinks');
    const res = await send('delete', `/${_id}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ _id, active: false });
    expect(await Category.countDocuments()).toBe(1);
  });

  test('repeating the request gives the same result', async () => {
    const { _id } = await createCategory('Drinks');
    const first = await send('delete', `/${_id}`);
    const second = await send('delete', `/${_id}`);

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  test.each([true, false])('is blocked by a product with active=%s', async (active) => {
    const { _id } = await createCategory('Drinks');
    await createProduct(_id, 'COLA', { active });
    const res = await send('delete', `/${_id}`);

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'CATEGORY_IN_USE',
      message: 'This category is used by 1 product. Move products to another category before deactivating it.'
    });
    expect((await Category.findById(_id)).active).toBe(true);
  });

  test('works once the products have been moved', async () => {
    const drinks = await createCategory('Drinks');
    const snacks = await createCategory('Snacks');
    const product = await createProduct(drinks._id, 'COLA');

    await Product.updateOne({ _id: product._id }, { categoryId: snacks._id });

    expect((await send('delete', `/${drinks._id}`)).status).toBe(200);
  });
});

describe('reactivation', () => {
  test('a deactivated category can be reactivated', async () => {
    const { _id } = await createCategory('Drinks', 'Cold');
    await send('delete', `/${_id}`);
    const res = await send('patch', `/${_id}`, { body: { active: true } });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Drinks', description: 'Cold', active: true });
    expect((await send('get')).body.meta.total).toBe(1);
  });

  test('returns 409 when another category took the name', async () => {
    const { _id } = await createCategory('Drinks');
    await send('delete', `/${_id}`);
    await createCategory('drinks');
    const res = await send('patch', `/${_id}`, { body: { active: true } });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_CATEGORY');
    expect((await Category.findById(_id)).active).toBe(false);

    // Renaming in the same request gets around the conflict
    const renamed = await send('patch', `/${_id}`, { body: { active: true, name: 'Beverages' } });
    expect(renamed.status).toBe(200);
  });

  test('only one of two categories with the same name can be reactivated at once', async () => {
    const first = await createCategory('Drinks');
    await send('delete', `/${first._id}`);
    const second = await createCategory('Drinks');
    await send('delete', `/${second._id}`);

    const results = await Promise.all(
      [first, second].map(({ _id }) => send('patch', `/${_id}`, { body: { active: true } }))
    );
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });
});

describe('error handlers', () => {
  test('malformed JSON returns the error format, not HTML', async () => {
    const res = await send('post').set('Content-Type', 'application/json').send('{"name": "broken');

    expect(res.status).toBe(400);
    expect(res.type).toBe('application/json');
    expect(res.body).toEqual({
      error: { code: 'INVALID_JSON', message: 'Malformed JSON body' }
    });
  });

  test('an oversized body keeps its 413 status', async () => {
    const res = await send('post', '', { body: { name: 'a'.repeat(200000) } });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  test('unexpected errors are logged but not sent to the client', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const failing = express();
    failing.get('/', () => {
      throw new Error('secret details');
    });
    failing.use(jsonErrorHandler, errorHandler);
    const res = await request(failing).get('/');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Internal server error' } });
    expect(log.mock.calls[0][1].message).toBe('secret details');
    log.mockRestore();
  });
});

describe('category:changed', () => {
  let ioServer;
  let url;
  const clients = [];

  // Connects and resolves once the server has put the socket in its room
  async function connectAs(role) {
    const client = connect(url, { auth: { token: tokens[role] }, reconnection: false });
    clients.push(client);
    await new Promise((resolve, reject) => {
      client.on('ready', resolve);
      client.on('connect_error', reject);
    });
    return client;
  }

  function nextChange(client) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No event within 1s')), 1000);
      client.once('category:changed', (category) => {
        clearTimeout(timer);
        resolve(category);
      });
    });
  }

  beforeAll(async () => {
    const httpServer = http.createServer(app);
    ioServer = new Server(httpServer);
    ioServer.use(socketAuth);
    // Same room names as server.js
    ioServer.on('connection', async (socket) => {
      await socket.join(`role:${socket.user.role}`);
      socket.emit('ready');
    });
    app.set('io', ioServer);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${httpServer.address().port}`;
  });

  afterEach(() => {
    clients.splice(0).forEach((client) => client.disconnect());
  });

  afterAll(async () => {
    app.set('io', undefined);
    await ioServer.close();
  });

  test('every change reaches other staff and admins, but not customers', async () => {
    const [creator, staff, admin, customer] = await Promise.all(
      ['staff', 'staff', 'admin', 'customer'].map(connectAs)
    );
    const customerEvents = jest.fn();
    customer.on('category:changed', customerEvents);
    const listeners = [creator, staff, admin];

    let id;
    const steps = [
      [() => send('post', '', { body: { name: 'Drinks' } }), { name: 'Drinks', active: true }],
      [() => send('patch', `/${id}`, { body: { name: 'Tea' } }), { name: 'Tea', active: true }],
      [() => send('delete', `/${id}`), { name: 'Tea', active: false }],
      [() => send('patch', `/${id}`, { body: { active: true } }), { name: 'Tea', active: true }]
    ];

    for (const [change, expected] of steps) {
      const events = Promise.all(listeners.map(nextChange));
      const res = await change();
      id = res.body.data._id;

      for (const event of await events) {
        expect(event).toMatchObject(expected);
        expect(event).toEqual(res.body.data);
      }
    }
    expect(customerEvents).not.toHaveBeenCalled();
  });

  test('a rejected change sends nothing', async () => {
    const client = await connectAs('staff');
    const events = jest.fn();
    client.on('category:changed', events);

    await send('post', '', { body: { name: '' } });
    const change = nextChange(client);
    await createCategory('Drinks');
    await change;

    expect(events).toHaveBeenCalledTimes(1);
  });
});

describe('ids', () => {
  const methods = [
    ['get', undefined],
    ['patch', { name: 'Drinks' }],
    ['delete', undefined]
  ];

  test.each(methods)('%s returns 400 for a malformed id', async (method, body) => {
    for (const id of ['not-an-id', 'twelve-chars']) {
      const res = await send(method, `/${id}`, { body });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  test.each(methods)('%s returns 404 for an unknown id', async (method, body) => {
    const res = await send(method, `/${new mongoose.Types.ObjectId()}`, { body });
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Category not found.' });
  });
});

test('database failures return a generic 500', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(Category, 'find').mockImplementation(() => {
    throw new Error('mongodb://secret-host failed');
  });

  const res = await send('get');
  jest.restoreAllMocks();

  expect(res.status).toBe(500);
  expect(res.body).toEqual({
    error: { code: 'INTERNAL_ERROR', message: 'Unable to retrieve categories.' }
  });
});
