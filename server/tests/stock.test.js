const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const db = require('./helpers/db');
const Product = require('../src/models/Product');
const StockAdjustment = require('../src/models/StockAdjustment');
const User = require('../src/models/User');
const stockService = require('../src/services/stock.service');

const staffId = new mongoose.Types.ObjectId();

jest.mock('../src/middleware/authenticateJWT', () => {
  return (req, res, next) => {
    req.user = {
      id: req.headers['x-test-user-id'],
      role: req.headers['x-test-role'] || 'staff'
    };
    next();
  };
});

const stockRoutes = require('../src/routes/stockRoutes');

const emitted = [];
const app = express();
app.use(express.json());
app.set('io', {
  to: (room) => ({ emit: (event, payload) => emitted.push({ room, event, payload }) })
});
app.use('/api/stock', stockRoutes);

function asStaff(req) {
  return req.set('x-test-user-id', staffId.toString()).set('x-test-role', 'staff');
}

function createProduct(fields = {}) {
  return Product.create({
    name: 'Green Tea',
    skuNormalized: `TEA-${new mongoose.Types.ObjectId()}`,
    categoryId: new mongoose.Types.ObjectId(),
    price: 450,
    quantity: 10,
    reorderLevel: 3,
    ...fields
  });
}

function adjust(body) {
  return asStaff(request(app).post('/api/stock/adjustments')).send(body);
}

function reverse(id) {
  return asStaff(request(app).post(`/api/stock/movements/${id}/reverse`));
}

function inTransaction(work) {
  return mongoose.connection.transaction(work);
}

beforeAll(async () => {
  await db.connect();
  await Product.init();
  await StockAdjustment.init();
}, 120000);

beforeEach(async () => {
  emitted.length = 0;
  await User.create({
    _id: staffId,
    name: 'Stock Staff',
    emailNormalized: 'staff@stockease.test',
    passwordHash: 'password123',
    role: 'staff'
  });
});

afterEach(async () => {
  await db.clear();
});

afterAll(async () => {
  await db.disconnect();
});

describe('POST /api/stock/adjustments', () => {
  test('rejects customers', async () => {
    const product = await createProduct();
    const res = await request(app)
      .post('/api/stock/adjustments')
      .set('x-test-role', 'customer')
      .send({ productId: product.id, delta: 1, reason: 'Recount' });

    expect(res.status).toBe(403);
  });

  test.each([
    [0, 'Recount'],
    [1.5, 'Recount'],
    [2, '  ']
  ])('rejects delta %p with reason %p', async (delta, reason) => {
    const product = await createProduct();
    const res = await adjust({ productId: product.id, delta, reason });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('returns 404 for an unknown product', async () => {
    const res = await adjust({ productId: new mongoose.Types.ObjectId(), delta: 1, reason: 'Recount' });
    expect(res.status).toBe(404);
  });

  test('rejects an adjustment that would make quantity negative', async () => {
    const product = await createProduct({ quantity: 2 });
    const res = await adjust({ productId: product.id, delta: -3, reason: 'Damaged' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await Product.findById(product.id)).quantity).toBe(2);
    expect(await StockAdjustment.countDocuments()).toBe(0);
  });

  test('updates quantity, records the logged in user and emits to staff', async () => {
    const product = await createProduct({ quantity: 10 });
    const res = await adjust({
      productId: product.id,
      delta: -3,
      reason: 'Damaged items removed',
      createdBy: new mongoose.Types.ObjectId()
    });

    expect(res.status).toBe(201);
    expect(res.body.data.product.quantity).toBe(7);
    expect(res.body.data.movement).toMatchObject({
      delta: -3,
      reason: 'Damaged items removed',
      sourceType: 'manual',
      createdBy: { _id: staffId.toString(), name: 'Stock Staff' }
    });
    expect(emitted).toContainEqual(
      expect.objectContaining({ room: 'role:staff', event: 'stock:changed' })
    );
  });

  test('two adjustments cannot both take the last unit', async () => {
    const product = await createProduct({ quantity: 1 });
    const body = { productId: product.id, delta: -1, reason: 'Sold in store' };

    const results = await Promise.all([adjust(body), adjust(body)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await Product.findById(product.id)).quantity).toBe(0);
    expect(await StockAdjustment.countDocuments()).toBe(1);
  });
});

describe('GET /api/stock', () => {
  beforeEach(async () => {
    await createProduct({ name: 'Apples', quantity: 2, reorderLevel: 5 });
    await createProduct({ name: 'Bread', quantity: 20, reorderLevel: 5 });
  });

  test('lists stock with a low stock flag', async () => {
    const res = await asStaff(request(app).get('/api/stock'));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.map((p) => [p.name, p.lowStock])).toEqual([
      ['Apples', true],
      ['Bread', false]
    ]);
  });

  test('filters to low stock only', async () => {
    const res = await asStaff(request(app).get('/api/stock?lowStock=true'));
    expect(res.body.data.map((p) => p.name)).toEqual(['Apples']);
  });
});

describe('GET /api/stock/summary', () => {
  test('counts active products by stock status and totals their value', async () => {
    await createProduct({ name: 'Apples', quantity: 2, reorderLevel: 5, price: 100 });
    await createProduct({ name: 'Bread', quantity: 20, reorderLevel: 5, price: 50 });
    await createProduct({ name: 'Milk', quantity: 0, reorderLevel: 5, price: 300 });
    await createProduct({ name: 'Old', quantity: 1, reorderLevel: 5, price: 999, active: false });

    const res = await asStaff(request(app).get('/api/stock/summary'));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      products: 3,
      inStock: 1,
      lowStock: 1,
      outOfStock: 1,
      stockValue: 1200
    });

    const lowStock = await asStaff(request(app).get('/api/stock?lowStock=true&active=true'));
    expect(lowStock.body.meta.total).toBe(2);
  });

  test('returns zeros when there are no products', async () => {
    const res = await asStaff(request(app).get('/api/stock/summary'));
    expect(res.body.data).toMatchObject({ products: 0, stockValue: 0 });
  });
});

