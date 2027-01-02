const mongoose = require('mongoose');
const Order = require('../models/Order');
const {
  validatePlaceOrderInput,
  validateStatusUpdateInput,
  isValidObjectId
} = require('../services/order.validator');
const {
  buildOrderItemSnapshot,
  calculateOrderTotal
} = require('../services/order.pricing');
const {
  canTransition,
  canCancel,
  isTerminalStatus
} = require('../services/order.status');
const {
  canViewOrder,
  canModifyOrderStatus,
  canCancelOrder
} = require('../services/order.ownership');
const Product = require('../models/Product');
const stockService = require('../services/stock.service');

function emitToUser(io, userId, event, payload) {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

function emitToStaff(io, event, payload) {
  if (!io) return;
  io.to('role:staff').emit(event, payload);
  io.to('role:admin').emit(event, payload);
}

function orderPublic(order) {
  return {
    _id: order._id,
    customerId: order.customerId,
    items: order.items,
    total: order.total,
    status: order.status,
    archived: order.archived,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt
  };
}

exports.placeOrder = async (req, res) => {
  const validation = validatePlaceOrderInput(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: validation.errors[0],
        details: validation.errors
      }
    });
  }

  const session = await mongoose.startSession();
  try {
    const requestedItems = req.body.items;
    const productIds = requestedItems.map((item) => item.productId);
    const products = await Product.find({ _id: { $in: productIds }, active: true });

    if (products.length !== new Set(productIds.map(String)).size) {
      return res.status(400).json({
        error: {
          code: 'PRODUCT_UNAVAILABLE',
          message: 'One or more products are unavailable or inactive.'
        }
      });
    }

    const productMap = new Map(products.map((product) => [String(product._id), product]));
    const snapshots = requestedItems.map((item) => {
      const product = productMap.get(String(item.productId));
      return buildOrderItemSnapshot(product, item.quantity);
    });
    const total = calculateOrderTotal(snapshots);
    const orderId = new mongoose.Types.ObjectId();

    let createdOrder = null;
    let stockChanges = [];

    await session.withTransaction(async () => {
      stockChanges = await stockService.decrementForOrder({
        items: requestedItems,
        orderId,
        session,
        actorId: req.user.id
      });

      const docs = await Order.create(
        [
          {
            _id: orderId,
            customerId: req.user.id,
            items: snapshots,
            total,
            status: 'pending'
          }
        ],
        { session }
      );
      createdOrder = docs[0];
    });

    const io = req.app.get('io');
    emitToUser(io, req.user.id, 'order:created', orderPublic(createdOrder));
    emitToStaff(io, 'order:created', {
      _id: createdOrder._id,
      customerId: createdOrder.customerId,
      total: createdOrder.total,
      status: createdOrder.status
    });
    stockService.emitStockChanged(io, stockChanges);

    return res.status(201).json({ data: orderPublic(createdOrder) });
  } catch (error) {
    if (error.code === 'INSUFFICIENT_STOCK') {
      return res.status(409).json({
        error: {
          code: 'INSUFFICIENT_STOCK',
          message: 'Requested quantity exceeds available stock.'
        }
      });
    }
    if (error.code === 'PRODUCT_NOT_FOUND') {
      return res.status(404).json({
        error: {
          code: 'PRODUCT_NOT_FOUND',
          message: 'One or more products were not found.'
        }
      });
    }
    console.error('Place order error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to place order.'
      }
    });
  } finally {
    await session.endSession();
  }
};

exports.listMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ customerId: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({
      data: orders.map(orderPublic),
      meta: { total: orders.length }
    });
  } catch (error) {
    console.error('List my orders error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve orders.'
      }
    });
  }
};

exports.getOrderById = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid order id.'
      }
    });
  }

  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Order not found.'
        }
      });
    }

    if (!canViewOrder(order, req.user)) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You cannot view this order.'
        }
      });
    }

    return res.status(200).json({ data: orderPublic(order) });
  } catch (error) {
    console.error('Get order error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve order.'
      }
    });
  }
};

exports.listAllOrders = async (req, res) => {
  try {
    const orders = await Order.find({}).sort({ createdAt: -1 });
    return res.status(200).json({
      data: orders.map(orderPublic),
      meta: { total: orders.length }
    });
  } catch (error) {
    console.error('List all orders error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve orders.'
      }
    });
  }
};

