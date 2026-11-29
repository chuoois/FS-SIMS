// =========================================================
// rawMaterialController.js
// Controller Quản lý Nguyên Vật Liệu (Manage Raw Materials)
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw/dùng ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

const {
  findRawMaterialById,
  findRawMaterialByCode,
  getRawMaterialsWithPagination,
  countRawMaterialUsage,
  createRawMaterial: createRawMaterialModel,
  updateRawMaterial: updateRawMaterialModel,
  deleteRawMaterial: deleteRawMaterialModel,
  generateNextRawMaterialCode,
  getRawMaterialStockSummary: getRawMaterialStockSummaryModel,
} = require('../models/RawMaterialModel');

const {
  validateCreateRawMaterialInput,
  validateUpdateRawMaterialInput,
  validateRawMaterialQueryParams,
  toRawMaterialDTO,
} = require('../utils/rawMaterialValidator');

const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

function getErrorForNext(error, defaultDetail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    return new ApiError(error.statusCode, error.detail || error.message);
  }

  const apiError = new ApiError(500, defaultDetail || 'Lỗi máy chủ nội bộ');
  apiError.cause = error;
  return apiError;
}

function sendError(next, res, apiError) {
  if (typeof next === 'function') {
    return next(apiError);
  }
  return res.status(apiError.statusCode || 500).json({
    message: apiError.detail || apiError.message,
    detail: apiError.detail || apiError.message,
    error: apiError.detail || apiError.message,
    status: apiError.statusCode || 500,
  });
}

/**
 * GET /api/raw-materials
 * Lấy danh sách nguyên vật liệu (tìm kiếm, lọc theo chất liệu, trạng thái, cảnh báo tồn kho, phân trang)
 */
async function getRawMaterials(req, res, next) {
  try {
    const params = validateRawMaterialQueryParams(req.query);
    const result = await getRawMaterialsWithPagination(params);

    const materials = (result.materials || []).map(toRawMaterialDTO);
    const pagination = {
      totalItems: result.totalItems,
      totalPages: result.totalPages,
      currentPage: result.currentPage,
      itemsPerPage: result.itemsPerPage,
    };
    const meta = {
      page: pagination.currentPage,
      limit: pagination.itemsPerPage,
      total: pagination.totalItems,
      totalPages: pagination.totalPages,
      ...pagination,
    };

    const responsePayload = buildSuccessResponse({
      status: 200,
      message: 'Lấy danh sách nguyên vật liệu thành công',
      data: materials,
      meta,
      req,
    });
    // Hỗ trợ tương thích ngược cho FE hiện tại đọc res.pagination
    responsePayload.pagination = pagination;

    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error('[rawMaterialController.getRawMaterials]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách nguyên vật liệu')
    );
  }
}

/**
 * GET /api/raw-materials/stock-summary
 * Xem tổng quan tồn kho và cảnh báo tồn thấp của nguyên vật liệu
 */
async function getRawMaterialStockSummary(req, res, next) {
  try {
    const summary = await getRawMaterialStockSummaryModel();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy thống kê tồn kho nguyên vật liệu thành công',
        data: summary,
        req,
      })
    );
  } catch (error) {
    console.error('[rawMaterialController.getRawMaterialStockSummary]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy thống kê tồn kho nguyên vật liệu')
    );
  }
}

/**
 * GET /api/raw-materials/next-code
 * Lấy mã nguyên vật liệu tự sinh tiếp theo
 */
async function getNextRawMaterialCode(req, res, next) {
  try {
    const nextCode = await generateNextRawMaterialCode();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy mã nguyên vật liệu tiếp theo thành công',
        data: { nextCode },
        req,
      })
    );
  } catch (error) {
    console.error('[rawMaterialController.getNextRawMaterialCode]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi sinh mã nguyên vật liệu')
    );
  }
}

/**
 * GET /api/raw-materials/:id
 * Xem chi tiết 1 nguyên vật liệu
 */
async function getRawMaterialById(req, res, next) {
  try {
    const rawMaterialId = Number(req.params.id);
    if (!rawMaterialId || isNaN(rawMaterialId) || rawMaterialId <= 0) {
      return sendError(
        next,
        res,
        new ApiError(400, 'ID nguyên vật liệu không hợp lệ')
      );
    }

    const material = await findRawMaterialById(rawMaterialId);

    if (!material) {
      return sendError(
        next,
        res,
        new ApiError(404, 'Không tìm thấy nguyên vật liệu yêu cầu')
      );
    }

    const usage = await countRawMaterialUsage(rawMaterialId);
    const dto = toRawMaterialDTO(material);

    const responsePayload = buildSuccessResponse({
      status: 200,
      message: 'Lấy chi tiết nguyên vật liệu thành công',
      data: {
        ...dto,
        usage,
      },
      req,
    });
    // Hỗ trợ tương thích ngược cho FE hiện tại đọc res.usage
    responsePayload.usage = usage;

    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error('[rawMaterialController.getRawMaterialById]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy chi tiết nguyên vật liệu')
    );
  }
}

