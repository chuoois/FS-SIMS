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
  array: () => (req, res, next) => next(),
}));

jest.mock('../src/models/SaleRequestModel', () => ({
  getRequestsWithPagination: jest.fn(),
  findRequestById: jest.fn(),
  convertRequestToContract: jest.fn(),
  createSalesOrderRequest: jest.fn(),
  updateSalesOrderRequest: jest.fn(),
  updateDesignFile: jest.fn(),
  deleteDesignImage: jest.fn(),
  finalizeOrderRequestQuote: jest.fn(),
  submitOrderRequestDesignAndQuote: jest.fn(),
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
const {
  finalizeOrderRequestQuote,
  submitOrderRequestDesignAndQuote,
} = require('../src/models/SaleRequestModel');
const {
  validateFinalizeQuoteInput,
  validateSubmitDesignAndQuoteInput,
  calculateQuotedPrice,
} = require('../src/utils/saleOrderValidator');

function createTestApp() {
  const app = express();
  app.use(traceIdMiddleware);
  app.use('/api/sale-orders', saleOrderRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

function dispatchRoute(app, { method = 'PATCH', url, body = {}, headers = {} }) {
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

describe('Owner Finalize Request Quote (Validator & Route)', () => {
  const app = createTestApp();

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };
  });

  describe('validateFinalizeQuoteInput & calculateQuotedPrice', () => {
    test('calculates total quoted price accurately from item unit prices and quantities', () => {
      expect(
        calculateQuotedPrice([
          { unitPrice: 12000000, quantity: 1 },
          { unit_price: 3500000, quantity: 2 },
        ])
      ).toBe(19000000);
    });

    test.each([
      ['abc', { items: [{ requestItemId: 1, unitPrice: 500000 }] }, 'Mã yêu cầu không hợp lệ.'],
      ['10', { items: [] }, 'Vui lòng cung cấp danh sách đơn giá chốt cho từng sản phẩm.'],
      ['10', { items: [{ requestItemId: 'bad', unitPrice: 500000 }] }, 'Sản phẩm thứ 1 có mã không hợp lệ.'],
      [
        '10',
        {
          items: [
            { requestItemId: 1, unitPrice: 500000 },
            { requestItemId: 1, unitPrice: 600000 },
          ],
        },
        'Danh sách sản phẩm chốt giá bị trùng lặp.',
      ],
      ['10', { items: [{ requestItemId: 1, unitPrice: '' }] }, 'Vui lòng nhập đơn giá chốt cho sản phẩm thứ 1.'],
      ['10', { items: [{ requestItemId: 1, unitPrice: 0 }] }, 'Đơn giá chốt cho sản phẩm thứ 1 phải lớn hơn 0.'],
      [
        '10',
        { items: [{ requestItemId: 1, unitPrice: 500000 }], note: 'x'.repeat(501) },
        'Ghi chú chốt giá không được vượt quá 500 ký tự.',
      ],
    ])('rejects invalid input (%p, %p)', (id, body, expectedError) => {
      expect(validateFinalizeQuoteInput(id, body)).toEqual({
        isValid: false,
        error: expectedError,
      });
    });

    test('normalizes camelCase/snake_case items and trimmed note', () => {
      expect(
        validateFinalizeQuoteInput('15', {
          items: [
            { request_item_id: '101', unit_price: '12500000' },
            { requestItemId: 102, unitPrice: 4000000 },
          ],
          note: '  Khách đồng ý chất liệu gỗ gõ đỏ  ',
        })
      ).toEqual({
        isValid: true,
        value: {
          requestId: 15,
          items: [
            { requestItemId: 101, unitPrice: 12500000 },
            { requestItemId: 102, unitPrice: 4000000 },
          ],
          note: 'Khách đồng ý chất liệu gỗ gõ đỏ',
        },
      });
    });
  });

  describe('PATCH /api/sale-orders/requests/:id/quote', () => {
    test('returns 401 when unauthenticated', async () => {
      mockAuthUser = null;
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/quote',
        body: { items: [{ requestItemId: 1, unitPrice: 1000000 }] },
      });

      expect(res.status).toBe(401);
      expect(finalizeOrderRequestQuote).not.toHaveBeenCalled();
    });

    test('returns 403 when non-OWNER role (SALES) calls finalize quote', async () => {
      mockAuthUser = { sub: 2, email: 'sales@fssims.com', role: 2, roleCode: 'SALES' };
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/quote',
        body: { items: [{ requestItemId: 1, unitPrice: 1000000 }] },
      });

      expect(res.status).toBe(403);
      expect(finalizeOrderRequestQuote).not.toHaveBeenCalled();
    });

    test('returns 400 RFC7807 Problem Details when payload is invalid', async () => {
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/quote',
        body: { items: [{ requestItemId: 1, unitPrice: 0 }] },
      });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        status: 400,
        title: 'Bad Request',
        detail: 'Đơn giá chốt cho sản phẩm thứ 1 phải lớn hơn 0.',
      });
    });

    test('returns 200 standardized success response when OWNER finalizes quote', async () => {
      finalizeOrderRequestQuote.mockResolvedValue({
        request_id: 55,
        request_code: 'RQ-20261130-0055',
        order_type: 'CUSTOM',
        status: 'CONFIRMED',
        quoted_price: 22000000,
        quoted_at: '2026-11-30T16:10:00.000Z',
        staff_note: 'Đã chốt với khách',
        items: [{ request_item_id: 1, item_name: 'Tủ áo', quantity: 1, unit_price: 22000000, images: [] }],
        images: [],
      });

      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/quote',
        headers: { 'x-trace-id': 'trace-quote-route-55' },
        body: {
          items: [{ requestItemId: 1, unitPrice: 22000000 }],
          note: 'Đã chốt với khách',
        },
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 200,
        message: 'Chốt giá cuối cùng cho yêu cầu thành công.',
        data: {
          requestId: 55,
          requestCode: 'RQ-20261130-0055',
          status: 'CONFIRMED',
          quotedPrice: 22000000,
          staffNote: 'Đã chốt với khách',
        },
        instance: '/api/sale-orders/requests/55/quote',
        traceId: 'trace-quote-route-55',
      });
      expect(finalizeOrderRequestQuote).toHaveBeenCalledWith(55, {
        items: [{ requestItemId: 1, unitPrice: 22000000 }],
        note: 'Đã chốt với khách',
        quotedBy: 'owner@fssims.com',
      });
    });
  });

  describe('validateSubmitDesignAndQuoteInput & PATCH /api/sale-orders/requests/:id/submit-design-quote', () => {
    test('validates missing descriptions, missing file mappings, and normalizes multipart payload', () => {
      expect(
        validateSubmitDesignAndQuoteInput('55', {
          items: JSON.stringify([{ requestItemId: 101, description: '', unitPrice: 12000000 }]),
        })
      ).toEqual({
        isValid: false,
        error: 'Vui lòng nhập mô tả quy cách kỹ thuật cho sản phẩm thứ 1.',
      });

      expect(
        validateSubmitDesignAndQuoteInput(
          '55',
          {
            items: JSON.stringify([{ requestItemId: 101, description: 'Gỗ sồi PU mờ', unitPrice: 12000000 }]),
            file_item_ids: JSON.stringify([999]),
          },
          [{ path: 'https://cdn/a.jpg' }]
        )
      ).toEqual({
        isValid: false,
        error: 'File bản vẽ thứ 1 không gắn với sản phẩm hợp lệ.',
      });

      expect(
        validateSubmitDesignAndQuoteInput(
          '55',
          {
            items: JSON.stringify([{ requestItemId: 101, description: ' Gỗ sồi PU mờ ', unitPrice: '12000000' }]),
            file_item_ids: JSON.stringify([101]),
            note: ' Đã chốt ',
          },
          [{ path: 'https://cdn/a.jpg' }]
        )
      ).toEqual({
        isValid: true,
        value: {
          requestId: 55,
          items: [{ requestItemId: 101, description: 'Gỗ sồi PU mờ', unitPrice: 12000000 }],
          fileItemIds: [101],
          note: 'Đã chốt',
        },
      });
    });

    test('returns 403 for SALES and 200 standardized DTO for OWNER', async () => {
      mockAuthUser = { sub: 2, email: 'sales@fssims.com', role: 2, roleCode: 'SALES' };
      const forbiddenRes = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/submit-design-quote',
        body: { items: [{ requestItemId: 101, description: 'Gỗ sồi', unitPrice: 12000000 }] },
      });
      expect(forbiddenRes.status).toBe(403);

      mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };
      submitOrderRequestDesignAndQuote.mockResolvedValue({
        request_id: 55,
        request_code: 'RQ-20261130-0055',
        order_type: 'CUSTOM',
        status: 'CONFIRMED',
        quoted_price: 12000000,
        quoted_at: '2026-11-30T16:25:00.000Z',
        staff_note: 'Đã thống nhất',
        items: [{ request_item_id: 101, item_name: 'Bàn ăn', quantity: 1, unit_price: 12000000, description: 'Gỗ sồi', images: [] }],
        images: [],
      });

      const okRes = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/submit-design-quote',
        body: {
          items: JSON.stringify([{ requestItemId: 101, description: 'Gỗ sồi', unitPrice: 12000000 }]),
          note: 'Đã thống nhất',
        },
      });
      expect(okRes.status).toBe(200);
      expect(okRes.body).toMatchObject({
        status: 200,
        message: 'Đã gửi bản thiết kế và chốt giá cuối cùng sang Sales thành công.',
        data: {
          requestId: 55,
          status: 'CONFIRMED',
          quotedPrice: 12000000,
        },
      });
    });
  });
});
