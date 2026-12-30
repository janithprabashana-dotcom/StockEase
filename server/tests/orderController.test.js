jest.mock('../src/models/Order', () => {
  const actual = jest.requireActual('../src/models/Order');
  const mockModel = {
    create: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn()
  };
  mockModel.ORDER_STATUSES = actual.ORDER_STATUSES;
  return mockModel;
});

jest.mock('../src/models/Product', () => ({ find: jest.fn() }));

jest.mock('../src/services/stock.service', () => ({
  decrementForOrder: jest.fn(),
  restoreForCancellation: jest.fn(),
  emitStockChanged: jest.fn()
}));

const mongoose = require('mongoose');
const Order = require('../src/models/Order');
const Product = require('../src/models/Product');
const stockService = require('../src/services/stock.service');
const controller = require('../src/controllers/orderController');

const catalogue = [
  {
    _id: '507f1f77bcf86cd799439021',
    name: 'Tea',
    skuNormalized: 'TEA-001',
    price: 4.5,
    quantity: 10,
    active: true
  }
];

function makeRes() {
  const res = {};
  res.statusCode = 200;
  res.body = null;
  res.status = jest.fn((code) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((body) => {
    res.body = body;
    return res;
  });
  return res;
}

function makeIo() {
  const emitted = [];
  return {
    emitted,
    to: jest.fn((room) => ({
      emit: jest.fn((event, payload) => {
        emitted.push({ room, event, payload });
      })
    }))
  };
}

function makeReq(overrides = {}) {
  const io = makeIo();
  return {
    user: overrides.user || { id: '507f1f77bcf86cd799439011', role: 'customer' },
    body: overrides.body || {},
    params: overrides.params || {},
    app: {
      get: jest.fn((key) => (key === 'io' ? io : undefined))
    },
    _io: io
  };
}

function makeSession() {
  return {
    startTransaction: jest.fn(),
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    abortTransaction: jest.fn().mockResolvedValue(undefined),
    withTransaction: jest.fn(async (fn) => fn()),
    endSession: jest.fn().mockResolvedValue(undefined)
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  Product.find.mockImplementation(async (filter) => {
    const ids = filter._id.$in.map(String);
    return catalogue.filter((product) => ids.includes(product._id));
  });
  stockService.decrementForOrder.mockResolvedValue([]);
  stockService.restoreForCancellation.mockResolvedValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('placeOrder', () => {
  test('rejects invalid input with 400', async () => {
    const req = makeReq({ body: { items: [] } });
    const res = makeRes();

    await controller.placeOrder(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('returns 201 with order data and emits events on success', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const createdOrder = {
      _id: orderId,
      customerId: '507f1f77bcf86cd799439011',
      items: [
        {
          productId: '507f1f77bcf86cd799439021',
          productName: 'Tea',
          sku: 'TEA-001',
          quantity: 2,
          unitPrice: 4.5
        }
      ],
      total: 9,
      status: 'pending',
      archived: false,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    Order.create.mockResolvedValue([createdOrder]);

    const session = makeSession();
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);

    const req = makeReq({
      body: {
        items: [{ productId: '507f1f77bcf86cd799439021', quantity: 2 }]
      }
    });
    const res = makeRes();

    await controller.placeOrder(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.data.total).toBe(9);
    expect(res.body.data.status).toBe('pending');
    expect(req._io.emitted.some((e) => e.event === 'order:created')).toBe(true);
    expect(stockService.decrementForOrder).toHaveBeenCalledWith(
      expect.objectContaining({ session, actorId: req.user.id })
    );
    expect(session.endSession).toHaveBeenCalled();
  });

  test('returns 400 if a product is unavailable or inactive', async () => {
    const session = makeSession();
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);

    const req = makeReq({
      body: {
        items: [{ productId: '507f1f77bcf86cd799439099', quantity: 1 }]
      }
    });
    const res = makeRes();

    await controller.placeOrder(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('PRODUCT_UNAVAILABLE');
  });
});

describe('listMyOrders', () => {
  test('returns only the authenticated customer orders', async () => {
    Order.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        {
          _id: '507f1f77bcf86cd799439031',
          customerId: '507f1f77bcf86cd799439011',
          items: [],
          total: 0,
          status: 'pending',
          archived: false
        }
      ])
    });

    const req = makeReq();
    const res = makeRes();

    await controller.listMyOrders(req, res);

    expect(Order.find).toHaveBeenCalledWith({ customerId: req.user.id });
    expect(res.statusCode).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.meta.total).toBe(1);
  });
});