/**
 * POST /api/raw-materials
 * Thêm mới nguyên vật liệu
 */
async function createRawMaterial(req, res, next) {
  try {
    const validation = validateCreateRawMaterialInput(req.body);

    if (!validation.isValid) {
      return sendError(next, res, new ApiError(400, validation.error));
    }

    let materialData = { ...validation.value };

    // Tự sinh mã nếu chưa có
    if (!materialData.raw_code) {
      materialData.raw_code = await generateNextRawMaterialCode();
    } else {
      // Kiểm tra trùng mã
      const existing = await findRawMaterialByCode(materialData.raw_code);
      if (existing) {
        return sendError(
          next,
          res,
          new ApiError(
            409,
            `Mã nguyên vật liệu "${materialData.raw_code}" đã tồn tại trên hệ thống`
          )
        );
      }
    }

    materialData.createby = req.user?.email || 'SYSTEM';

    const newMaterial = await createRawMaterialModel(materialData);
    const createdWithAssociations = await findRawMaterialById(newMaterial.raw_material_id);

    return res.status(201).json(
      buildSuccessResponse({
        status: 201,
        message: 'Thêm mới nguyên vật liệu thành công',
        data: toRawMaterialDTO(createdWithAssociations || newMaterial),
        req,
      })
    );
  } catch (error) {
    console.error('[rawMaterialController.createRawMaterial]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi thêm nguyên vật liệu')
    );
  }
}

/**
 * PUT /api/raw-materials/:id
 * Cập nhật thông tin nguyên vật liệu
 */
async function updateRawMaterial(req, res, next) {
  try {
    const rawMaterialId = Number(req.params.id);
    if (!rawMaterialId || isNaN(rawMaterialId) || rawMaterialId <= 0) {
      return sendError(
        next,
        res,
        new ApiError(400, 'ID nguyên vật liệu không hợp lệ')
      );
    }

    const currentMaterial = await findRawMaterialById(rawMaterialId);

    if (!currentMaterial) {
      return sendError(
        next,
        res,
        new ApiError(404, 'Không tìm thấy nguyên vật liệu cần cập nhật')
      );
    }

    const validation = validateUpdateRawMaterialInput(req.body);

    if (!validation.isValid) {
      return sendError(next, res, new ApiError(400, validation.error));
    }

    const updateData = {
      ...validation.value,
      modifieby: req.user?.email || 'SYSTEM',
    };

    await updateRawMaterialModel(rawMaterialId, updateData);
    const updated = await findRawMaterialById(rawMaterialId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Cập nhật thông tin nguyên vật liệu thành công',
        data: toRawMaterialDTO(updated),
        req,
      })
    );
  } catch (error) {
    console.error('[rawMaterialController.updateRawMaterial]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi cập nhật nguyên vật liệu')
    );
  }
}

/**
 * DELETE /api/raw-materials/:id
 * Xóa nguyên vật liệu (chỉ cho phép khi chưa phát sinh phiếu nhập/xuất kho)
 */
async function deleteRawMaterial(req, res, next) {
  try {
    const rawMaterialId = Number(req.params.id);
    if (!rawMaterialId || isNaN(rawMaterialId) || rawMaterialId <= 0) {
      return sendError(
        next,
        res,
        new ApiError(400, 'ID nguyên vật liệu không hợp lệ')
      );
    }

    const currentMaterial = await findRawMaterialById(rawMaterialId);

    if (!currentMaterial) {
      return sendError(
        next,
        res,
        new ApiError(404, 'Không tìm thấy nguyên vật liệu cần xóa')
      );
    }

    // Kiểm tra ràng buộc sử dụng
    const usage = await countRawMaterialUsage(rawMaterialId);
    if (usage && usage.totalUsage > 0) {
      return sendError(
        next,
        res,
        new ApiError(
          400,
          'Không thể xóa nguyên vật liệu do đã có phiếu nhập kho hoặc phiếu xuất kho liên quan. Bạn có thể chuyển trạng thái sang "INACTIVE".'
        )
      );
    }

    await deleteRawMaterialModel(rawMaterialId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Xóa nguyên vật liệu thành công',
        data: null,
        req,
      })
    );
  } catch (error) {
    console.error('[rawMaterialController.deleteRawMaterial]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi xóa nguyên vật liệu')
    );
  }
}

module.exports = {
  getRawMaterials,
  getRawMaterialStockSummary,
  getNextRawMaterialCode,
  getRawMaterialById,
  createRawMaterial,
  updateRawMaterial,
  deleteRawMaterial,
};
