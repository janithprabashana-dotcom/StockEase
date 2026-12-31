import api from './api';

const CATEGORY_BASE = '/categories';

const categoryService = {
  getCategories(params = {}) {
    return api.get(`${CATEGORY_BASE}?${new URLSearchParams(params)}`);
  },

  // Every active category, for the category dropdown on product forms
  async getActiveCategories() {
    const categories = [];
    let page = 1;
    let response;

    do {
      response = await this.getCategories({ page, limit: 100 });
      categories.push(...response.data);
      page += 1;
    } while (response.data.length > 0 && categories.length < response.meta.total);

    return categories;
  },

  getCategory(categoryId) {
    return api.get(`${CATEGORY_BASE}/${categoryId}`);
  },

  createCategory(data) {
    return api.post(CATEGORY_BASE, data);
  },

  updateCategory(categoryId, data) {
    return api.patch(`${CATEGORY_BASE}/${categoryId}`, data);
  },

  reactivateCategory(categoryId) {
    return api.patch(`${CATEGORY_BASE}/${categoryId}`, { active: true });
  },

  deactivateCategory(categoryId) {
    return api.delete(`${CATEGORY_BASE}/${categoryId}`);
  }
};

export default categoryService;
