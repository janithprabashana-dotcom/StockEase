function buildOrderItemSnapshot(product, quantity) {
  return {
    productId: product._id,
    productName: product.name,
    sku: product.skuNormalized,
    quantity: quantity,
    unitPrice: product.price
  };
}

function calculateOrderTotal(items) {
  return items.reduce((sum, item) => {
    return sum + item.quantity * item.unitPrice;
  }, 0);
}

function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

module.exports = {
  buildOrderItemSnapshot,
  calculateOrderTotal,
  roundCurrency
};