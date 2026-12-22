const mongoose = require('mongoose');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test-secret';

const app = require('../src/app');
const Product = require('../src/models/Product');
const StockAdjustment = require('../src/models/StockAdjustment');
const stockService = require('../src/services/stock.service');

let replSet;

const staffId = new mongoose.Types.ObjectId();
const staffToken = jwt.sign({ sub: staffId.toString(), role: 'staff' }, process.env.JWT_SECRET);
const customerToken = jwt.sign(
  { sub: new mongoose.Types.ObjectId().toString(), role: 'customer' },
  process.env.JWT_SECRET
);

function createProduct(fields = {}) {
  return Product.create({
    name: 'Green Tea',
    skuNormalized: `TEA-${new mongoose.Types.ObjectId()}`,
    categoryId: new mongoose.Types.ObjectId(),
    price: 4.5,
    quantity: 10,
    reorderLevel: 3,
    ...fields
  });
}

function adjust(body, token = staffToken) {
  return request(app)
    .post('/api/stock/adjustments')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Product.init();
  await StockAdjustment.init();
});

afterEach(async () => {
  await Product.deleteMany({});
  await StockAdjustment.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
});

describe('POST /api/stock/adjustments', () => {
  test('requires authentication', async () => {
    const res = await request(app).post('/api/stock/adjustments').send({});
    expect(res.status).toBe(401);
  });

  test('rejects customers', async () => {
    const product = await createProduct();
    const res = await adjust({ productId: product.id, delta: 1, reason: 'Recount' }, customerToken);
    expect(res.status).toBe(403);
  });

  test.each([
    [0, 'Recount'],
    [1.5, 'Recount'],
    [2, '']
  ])('rejects delta %p with reason %p', async (delta, reason) => {
    const product = await createProduct();
    const res = await adjust({ productId: product.id, delta, reason });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('returns 404 for unknown product', async () => {
    const res = await adjust({ productId: new mongoose.Types.ObjectId(), delta: 1, reason: 'Recount' });
    expect(res.status).toBe(404);
  });

  test('rejects an adjustment that would make quantity negative', async () => {
    const product = await createProduct({ quantity: 2 });
    const res = await adjust({ productId: product.id, delta: -3, reason: 'Damaged' });

    expect(res.status).toBe(409);
    expect((await Product.findById(product.id)).quantity).toBe(2);
    expect(await StockAdjustment.countDocuments()).toBe(0);
  });

  test('updates quantity and records the staff member from the token', async () => {
    const product = await createProduct({ quantity: 10 });
    const res = await adjust({
      productId: product.id,
      delta: -3,
      reason: 'Damaged items removed',
      createdBy: new mongoose.Types.ObjectId()
    });

    expect(res.status).toBe(201);
    expect(res.body.data.quantity).toBe(7);
    expect(res.body.data.movement).toMatchObject({
      delta: -3,
      reason: 'Damaged items removed',
      sourceType: 'manual',
      createdBy: staffId.toString()
    });
    expect((await Product.findById(product.id)).quantity).toBe(7);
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
  test('lists stock with a low stock flag', async () => {
    await createProduct({ name: 'Apples', quantity: 2, reorderLevel: 5 });
    await createProduct({ name: 'Bread', quantity: 20, reorderLevel: 5 });

    const res = await request(app).get('/api/stock').set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.map((p) => [p.name, p.lowStock])).toEqual([
      ['Apples', true],
      ['Bread', false]
    ]);
  });

  test('filters to low stock only', async () => {
    await createProduct({ name: 'Apples', quantity: 2, reorderLevel: 5 });
    await createProduct({ name: 'Bread', quantity: 20, reorderLevel: 5 });

    const res = await request(app)
      .get('/api/stock?lowStock=true')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe('Apples');
  });
});

describe('GET /api/stock/movements', () => {
  test('lists movements newest first with product details', async () => {
    const product = await createProduct({ name: 'Rice' });
    await adjust({ productId: product.id, delta: 5, reason: 'Delivery' });
    await adjust({ productId: product.id, delta: -1, reason: 'Damaged' });

    const res = await request(app)
      .get(`/api/stock/movements?productId=${product.id}`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data[0]).toMatchObject({ delta: -1, product: { name: 'Rice' } });
  });

  test('rejects an invalid sourceType filter', async () => {
    const res = await request(app)
      .get('/api/stock/movements?sourceType=refund')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(res.status).toBe(400);
  });
});

describe('movement immutability and reversal', () => {
  async function reverse(id) {
    return request(app)
      .post(`/api/stock/movements/${id}/reverse`)
      .set('Authorization', `Bearer ${staffToken}`);
  }

  test('there are no routes to edit or delete movements', async () => {
    const product = await createProduct();
    const created = await adjust({ productId: product.id, delta: 2, reason: 'Recount' });
    const id = created.body.data.movement.id;

    const patch = await request(app)
      .patch(`/api/stock/movements/${id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ delta: 50 });
    const del = await request(app)
      .delete(`/api/stock/movements/${id}`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(patch.status).toBe(404);
    expect(del.status).toBe(404);
  });

  test('reverses a manual adjustment exactly once', async () => {
    const product = await createProduct({ quantity: 10 });
    const created = await adjust({ productId: product.id, delta: -4, reason: 'Wrong count' });
    const id = created.body.data.movement.id;

    const first = await reverse(id);
    const second = await reverse(id);

    expect(first.status).toBe(201);
    expect(first.body.data.movement).toMatchObject({ delta: 4, sourceId: id });
    expect(second.status).toBe(409);
    expect((await Product.findById(product.id)).quantity).toBe(10);
  });

  test('cannot reverse an order generated movement', async () => {
    const product = await createProduct();
    await mongoose.connection.transaction((session) =>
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
    return mongoose.connection.transaction((session) =>
      stockService.decrementForOrder({
        items: [{ productId, quantity }],
        orderId,
        session,
        actorId: staffId
      })
    );
  }

  function cancelOrder(productId, quantity, orderId) {
    return mongoose.connection.transaction((session) =>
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
    const movement = await StockAdjustment.findOne({ sourceId: orderId });
    expect(movement).toMatchObject({ delta: -2, sourceType: 'order' });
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
      mongoose.connection.transaction(async (session) => {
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
      mongoose.connection.transaction((session) =>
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
    const repeat = await cancelOrder(product._id, 2, orderId);

    expect(repeat).toEqual([]);
    expect((await Product.findById(product.id)).quantity).toBe(5);
    expect(await StockAdjustment.countDocuments({ sourceType: 'cancellation' })).toBe(1);
  });
});
