
const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem('stockease_token');

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers
    });

    // Handle successful responses with no content.
    if (response.status === 204) {
      return {};
    }

    const result = await response.json().catch(() => ({}));

    // Handle API errors.
    if (!response.ok) {
      throw new Error(
        result.error?.message ||
        'Something went wrong. Please try again.'
      );
    }

    return result;
  } catch (error) {
    // Handle server connection errors while preserving the original cause.
    if (error instanceof TypeError) {
      throw new Error(
        'Unable to connect to the server. Please try again.',
        { cause: error }
      );
    }

    throw error;
  }
}

const api = {
  get: (endpoint) =>
    apiRequest(endpoint),

  post: (endpoint, data) =>
    apiRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  patch: (endpoint, data) =>
    apiRequest(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),

  delete: (endpoint) =>
    apiRequest(endpoint, {
      method: 'DELETE'
    })
};

export default api;
