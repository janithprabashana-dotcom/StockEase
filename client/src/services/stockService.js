import api from './api';

const STOCK_BASE = '/stock';

function toQuery(params) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null && value !== false) {
      query.set(key, value);
    }
  });

  const text = query.toString();
  return text ? `?${text}` : '';
}

const stockService = {
  getStock(params = {}) {
    return api.get(`${STOCK_BASE}${toQuery(params)}`);
  },

  getSummary() {
    return api.get(`${STOCK_BASE}/summary`);
  },

  getTrend(params = {}) {
    return api.get(`${STOCK_BASE}/trend${toQuery(params)}`);
  },

  getMovements(params = {}) {
    return api.get(`${STOCK_BASE}/movements${toQuery(params)}`);
  },

  adjustStock(productId, delta, reason) {
    return api.post(`${STOCK_BASE}/adjustments`, { productId, delta, reason });
  },

  reverseMovement(movementId) {
    return api.post(`${STOCK_BASE}/movements/${movementId}/reverse`);
  }
};

export default stockService;
