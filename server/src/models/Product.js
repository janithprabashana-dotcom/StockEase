const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    skuNormalized: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId
    },
    price: {
      type: Number,
      required: true,
      min: 0
    },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'quantity must be an integer'
      }
    },
    reorderLevel: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'reorderLevel must be an integer'
      }
    },
    active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
