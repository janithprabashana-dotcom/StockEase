const mongoose = require('mongoose');

const SOURCE_TYPES = ['manual', 'order', 'cancellation'];

const stockAdjustmentSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    delta: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isInteger(v) && v !== 0,
        message: 'delta must be a non-zero integer'
      }
    },
    reason: {
      type: String,
      required: true,
      trim: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    sourceType: {
      type: String,
      enum: SOURCE_TYPES,
      required: true
    },
    // order id for order/cancellation rows, original movement id for manual reversals
    sourceId: {
      type: mongoose.Schema.Types.ObjectId
    }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

stockAdjustmentSchema.index({ productId: 1, createdAt: -1 });
stockAdjustmentSchema.index({ sourceType: 1, sourceId: 1 });
// a manual movement can only be reversed once
stockAdjustmentSchema.index(
  { sourceId: 1 },
  { unique: true, partialFilterExpression: { sourceType: 'manual', sourceId: { $exists: true } } }
);

module.exports = mongoose.model('StockAdjustment', stockAdjustmentSchema);
module.exports.SOURCE_TYPES = SOURCE_TYPES;
