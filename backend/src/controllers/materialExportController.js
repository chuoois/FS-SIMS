// =========================================================
// materialExportController.js
// Controller Quản lý Phiếu Xuất Kho Nguyên Vật Liệu (Manage Material Export Slips)
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw new ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

const {
  findIssueById,
  findIssueByCode,
  getIssuesWithPagination,
  getIssueStatistics,
  generateNextIssueCode,
  createIssueWithItems,
  updateIssueWithItems,
  deleteIssue,
} = require('../models/MaterialIssueModel');

const { findRawMaterialById } = require('../models/RawMaterialModel');

const {
  validateCreateExportInput,
  validateUpdateExportInput,
  validateExportQueryParams,
  toExportDTO,
  toExportDetailDTO,
} = require('../utils/materialExportValidator');

const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

function getErrorForNext(error, defaultDetail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    return new ApiError(error.statusCode, error.detail || error.message);
  }

  const apiError = new ApiError(500, defaultDetail);
  apiError.cause = error;
  return apiError;
}

/**
 * GET /api/material-exports
 * Lấy danh sách phiếu xuất kho có tìm kiếm, lọc trạng thái, lệnh gia công, ngày và phân trang
 */
async function getMaterialExports(req, res, next) {
  try {
    const params = validateExportQueryParams(req.query);
    const result = await getIssuesWithPagination(params);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách phiếu xuất kho thành công',
        data: (result.issues || []).map(toExportDTO),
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
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách phiếu xuất kho'));
  }
}

/**
 * GET /api/material-exports/summary
 * Thống kê tổng quan phiếu xuất kho
 */
async function getMaterialExportSummary(req, res, next) {
  try {
    const summary = await getIssueStatistics();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy thống kê phiếu xuất kho thành công',
        data: summary,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy thống kê phiếu xuất kho'));
  }
}

/**
 * GET /api/material-exports/next-code
 * Tự động tạo mã phiếu xuất tiếp theo cho ngày được chọn (hoặc hôm nay)
 */
async function getNextMaterialExportCode(req, res, next) {
  try {
    const date = req.query.date;
    const nextCode = await generateNextIssueCode(date);
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy mã phiếu xuất tiếp theo thành công',
        data: { nextCode },
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo mã phiếu xuất'));
  }
}

/**
 * GET /api/material-exports/:id
 * Lấy chi tiết 1 phiếu xuất kho kèm lệnh gia công, người xuất và danh sách mặt hàng
 */
async function getMaterialExportById(req, res, next) {
  const { id } = req.params;
  const issueId = Number(id);

  if (!issueId || isNaN(issueId) || issueId <= 0) {
    return next(new ApiError(400, 'ID phiếu xuất kho không hợp lệ.'));
  }

  try {
    const issue = await findIssueById(issueId);
    if (!issue) {
      return next(new ApiError(404, 'Không tìm thấy phiếu xuất kho.'));
    }

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy chi tiết phiếu xuất kho thành công',
        data: toExportDetailDTO(issue),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy chi tiết phiếu xuất kho'));
  }
}

/**
 * POST /api/material-exports
 * Tạo mới phiếu xuất kho nguyên vật liệu
 */
