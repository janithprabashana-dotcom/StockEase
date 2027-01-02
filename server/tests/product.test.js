const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const db = require('./helpers/db');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');

jest.mock('../src/middleware/authenticateJWT', () => {
  return (req, res, next) => {
    req.user = {
      id: '507f1f77bcf86cd799439011',
      role: req.headers['x-test-role'] || 'customer'
    };
    next();
  };
});

const productRoutes = require('../src/routes/productRoutes');

const app = express();
app.use(express.json());
app.use('/api/products', productRoutes);

const categoryId = new mongoose.Types.ObjectId().toString();

function asRole(req, role) {
  return req.set('Authorization', 'Bearer test').set('x-test-role', role);
}

function createProduct(body, role = 'staff') {
  return asRole(request(app).post('/api/products'), role).send({
    name: 'Green Tea',
    sku: 'tea-001',
    categoryId,
    price: 450,
    reorderLevel: 5,
    ...body
  });
}

beforeAll(async () => {
  await db.connect();
  await Product.init();
}, 120000);

beforeEach(async () => {
  await Category.create({ _id: categoryId, name: 'Tea', nameNormalized: 'tea' });
});

afterEach(async () => {
  await db.clear();
});

afterAll(async () => {
  await db.disconnect();
});

describe('POST /api/products', () => {
  test('creates a product with a normalised SKU and zero quantity', async () => {
    const res = await createProduct({ sku: '  tea-001 ' });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Green Tea',
      sku: 'TEA-001',
      price: 450,
      quantity: 0,
      reorderLevel: 5,
      active: true
    });
  });

  test('rejects customers', async () => {
    const res = await createProduct({}, 'customer');
    expect(res.status).toBe(403);
  });

  test('returns 409 for a duplicate SKU with different case and spacing', async () => {
    await createProduct({ sku: 'TEA-001' });
    const res = await createProduct({ sku: ' tea-001' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_SKU');
  });

  test('does not allow quantity to be set', async () => {
    const res = await createProduct({ quantity: 100 });

    expect(res.status).toBe(400);
    expect(await Product.countDocuments()).toBe(0);
  });

  test.each([
    [{ price: -1 }, 'price must be a number of 0 or more'],
    [{ reorderLevel: 2.5 }, 'reorderLevel must be a whole number of 0 or more'],
    [{ reorderLevel: -1 }, 'reorderLevel must be a whole number of 0 or more'],
    [{ categoryId: 'abc' }, 'categoryId must be a valid ObjectId'],
    [{ supplierId: 'abc' }, 'supplierId must be a valid ObjectId'],
    [{ name: ' ' }, 'name is required']
  ])('rejects %p', async (body, message) => {
    const res = await createProduct(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toContain(message);
  });
});

describe('category checks', () => {
  const invalidCategory = {
    error: {
      code: 'INVALID_CATEGORY',
      message: 'The selected category does not exist or is inactive.'
    }
  };

  test('returns 422 when creating with a deactivated category', async () => {
    await Category.updateOne({ _id: categoryId }, { active: false });
    const res = await createProduct();

    expect(res.status).toBe(422);
    expect(res.body).toEqual(invalidCategory);
    expect(await Product.countDocuments()).toBe(0);
  });

  test('returns 422 when creating with an unknown category', async () => {
    const res = await createProduct({ categoryId: new mongoose.Types.ObjectId().toString() });
    expect(res.status).toBe(422);
  });

  test('returns 422 when moving a product to a deactivated category', async () => {
    const { _id } = (await createProduct()).body.data;
    const old = await Category.create({ name: 'Old', nameNormalized: 'old', active: false });
    const res = await asRole(request(app).patch(`/api/products/${_id}`), 'staff')
      .send({ categoryId: old._id.toString() });

    expect(res.status).toBe(422);
    expect(res.body).toEqual(invalidCategory);
    expect(String((await Product.findById(_id)).categoryId)).toBe(categoryId);
  });

  test('a product can move to another active category', async () => {
    const { _id } = (await createProduct()).body.data;
    const other = await Category.create({ name: 'Coffee', nameNormalized: 'coffee' });
    const res = await asRole(request(app).patch(`/api/products/${_id}`), 'staff')
      .send({ categoryId: other._id.toString() });

    expect(res.status).toBe(200);
    expect(res.body.data.categoryId).toBe(other._id.toString());
  });
});

describe('GET /api/products', () => {
  beforeEach(async () => {
    await createProduct({ name: 'Basmati Rice', sku: 'RICE-001' });
    await createProduct({ name: 'Green Tea', sku: 'TEA-001' });
    const res = await createProduct({ name: 'Old Biscuits', sku: 'BIS-001' });
    await asRole(request(app).delete(`/api/products/${res.body.data._id}`), 'staff');
  });

  test('public catalogue only shows active products without quantity', async () => {
    const res = await request(app).get('/api/products');

    expect(res.status).toBe(200);
    expect(res.body.data.map((p) => p.name)).toEqual(['Basmati Rice', 'Green Tea']);
    expect(res.body.data[0].quantity).toBeUndefined();
    expect(res.body.data[0].inStock).toBe(false);
  });

  test('staff can see inactive products', async () => {
    const res = await asRole(request(app).get('/api/products'), 'staff');

    expect(res.body.meta.total).toBe(3);
    expect(res.body.data[0].quantity).toBe(0);
  });

  test('staff can filter by active state', async () => {
    const res = await asRole(request(app).get('/api/products?active=false'), 'staff');
    expect(res.body.data.map((p) => p.name)).toEqual(['Old Biscuits']);
  });

  test('searches by name or SKU', async () => {
    const byName = await request(app).get('/api/products?search=rice');
    const bySku = await request(app).get('/api/products?search=tea-0');

    expect(byName.body.data.map((p) => p.name)).toEqual(['Basmati Rice']);
    expect(bySku.body.data.map((p) => p.name)).toEqual(['Green Tea']);
  });

  test('paginates results', async () => {
    const res = await asRole(request(app).get('/api/products?page=2&limit=2'), 'staff');

    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3 });
    expect(res.body.data).toHaveLength(1);
  });
});

