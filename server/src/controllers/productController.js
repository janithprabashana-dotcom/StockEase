const Product = require('../models/Product');
const {
  isValidObjectId,
  normalizeSku,
  validateProductInput
} = require('../services/product.validator');
const { isActiveCategory } = require('../services/category.service');
const parsePagination = require('../utils/pagination');

function isStaff(user) {
  return Boolean(user && (user.role === 'staff' || user.role === 'admin'));
}

// Customers only get to know if something is in stock, not how many
function productPublic(product, user) {
  const data = {
    _id: product._id,
    name: product.name,
    sku: product.skuNormalized,
    categoryId: product.categoryId,
    supplierId: product.supplierId || null,
    price: product.price,
    inStock: product.quantity > 0,
    active: product.active,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt
  };

  if (isStaff(user)) {
    data.quantity = product.quantity;
    data.reorderLevel = product.reorderLevel;
  }

  return data;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validationError(res, errors) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: errors[0],
      details: errors
    }
  });
}

function notFound(res) {
  return res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Product not found.'
    }
  });
}

function duplicateSku(res) {
  return res.status(409).json({
    error: {
      code: 'DUPLICATE_SKU',
      message: 'A product with this SKU already exists.'
    }
  });
}

function invalidCategory(res) {
  return res.status(422).json({
    error: {
      code: 'INVALID_CATEGORY',
      message: 'The selected category does not exist or is inactive.'
    }
  });
}

function emitProductChanged(req, product) {
  const io = req.app.get('io');
  if (io) io.emit('product:changed', productPublic(product));
}

exports.listProducts = async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (!isStaff(req.user)) {
    filter.active = true;
  } else if (req.query.active === 'true' || req.query.active === 'false') {
    filter.active = req.query.active === 'true';
  }

  if (req.query.categoryId) {
    if (!isValidObjectId(req.query.categoryId)) {
      return validationError(res, ['categoryId must be a valid ObjectId']);
    }
    filter.categoryId = req.query.categoryId;
  }

  if (req.query.search && req.query.search.trim()) {
    const pattern = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ name: pattern }, { skuNormalized: pattern }];
  }

  try {
    const [products, total] = await Promise.all([
      Product.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
      Product.countDocuments(filter)
    ]);

    return res.status(200).json({
      data: products.map((product) => productPublic(product, req.user)),
      meta: { page, limit, total }
    });
  } catch (error) {
    console.error('List products error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve products.'
      }
    });
  }
};

exports.getProductById = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return validationError(res, ['Invalid product id.']);
  }

  try {
    const product = await Product.findById(req.params.id);

    if (!product || (!product.active && !isStaff(req.user))) {
      return notFound(res);
    }

    return res.status(200).json({ data: productPublic(product, req.user) });
  } catch (error) {
    console.error('Get product error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve product.'
      }
    });
  }
};

exports.createProduct = async (req, res) => {
  const validation = validateProductInput(req.body);
  if (!validation.valid) {
    return validationError(res, validation.errors);
  }

  const { name, sku, categoryId, supplierId, price, reorderLevel, active } = req.body;

  try {
    if (!(await isActiveCategory(categoryId))) {
      return invalidCategory(res);
    }

    const product = await Product.create({
      name: name.trim(),
      skuNormalized: normalizeSku(sku),
      categoryId,
      supplierId: supplierId || undefined,
      price,
      reorderLevel,
      active
    });

    emitProductChanged(req, product);

    return res.status(201).json({ data: productPublic(product, req.user) });
  } catch (error) {
    if (error.code === 11000) {
      return duplicateSku(res);
    }
    console.error('Create product error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to create product.'
      }
    });
  }
};

exports.updateProduct = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return validationError(res, ['Invalid product id.']);
  }

  const validation = validateProductInput(req.body, { partial: true });
  if (!validation.valid) {
    return validationError(res, validation.errors);
  }

  if (Object.keys(req.body).length === 0) {
    return validationError(res, ['No fields to update.']);
  }

  const { sku, supplierId, ...fields } = req.body;
  const update = { $set: fields };

  if (fields.name !== undefined) fields.name = fields.name.trim();
  if (sku !== undefined) fields.skuNormalized = normalizeSku(sku);
  if (supplierId === null) {
    update.$unset = { supplierId: 1 };
  } else if (supplierId !== undefined) {
    fields.supplierId = supplierId;
  }

  try {
    if (fields.categoryId !== undefined && !(await isActiveCategory(fields.categoryId))) {
      return invalidCategory(res);
    }

    const product = await Product.findByIdAndUpdate(req.params.id, update, {
      returnDocument: 'after',
      runValidators: true
    });

    if (!product) {
      return notFound(res);
    }

    emitProductChanged(req, product);

    return res.status(200).json({ data: productPublic(product, req.user) });
  } catch (error) {
    if (error.code === 11000) {
      return duplicateSku(res);
    }
    console.error('Update product error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to update product.'
      }
    });
  }
};

// Products are never removed since orders and stock movements point to them
exports.deactivateProduct = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return validationError(res, ['Invalid product id.']);
  }

  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: { active: false } },
      { returnDocument: 'after' }
    );

    if (!product) {
      return notFound(res);
    }

    emitProductChanged(req, product);

    return res.status(200).json({ data: productPublic(product, req.user) });
  } catch (error) {
    console.error('Deactivate product error:', error.message);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to deactivate product.'
      }
    });
  }
};
