const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    // Lowercase copy of the name, so 'Drinks' and ' drinks ' count as the same
    nameNormalized: {
      type: String,
      required: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

// Only active categories need different names. Deactivating one frees its name.
categorySchema.index(
  { nameNormalized: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);

module.exports = mongoose.model('Category', categorySchema);