describe('GET /api/products/:id', () => {
  test('hides inactive products from customers but not staff', async () => {
    const created = await createProduct();
    const id = created.body.data._id;
    await asRole(request(app).delete(`/api/products/${id}`), 'staff');

    const asCustomer = await request(app).get(`/api/products/${id}`);
    const asStaff = await asRole(request(app).get(`/api/products/${id}`), 'staff');

    expect(asCustomer.status).toBe(404);
    expect(asStaff.status).toBe(200);
    expect(asStaff.body.data.active).toBe(false);
  });

  test('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/products/not-an-id');
    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/products/:id', () => {
  test('updates catalogue fields', async () => {
    const created = await createProduct();

    const res = await asRole(request(app).patch(`/api/products/${created.body.data._id}`), 'staff')
      .send({ name: 'Ceylon Green Tea', price: 500, sku: 'tea-002' });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Ceylon Green Tea', price: 500, sku: 'TEA-002' });
  });

  test('cannot change quantity', async () => {
    const created = await createProduct();
    const id = created.body.data._id;

    const res = await asRole(request(app).patch(`/api/products/${id}`), 'staff')
      .send({ quantity: 999 });

    expect(res.status).toBe(400);
    expect((await Product.findById(id)).quantity).toBe(0);
  });

  test('can remove the supplier', async () => {
    const created = await createProduct({ supplierId: new mongoose.Types.ObjectId().toString() });

    const res = await asRole(request(app).patch(`/api/products/${created.body.data._id}`), 'staff')
      .send({ supplierId: null });

    expect(res.status).toBe(200);
    expect(res.body.data.supplierId).toBeNull();
  });

  test('returns 409 when changing to an existing SKU', async () => {
    await createProduct({ sku: 'TEA-001' });
    const other = await createProduct({ sku: 'TEA-002' });

    const res = await asRole(request(app).patch(`/api/products/${other.body.data._id}`), 'staff')
      .send({ sku: 'tea-001' });

    expect(res.status).toBe(409);
  });

  test('returns 404 for an unknown product', async () => {
    const res = await asRole(request(app).patch(`/api/products/${new mongoose.Types.ObjectId()}`), 'staff')
      .send({ price: 10 });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/products/:id', () => {
  test('deactivates instead of deleting', async () => {
    const created = await createProduct();
    const id = created.body.data._id;

    const res = await asRole(request(app).delete(`/api/products/${id}`), 'staff');

    expect(res.status).toBe(200);
    expect(res.body.data.active).toBe(false);
    expect(await Product.countDocuments()).toBe(1);
  });

  test('can be reactivated through PATCH', async () => {
    const created = await createProduct();
    const id = created.body.data._id;
    await asRole(request(app).delete(`/api/products/${id}`), 'staff');

    const res = await asRole(request(app).patch(`/api/products/${id}`), 'staff').send({ active: true });

    expect(res.body.data.active).toBe(true);
  });
});
