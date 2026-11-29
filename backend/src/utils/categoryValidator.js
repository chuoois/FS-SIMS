// =========================================================
// categoryValidator.js
// Utility functions for validating Category input and query parameters
// =========================================================

const { ApiError } = require('./ApiError');

/**
 * Validate input cho API tạo mới danh mục (POST /api/categories)
 */
function validateCreateCategoryInput(body = {}) {
  const { category_code, category_name, description } = body;

  if (!category_code || typeof category_code !== 'string' || !category_code.trim()) {
    throw new ApiError(400, 'Mã danh mục là bắt buộc và không được để trống.');
  }

  const trimmedCode = category_code.trim().toUpperCase();
  if (trimmedCode.length < 2 || trimmedCode.length > 50) {
    throw new ApiError(400, 'Mã danh mục phải từ 2 đến 50 ký tự.');
  }

  // Cho phép chữ hoa, số, dấu gạch dưới và gạch nối
  if (!/^[A-Z0-9_-]+$/.test(trimmedCode)) {
    throw new ApiError(400, 'Mã danh mục chỉ được chứa chữ cái không dấu, số, dấu gạch ngang (-) hoặc gạch dưới (_).');
  }

  if (!category_name || typeof category_name !== 'string' || !category_name.trim()) {
    throw new ApiError(400, 'Tên danh mục là bắt buộc và không được để trống.');
  }

  const trimmedName = category_name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    throw new ApiError(400, 'Tên danh mục phải từ 2 đến 100 ký tự.');
  }

  let trimmedDesc = null;
  if (description !== undefined && description !== null) {
    if (typeof description !== 'string') {
      throw new ApiError(400, 'Mô tả danh mục phải là chuỗi ký tự.');
    }
    trimmedDesc = description.trim();
    if (trimmedDesc.length > 255) {
      throw new ApiError(400, 'Mô tả danh mục không được vượt quá 255 ký tự.');
    }
  }

  return {
    category_code: trimmedCode,
    category_name: trimmedName,
    description: trimmedDesc || null,
  };
}

/**
 * Validate input cho API cập nhật danh mục (PUT /api/categories/:id)
 */
function validateUpdateCategoryInput(body = {}) {
  const { category_name, description } = body;

  if (category_name !== undefined) {
    if (typeof category_name !== 'string' || !category_name.trim()) {
      throw new ApiError(400, 'Tên danh mục không được để trống.');
    }
    const trimmedName = category_name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      throw new ApiError(400, 'Tên danh mục phải từ 2 đến 100 ký tự.');
    }
  }

  let trimmedDesc = undefined;
  if (description !== undefined && description !== null) {
    if (typeof description !== 'string') {
      throw new ApiError(400, 'Mô tả danh mục phải là chuỗi ký tự.');
    }
    trimmedDesc = description.trim();
    if (trimmedDesc.length > 255) {
      throw new ApiError(400, 'Mô tả danh mục không được vượt quá 255 ký tự.');
    }
  } else if (description === null) {
    trimmedDesc = null;
  }

  return {
    category_name: category_name !== undefined ? category_name.trim() : undefined,
    description: trimmedDesc,
  };
}

/**
 * Validate tham số truy vấn tìm kiếm, lọc và phân trang danh mục
 */
function validateCategoryQueryParams(query = {}) {
  const { search, hasProducts, page = 1, limit = 10 } = query;

  const pageNum = parseInt(page, 10);
  if (isNaN(pageNum) || pageNum < 1) {
    throw new ApiError(400, 'Tham số page phải là số nguyên dương lớn hơn hoặc bằng 1.');
  }

  const limitNum = parseInt(limit, 10);
  if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
    throw new ApiError(400, 'Tham số limit phải là số nguyên từ 1 đến 100.');
  }

  return {
    search: typeof search === 'string' ? search.trim() : '',
    hasProducts: hasProducts !== undefined ? hasProducts : undefined,
    page: pageNum,
    limit: limitNum,
  };
}

/**
 * Chuẩn hóa đối tượng danh mục thành DTO trả về cho client
 */
function toCategoryDTO(category) {
  if (!category) return null;
  return {
    category_id: category.category_id,
    category_code: category.category_code,
    category_name: category.category_name,
    description: category.description || null,
    product_count: category.product_count !== undefined ? Number(category.product_count) : 0,
    createdate: category.createdate,
    modifiedate: category.modifiedate,
    createby: category.createby || null,
    modifieby: category.modifieby || null,
  };
}

/**
 * Chuẩn hóa chi tiết danh mục kèm sản phẩm
 */
function toCategoryDetailDTO(categoryDetail) {
  if (!categoryDetail) return null;
  return {
    ...toCategoryDTO(categoryDetail),
    products: (categoryDetail.products || []).map((p) => ({
      product_id: p.product_id,
      product_code: p.product_code,
      product_name: p.product_name,
      regular_price: p.regular_price,
      stock_quantity: p.stock_quantity,
      status: p.status,
      image_url: p.image_url,
      createdate: p.createdate,
    })),
  };
}

module.exports = {
  validateCreateCategoryInput,
  validateUpdateCategoryInput,
  validateCategoryQueryParams,
  toCategoryDTO,
  toCategoryDetailDTO,
};
