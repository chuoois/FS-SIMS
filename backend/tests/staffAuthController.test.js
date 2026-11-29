const bcrypt = require('bcryptjs');
const { staffLogin } = require('../src/controllers/staffAuthController');
const { findUserAccountByEmail } = require('../src/models/userAccount.model');
const { findUserRoleByCode } = require('../src/models/userRole.model');
const { createRefreshToken } = require('../src/models/refreshToken.model');
const { ApiError } = require('../src/utils/ApiError');

jest.mock('../src/models/userAccount.model', () => ({
  findUserAccountByEmail: jest.fn(),
}));

jest.mock('../src/models/userRole.model', () => ({
  findUserRoleByCode: jest.fn(),
}));

jest.mock('../src/models/refreshToken.model', () => ({
  createRefreshToken: jest.fn(),
}));

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
}));

describe('staffAuthController Unit Tests', () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'test-secret';
    req = {
      body: {
        email: 'staff@example.com',
        password: 'Password123!',
      },
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      cookie: jest.fn(),
    };
    next = jest.fn();
  });

  test('calls next with ApiError 400 when input validation fails', async () => {
    req.body = { email: 'invalid-email', password: '' };

    await staffLogin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ApiError);
    expect(error.statusCode).toBe(400);
  });

  test('calls next with ApiError 404 when account does not exist', async () => {
    findUserAccountByEmail.mockResolvedValueOnce(null);

    await staffLogin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ApiError);
    expect(error.statusCode).toBe(404);
    expect(error.detail).toBe('Tài khoản không tồn tại');
  });

  test('calls next with ApiError 403 when account is inactive', async () => {
    findUserAccountByEmail.mockResolvedValueOnce({
      user_account_id: 1,
      email: 'staff@example.com',
      status: 'INACTIVE',
      role_id: 2,
    });

    await staffLogin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ApiError);
    expect(error.statusCode).toBe(403);
    expect(error.detail).toBe('Tài khoản đã bị vô hiệu hóa');
  });

  test('calls next with ApiError 403 when account role is not staff', async () => {
    findUserRoleByCode.mockImplementation(async (code) => {
      if (code === 'OWNER') return { role_id: 1, role_code: 'OWNER' };
      if (code === 'SALES') return { role_id: 2, role_code: 'SALES' };
      if (code === 'LEADERSTAFF') return { role_id: 3, role_code: 'LEADERSTAFF' };
      return null;
    });

    findUserAccountByEmail.mockResolvedValueOnce({
      user_account_id: 10,
      email: 'customer@example.com',
      status: 'ACTIVE',
      role_id: 99, // Customer role
    });

    await staffLogin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ApiError);
    expect(error.statusCode).toBe(403);
    expect(error.detail).toContain('không được cấp quyền truy cập');
  });

  test('calls next with ApiError 401 when password does not match', async () => {
    findUserRoleByCode.mockImplementation(async (code) => {
      if (code === 'OWNER') return { role_id: 1, role_code: 'OWNER' };
      if (code === 'SALES') return { role_id: 2, role_code: 'SALES' };
      if (code === 'LEADERSTAFF') return { role_id: 3, role_code: 'LEADERSTAFF' };
      return null;
    });

    findUserAccountByEmail.mockResolvedValueOnce({
      user_account_id: 1,
      email: 'staff@example.com',
      status: 'ACTIVE',
      role_id: 2,
      password_hash: 'hashed_password',
    });

    bcrypt.compare.mockResolvedValueOnce(false);

    await staffLogin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ApiError);
    expect(error.statusCode).toBe(401);
    expect(error.detail).toBe('Email hoặc mật khẩu không đúng');
  });

  test('returns 200 with standard response and sets cookie on success', async () => {
    findUserRoleByCode.mockImplementation(async (code) => {
      if (code === 'OWNER') return { role_id: 1, role_code: 'OWNER' };
      if (code === 'SALES') return { role_id: 2, role_code: 'SALES' };
      if (code === 'LEADERSTAFF') return { role_id: 3, role_code: 'LEADERSTAFF' };
      return null;
    });

    findUserAccountByEmail.mockResolvedValueOnce({
      user_account_id: 1,
      email: 'staff@example.com',
      full_name: 'Nguyen Van Staff',
      status: 'ACTIVE',
      role_id: 2,
      password_hash: 'hashed_password',
      avatar_url: 'https://example.com/avatar.jpg',
    });

    bcrypt.compare.mockResolvedValueOnce(true);
    createRefreshToken.mockResolvedValueOnce({});

    await staffLogin(req, res, next);

    expect(res.cookie).toHaveBeenCalledWith('refreshToken', expect.any(String), expect.objectContaining({
      httpOnly: true,
      sameSite: 'strict',
    }));

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      status: 200,
      message: 'Đăng nhập nhân viên thành công',
      data: expect.objectContaining({
        accessToken: expect.any(String),
        user: {
          userAccountId: 1,
          email: 'staff@example.com',
          fullName: 'Nguyen Van Staff',
          roleId: 2,
          avatarUrl: 'https://example.com/avatar.jpg',
        },
      }),
    }));
  });
});
