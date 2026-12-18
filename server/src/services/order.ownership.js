function isStaffOrAdmin(user) {
  return Boolean(user && (user.role === 'staff' || user.role === 'admin'));
}

function isCustomer(user) {
  return Boolean(user && user.role === 'customer');
}

function getUserId(user) {
  if (!user) return null;
  return user.id || user._id || user.userId || null;
}

function isOrderOwner(order, user) {
  if (!order || !user) return false;
  const orderCustomerId = String(order.customerId);
  const userId = String(getUserId(user));
  return orderCustomerId === userId;
}

function canViewOrder(order, user) {
  if (!order || !user) return false;
  if (isStaffOrAdmin(user)) return true;
  return isOrderOwner(order, user);
}

function canModifyOrderStatus(user) {
  return isStaffOrAdmin(user);
}

function canCancelOrder(order, user) {
  if (!order || !user) return false;
  if (isStaffOrAdmin(user)) return true;
  return isOrderOwner(order, user);
}

module.exports = {
  isStaffOrAdmin,
  isCustomer,
  getUserId,
  isOrderOwner,
  canViewOrder,
  canModifyOrderStatus,
  canCancelOrder
};