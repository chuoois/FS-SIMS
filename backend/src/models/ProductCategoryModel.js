// =========================================================
// ProductCategoryModel.js
// Entity Model & Repository Functions for Product Category (Danh mục sản phẩm)
// =========================================================

const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/sequelize');

const ProductCategory = sequelize.define(
  'ProductCategory',
  {
    category_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
    },
    category_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    category_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    createby: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    modifieby: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
  },
  {
    tableName: 'product_category',
    timestamps: true,
    createdAt: 'createdate',
    updatedAt: 'modifiedate',
    indexes: [
      { name: 'uk_product_category_code', unique: true, fields: ['category_code'] },
    ],
  }
);

// Tránh lỗi phụ thuộc vòng tròn khi import ProductModel
let _Product = null;
function getProductModel() {
  if (!_Product) {
    try {
      const pm = require('./ProductModel');
      _Product = pm.Product;
    } catch {
      _Product = null;
    }
  }
  return _Product;
}

/**
 * Tìm danh mục theo ID
 */
async function findCategoryById(categoryId) {
  if (!categoryId) return null;
  return ProductCategory.findByPk(categoryId, { raw: true });
}

/**
 * Tìm danh mục theo mã danh mục (category_code)
 */
async function findCategoryByCode(categoryCode) {
  if (!categoryCode) return null;
  return ProductCategory.findOne({
    where: { category_code: categoryCode.trim().toUpperCase() },
    raw: true,
  });
}

/**
 * Tìm danh mục theo tên (category_name), có thể loại trừ ID hiện tại (khi cập nhật)
 */
async function findCategoryByName(categoryName, excludeCategoryId = null) {
  if (!categoryName || !categoryName.trim()) return null;
  const whereClause = {
    category_name: categoryName.trim(),
  };
  if (excludeCategoryId) {
    whereClause.category_id = { [Op.ne]: Number(excludeCategoryId) };
  }
  return ProductCategory.findOne({
    where: whereClause,
    raw: true,
  });
}

/**
 * Đếm số lượng sản phẩm đang thuộc danh mục này
 */
async function countProductsByCategoryId(categoryId) {
  if (!categoryId) return 0;
  const Product = getProductModel();
  if (!Product) return 0;
  try {
    return await Product.count({
      where: { category_id: Number(categoryId) },
    });
  } catch {
    return 0;
  }
}

/**
 * Lấy danh sách danh mục có phân trang, tìm kiếm, lọc và đếm số sản phẩm liên kết
 */
async function getCategoriesWithPagination({ search, hasProducts, page = 1, limit = 10 } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;

  const whereClause = {};

  if (search && search.trim()) {
    const trimmed = search.trim();
    whereClause[Op.or] = [
      { category_code: { [Op.like]: `%${trimmed}%` } },
      { category_name: { [Op.like]: `%${trimmed}%` } },
      { description: { [Op.like]: `%${trimmed}%` } },
    ];
  }

  const { count, rows } = await ProductCategory.findAndCountAll({
    where: whereClause,
    limit: limitNum,
    offset,
    order: [['category_id', 'DESC']],
    raw: true,
  });

  // Gắn số lượng sản phẩm thực tế cho từng danh mục
  const Product = getProductModel();
  const enrichedRows = await Promise.all(
    rows.map(async (cat) => {
      let productCount = 0;
      if (Product) {
        try {
          productCount = await Product.count({ where: { category_id: cat.category_id } });
        } catch {
          productCount = 0;
        }
      }
      return {
        ...cat,
        product_count: productCount,
      };
    })
  );

  let finalRows = enrichedRows;
  let finalCount = count;

  // Lọc theo có sản phẩm hay chưa (nếu param hasProducts được cung cấp)
  if (hasProducts === 'true' || hasProducts === true) {
    finalRows = enrichedRows.filter((c) => c.product_count > 0);
  } else if (hasProducts === 'false' || hasProducts === false) {
    finalRows = enrichedRows.filter((c) => c.product_count === 0);
  }

  const totalPages = Math.ceil(finalCount / limitNum) || 1;

  return {
    categories: finalRows,
    totalItems: finalCount,
    totalPages,
    currentPage: pageNum,
    itemsPerPage: limitNum,
  };
}