exports.updateOrderStatus = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid order id.'
      }
    });
  }

  const validation = validateStatusUpdateInput(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: validation.errors[0],
        details: validation.errors
      }
    });
  }

  if (!canModifyOrderStatus(req.user)) {
    return res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to modify order status.'
      }
    });
  }

  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Order not found.'
        }
      });
    }

    const nextStatus = req.body.status;
    if (!canTransition(order.status, nextStatus)) {
      return res.status(409).json({
        error: {
          code: 'INVALID_STATUS_TRANSITION',
          message: `Cannot change status from ${order.status} to ${nextStatus}.`
        }
      });
    }

    if (nextStatus === 'cancelled') {
      const session = await mongoose.startSession();
      let updatedOrder = null;
      let stockChanges = [];
      try {
        await session.withTransaction(async () => {
          updatedOrder = await Order.findOneAndUpdate(
            { _id: order._id, status: { $in: ['pending', 'processing'] } },
            { $set: { status: 'cancelled' } },
            { new: true, session }
          );
          if (!updatedOrder) {
            const error = new Error('Order is not eligible for cancellation.');
            error.code = 'INVALID_STATUS_TRANSITION';
            throw error;
          }
          stockChanges = await stockService.restoreForCancellation({
            items: updatedOrder.items,
            orderId: updatedOrder._id,
            session,
            actorId: req.user.id
          });
        });

        const io = req.app.get('io');
        emitToUser(io, updatedOrder.customerId, 'order:statusChanged', orderPublic(updatedOrder));
        emitToStaff(io, 'order:statusChanged', {
          _id: updatedOrder._id,
          customerId: updatedOrder.customerId,
          status: updatedOrder.status
        });
        stockService.emitStockChanged(io, stockChanges);

        return res.status(200).json({ data: orderPublic(updatedOrder) });
      } catch (error) {
        if (error.code === 'INVALID_STATUS_TRANSITION') {
          return res.status(409).json({
            error: {
              code: 'INVALID_STATUS_TRANSITION',
              message: error.message
            }
          });
        }
        throw error;
      } finally {
        await session.endSession();
      }
    }

    order.status = nextStatus;
    await order.save();

    const io = req.app.get('io');
    emitToUser(io, order.customerId, 'order:statusChanged', orderPublic(order));
    emitToStaff(io, 'order:statusChanged', {
      _id: order._id,
      customerId: order.customerId,
      status: order.status
    });

    return res.status(200).json({ data: orderPublic(order) });
  } catch (error) {
    console.error('Update order status error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to update order status.'
      }
    });
  }
};

exports.cancelOrder = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid order id.'
      }
    });
  }

  try {
    const existing = await Order.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Order not found.'
        }
      });
    }

    if (!canCancelOrder(existing, req.user)) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You cannot cancel this order.'
        }
      });
    }

    if (isTerminalStatus(existing.status)) {
      return res.status(409).json({
        error: {
          code: 'ORDER_TERMINAL',
          message: `Order is already ${existing.status}.`
        }
      });
    }

    if (!canCancel(existing.status)) {
      return res.status(409).json({
        error: {
          code: 'INVALID_STATUS_TRANSITION',
          message: `Order in status ${existing.status} cannot be cancelled.`
        }
      });
    }

    const session = await mongoose.startSession();
    let updatedOrder = null;
    let stockChanges = [];
    try {
      await session.withTransaction(async () => {
        updatedOrder = await Order.findOneAndUpdate(
          { _id: existing._id, status: { $in: ['pending', 'processing'] } },
          { $set: { status: 'cancelled' } },
          { new: true, session }
        );
        if (!updatedOrder) {
          const error = new Error('Order is not eligible for cancellation.');
          error.code = 'INVALID_STATUS_TRANSITION';
          throw error;
        }
        stockChanges = await stockService.restoreForCancellation({
          items: updatedOrder.items,
          orderId: updatedOrder._id,
          session,
          actorId: req.user.id
        });
      });

      const io = req.app.get('io');
      emitToUser(io, updatedOrder.customerId, 'order:statusChanged', orderPublic(updatedOrder));
      emitToStaff(io, 'order:statusChanged', {
        _id: updatedOrder._id,
        customerId: updatedOrder.customerId,
        status: updatedOrder.status
      });
      stockService.emitStockChanged(io, stockChanges);

      return res.status(200).json({ data: orderPublic(updatedOrder) });
    } catch (error) {
      if (error.code === 'INVALID_STATUS_TRANSITION') {
        return res.status(409).json({
          error: {
            code: 'INVALID_STATUS_TRANSITION',
            message: error.message
          }
        });
      }
      throw error;
    } finally {
      await session.endSession();
    }
  } catch (error) {
    console.error('Cancel order error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to cancel order.'
      }
    });
  }
};