describe('getOrderById', () => {
  test('returns 400 for invalid id', async () => {
    const req = makeReq({ params: { id: 'not-an-id' } });
    const res = makeRes();

    await controller.getOrderById(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('returns 404 when order does not exist', async () => {
    Order.findById.mockResolvedValue(null);
    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.getOrderById(req, res);

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('returns 403 when customer tries to view another customer order', async () => {
    Order.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439099',
      items: [],
      total: 0,
      status: 'pending',
      archived: false
    });
    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.getOrderById(req, res);

    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('returns 200 when owner views their order', async () => {
    Order.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439011',
      items: [],
      total: 0,
      status: 'pending',
      archived: false
    });
    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.getOrderById(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data._id).toBe('507f1f77bcf86cd799439031');
  });
});

describe('listAllOrders', () => {
  test('returns all orders for staff', async () => {
    Order.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        { _id: '507f1f77bcf86cd799439031', customerId: 'a', items: [], total: 0, status: 'pending', archived: false },
        { _id: '507f1f77bcf86cd799439032', customerId: 'b', items: [], total: 0, status: 'completed', archived: false }
      ])
    });

    const req = makeReq({ user: { id: '507f1f77bcf86cd799439099', role: 'staff' } });
    const res = makeRes();

    await controller.listAllOrders(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.length).toBe(2);
  });
});

describe('updateOrderStatus', () => {
  test('returns 409 for an invalid transition (completed -> processing)', async () => {
    Order.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439011',
      items: [],
      total: 0,
      status: 'completed',
      archived: false
    });
    const req = makeReq({
      user: { id: '507f1f77bcf86cd799439099', role: 'staff' },
      params: { id: '507f1f77bcf86cd799439031' },
      body: { status: 'processing' }
    });
    const res = makeRes();

    await controller.updateOrderStatus(req, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  test('returns 200 for a valid transition (pending -> processing)', async () => {
    const order = {
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439011',
      items: [],
      total: 0,
      status: 'pending',
      archived: false,
      save: jest.fn().mockResolvedValue(undefined)
    };
    Order.findById.mockResolvedValue(order);

    const req = makeReq({
      user: { id: '507f1f77bcf86cd799439099', role: 'staff' },
      params: { id: '507f1f77bcf86cd799439031' },
      body: { status: 'processing' }
    });
    const res = makeRes();

    await controller.updateOrderStatus(req, res);

    expect(res.statusCode).toBe(200);
    expect(order.status).toBe('processing');
    expect(req._io.emitted.some((e) => e.event === 'order:statusChanged')).toBe(true);
  });
});

describe('cancelOrder', () => {
  test('returns 403 when another customer tries to cancel', async () => {
    Order.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439099',
      items: [],
      total: 0,
      status: 'pending',
      archived: false
    });
    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.cancelOrder(req, res);

    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('returns 409 when order is already completed', async () => {
    Order.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439011',
      items: [],
      total: 0,
      status: 'completed',
      archived: false
    });
    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.cancelOrder(req, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('ORDER_TERMINAL');
  });

  test('returns 200 and restores stock when owner cancels a pending order', async () => {
    const existing = {
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439011',
      items: [
        {
          productId: '507f1f77bcf86cd799439021',
          productName: 'Tea',
          sku: 'TEA-001',
          quantity: 2,
          unitPrice: 4.5
        }
      ],
      total: 9,
      status: 'pending',
      archived: false
    };
    Order.findById.mockResolvedValue(existing);

    const updated = { ...existing, status: 'cancelled' };
    Order.findOneAndUpdate.mockResolvedValue(updated);

    const session = makeSession();
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);

    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.cancelOrder(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
    expect(Order.findOneAndUpdate).toHaveBeenCalled();
    expect(stockService.restoreForCancellation).toHaveBeenCalledWith(
      expect.objectContaining({ session, items: updated.items })
    );
    expect(session.endSession).toHaveBeenCalled();
  });

  test('returns 409 when status transition cannot claim cancellation', async () => {
    const existing = {
      _id: '507f1f77bcf86cd799439031',
      customerId: '507f1f77bcf86cd799439011',
      items: [],
      total: 0,
      status: 'pending',
      archived: false
    };
    Order.findById.mockResolvedValue(existing);
    Order.findOneAndUpdate.mockResolvedValue(null);

    const session = makeSession();
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);

    const req = makeReq({ params: { id: '507f1f77bcf86cd799439031' } });
    const res = makeRes();

    await controller.cancelOrder(req, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });
});