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
  convertRequestToOrder: jest.fn(),
  createSalesOrderRequest: jest.fn(),
  updateSalesOrderRequest: jest.fn(),
  updateDesignFile: jest.fn(),
  deleteDesignImage: jest.fn(),
  finalizeOrderRequestQuote: jest.fn(),
  submitOrderRequestDesignAndQuote: jest.fn(),
  updateOrderRequestByOwner: jest.fn(),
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
const { updateOrderRequestByOwner } = require('../src/models/SaleRequestModel');
const { validateOwnerUpdateRequestInput } = require('../src/utils/saleOrderValidator');

function createTestApp() {
  const app = express();
  app.use(traceIdMiddleware);
  app.use('/api/sale-orders', saleOrderRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

function dispatchRoute(app, { method = 'PUT', url, body = {}, headers = {} }) {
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

describe('Owner Update Customer Request (Validator & Route)', () => {
  const app = createTestApp();

  const validPayload = {
    contactName: 'Trần Văn Long',
    contactPhone: '0912345678',
    contactEmail: 'long@example.com',
    deliveryAddress: '123 Nguyễn Trãi, Hà Nội',
    title: 'Bộ bàn họp gỗ sồi cập nhật',
    description: 'Khách đổi sang chân thép sơn tĩnh điện',
    staffNote: 'Đã gọi lại cho khách sáng nay',
    budgetMin: 15000000,
    budgetMax: 25000000,
    expectedDate: '2026-12-30',
    items: [
      {
        requestItemId: 101,
        itemName: 'Bàn họp gỗ sồi 3m',
        categoryId: 1,
        roomId: 2,
        materialId: 3,
        colorId: 4,
        lengthCm: 300,
        widthCm: 120,
        heightCm: 76,
        quantity: 1,
        unitPrice: 18000000,
        description: 'Sơn PU mờ 2 lớp',
      },
      {
        requestItemId: null,
        itemName: 'Ghế chủ tọa',
        quantity: 2,
        unitPrice: 2500000,
        description: 'Bọc da công nghiệp',
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };
  });

  describe('validateOwnerUpdateRequestInput', () => {
    test.each([
      ['abc', validPayload, 'Mã yêu cầu không hợp lệ.'],
      ['10', { ...validPayload, contactName: 'A' }, 'Họ tên khách hàng phải từ 2 đến 150 ký tự.'],
      ['10', { ...validPayload, contactPhone: '123' }, 'Số điện thoại không hợp lệ (từ 7 đến 20 ký tự số).'],
      ['10', { ...validPayload, contactEmail: 'invalid-email' }, 'Địa chỉ email khách hàng không đúng định dạng.'],
      ['10', { ...validPayload, title: '  ' }, 'Tiêu đề đặt đóng là bắt buộc.'],
      [
        '10',
        { ...validPayload, budgetMin: 30000000, budgetMax: 20000000 },
        'Ngân sách tối đa phải lớn hơn hoặc bằng ngân sách tối thiểu.',
      ],
      ['10', { ...validPayload, expectedDate: '30-12-2026' }, 'Ngày mong muốn hoàn thiện không đúng định dạng (YYYY-MM-DD).'],
      ['10', { ...validPayload, items: [] }, 'Yêu cầu phải có ít nhất một sản phẩm.'],
      [
        '10',
        { ...validPayload, items: [{ itemName: 'Bàn', quantity: 0 }] },
        'Số lượng của Sản phẩm thứ 1 phải là số nguyên lớn hơn 0.',
      ],
      [
        '10',
        {
          ...validPayload,
          items: [
            { requestItemId: 101, itemName: 'A', quantity: 1 },
            { requestItemId: 101, itemName: 'B', quantity: 1 },
          ],
        },
        'Danh sách sản phẩm bị trùng lặp mã.',
      ],
    ])('rejects invalid input (%p)', (id, body, expectedError) => {
      expect(validateOwnerUpdateRequestInput(id, body)).toEqual({
        isValid: false,
        error: expectedError,
      });
    });

    test('normalizes valid payload preserving existing requestItemId and allowing null for new items', () => {
      const result = validateOwnerUpdateRequestInput('55', validPayload);
      expect(result.isValid).toBe(true);
      expect(result.value).toMatchObject({
        requestId: 55,
        contactName: 'Trần Văn Long',
        contactPhone: '0912345678',
        contactEmail: 'long@example.com',
        title: 'Bộ bàn họp gỗ sồi cập nhật',
        budgetMin: 15000000,
        budgetMax: 25000000,
        expectedDate: '2026-12-30',
        staffNote: 'Đã gọi lại cho khách sáng nay',
      });
      expect(result.value.items).toHaveLength(2);
      expect(result.value.items[0].requestItemId).toBe(101);
      expect(result.value.items[1].requestItemId).toBeNull();
    });
  });

  describe('PUT /api/sale-orders/requests/:id/owner-update', () => {
    test('returns 401 when unauthenticated', async () => {
      mockAuthUser = null;
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/owner-update',
        body: validPayload,
      });
      expect(res.status).toBe(401);
      expect(updateOrderRequestByOwner).not.toHaveBeenCalled();
    });

    test('returns 403 when non-OWNER role (SALES) calls endpoint', async () => {
      mockAuthUser = { sub: 2, email: 'sales@fssims.com', role: 2, roleCode: 'SALES' };
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/owner-update',
        body: validPayload,
      });
      expect(res.status).toBe(403);
      expect(updateOrderRequestByOwner).not.toHaveBeenCalled();
    });

    test('returns 400 RFC7807 Problem Details on invalid payload', async () => {
      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/owner-update',
        body: { ...validPayload, items: [] },
      });
      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({
        type: expect.stringContaining('/errors/bad-request'),
        title: 'Bad Request',
        status: 400,
        detail: 'Yêu cầu phải có ít nhất một sản phẩm.',
        instance: '/api/sale-orders/requests/55/owner-update',
      });
    });

    test('returns 200 standardized success response when OWNER updates request', async () => {
      updateOrderRequestByOwner.mockResolvedValue({
        request_id: 55,
        request_code: 'RQ-20261220-0055',
        order_type: 'CUSTOM',
        status: 'DESIGNING',
        contact_name: 'Trần Văn Long',
        contact_phone: '0912345678',
        contact_email: 'long@example.com',
        delivery_address: '123 Nguyễn Trãi, Hà Nội',
        title: 'Bộ bàn họp gỗ sồi cập nhật',
        description: 'Khách đổi sang chân thép sơn tĩnh điện',
        staff_note: 'Đã gọi lại cho khách sáng nay',
        budget_min: 15000000,
        budget_max: 25000000,
        expected_date: '2026-12-30',
        items: [
          {
            request_item_id: 101,
            item_name: 'Bàn họp gỗ sồi 3m',
            quantity: 1,
            unit_price: 18000000,
            description: 'Sơn PU mờ 2 lớp',
            images: [],
          },
        ],
        images: [],
      });

      const res = await dispatchRoute(app, {
        url: '/api/sale-orders/requests/55/owner-update',
        headers: { 'x-trace-id': 'trace-owner-edit-55' },
        body: validPayload,
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 200,
        message: 'Cập nhật thông tin chi tiết yêu cầu thành công.',
        data: {
          requestId: 55,
          requestCode: 'RQ-20261220-0055',
          title: 'Bộ bàn họp gỗ sồi cập nhật',
          contactName: 'Trần Văn Long',
          staffNote: 'Đã gọi lại cho khách sáng nay',
        },
        instance: '/api/sale-orders/requests/55/owner-update',
        traceId: 'trace-owner-edit-55',
      });
      expect(updateOrderRequestByOwner).toHaveBeenCalledWith(
        55,
        expect.objectContaining({
          updatedBy: 'owner@fssims.com',
          title: 'Bộ bàn họp gỗ sồi cập nhật',
        })
      );
    });
  });
});
