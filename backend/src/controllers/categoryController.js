// =========================================================
// categoryController.js
// Controller Quản lý Danh mục Sản phẩm (Manage Product Categories)
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

const {
  findCategoryById,
  findCategoryByCode,
  findCategoryByName,
  countProductsByCategoryId,
  getCategoriesWithPagination,
  getCategoryDetailWithProducts,
  createCategory: createCategoryModel,
  updateCategory: updateCategoryModel,
  deleteCategory: deleteCategoryModel,
  generateNextCategoryCode,
  getCategorySummary: getCategorySummaryModel,
} = require('../models/ProductCategoryModel');

const {
  validateCreateCategoryInput,
  validateUpdateCategoryInput,
  validateCategoryQueryParams,
  toCategoryDTO,
  toCategoryDetailDTO,
} = require('../utils/categoryValidator');

const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

function getErrorForNext(error, detail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    const customErr = new ApiError(error.statusCode, error.detail || error.message);
    if (error.conflict) customErr.conflict = error.conflict;
    if (error.productCount !== undefined) customErr.productCount = error.productCount;
    return customErr;
  }

  const apiError = new ApiError(500, detail);
  apiError.cause = error;
  return apiError;
}

/**
 * GET /api/categories
 * Lấy danh sách danh mục (tìm kiếm theo mã/tên/mô tả, phân trang, đếm số sản phẩm)
 */
async function getCategories(req, res, next) {
  try {
    const params = validateCategoryQueryParams(req.query);
    const result = await getCategoriesWithPagination(params);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách danh mục sản phẩm thành công',
        data: (result.categories || []).map(toCategoryDTO),
        meta: {
          page: result.currentPage,
          limit: result.itemsPerPage,
          total: result.totalItems,
          totalPages: result.totalPages,
        },
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách danh mục sản phẩm'));
  }
}

/**
 * GET /api/categories/summary
 * Lấy số liệu thống kê danh mục cho KPI Cards
 */
async function getCategorySummary(req, res, next) {
  try {
    const summary = await getCategorySummaryModel();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy thống kê danh mục thành công',
        data: summary,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy thống kê danh mục'));
  }
}

/**
 * GET /api/categories/next-code
 * Lấy mã danh mục tự động gợi ý tiếp theo (CAT-001, CAT-002...)
 */
async function getNextCategoryCode(req, res, next) {
  try {
    const nextCode = await generateNextCategoryCode();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy mã danh mục tiếp theo thành công',
        data: { next_code: nextCode },
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo mã danh mục tiếp theo'));
  }
}

/**
 * GET /api/categories/:id
 * Lấy chi tiết danh mục kèm danh sách sản phẩm liên kết
 */
async function getCategoryById(req, res, next) {
  try {
    const { id } = req.params;
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new ApiError(400, 'ID danh mục không hợp lệ.');
    }

    const categoryDetail = await getCategoryDetailWithProducts(categoryId);
    if (!categoryDetail) {
      throw new ApiError(404, `Không tìm thấy danh mục với ID ${categoryId}.`);
    }

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy thông tin chi tiết danh mục thành công',
        data: toCategoryDetailDTO(categoryDetail),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy chi tiết danh mục'));
  }
}

/**
 * POST /api/categories
 * Tạo mới danh mục sản phẩm
 */
async function createCategory(req, res, next) {
  try {
    const validatedData = validateCreateCategoryInput(req.body);

    // Kiểm tra trùng mã danh mục
    const existingCode = await findCategoryByCode(validatedData.category_code);
    if (existingCode) {
      throw new ApiError(409, `Mã danh mục "${validatedData.category_code}" đã tồn tại trên hệ thống.`);
    }

    // Kiểm tra trùng tên danh mục
    const existingName = await findCategoryByName(validatedData.category_name);
    if (existingName) {
      throw new ApiError(409, `Tên danh mục "${validatedData.category_name}" đã tồn tại trên hệ thống.`);
    }

    const newCategory = await createCategoryModel({
      ...validatedData,
      createby: req.user?.full_name || 'OWNER',
    });

    return res.status(201).json(
      buildSuccessResponse({
        status: 201,
        message: 'Tạo mới danh mục sản phẩm thành công',
        data: toCategoryDTO(newCategory),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo mới danh mục sản phẩm'));
  }
}

/**
 * PUT /api/categories/:id
 * Cập nhật tên và mô tả danh mục
 */
async function updateCategory(req, res, next) {
  try {
    const { id } = req.params;
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new ApiError(400, 'ID danh mục không hợp lệ.');
    }

    const existingCategory = await findCategoryById(categoryId);
    if (!existingCategory) {
      throw new ApiError(404, `Không tìm thấy danh mục với ID ${categoryId}.`);
    }

    const validatedData = validateUpdateCategoryInput(req.body);

    if (validatedData.category_name) {
      const duplicateName = await findCategoryByName(validatedData.category_name, categoryId);
      if (duplicateName) {
        throw new ApiError(409, `Tên danh mục "${validatedData.category_name}" đã được sử dụng bởi danh mục khác.`);
      }
    }

    const updated = await updateCategoryModel(categoryId, {
      ...validatedData,
      modifieby: req.user?.full_name || 'OWNER',
    });

    const currentCount = await countProductsByCategoryId(categoryId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Cập nhật danh mục sản phẩm thành công',
        data: toCategoryDTO({
          ...updated.toJSON ? updated.toJSON() : updated,
          product_count: currentCount,
        }),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi cập nhật danh mục sản phẩm'));
  }
}

/**
 * DELETE /api/categories/:id
 * Xóa danh mục (chặn và báo 409 nếu có sản phẩm đang thuộc danh mục)
 */
async function deleteCategory(req, res, next) {
  try {
    const { id } = req.params;
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new ApiError(400, 'ID danh mục không hợp lệ.');
    }

    const category = await findCategoryById(categoryId);
    if (!category) {
      throw new ApiError(404, `Không tìm thấy danh mục với ID ${categoryId}.`);
    }

    // Kiểm tra ràng buộc toàn vẹn dữ liệu: Có sản phẩm nào đang thuộc danh mục này không
    const productCount = await countProductsByCategoryId(categoryId);
    if (productCount > 0) {
      const err = new ApiError(
        409,
        `Không thể xóa danh mục "${category.category_name}" vì đang có ${productCount} sản phẩm liên kết. Vui lòng chuyển hoặc xóa các sản phẩm này trước khi xóa danh mục.`
      );
      err.conflict = true;
      err.productCount = productCount;
      throw err;
    }

    await deleteCategoryModel(categoryId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: `Xóa danh mục "${category.category_name}" thành công`,
        data: {
          category_id: categoryId,
          category_code: category.category_code,
          category_name: category.category_name,
        },
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi xóa danh mục sản phẩm'));
  }
}

module.exports = {
  getCategories,
  getCategorySummary,
  getNextCategoryCode,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
