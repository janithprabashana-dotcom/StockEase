const Category = require('../models/Category');
const Product = require('../models/Product');
const { cleanName, normalizeName } = require('./category.validator');

function categoryError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function toCategoryDto(category, productCount) {
  return {
    _id: category._id,
    name: category.name,
    description: category.description,
    active: category.active,
    productCount,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt
  };
}

// Inactive products count too, since they can be reactivated later
function countProducts(categoryId) {
  return Product.countDocuments({ categoryId });
}

async function withProductCount(category) {
  return toCategoryDto(category, await countProducts(category._id));
}

// One query for the whole page instead of one per category
async function withProductCounts(categories) {
  const counts = await Product.aggregate([
    { $match: { categoryId: { $in: categories.map((category) => category._id) } } },
    { $group: { _id: '$categoryId', count: { $sum: 1 } } }
  ]);
  const countById = new Map(counts.map((row) => [String(row._id), row.count]));

  return categories.map((category) =>
    toCategoryDto(category, countById.get(String(category._id)) || 0)
  );
}

// The unique index decides what is a duplicate, so two requests sent at the
// same time can't both succeed
function rethrowDuplicate(error) {
  if (error.code !== 11000) throw error;

  throw categoryError('DUPLICATE_CATEGORY', 'A category with this name already exists.');
}

async function listCategories({ includeInactive, skip, limit }) {
  const filter = includeInactive ? {} : { active: true };

  const [categories, total] = await Promise.all([
    Category.find(filter).sort({ nameNormalized: 1, _id: 1 }).skip(skip).limit(limit),
    Category.countDocuments(filter)
  ]);

  return { categories: await withProductCounts(categories), total };
}

async function getCategory(id) {
  const category = await Category.findById(id);
  if (!category) throw categoryError('NOT_FOUND', 'Category not found.');

  return withProductCount(category);
}

async function createCategory({ name, description }) {
  try {
    const category = await Category.create({
      name: cleanName(name),
      nameNormalized: normalizeName(name),
      description
    });

    return toCategoryDto(category, 0);
  } catch (error) {
    return rethrowDuplicate(error);
  }
}

// active can only be true here, the validator sends deactivation to DELETE.
// Reactivating fails as a duplicate if an active category took the name.
async function updateCategory(id, { name, description, active }) {
  const fields = {};

  if (name !== undefined) {
    fields.name = cleanName(name);
    fields.nameNormalized = normalizeName(name);
  }
  if (description !== undefined) {
    fields.description = description.trim();
  }
  if (active !== undefined) {
    fields.active = active;
  }

  let category;
  try {
    category = await Category.findByIdAndUpdate(
      id,
      { $set: fields },
      { returnDocument: 'after', runValidators: true }
    );
  } catch (error) {
    return rethrowDuplicate(error);
  }

  if (!category) throw categoryError('NOT_FOUND', 'Category not found.');

  return withProductCount(category);
}

// Categories are never removed, only switched off, and only when no product
// uses them. Repeating the request on an inactive category changes nothing.
async function deactivateCategory(id) {
  const current = await Category.findById(id);
  if (!current) throw categoryError('NOT_FOUND', 'Category not found.');

  const productCount = await countProducts(id);
  if (!current.active) return toCategoryDto(current, productCount);

  if (productCount > 0) {
    throw categoryError(
      'CATEGORY_IN_USE',
      `This category is used by ${productCount} product${productCount === 1 ? '' : 's'}. ` +
        'Move products to another category before deactivating it.'
    );
  }

  const category = await Category.findByIdAndUpdate(
    id,
    { $set: { active: false } },
    { returnDocument: 'after' }
  );

  return toCategoryDto(category, 0);
}

// Used by products before they save a categoryId
async function isActiveCategory(id) {
  return Boolean(await Category.exists({ _id: id, active: true }));
}

module.exports = {
  listCategories,
  getCategory,
  createCategory,
  updateCategory,
  deactivateCategory,
  isActiveCategory
};