async function createMaterialExport(req, res, next) {
  try {
    const validation = validateCreateExportInput(req.body);
    if (!validation.isValid) {
      return next(new ApiError(400, validation.error));
    }

    const {
      issue_code,
      issue_date,
      status,
      issued_by,
      note,
      items,
    } = validation.value;

    // 1. Kiểm tra tất cả nguyên vật liệu có tồn tại & đang ACTIVE
    for (const item of items) {
      const raw = await findRawMaterialById(item.raw_material_id);
      if (!raw) {
        return next(
          new ApiError(
            400,
            `Nguyên vật liệu với ID ${item.raw_material_id} không tồn tại trong hệ thống.`
          )
        );
      }
      if (raw.status !== 'ACTIVE') {
        return next(
          new ApiError(
            400,
            `Nguyên vật liệu '${raw.raw_name}' đang ở trạng thái ngừng hoạt động (${raw.status}), không thể xuất kho.`
          )
        );
      }
      // Nếu xác nhận xuất kho ngay (CONFIRMED) -> kiểm tra tồn kho đủ không
      if (status === 'CONFIRMED' && raw.quantity_on_hand < item.quantity) {
        return next(
          new ApiError(
            400,
            `Không đủ tồn kho để xuất: '${raw.raw_name}' hiện chỉ còn tồn ${raw.quantity_on_hand} (${raw.unit || 'đơn vị'}), không đủ để xuất ${item.quantity}.`
          )
        );
      }
    }

    // 2. Xử lý mã phiếu xuất
    let finalIssueCode = issue_code;
    if (finalIssueCode) {
      const existing = await findIssueByCode(finalIssueCode);
      if (existing) {
        return next(
          new ApiError(
            409,
            `Mã phiếu xuất kho '${finalIssueCode}' đã tồn tại trong hệ thống. Vui lòng chọn mã khác.`
          )
        );
      }
    } else {
      finalIssueCode = await generateNextIssueCode(issue_date);
    }

    // 3. Chuẩn bị dữ liệu tạo
    const userSub = req.user ? req.user.sub : null;
    const userEmail = req.user ? req.user.email : null;

    const issueData = {
      issue_code: finalIssueCode,
      issue_date,
      status,
      issued_by: issued_by || userSub,
      note,
      createby: userEmail || 'system',
    };

    const createdIssue = await createIssueWithItems({ issueData, items });

    return res.status(201).json(
      buildSuccessResponse({
        status: 201,
        message:
          status === 'CONFIRMED'
            ? 'Tạo phiếu xuất và xác nhận xuất kho thành công. Tồn kho đã được trừ.'
            : 'Tạo phiếu xuất kho nháp thành công.',
        data: toExportDetailDTO(createdIssue),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo phiếu xuất kho'));
  }
}

/**
 * PUT /api/material-exports/:id
 * Cập nhật thông tin phiếu xuất kho (chỉ cho phép khi ở trạng thái DRAFT)
 */
async function updateMaterialExport(req, res, next) {
  const { id } = req.params;
  const issueId = Number(id);

  if (!issueId || isNaN(issueId) || issueId <= 0) {
    return next(new ApiError(400, 'ID phiếu xuất kho không hợp lệ.'));
  }

  try {
    const existing = await findIssueById(issueId);
    if (!existing) {
      return next(new ApiError(404, 'Không tìm thấy phiếu xuất kho.'));
    }

    if (existing.status !== 'DRAFT') {
      return next(
        new ApiError(
          400,
          'Chỉ được phép chỉnh sửa phiếu xuất kho khi ở trạng thái nháp (DRAFT).'
        )
      );
    }

    const validation = validateUpdateExportInput(req.body);
    if (!validation.isValid) {
      return next(new ApiError(400, validation.error));
    }

    const {
      issue_date,
      status,
      issued_by,
      note,
      items,
    } = validation.value;

    // 1. Kiểm tra nguyên vật liệu nếu có cập nhật danh sách mặt hàng
    if (items && Array.isArray(items)) {
      for (const item of items) {
        const raw = await findRawMaterialById(item.raw_material_id);
        if (!raw) {
          return next(
            new ApiError(
              400,
              `Nguyên vật liệu với ID ${item.raw_material_id} không tồn tại trong hệ thống.`
            )
          );
        }
        if (raw.status !== 'ACTIVE') {
          return next(
            new ApiError(
              400,
              `Nguyên vật liệu '${raw.raw_name}' đang ở trạng thái ngừng hoạt động (${raw.status}), không thể xuất kho.`
            )
          );
        }
        if (status === 'CONFIRMED' && raw.quantity_on_hand < item.quantity) {
          return next(
            new ApiError(
              400,
              `Không đủ tồn kho để xuất: '${raw.raw_name}' hiện chỉ còn tồn ${raw.quantity_on_hand} (${raw.unit || 'đơn vị'}), không đủ để xuất ${item.quantity}.`
            )
          );
        }
      }
    }

    const userEmail = req.user ? req.user.email : null;
    const issueData = {
      issue_date,
      status,
      issued_by,
      note,
      modifieby: userEmail || 'system',
    };

    const updated = await updateIssueWithItems(issueId, {
      issueData,
      items,
    });

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message:
          status === 'CONFIRMED'
            ? 'Cập nhật và xác nhận xuất kho thành công. Số lượng tồn kho đã được trừ.'
            : 'Cập nhật phiếu xuất kho nháp thành công.',
        data: toExportDetailDTO(updated),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi cập nhật phiếu xuất kho'));
  }
}

/**
 * POST /api/material-exports/:id/confirm
 * Xác nhận xuất kho phiếu nháp (DRAFT -> CONFIRMED), trừ tồn kho nguyên vật liệu
 */
async function confirmMaterialExport(req, res, next) {
  const { id } = req.params;
  const issueId = Number(id);

  if (!issueId || isNaN(issueId) || issueId <= 0) {
    return next(new ApiError(400, 'ID phiếu xuất kho không hợp lệ.'));
  }

  try {
    const existing = await findIssueById(issueId);
    if (!existing) {
      return next(new ApiError(404, 'Không tìm thấy phiếu xuất kho.'));
    }

    if (existing.status === 'CONFIRMED') {
      return next(new ApiError(400, 'Phiếu xuất kho đã được xác nhận trước đó.'));
    }

    if (existing.status === 'CANCELLED') {
      return next(new ApiError(400, 'Không thể xác nhận phiếu xuất kho đã hủy.'));
    }

    // Kiểm tra tồn kho của tất cả mặt hàng trước khi gọi update
    for (const item of (existing.items || [])) {
      const raw = await findRawMaterialById(item.raw_material_id);
      if (!raw || raw.quantity_on_hand < item.quantity) {
        return next(
          new ApiError(
            400,
            `Không đủ tồn kho để xuất: '${raw ? raw.raw_name : item.raw_material_id}' hiện chỉ còn tồn ${raw ? raw.quantity_on_hand : 0}, không đủ để xuất ${item.quantity}.`
          )
        );
      }
    }

    const userEmail = req.user ? req.user.email : null;
    const updated = await updateIssueWithItems(issueId, {
      issueData: {
        status: 'CONFIRMED',
        modifieby: userEmail || 'system',
      },
    });

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Xác nhận xuất kho thành công. Số lượng tồn kho nguyên vật liệu đã được trừ.',
        data: toExportDetailDTO(updated),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, error.message || 'Lỗi khi xác nhận phiếu xuất kho'));
  }
}

/**
 * POST /api/material-exports/:id/cancel
 * Hủy phiếu xuất kho (chỉ cho phép khi ở trạng thái DRAFT)
 */
async function cancelMaterialExport(req, res, next) {
  const { id } = req.params;
  const issueId = Number(id);

  if (!issueId || isNaN(issueId) || issueId <= 0) {
    return next(new ApiError(400, 'ID phiếu xuất kho không hợp lệ.'));
  }

  try {
    const existing = await findIssueById(issueId);
    if (!existing) {
      return next(new ApiError(404, 'Không tìm thấy phiếu xuất kho.'));
    }

    if (existing.status === 'CONFIRMED') {
      return next(
        new ApiError(
          400,
          'Phiếu xuất kho đã xác nhận (CONFIRMED) không thể hủy.'
        )
      );
    }

    if (existing.status === 'CANCELLED') {
      return next(new ApiError(400, 'Phiếu xuất kho đã ở trạng thái hủy.'));
    }

    const userEmail = req.user ? req.user.email : null;
    const updated = await updateIssueWithItems(issueId, {
      issueData: {
        status: 'CANCELLED',
        note: req.body.note !== undefined ? req.body.note : existing.note,
        modifieby: userEmail || 'system',
      },
    });

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Hủy phiếu xuất kho thành công.',
        data: toExportDetailDTO(updated),
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, error.message || 'Lỗi khi hủy phiếu xuất kho'));
  }
}

