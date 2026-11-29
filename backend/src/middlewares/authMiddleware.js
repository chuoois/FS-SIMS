// =========================================================
// authMiddleware.js
// Xác thực JWT từ Authorization header
// =========================================================

const jwt = require('jsonwebtoken');
const { ApiError } = require('../utils/ApiError');
const { findUserRoleByCode } = require('../models/userRole.model');

function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return next(new ApiError(401, 'Yêu cầu xác thực. Vui lòng đăng nhập.'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { sub, email, role, iat, exp }
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại'));
    }
    return next(new ApiError(401, 'Token không hợp lệ'));
  }
}

function requireRole(...allowedRoles) {
  const roles = allowedRoles.flat();

  return async function (req, res, next) {
    if (!req.user) {
      return next(new ApiError(401, 'Yêu cầu xác thực. Vui lòng đăng nhập.'));
    }

    try {
      const roleRecords = await Promise.all(roles.map((code) => findUserRoleByCode(code)));
      const allowedRoleIds = roleRecords.filter(Boolean).map((r) => Number(r.role_id));

      if (!allowedRoleIds.includes(Number(req.user.role))) {
        return next(new ApiError(403, 'Bạn không có quyền truy cập chức năng này.'));
      }

      return next();
    } catch (error) {
      console.error('[authMiddleware.requireRole]', error);
      return next(new ApiError(500, 'Lỗi xác thực quyền hạn'));
    }
  };
}

module.exports = { authenticate, requireRole };
