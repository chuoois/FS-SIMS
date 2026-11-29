// =========================================================
// supplierController.js
// Controller Quản lý Nhà Cung Cấp (Manage Suppliers)
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

const {
  findSupplierById,
  findSupplierByCode,
  findSupplierByPhone,
  getSuppliersWithPagination,
  getSupplierWithReceiptHistory,
  countMaterialReceiptsBySupplierId,
  createSupplier: createSupplierModel,
  updateSupplier: updateSupplierModel,
  deleteSupplier: deleteSupplierModel,
  getActiveSuppliers: getActiveSuppliersModel,
  generateNextSupplierCode,
} = require('../models/SupplierModel');

const {
  validateCreateSupplierInput,
  validateUpdateSupplierInput,
  validateSupplierQueryParams,
  toSupplierDTO,
  toSupplierDetailDTO,
} = require('../utils/supplierValidator');

const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

function getErrorForNext(error, detail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    const customErr = new ApiError(error.statusCode, error.detail || error.message);
    if (error.suggestAction) customErr.suggestAction = error.suggestAction;
    if (error.receiptCount !== undefined) customErr.receiptCount = error.receiptCount;
    return customErr;
  }

  const apiError = new ApiError(500, detail);
  apiError.cause = error;
  return apiError;
}

/**
 * GET /api/suppliers
 * Xem danh sách nhà cung cấp (tìm theo mã/tên/sđt, lọc theo trạng thái, phân trang)
 */
async function getSuppliers(req, res, next) {
  try {
    const params = validateSupplierQueryParams(req.query);
    const result = await getSuppliersWithPagination(params);

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy danh sách nhà cung cấp thành công',
      data: (result.suppliers || []).map(toSupplierDTO),
      meta: {
        page: result.currentPage,
        limit: result.itemsPerPage,
        total: result.totalItems,
        totalPages: result.totalPages,
      },
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách nhà cung cấp'));
  }
}

/**
 * GET /api/suppliers/active
 * Lấy danh sách các nhà cung cấp đang ACTIVE (phục vụ chọn NCC khi tạo phiếu nhập kho)
 */
async function getActiveSuppliers(req, res, next) {
  try {
    const list = await getActiveSuppliersModel();
    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy danh sách nhà cung cấp khả dụng thành công',
      data: (list || []).map(toSupplierDTO),
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách nhà cung cấp khả dụng'));
  }
}

/**
 * GET /api/suppliers/:id
 * Xem chi tiết nhà cung cấp và toàn bộ lịch sử phiếu nhập kho của NCC đó
 */
async function getSupplierById(req, res, next) {
  try {
    const { id } = req.params;
    const supplierId = Number(id);

    if (!supplierId || isNaN(supplierId) || supplierId <= 0) {
      throw new ApiError(400, 'ID nhà cung cấp không hợp lệ');
    }

    const supplier = await getSupplierWithReceiptHistory(supplierId);

    if (!supplier) {
      throw new ApiError(404, 'Không tìm thấy thông tin nhà cung cấp');
    }

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy thông tin chi tiết nhà cung cấp thành công',
      data: toSupplierDetailDTO(supplier),
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy thông tin nhà cung cấp'));
  }
}

/**
 * GET /api/suppliers/next-code
 * Lấy mã nhà cung cấp tiếp theo được tự động sinh (VD: NCC001)
 */
async function getNextSupplierCode(req, res, next) {
  try {
    const nextCode = await generateNextSupplierCode();
    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy mã nhà cung cấp tiếp theo thành công',
      data: { nextCode },
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo mã nhà cung cấp'));
  }
}

/**
 * POST /api/suppliers
 * Tạo mới nhà cung cấp
 * supplier_code tự động sinh nếu để trống; supplier_name là bắt buộc; trùng mã trả về 409 Conflict; status mặc định ACTIVE
 */