/**
 * DELETE /api/material-exports/:id
 * Xóa phiếu xuất kho (chỉ cho phép khi ở trạng thái DRAFT hoặc CANCELLED)
 */
async function deleteMaterialExport(req, res, next) {
  const { id } = req.params;
  const issueId = Number(id);

  if (!issueId || isNaN(issueId) || issueId <= 0) {
    return next(new ApiError(400, 'ID phiếu xuất kho không hợp lệ.'));
  }

  try {
    const existing = await findIssueById(issueId);
    if (!existing) {
      return next(new ApiError(404, 'Không tìm thấy phiếu xuất kho.'));
    }

    if (existing.status === 'CONFIRMED') {
      return next(
        new ApiError(
          400,
          'Không thể xóa phiếu xuất kho đã xác nhận (CONFIRMED).'
        )
      );
    }

    await deleteIssue(issueId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Xóa phiếu xuất kho thành công.',
        data: null,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, error.message || 'Lỗi khi xóa phiếu xuất kho'));
  }
}

module.exports = {
  getMaterialExports,
  getMaterialExportSummary,
  getNextMaterialExportCode,
  getMaterialExportById,
  createMaterialExport,
  updateMaterialExport,
  confirmMaterialExport,
  cancelMaterialExport,
  deleteMaterialExport,
};
