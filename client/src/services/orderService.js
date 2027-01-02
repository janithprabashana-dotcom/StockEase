import api from './api';

const ORDER_BASE = '/orders';

const orderService = {
  placeOrder(items) {
    return api.post(ORDER_BASE, { items });
  },

  getMyOrders() {
    return api.get(`${ORDER_BASE}/mine`);
  },

  getOrderById(orderId) {
    return api.get(`${ORDER_BASE}/${orderId}`);
  },

  getAllOrders() {
    return api.get(ORDER_BASE);
  },

  updateOrderStatus(orderId, status) {
    return api.patch(`${ORDER_BASE}/${orderId}/status`, { status });
  },

  cancelOrder(orderId) {
    return api.post(`${ORDER_BASE}/${orderId}/cancel`);
  }
};

export default orderService;