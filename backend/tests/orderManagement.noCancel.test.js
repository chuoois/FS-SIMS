const express = require('express');
const { EventEmitter } = require('events');

let mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };

jest.mock('../src/middlewares/authMiddleware', () => ({
  authenticate: (req, res, next) => {
    if (!mockAuthUser) {
      const { ApiError } = require('../src/utils/ApiError');
      return next(new ApiError(401, 'Yêu cầu xác thực. Vui lòng đăng nhập.'));
    }
    req.user = mockAuthUser;
    return next();
  },
  requireRole: (...allowed) => (req, res, next) => {
    const roles = allowed.flat();
    if (!req.user || !roles.includes(req.user.roleCode)) {
      const { ApiError } = require('../src/utils/ApiError');
      return next(new ApiError(403, 'Bạn không có quyền truy cập chức năng này.'));
    }
    return next();
  },
}));

jest.mock('../src/middlewares/uploadMiddleware', () => ({
  array: () => (req, res, next) => next(),
  single: () => (req, res, next) => next(),
}));

jest.mock('../src/models/CustomerOrderModel', () => ({
  getOrdersWithPagination: jest.fn(),
  findOrderById: jest.fn(),
  updateOrderStatus: jest.fn(),
  assignLeaderToCustomerOrder: jest.fn(),
  ownerInspectOrder: jest.fn(),
}));

jest.mock('../src/models/SaleRequestModel', () => ({
  getRequestsWithPagination: jest.fn(),
  findRequestById: jest.fn(),
  reviewOrderRequest: jest.fn(),
  cancelOrderRequest: jest.fn(),
}));

jest.mock('../src/models/userAccount.model', () => ({ UserAccount: {} }));
jest.mock('../src/models/userRole.model', () => ({ UserRole: {} }));

const traceIdMiddleware = require('../src/middlewares/traceId');
const { errorHandler, notFoundHandler } = require('../src/middlewares/errorHandler');
const orderManagementRoutes = require('../src/routes/orderManagementRoutes');
const { getOrdersWithPagination, updateOrderStatus } = require('../src/models/CustomerOrderModel');
const { validateUpdateStatusInput } = require('../src/utils/orderManagementValidator');

function createTestApp() {
  const app = express();
  app.use(traceIdMiddleware);
  app.use('/api/order-management', orderManagementRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

function dispatchRoute(app, { method = 'GET', url, body = {}, query = {}, headers = {} }) {
  return new Promise((resolve, reject) => {
    const lowerHeaders = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
    );

    const req = new EventEmitter();
    req.method = method.toUpperCase();
    req.url = url;
    req.originalUrl = url;
    req.headers = lowerHeaders;
    req.body = body;
    req.query = query;
    req.params = {};
    req.get = (name) => lowerHeaders[String(name).toLowerCase()];
    req.header = req.get;

    const responseHeaders = {};
    const res = new EventEmitter();
    res.statusCode = 200;
    res.locals = {};
    res.setHeader = (name, value) => {
      responseHeaders[String(name).toLowerCase()] = value;
    };
    res.getHeader = (name) => responseHeaders[String(name).toLowerCase()];
    res.removeHeader = (name) => {
      delete responseHeaders[String(name).toLowerCase()];
    };
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.type = (contentType) => {
      res.setHeader('content-type', contentType.includes('/') ? contentType : `application/${contentType}`);
      return res;
    };
    res.json = (payload) => {
      resolve({ status: res.statusCode, headers: responseHeaders, body: payload });
      return res;
    };
    res.send = (payload) => {
      resolve({ status: res.statusCode, headers: responseHeaders, body: payload });
      return res;
    };
    res.end = (payload) => {
      resolve({ status: res.statusCode, headers: responseHeaders, body: payload });
      return res;
    };

    app.handle(req, res, reject);
  });
}

describe('Order Management - Disable order cancellation & hide cancelled orders', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };
  });

  test('validateUpdateStatusInput rejects CANCELLED and allows valid progression statuses', () => {
    expect(validateUpdateStatusInput({ status: 'CANCELLED' })).toEqual({
      isValid: false,
      error: 'Đơn hàng đã ký hợp đồng không thể hủy.',
    });
    expect(validateUpdateStatusInput({ status: 'cancelled' })).toEqual({
      isValid: false,
      error: 'Đơn hàng đã ký hợp đồng không thể hủy.',
    });
    expect(validateUpdateStatusInput({ status: 'CONFIRMED' })).toEqual({
      isValid: true,
      value: { status: 'CONFIRMED' },
    });
    expect(validateUpdateStatusInput({ status: 'COMPLETED' })).toEqual({
      isValid: true,
      value: { status: 'COMPLETED' },
    });
  });

  test('GET /api/order-management requests excludeCancelled: true', async () => {
    getOrdersWithPagination.mockResolvedValue({
      orders: [{ order_id: 1, order_code: 'ORD-001', status: 'CONFIRMED', items: [] }],
      totalItems: 1,
      totalPages: 1,
      currentPage: 1,
      itemsPerPage: 10,
    });

    const app = createTestApp();
    const res = await dispatchRoute(app, { method: 'GET', url: '/api/order-management' });

    expect(res.status).toBe(200);
    expect(getOrdersWithPagination).toHaveBeenCalledWith(
      expect.objectContaining({ excludeCancelled: true })
    );
  });

  test('POST /api/order-management/:id/cancel is removed and returns 404', async () => {
    const app = createTestApp();
    const res = await dispatchRoute(app, { method: 'POST', url: '/api/order-management/12/cancel' });

    expect(res.status).toBe(404);
  });

  test('PATCH /api/order-management/:id/status rejects CANCELLED with 400', async () => {
    const app = createTestApp();
    const res = await dispatchRoute(app, {
      method: 'PATCH',
      url: '/api/order-management/12/status',
      body: { status: 'CANCELLED' },
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Đơn hàng đã ký hợp đồng không thể hủy.');
    expect(updateOrderStatus).not.toHaveBeenCalled();
  });
});