async function createSupplier(req, res, next) {
  try {
    // 1. Validate dữ liệu đầu vào
    const validation = validateCreateSupplierInput(req.body);
    if (!validation.isValid) {
      throw new ApiError(400, validation.error);
    }

    let finalCode = validation.value.supplier_code;

    // 2. Nếu không truyền mã (hoặc để trống), tự động sinh mã theo quy tắc (NCC001, NCC002...)
    if (!finalCode) {
      finalCode = await generateNextSupplierCode();
    } else {
      // Nếu có truyền mã tự chọn, kiểm tra trùng mã nhà cung cấp
      const existing = await findSupplierByCode(finalCode);
      if (existing) {
        throw new ApiError(409, `Mã nhà cung cấp '${finalCode}' đã tồn tại trên hệ thống`);
      }
    }

    // 2.1 Kiểm tra trùng số điện thoại nhà cung cấp (hai NCC không được trùng số điện thoại)
    if (validation.value.phone_number) {
      const existingPhone = await findSupplierByPhone(validation.value.phone_number);
      if (existingPhone) {
        throw new ApiError(409, `Số điện thoại '${validation.value.phone_number}' đã được đăng ký bởi nhà cung cấp '${existingPhone.supplier_name}' (${existingPhone.supplier_code})`);
      }
    }

    const createBy = req.user?.email || req.user?.full_name || 'SYSTEM';

    // 3. Tạo mới vào database
    const created = await createSupplierModel({
      ...validation.value,
      supplier_code: finalCode,
      createby: createBy,
    });

    return res.status(201).json(buildSuccessResponse({
      status: 201,
      message: 'Tạo nhà cung cấp mới thành công',
      data: toSupplierDTO(created),
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo nhà cung cấp'));
  }
}

/**
 * PUT /api/suppliers/:id
 * Cập nhật nhà cung cấp: cho phép sửa name, phone, address, note, status; cấm sửa code
 */
async function updateSupplier(req, res, next) {
  try {
    const { id } = req.params;
    const supplierId = Number(id);

    if (!supplierId || isNaN(supplierId) || supplierId <= 0) {
      throw new ApiError(400, 'ID nhà cung cấp không hợp lệ');
    }

    // 1. Validate dữ liệu cập nhật (chặn nếu client cố truyền supplier_code)
    const validation = validateUpdateSupplierInput(req.body);
    if (!validation.isValid) {
      throw new ApiError(400, validation.error);
    }

    // 2. Kiểm tra tồn tại
    const existing = await findSupplierById(supplierId);
    if (!existing) {
      throw new ApiError(404, 'Không tìm thấy thông tin nhà cung cấp');
    }

    // 2.1 Kiểm tra trùng số điện thoại với nhà cung cấp khác (nếu có cập nhật số điện thoại)
    if (validation.value.phone_number) {
      const existingPhone = await findSupplierByPhone(validation.value.phone_number, supplierId);
      if (existingPhone) {
        throw new ApiError(409, `Số điện thoại '${validation.value.phone_number}' đã được đăng ký bởi nhà cung cấp '${existingPhone.supplier_name}' (${existingPhone.supplier_code})`);
      }
    }

    const modifieBy = req.user?.email || req.user?.full_name || 'SYSTEM';

    // 3. Cập nhật vào database
    const updated = await updateSupplierModel(supplierId, {
      ...validation.value,
      modifieby: modifieBy,
    });

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Cập nhật thông tin nhà cung cấp thành công',
      data: toSupplierDTO(updated),
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi cập nhật nhà cung cấp'));
  }
}

/**
 * DELETE /api/suppliers/:id
 * Xóa nhà cung cấp: chỉ xóa khi chưa có phiếu nhập nào.
 * Nếu đã có phiếu nhập, trả về 409 Conflict kèm gợi ý chuyển sang INACTIVE.
 * Phải kiểm tra trước vì FK fk_material_receipt_supplier là ON DELETE SET NULL.
 */
async function deleteSupplier(req, res, next) {
  try {
    const { id } = req.params;
    const supplierId = Number(id);

    if (!supplierId || isNaN(supplierId) || supplierId <= 0) {
      throw new ApiError(400, 'ID nhà cung cấp không hợp lệ');
    }

    // 1. Kiểm tra tồn tại
    const existing = await findSupplierById(supplierId);
    if (!existing) {
      throw new ApiError(404, 'Không tìm thấy thông tin nhà cung cấp');
    }

    // 2. Kiểm tra số lượng phiếu nhập kho liên quan
    const receiptCount = await countMaterialReceiptsBySupplierId(supplierId);
    if (receiptCount > 0) {
      const conflictErr = new ApiError(409, `Không thể xóa vì nhà cung cấp '${existing.supplier_name}' đã phát sinh ${receiptCount} phiếu nhập kho trong hệ thống. Để bảo toàn lịch sử dữ liệu, vui lòng chuyển trạng thái sang INACTIVE (Ngừng hoạt động).`);
      conflictErr.suggestAction = 'INACTIVE';
      conflictErr.receiptCount = receiptCount;
      throw conflictErr;
    }

    // 3. Xóa khi chưa có phiếu nhập nào
    await deleteSupplierModel(supplierId);

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Xóa nhà cung cấp thành công',
      data: null,
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi xóa nhà cung cấp'));
  }
}

module.exports = {
  getSuppliers,
  getActiveSuppliers,
  getNextSupplierCode,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};
