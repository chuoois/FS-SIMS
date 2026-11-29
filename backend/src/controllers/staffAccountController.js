// =========================================================
// staffAccountController.js
// Quản lý tài khoản nhân viên dành riêng cho Chủ xưởng (Owner)
// Bao gồm: Xem danh sách, tạo mới, xem chi tiết, sửa thông tin / role,
// CHỈ áp dụng cho nhân sự cấp dưới (SALES, LEADERSTAFF), KHÔNG hiển thị/quản lý OWNER hay Customer.
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

const bcrypt = require('bcryptjs');
const {
  createUserAccount,
  findUserAccountByEmail,
  updateUserAccountStatus,
  getStaffAccounts,
  getStaffAccountById,
  updateStaffAccount: updateStaffAccountModel,
  deleteStaffAccount: deleteStaffAccountModel,
} = require('../models/userAccount.model');
const { findUserRoleByCode, findUserRoleById, getStaffRoles } = require('../models/userRole.model');
const { validateStaffAccountQueryParams } = require('../utils/staffAccountValidator');
const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

// Chỉ quản lý tài khoản nhân viên cấp dưới (Kinh doanh, Tổ trưởng xưởng)
// Tài khoản Chủ xưởng (OWNER) và Khách hàng (CUSTOMER) KHÔNG nằm trong danh sách này
const MANAGED_STAFF_ROLE_CODES = ['SALES', 'LEADERSTAFF'];

let cachedStaffRoleIds = null;
async function getStaffRoleIds() {
  if (cachedStaffRoleIds) return cachedStaffRoleIds;

  const ids = [];
  for (const code of MANAGED_STAFF_ROLE_CODES) {
    const role = await findUserRoleByCode(code);
    if (role) ids.push(Number(role.role_id));
  }

  if (ids.length > 0) cachedStaffRoleIds = ids;
  return ids;
}

function _resetCacheForTesting() {
  cachedStaffRoleIds = null;
}

function getErrorForNext(error, detail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    return new ApiError(error.statusCode, error.detail || error.message);
  }

  const apiError = new ApiError(500, detail || 'Lỗi máy chủ nội bộ');
  apiError.cause = error;
  return apiError;
}

// ── GET /api/staff-accounts ───────────────────────────────
async function listStaffAccounts(req, res, next) {
  try {
    const staffRoleIds = await getStaffRoleIds();
    const queryParams = validateStaffAccountQueryParams(req.query);

    const result =
      req.query && Object.keys(req.query).length > 0
        ? await getStaffAccounts(staffRoleIds, queryParams)
        : await getStaffAccounts(staffRoleIds);

    // Xử lý linh hoạt cho cả DB thật (trả object phân trang) và mock test (trả mảng trực tiếp)
    const accounts = Array.isArray(result) ? result : (result.accounts || []);
    const pagination = Array.isArray(result)
      ? {
          totalItems: accounts.length,
          totalPages: 1,
          currentPage: 1,
          itemsPerPage: accounts.length || 10,
        }
      : {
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
      ...(!Array.isArray(result) && result.stats ? { stats: result.stats } : {}),
    };

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách tài khoản nhân viên thành công',
        data: accounts,
        meta,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách nhân viên'));
  }
}

// ── GET /api/staff-accounts/roles ─────────────────────────
async function listStaffRoles(req, res, next) {
  try {
    const roles = await getStaffRoles();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách vai trò nhân viên thành công',
        data: roles,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách vai trò'));
  }
}

