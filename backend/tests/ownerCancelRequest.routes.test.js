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
    if (!req.user) {
      const { ApiError } = require('../src/utils/ApiError');
      return next(new ApiError(401, 'Yêu cầu xác thực. Vui lòng đăng nhập.'));
    }
    if (!roles.includes(req.user.roleCode)) {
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

jest.mock('../src/middlewares/uploadDesignMiddleware', () => ({
  single: () => (req, res, next) => next(),
}));

jest.mock('../src/models/SaleRequestModel', () => ({
  getRequestsWithPagination: jest.fn(),
  findRequestById: jest.fn(),
  convertRequestToContract: jest.fn(),
  createSalesOrderRequest: jest.fn(),
  updateSalesOrderRequest: jest.fn(),
  updateDesignFile: jest.fn(),
  deleteDesignImage: jest.fn(),
  reviewOrderRequest: jest.fn(),
  cancelOrderRequest: jest.fn(),
}));

jest.mock('../src/models/ContractModel', () => ({
  createOfflineContract: jest.fn(),
  signContract: jest.fn(),
  findContractById: jest.fn(),
  getContractsWithPagination: jest.fn(),
}));

jest.mock('../src/models/CustomerOrderModel', () => ({
  createOrderFromContract: jest.fn(),
  findOrderById: jest.fn(),
  getOrdersWithPagination: jest.fn(),
  confirmDelivery: jest.fn(),
  completeDelivery: jest.fn(),
  cancelOrder: jest.fn(),
  updateOrderStatus: jest.fn(),
  assignLeaderToCustomerOrder: jest.fn(),
  ownerInspectOrder: jest.fn(),
}));

jest.mock('../src/models/ProductModel', () => ({
  getProductsWithPagination: jest.fn(),
  getProductMetadata: jest.fn(),
  findProductById: jest.fn(),
}));

jest.mock('../src/models/SaleCustomerModel', () => ({
  getCustomersWithPagination: jest.fn(),
  findCustomerById: jest.fn(),
  createCustomer: jest.fn(),
}));

const traceIdMiddleware = require('../src/middlewares/traceId');
const { errorHandler, notFoundHandler } = require('../src/middlewares/errorHandler');
const saleOrderRoutes = require('../src/routes/saleOrderRoutes');
const orderManagementRoutes = require('../src/routes/orderManagementRoutes');
const { cancelOrderRequest } = require('../src/models/SaleRequestModel');
const {
  validateCancelRequestInput,
  evaluateCancelRequestEligibility,
} = require('../src/utils/saleOrderValidator');

function createTestApp() {
  const app = express();
  app.use(traceIdMiddleware);
  app.use('/api/sale-orders', saleOrderRoutes);
  app.use('/api/order-management', orderManagementRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

function dispatchRoute(app, { method = 'POST', url, body = {}, headers = {} }) {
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
    req.query = {};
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
      if (!res.getHeader('content-type')) {
        res.setHeader('content-type', 'application/json');
      }
      resolve({ status: res.statusCode, headers: responseHeaders, body: payload });
      return res;
    };
    res.send = (payload) => {
      resolve({ status: res.statusCode, headers: responseHeaders, body: payload });
      return res;
    };
    res.end = (payload) => {
      resolve({ status: res.statusCode, headers: responseHeaders, body: payload });
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
  });
}

describe('Owner Cancel Customer Request (Validator & Routes)', () => {
  const app = createTestApp();

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };
  });

  describe('validateCancelRequestInput (utils)', () => {
    test.each([
      ['abc', {}, 'Mã yêu cầu không hợp lệ.'],
      ['0', {}, 'Mã yêu cầu không hợp lệ.'],
      ['-5', {}, 'Mã yêu cầu không hợp lệ.'],
      ['12abc', {}, 'Mã yêu cầu không hợp lệ.'],
      ['', {}, 'Mã yêu cầu không hợp lệ.'],
      ['10', { reason: 123 }, 'Lý do hủy yêu cầu không hợp lệ.'],
      ['10', { reason: 'a'.repeat(501) }, 'Lý do hủy yêu cầu không được vượt quá 500 ký tự.'],
    ])('rejects invalid input (%p, %p)', (id, body, expectedError) => {
      const result = validateCancelRequestInput(id, body);
      expect(result).toEqual({ isValid: false, error: expectedError });
    });

    test('accepts valid id with empty/omitted or trimmed reason', () => {
      expect(validateCancelRequestInput('15', {})).toEqual({
        isValid: true,
        value: { requestId: 15, reason: null },
      });
      expect(validateCancelRequestInput('15', { reason: '   ' })).toEqual({
        isValid: true,
        value: { requestId: 15, reason: null },
      });
      expect(validateCancelRequestInput('15', { reason: '  Khách đổi mẫu  ' })).toEqual({
        isValid: true,
        value: { requestId: 15, reason: 'Khách đổi mẫu' },
      });
    });

    test('evaluateCancelRequestEligibility allows DESIGNING without contract and blocks CONFIRMED/DRAFT/CONVERTED/SIGNED', () => {
      expect(evaluateCancelRequestEligibility({ status: 'DESIGNING' })).toEqual({
        canCancel: true,
        statusCode: 200,
        error: null,
      });
      expect(evaluateCancelRequestEligibility({ status: 'CONFIRMED' }).canCancel).toBe(false);
      expect(evaluateCancelRequestEligibility({ status: 'DRAFT' }).canCancel).toBe(false);
      expect(evaluateCancelRequestEligibility({ status: 'CONVERTED' }).canCancel).toBe(false);
      expect(
        evaluateCancelRequestEligibility({ status: 'DESIGNING' }, { status: 'SIGNED' }).canCancel
      ).toBe(false);
    });
  });

  describe('POST /api/sale-orders/requests/:id/cancel', () => {
    test('returns 403 Forbidden when caller is SALES instead of OWNER', async () => {
      mockAuthUser = { sub: 2, email: 'sale@fssims.com', role: 2, roleCode: 'SALES' };

      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/10/cancel',
        body: { reason: 'Test' },
      });

      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({
        status: 403,
        title: 'Forbidden',
        detail: 'Bạn không có quyền truy cập chức năng này.',
      });
      expect(cancelOrderRequest).not.toHaveBeenCalled();
    });

    test('returns 400 Problem Details when request id is invalid', async () => {
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/not-a-number/cancel',
        body: {},
      });

      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({
        status: 400,
        title: 'Bad Request',
        detail: 'Mã yêu cầu không hợp lệ.',
      });
      expect(cancelOrderRequest).not.toHaveBeenCalled();
    });

    test('returns 409 Problem Details when request cannot be cancelled', async () => {
      const err = new Error('Không thể hủy yêu cầu đã chuyển thành hợp đồng đã ký hoặc đơn hàng.');
      err.statusCode = 409;
      cancelOrderRequest.mockRejectedValue(err);

      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/cancel',
        body: { reason: 'Hủy' },
      });

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        status: 409,
        title: 'Conflict',
        detail: 'Không thể hủy yêu cầu đã chuyển thành hợp đồng đã ký hoặc đơn hàng.',
      });
    });

    test('returns 200 standardized success response when OWNER cancels request', async () => {
      cancelOrderRequest.mockResolvedValue({
        request_id: 55,
        request_code: 'RQ-20261124-0055',
        status: 'CANCELLED',
        reject_reason: 'Khách hủy đơn',
        items: [],
        images: [],
      });

      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/cancel',
        headers: { 'x-trace-id': 'trace-route-55' },
        body: { reason: 'Khách hủy đơn' },
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 200,
        message: 'Hủy yêu cầu khách hàng thành công.',
        data: {
          requestId: 55,
          requestCode: 'RQ-20261124-0055',
          status: 'CANCELLED',
          rejectReason: 'Khách hủy đơn',
        },
        instance: '/api/sale-orders/requests/55/cancel',
        traceId: 'trace-route-55',
      });
      expect(cancelOrderRequest).toHaveBeenCalledWith(55, {
        reason: 'Khách hủy đơn',
        cancelledBy: 'owner@fssims.com',
      });
    });
  });

  describe('POST /api/order-management/owner/requests/:id/cancel', () => {
    test('returns 200 standardized success response when OWNER cancels via order-management endpoint', async () => {
      cancelOrderRequest.mockResolvedValue({
        request_id: 77,
        request_code: 'RQ-20261124-0077',
        status: 'CANCELLED',
        items: [],
        images: [],
      });

      const res = await dispatchRoute(app, {
        url: '/api/order-management/owner/requests/77/cancel',
        body: {},
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 200,
        message: 'Hủy yêu cầu khách hàng thành công.',
        data: {
          requestId: 77,
          status: 'CANCELLED',
        },
      });
      expect(cancelOrderRequest).toHaveBeenCalledWith(77, {
        reason: null,
        cancelledBy: 'owner@fssims.com',
      });
    });
  });
});
