import api from './api';

const PRODUCT_BASE = '/products';

function toQuery(params) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) {
      query.set(key, value);
    }
  });

  const text = query.toString();
  return text ? `?${text}` : '';
}

const productService = {
  getProducts(params = {}) {
    return api.get(`${PRODUCT_BASE}${toQuery(params)}`);
  },

  getProduct(productId) {
    return api.get(`${PRODUCT_BASE}/${productId}`);
  },

  createProduct(data) {
    return api.post(PRODUCT_BASE, data);
  },

  updateProduct(productId, data) {
    return api.patch(`${PRODUCT_BASE}/${productId}`, data);
  },

  deactivateProduct(productId) {
    return api.delete(`${PRODUCT_BASE}/${productId}`);
  }
};

export default productService;
