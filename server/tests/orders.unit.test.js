const mongoose = require('mongoose');
const Order = require('../src/models/Order');
const statusRules = require('../src/services/order.status');
const pricing = require('../src/services/order.pricing');
const validator = require('../src/services/order.validator');
const ownership = require('../src/services/order.ownership');

describe('Order model', () => {
  test('loads and exposes the four contract statuses', () => {
    expect(Order.ORDER_STATUSES).toEqual(['pending', 'processing', 'completed', 'cancelled']);
  });

  test('defaults status to pending and archived to false', () => {
    const doc = new Order({
      customerId: new mongoose.Types.ObjectId(),
      items: [
        {
          productId: new mongoose.Types.ObjectId(),
          productName: 'Tea',
          sku: 'TEA-001',
          quantity: 2,
          unitPrice: 4.5
        }
      ],
      total: 9
    });
    expect(doc.status).toBe('pending');
    expect(doc.archived).toBe(false);
  });

  test('rejects an order with no items', () => {
    const doc = new Order({
      customerId: new mongoose.Types.ObjectId(),
      items: [],
      total: 0
    });
    const err = doc.validateSync();
    expect(err).toBeDefined();
  });

  test('rejects invalid status', () => {
    const doc = new Order({
      customerId: new mongoose.Types.ObjectId(),
      items: [
        {
          productId: new mongoose.Types.ObjectId(),
          productName: 'Tea',
          sku: 'TEA-001',
          quantity: 1,
          unitPrice: 4.5
        }
      ],
      total: 4.5,
      status: 'shipped'
    });
    const err = doc.validateSync();
    expect(err).toBeDefined();
  });
});

describe('Status transition rules', () => {
  test('pending can move to processing and cancelled', () => {
    expect(statusRules.canTransition('pending', 'processing')).toBe(true);
    expect(statusRules.canTransition('pending', 'cancelled')).toBe(true);
  });

  test('pending cannot jump to completed', () => {
    expect(statusRules.canTransition('pending', 'completed')).toBe(false);
  });

  test('processing can move to completed or cancelled', () => {
    expect(statusRules.canTransition('processing', 'completed')).toBe(true);
    expect(statusRules.canTransition('processing', 'cancelled')).toBe(true);
  });

  test('completed and cancelled are terminal', () => {
    expect(statusRules.isTerminalStatus('completed')).toBe(true);
    expect(statusRules.isTerminalStatus('cancelled')).toBe(true);
    expect(statusRules.canCancel('completed')).toBe(false);
    expect(statusRules.canCancel('cancelled')).toBe(false);
  });
});

describe('Pricing logic', () => {
  test('builds snapshot from product and quantity', () => {
    const product = {
      _id: '507f1f77bcf86cd799439011',
      name: 'Tea',
      skuNormalized: 'TEA-001',
      price: 4.5
    };
    const snapshot = pricing.buildOrderItemSnapshot(product, 3);
    expect(snapshot).toEqual({
      productId: '507f1f77bcf86cd799439011',
      productName: 'Tea',
      sku: 'TEA-001',
      quantity: 3,
      unitPrice: 4.5
    });
  });

  test('calculates total across multiple items', () => {
    const items = [
      { quantity: 2, unitPrice: 4.5 },
      { quantity: 1, unitPrice: 10.25 }
    ];
    expect(pricing.calculateOrderTotal(items)).toBe(19.25);
  });
});

describe('Place order validation', () => {
  const validId = '507f1f77bcf86cd799439011';

  test('accepts valid items', () => {
    const result = validator.validatePlaceOrderInput({
      items: [{ productId: validId, quantity: 2 }]
    });
    expect(result.valid).toBe(true);
  });

  test('rejects empty items', () => {
    const result = validator.validatePlaceOrderInput({ items: [] });
    expect(result.valid).toBe(false);
  });

  test('rejects zero, negative, and fractional quantity', () => {
    expect(
      validator.validatePlaceOrderInput({ items: [{ productId: validId, quantity: 0 }] }).valid
    ).toBe(false);
    expect(
      validator.validatePlaceOrderInput({ items: [{ productId: validId, quantity: -1 }] }).valid
    ).toBe(false);
    expect(
      validator.validatePlaceOrderInput({ items: [{ productId: validId, quantity: 1.5 }] }).valid
    ).toBe(false);
  });

  test('rejects invalid productId', () => {
    const result = validator.validatePlaceOrderInput({
      items: [{ productId: 'not-an-id', quantity: 1 }]
    });
    expect(result.valid).toBe(false);
  });

  test('rejects duplicate product lines', () => {
    const result = validator.validatePlaceOrderInput({
      items: [
        { productId: validId, quantity: 1 },
        { productId: validId, quantity: 2 }
      ]
    });
    expect(result.valid).toBe(false);
  });

  test('ignores spoofed customerId, unitPrice, and total', () => {
    const result = validator.validatePlaceOrderInput({
      customerId: '507f1f77bcf86cd799439012',
      total: 0,
      items: [{ productId: validId, quantity: 1, unitPrice: 0 }]
    });
    expect(result.valid).toBe(true);
  });
});

describe('Status update validation', () => {
  test('accepts non-empty status string', () => {
    expect(validator.validateStatusUpdateInput({ status: 'processing' }).valid).toBe(true);
  });

  test('rejects missing status', () => {
    expect(validator.validateStatusUpdateInput({}).valid).toBe(false);
  });
});

describe('Ownership and role rules', () => {
  const order = { customerId: 'aaa', status: 'pending' };
  const owner = { id: 'aaa', role: 'customer' };
  const other = { id: 'bbb', role: 'customer' };
  const staff = { id: 'ccc', role: 'staff' };
  const admin = { id: 'ddd', role: 'admin' };

  test('owner can view their own order', () => {
    expect(ownership.canViewOrder(order, owner)).toBe(true);
  });

  test('another customer cannot view the order', () => {
    expect(ownership.canViewOrder(order, other)).toBe(false);
  });

  test('staff and admin can view any order', () => {
    expect(ownership.canViewOrder(order, staff)).toBe(true);
    expect(ownership.canViewOrder(order, admin)).toBe(true);
  });

  test('only staff or admin can modify status', () => {
    expect(ownership.canModifyOrderStatus(staff)).toBe(true);
    expect(ownership.canModifyOrderStatus(admin)).toBe(true);
    expect(ownership.canModifyOrderStatus(owner)).toBe(false);
  });

  test('owner or staff can cancel an eligible order', () => {
    expect(ownership.canCancelOrder(order, owner)).toBe(true);
    expect(ownership.canCancelOrder(order, staff)).toBe(true);
    expect(ownership.canCancelOrder(order, other)).toBe(false);
  });
});