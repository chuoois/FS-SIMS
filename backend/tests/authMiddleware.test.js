const jwt = require('jsonwebtoken');
const { authenticate, requireRole } = require('../src/middlewares/authMiddleware');
const { errorHandler } = require('../src/middlewares/errorHandler');
const { findUserRoleByCode } = require('../src/models/userRole.model');
const { ApiError } = require('../src/utils/ApiError');

jest.mock('../src/models/userRole.model', () => ({
  findUserRoleByCode: jest.fn(),
}));

describe('authMiddleware Unit Tests', () => {
  const JWT_SECRET = 'test-secret-key-123';
  let originalSecret;
  let originalCorsOrigin;

  beforeAll(() => {
    originalSecret = process.env.JWT_SECRET;
    originalCorsOrigin = process.env.CORS_ORIGIN;
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.CORS_ORIGIN = 'http://localhost:5173';
  });

  afterAll(() => {
    process.env.JWT_SECRET = originalSecret;
    process.env.CORS_ORIGIN = originalCorsOrigin;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('authenticate middleware', () => {
    test('calls next with ApiError 401 when Authorization header is missing', () => {
      const req = { headers: {} };
      const res = {};
      const next = jest.fn();

      authenticate(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(401);
      expect(error.detail).toBe('Yêu cầu xác thực. Vui lòng đăng nhập.');
    });

    test('calls next with ApiError 401 when Authorization header does not start with Bearer ', () => {
      const req = { headers: { authorization: 'Basic some-credentials' } };
      const res = {};
      const next = jest.fn();

      authenticate(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(401);
      expect(error.detail).toBe('Yêu cầu xác thực. Vui lòng đăng nhập.');
    });

    test('calls next with ApiError 401 when token is expired', () => {
      const expiredToken = jwt.sign(
        { sub: 1, email: 'user@example.com', role: 1 },
        JWT_SECRET,
        { expiresIn: -10 }
      );
      const req = { headers: { authorization: `Bearer ${expiredToken}` } };
      const res = {};
      const next = jest.fn();

      authenticate(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(401);
      expect(error.detail).toBe('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
    });

    test('calls next with ApiError 401 when token is invalid', () => {
      const req = { headers: { authorization: 'Bearer invalid-token-string' } };
      const res = {};
      const next = jest.fn();

      authenticate(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(401);
      expect(error.detail).toBe('Token không hợp lệ');
    });

    test('sets req.user and calls next() without error when token is valid', () => {
      const payload = { sub: 123, email: 'staff@example.com', role: 1 };
      const validToken = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
      const req = { headers: { authorization: `Bearer ${validToken}` } };
      const res = {};
      const next = jest.fn();

      authenticate(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(req.user).toMatchObject({
        sub: 123,
        email: 'staff@example.com',
        role: 1,
      });
    });
  });

  describe('requireRole middleware', () => {
    test('calls next with ApiError 401 when req.user is missing', async () => {
      const req = {};
      const res = {};
      const next = jest.fn();

      const middleware = requireRole('OWNER');
      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(401);
      expect(error.detail).toBe('Yêu cầu xác thực. Vui lòng đăng nhập.');
    });

    test('calls next with ApiError 403 when user role is not allowed', async () => {
      findUserRoleByCode.mockResolvedValueOnce({ role_id: 1, role_code: 'OWNER' });

      const req = { user: { role: 2 } };
      const res = {};
      const next = jest.fn();

      const middleware = requireRole('OWNER');
      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(403);
      expect(error.detail).toBe('Bạn không có quyền truy cập chức năng này.');
    });

    test('calls next() without error when user role is allowed', async () => {
      findUserRoleByCode.mockResolvedValueOnce({ role_id: 1, role_code: 'OWNER' });

      const req = { user: { role: 1 } };
      const res = {};
      const next = jest.fn();

      const middleware = requireRole('OWNER');
      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    test('supports array of allowed roles', async () => {
      findUserRoleByCode
        .mockResolvedValueOnce({ role_id: 1, role_code: 'OWNER' })
        .mockResolvedValueOnce({ role_id: 2, role_code: 'SALES' });

      const req = { user: { role: 2 } };
      const res = {};
      const next = jest.fn();

      const middleware = requireRole(['OWNER', 'SALES']);
      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    test('calls next with ApiError 500 when role lookup throws error', async () => {
      findUserRoleByCode.mockRejectedValueOnce(new Error('DB failure'));

      const req = { user: { role: 1 } };
      const res = {};
      const next = jest.fn();

      const middleware = requireRole('OWNER');
      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
      expect(error.detail).toBe('Lỗi xác thực quyền hạn');
    });
  });

  describe('Integration with errorHandler & Problem Details RFC 7807', () => {
    test('produces exact RFC 7807 Problem Details object matching user requirements for 401 Unauthorized', () => {
      const req = {
        originalUrl: '/api/raw-materials/1',
        traceId: 'b22ddb2e-18b5-4854-aef1-c275e40390ec',
        get: jest.fn().mockReturnValue(undefined),
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        type: jest.fn().mockReturnThis(),
        setHeader: jest.fn(),
        json: jest.fn(),
      };
      const next = jest.fn();

      // 1. authenticate middleware fails because token is missing
      let caughtError = null;
      authenticate({ headers: {} }, res, (err) => {
        caughtError = err;
      });

      expect(caughtError).toBeInstanceOf(ApiError);
      expect(caughtError.statusCode).toBe(401);

      // 2. Pass to errorHandler
      errorHandler(caughtError, req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('x-trace-id', 'b22ddb2e-18b5-4854-aef1-c275e40390ec');
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.type).toHaveBeenCalledWith('application/problem+json');

      const body = res.json.mock.calls[0][0];
      expect(body).toEqual({
        type: 'http://localhost:5173/errors/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Yêu cầu xác thực. Vui lòng đăng nhập.',
        instance: '/api/raw-materials/1',
        traceId: 'b22ddb2e-18b5-4854-aef1-c275e40390ec',
        timestamp: expect.any(String),
      });
    });

    test('produces 401 Problem Details with expired session message when token is expired', () => {
      const expiredToken = jwt.sign(
        { sub: 1, email: 'owner@example.com', role: 1 },
        JWT_SECRET,
        { expiresIn: -10 }
      );
      const req = {
        headers: { authorization: `Bearer ${expiredToken}` },
        originalUrl: '/api/raw-materials/1',
        traceId: 'trace-expired-token',
        get: jest.fn().mockReturnValue(undefined),
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        type: jest.fn().mockReturnThis(),
        setHeader: jest.fn(),
        json: jest.fn(),
      };
      const next = jest.fn();

      let caughtError = null;
      authenticate(req, res, (err) => {
        caughtError = err;
      });

      errorHandler(caughtError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        type: 'http://localhost:5173/errors/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
        instance: '/api/raw-materials/1',
        traceId: 'trace-expired-token',
      }));
    });

    test('produces 403 Problem Details when user role is forbidden', async () => {
      findUserRoleByCode.mockResolvedValueOnce({ role_id: 1, role_code: 'OWNER' });

      const req = {
        user: { role: 99 },
        originalUrl: '/api/raw-materials/1',
        traceId: 'trace-forbidden-role',
        get: jest.fn().mockReturnValue(undefined),
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        type: jest.fn().mockReturnThis(),
        setHeader: jest.fn(),
        json: jest.fn(),
      };
      const next = jest.fn();

      let caughtError = null;
      const middleware = requireRole('OWNER');
      await middleware(req, res, (err) => {
        caughtError = err;
      });

      errorHandler(caughtError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        type: 'http://localhost:5173/errors/forbidden',
        title: 'Forbidden',
        status: 403,
        detail: 'Bạn không có quyền truy cập chức năng này.',
        instance: '/api/raw-materials/1',
        traceId: 'trace-forbidden-role',
      }));
    });
  });
});