// ── GET /api/staff-accounts/:id ───────────────────────────
async function getStaffAccountDetail(req, res, next) {
  try {
    const { id } = req.params;
    const userAccountId = Number(id);

    if (!userAccountId || isNaN(userAccountId)) {
      throw new ApiError(400, 'ID tài khoản không hợp lệ');
    }

    const staffRoleIds = await getStaffRoleIds();
    const account = await getStaffAccountById(userAccountId, staffRoleIds);

    if (!account) {
      throw new ApiError(404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    }

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy chi tiết tài khoản thành công',
        data: account,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy chi tiết tài khoản'));
  }
}

// ── POST /api/staff-accounts ──────────────────────────────
async function createStaffAccount(req, res, next) {
  try {
    const {
      email,
      password,
      fullName,
      phoneNumber,
      roleId,
      dob,
      gender,
      address,
      note,
    } = req.body;

    // Validate các trường bắt buộc
    if (!email || !email.trim()) {
      throw new ApiError(400, 'Email là bắt buộc');
    }
    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      throw new ApiError(400, 'Email không đúng định dạng');
    }

    if (!password || password.length < 6) {
      throw new ApiError(400, 'Mật khẩu phải có ít nhất 6 ký tự');
    }

    if (!fullName || !fullName.trim()) {
      throw new ApiError(400, 'Họ và tên là bắt buộc');
    }

    if (!phoneNumber || !phoneNumber.trim()) {
      throw new ApiError(400, 'Số điện thoại là bắt buộc');
    }

    if (!roleId) {
      throw new ApiError(400, 'Vui lòng chọn vai trò cho nhân viên');
    }

    // Kiểm tra roleId có hợp lệ và thuộc nhóm nhân sự không
    const staffRoleIds = await getStaffRoleIds();
    if (!staffRoleIds.includes(Number(roleId))) {
      throw new ApiError(400, 'Vai trò được chọn không hợp lệ cho nhân sự nội bộ');
    }

    // Kiểm tra trùng email
    const existing = await findUserAccountByEmail(cleanEmail);
    if (existing) {
      throw new ApiError(409, 'Email đã được sử dụng trong hệ thống');
    }

    // Hash mật khẩu
    const passwordHash = await bcrypt.hash(password, 10);
    const creatorId = req.user?.sub ? `OWNER:${req.user.sub}` : 'OWNER';

    const newAccount = await createUserAccount({
      roleId: Number(roleId),
      email: cleanEmail,
      passwordHash,
      status: 'ACTIVE',
      fullName: fullName.trim(),
      phoneNumber: phoneNumber.trim(),
      dob: dob || null,
      gender: gender || null,
      address: address ? address.trim() : null,
      note: note ? note.trim() : null,
      createBy: creatorId,
    });

    const roleInfo = await findUserRoleById(roleId);

    return res.status(201).json(
      buildSuccessResponse({
        status: 201,
        message: 'Tạo tài khoản nhân viên thành công',
        data: {
          ...newAccount,
          role: roleInfo,
        },
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo tài khoản nhân viên'));
  }
}

// ── PUT /api/staff-accounts/:id ───────────────────────────
async function updateStaffAccount(req, res, next) {
  try {
    const { id } = req.params;
    const userAccountId = Number(id);

    if (!userAccountId || isNaN(userAccountId)) {
      throw new ApiError(400, 'ID tài khoản không hợp lệ');
    }

    const {
      email,
      fullName,
      phoneNumber,
      roleId,
      dob,
      gender,
      address,
      note,
      password,
    } = req.body;

    const staffRoleIds = await getStaffRoleIds();
    const targetAccount = await getStaffAccountById(userAccountId, staffRoleIds);

    if (!targetAccount) {
      throw new ApiError(404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    }

    // Nếu sửa email: kiểm tra định dạng và chống trùng lặp
    let cleanEmail = undefined;
    if (email !== undefined) {
      if (!email || !email.trim()) {
        throw new ApiError(400, 'Email không được để trống');
      }
      cleanEmail = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        throw new ApiError(400, 'Email không đúng định dạng');
      }

      if (cleanEmail !== targetAccount.email.toLowerCase()) {
        const existing = await findUserAccountByEmail(cleanEmail);
        if (existing && Number(existing.user_account_id) !== userAccountId) {
          throw new ApiError(409, 'Email đã được sử dụng bởi một tài khoản khác');
        }
      }
    }

    // Cấm thay đổi vai trò nhân sự: nếu sai thì xóa đi tạo lại
    if (roleId !== undefined && Number(roleId) !== Number(targetAccount.role_id)) {
      throw new ApiError(400, 'Không được phép thay đổi vai trò của nhân viên. Nếu phân quyền sai, vui lòng xóa tài khoản và tạo lại mới.');
    }

    let passwordHash = null;
    if (password && password.trim()) {
      if (password.length < 6) {
        throw new ApiError(400, 'Mật khẩu mới phải có ít nhất 6 ký tự');
      }
      passwordHash = await bcrypt.hash(password, 10);
    }

    const modifierId = req.user?.sub ? `OWNER:${req.user.sub}` : 'OWNER';

    await updateStaffAccountModel(
      userAccountId,
      {
        email: cleanEmail,
        fullName: fullName ? fullName.trim() : undefined,
        phoneNumber: phoneNumber ? phoneNumber.trim() : undefined,
        dob: dob !== undefined ? dob : undefined,
        gender: gender !== undefined ? gender : undefined,
        address: address !== undefined ? address : undefined,
        note: note !== undefined ? note : undefined,
        passwordHash,
      },
      modifierId,
    );

    const updated = await getStaffAccountById(userAccountId, staffRoleIds);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Cập nhật thông tin nhân viên thành công',
        data: updated,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi cập nhật tài khoản'));
  }
}

// ── PATCH /api/staff-accounts/:id/status ──────────────────
async function changeStaffAccountStatus(req, res, next) {
  try {
    const { id } = req.params;
    const userAccountId = Number(id);

    if (!userAccountId || isNaN(userAccountId)) {
      throw new ApiError(400, 'ID tài khoản không hợp lệ');
    }

    const { status } = req.body;
    if (!status || !['ACTIVE', 'INACTIVE'].includes(status)) {
      throw new ApiError(400, 'Trạng thái không hợp lệ (phải là ACTIVE hoặc INACTIVE)');
    }

    const staffRoleIds = await getStaffRoleIds();
    const targetAccount = await getStaffAccountById(userAccountId, staffRoleIds);

    if (!targetAccount) {
      throw new ApiError(404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    }

    const modifierId = req.user?.sub ? `OWNER:${req.user.sub}` : 'OWNER';
    await updateUserAccountStatus(userAccountId, status, modifierId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: status === 'ACTIVE' ? 'Đã kích hoạt tài khoản thành công' : 'Đã khóa tài khoản thành công',
        data: { status },
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi cập nhật trạng thái tài khoản'));
  }
}

// ── DELETE /api/staff-accounts/:id ────────────────────────
async function removeStaffAccount(req, res, next) {
  try {
    const { id } = req.params;
    const userAccountId = Number(id);

    if (!userAccountId || isNaN(userAccountId)) {
      throw new ApiError(400, 'ID tài khoản không hợp lệ');
    }

    const staffRoleIds = await getStaffRoleIds();
    const targetAccount = await getStaffAccountById(userAccountId, staffRoleIds);

    if (!targetAccount) {
      throw new ApiError(404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    }

    await deleteStaffAccountModel(userAccountId);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Đã xóa tài khoản nhân viên thành công',
        data: null,
        req,
      })
    );
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi xóa tài khoản'));
  }
}

module.exports = {
  listStaffAccounts,
  listStaffRoles,
  getStaffAccountDetail,
  createStaffAccount,
  updateStaffAccount,
  changeStaffAccountStatus,
  removeStaffAccount,
  _resetCacheForTesting,
};