/**
 * Lấy chi tiết danh mục kèm danh sách sản phẩm thuộc danh mục
 */
async function getCategoryDetailWithProducts(categoryId) {
  const category = await findCategoryById(categoryId);
  if (!category) return null;

  const Product = getProductModel();
  let products = [];
  if (Product) {
    try {
      products = await Product.findAll({
        where: { category_id: Number(categoryId) },
        attributes: [
          'product_id',
          'product_code',
          'product_name',
          'regular_price',
          'stock_quantity',
          'status',
          'image_url',
          'createdate',
        ],
        order: [['product_id', 'DESC']],
        raw: true,
      });
    } catch {
      products = [];
    }
  }

  return {
    ...category,
    product_count: products.length,
    products,
  };
}

/**
 * Thêm mới danh mục
 */
async function createCategory(data) {
  return ProductCategory.create({
    category_code: data.category_code.trim().toUpperCase(),
    category_name: data.category_name.trim(),
    description: data.description ? data.description.trim() : null,
    createby: data.createby || 'OWNER',
  });
}

/**
 * Cập nhật danh mục (cho phép sửa tên và mô tả, không đổi mã để đảm bảo toàn vẹn tham chiếu)
 */
async function updateCategory(categoryId, updateData) {
  const category = await ProductCategory.findByPk(categoryId);
  if (!category) return null;

  const fieldsToUpdate = {};
  if (updateData.category_name !== undefined) {
    fieldsToUpdate.category_name = updateData.category_name.trim();
  }
  if (updateData.description !== undefined) {
    fieldsToUpdate.description = updateData.description ? updateData.description.trim() : null;
  }
  if (updateData.modifieby !== undefined) {
    fieldsToUpdate.modifieby = updateData.modifieby;
  }

  return category.update(fieldsToUpdate);
}

/**
 * Xóa danh mục khỏi cơ sở dữ liệu
 */
async function deleteCategory(categoryId) {
  const category = await ProductCategory.findByPk(categoryId);
  if (!category) return false;
  await category.destroy();
  return true;
}

/**
 * Tự động sinh mã danh mục tiếp theo (CAT-001, CAT-002...)
 */
async function generateNextCategoryCode() {
  const allCategories = await ProductCategory.findAll({
    attributes: ['category_code'],
    raw: true,
  });

  let maxNum = 0;
  for (const cat of allCategories) {
    if (!cat.category_code) continue;
    const match = cat.category_code.match(/CAT[-_]?(\d+)/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }

  const nextNum = maxNum > 0 ? maxNum + 1 : allCategories.length + 1;
  return `CAT-${String(nextNum).padStart(3, '0')}`;
}

/**
 * Thống kê tổng quan danh mục cho KPI Cards
 */
async function getCategorySummary() {
  const allCategories = await ProductCategory.findAll({
    attributes: ['category_id'],
    raw: true,
  });

  const totalCategories = allCategories.length;
  const Product = getProductModel();

  let categoriesWithProducts = 0;
  let emptyCategories = 0;
  let totalProductsLinked = 0;

  if (Product && totalCategories > 0) {
    try {
      for (const cat of allCategories) {
        const pCount = await Product.count({ where: { category_id: cat.category_id } });
        if (pCount > 0) {
          categoriesWithProducts += 1;
          totalProductsLinked += pCount;
        } else {
          emptyCategories += 1;
        }
      }
    } catch {
      emptyCategories = totalCategories;
    }
  } else {
    emptyCategories = totalCategories;
  }

  return {
    totalCategories,
    categoriesWithProducts,
    emptyCategories,
    totalProductsLinked,
  };
}

/**
 * Lấy toàn bộ danh mục dạng danh sách đơn giản (dùng cho dropdown/combobox)
 */
async function getAllCategories() {
  return ProductCategory.findAll({
    attributes: ['category_id', 'category_code', 'category_name', 'description'],
    order: [['category_name', 'ASC']],
    raw: true,
  });
}

module.exports = {
  ProductCategory,
  findCategoryById,
  findCategoryByCode,
  findCategoryByName,
  countProductsByCategoryId,
  getCategoriesWithPagination,
  getCategoryDetailWithProducts,
  createCategory,
  updateCategory,
  deleteCategory,
  generateNextCategoryCode,
  getCategorySummary,
  getAllCategories,
};