describe('GET /api/stock/trend', () => {
  test('sums units in and out per day, including empty days', async () => {
    const product = await createProduct();
    await adjust({ productId: product.id, delta: 5, reason: 'Delivery' });
    await adjust({ productId: product.id, delta: -2, reason: 'Damaged' });
    await adjust({ productId: product.id, delta: -1, reason: 'Damaged' });

    const res = await asStaff(request(app).get('/api/stock/trend?days=7'));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(7);
    expect(res.body.data[0]).toMatchObject({ stockIn: 0, stockOut: 0 });
    expect(res.body.data[6]).toEqual({
      date: new Date().toISOString().slice(0, 10),
      stockIn: 5,
      stockOut: 3
    });
  });

  test('rejects an out of range days value', async () => {
    const res = await asStaff(request(app).get('/api/stock/trend?days=500'));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/stock/movements', () => {
  test('lists movements newest first with product and user names', async () => {
    const product = await createProduct({ name: 'Rice' });
    await adjust({ productId: product.id, delta: 5, reason: 'Delivery' });
    await adjust({ productId: product.id, delta: -1, reason: 'Damaged' });

    const res = await asStaff(request(app).get(`/api/stock/movements?productId=${product.id}`));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data[0]).toMatchObject({
      delta: -1,
      product: { name: 'Rice' },
      createdBy: { name: 'Stock Staff' }
    });
  });

  test('rejects an invalid sourceType filter', async () => {
    const res = await asStaff(request(app).get('/api/stock/movements?sourceType=refund'));
    expect(res.status).toBe(400);
  });
});

describe('reversing movements', () => {
  test('there are no routes to edit or delete movements', async () => {
    const product = await createProduct();
    const created = await adjust({ productId: product.id, delta: 2, reason: 'Recount' });
    const id = created.body.data.movement._id;

    const patch = await asStaff(request(app).patch(`/api/stock/movements/${id}`)).send({ delta: 50 });
    const del = await asStaff(request(app).delete(`/api/stock/movements/${id}`));

    expect(patch.status).toBe(404);
    expect(del.status).toBe(404);
  });

  test('reverses a manual adjustment exactly once', async () => {
    const product = await createProduct({ quantity: 10 });
    const created = await adjust({ productId: product.id, delta: -4, reason: 'Wrong count' });
    const id = created.body.data.movement._id;

    const first = await reverse(id);
    const second = await reverse(id);

    expect(first.status).toBe(201);
    expect(first.body.data.movement).toMatchObject({ delta: 4, sourceId: id });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_REVERSED');
    expect((await Product.findById(product.id)).quantity).toBe(10);
  });

  test('cannot reverse an order movement', async () => {
    const product = await createProduct();
    await inTransaction((session) =>
      stockService.decrementForOrder({
        items: [{ productId: product._id, quantity: 1 }],
        orderId: new mongoose.Types.ObjectId(),
        session,
        actorId: staffId
      })
    );
    const movement = await StockAdjustment.findOne({ sourceType: 'order' });

    const res = await reverse(movement.id);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_REVERSIBLE');
  });
});

describe('order stock functions', () => {
  function placeOrder(productId, quantity, orderId = new mongoose.Types.ObjectId()) {
    return inTransaction((session) =>
      stockService.decrementForOrder({
        items: [{ productId, quantity }],
        orderId,
        session,
        actorId: staffId
      })
    );
  }

  function cancelOrder(productId, quantity, orderId) {
    return inTransaction((session) =>
      stockService.restoreForCancellation({
        items: [{ productId, quantity }],
        orderId,
        session,
        actorId: staffId
      })
    );
  }

  test('decrements stock and writes an order movement', async () => {
    const product = await createProduct({ quantity: 5 });
    const orderId = new mongoose.Types.ObjectId();

    await placeOrder(product._id, 2, orderId);

    expect((await Product.findById(product.id)).quantity).toBe(3);
    expect(await StockAdjustment.findOne({ sourceId: orderId })).toMatchObject({
      delta: -2,
      sourceType: 'order'
    });
  });

  test('two orders cannot both buy the last unit', async () => {
    const product = await createProduct({ quantity: 1 });

    const results = await Promise.allSettled([
      placeOrder(product._id, 1),
      placeOrder(product._id, 1)
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected').reason.code).toBe('INSUFFICIENT_STOCK');
    expect((await Product.findById(product.id)).quantity).toBe(0);
    expect(await StockAdjustment.countDocuments({ sourceType: 'order' })).toBe(1);
  });

  test('stock and ledger roll back when the order transaction fails', async () => {
    const product = await createProduct({ quantity: 5 });

    await expect(
      inTransaction(async (session) => {
        await stockService.decrementForOrder({
          items: [{ productId: product._id, quantity: 2 }],
          orderId: new mongoose.Types.ObjectId(),
          session,
          actorId: staffId
        });
        throw new Error('order save failed');
      })
    ).rejects.toThrow('order save failed');

    expect((await Product.findById(product.id)).quantity).toBe(5);
    expect(await StockAdjustment.countDocuments()).toBe(0);
  });

  test('a failing item rolls back earlier items in the same order', async () => {
    const tea = await createProduct({ quantity: 5 });
    const rice = await createProduct({ quantity: 1 });

    await expect(
      inTransaction((session) =>
        stockService.decrementForOrder({
          items: [
            { productId: tea._id, quantity: 2 },
            { productId: rice._id, quantity: 3 }
          ],
          orderId: new mongoose.Types.ObjectId(),
          session,
          actorId: staffId
        })
      )
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });

    expect((await Product.findById(tea.id)).quantity).toBe(5);
    expect(await StockAdjustment.countDocuments()).toBe(0);
  });

  test('cancellation restores stock only once', async () => {
    const product = await createProduct({ quantity: 5 });
    const orderId = new mongoose.Types.ObjectId();
    await placeOrder(product._id, 2, orderId);

    await cancelOrder(product._id, 2, orderId);
    await cancelOrder(product._id, 2, orderId);

    expect((await Product.findById(product.id)).quantity).toBe(5);
    expect(await StockAdjustment.countDocuments({ sourceType: 'cancellation' })).toBe(1);
  });
});
