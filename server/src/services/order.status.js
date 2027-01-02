const { ORDER_STATUSES } = require('../models/Order');

const ALLOWED_TRANSITIONS = {
  pending: ['processing', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: []
};

function isValidOrderStatus(status) {
  return ORDER_STATUSES.includes(status);
}

function canTransition(currentStatus, nextStatus) {
  if (!isValidOrderStatus(currentStatus) || !isValidOrderStatus(nextStatus)) {
    return false;
  }
  return ALLOWED_TRANSITIONS[currentStatus].includes(nextStatus);
}

function canCancel(currentStatus) {
  return canTransition(currentStatus, 'cancelled');
}

function isTerminalStatus(status) {
  return status === 'completed' || status === 'cancelled';
}

module.exports = {
  ALLOWED_TRANSITIONS,
  isValidOrderStatus,
  canTransition,
  canCancel,
  isTerminalStatus
};