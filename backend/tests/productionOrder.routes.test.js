const express = require('express');
const { EventEmitter } = require('events');

let mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };

jest.mock('../src/middlewares/authMiddleware', () => ({
  authenticate: (req, _res, next) => {
    if (!mockAuthUser) {
      const { ApiError } = require('../src/utils/ApiError');
      return next(new ApiError(401, 'Yêu cầu xác thực. Vui lòng đăng nhập.'));
    }
    req.user = mockAuthUser;
    return next();
  },
  requireRole: (...allowed) => (req, _res, next) => {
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
  array: () => (_req, _res, next) => next(),
  single: () => (_req, _res, next) => next(),
}));

jest.mock('../src/models/ProductionOrderModel', () => ({
  findProductionOrderById: jest.fn(),
  getAllProductionOrders: jest.fn(),
  getWorkshopWorkers: jest.fn(),
  createProductionOrder: jest.fn(),
  updateProductionOrderStatus: jest.fn(),
  cancelProductionOrder: jest.fn(),
  getEligibleCustomerOrders: jest.fn(),
}));

jest.mock('../src/models/CustomerOrderModel', () => ({
  findOrderById: jest.fn(),
  ownerInspectOrder: jest.fn(),
}));

jest.mock('../src/models/CustomerOrderImageModel', () => ({
  CustomerOrderImage: {
    findAll: jest.fn(),
    destroy: jest.fn(),
    bulkCreate: jest.fn(),
  },
}));

const traceIdMiddleware = require('../src/middlewares/traceId');
const { errorHandler, notFoundHandler } = require('../src/middlewares/errorHandler');
const productionOrderRoutes = require('../src/routes/productionOrderRoutes');

const {
  findProductionOrderById,
  getWorkshopWorkers,
  createProductionOrder,
  updateProductionOrderStatus,
} = require('../src/models/ProductionOrderModel');

function createTestApp() {
  const app = express();
  app.use(traceIdMiddleware);
  app.use('/api/production-orders', productionOrderRoutes);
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

describe('Production Order Routes (Worker Assignment & Status Updates)', () => {
  const app = createTestApp();

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthUser = { sub: 1, email: 'owner@fssims.com', role: 1, roleCode: 'OWNER' };
  });

  test('POST /api/production-orders returns 201 and forwards the chosen worker', async () => {
    createProductionOrder.mockResolvedValue({ production_id: 501 });
    findProductionOrderById.mockResolvedValue({
      production_id: 501,
      production_code: 'PO-20261201-0001',
      production_type: 'CUSTOM',
      order_id: 77,
      status: 'IN_PROGRESS',
      assigned_to: 3,
      planned_start: '2026-12-01',
      planned_end: '2026-12-15',
    });

    const res = await dispatchRoute(app, {
      method: 'POST',
      url: '/api/production-orders',
      body: { order_id: 77, planned_start: '2026-12-01', planned_end: '2026-12-15', assigned_to: 3 },
    });

    expect(res.status).toBe(201);
    expect(createProductionOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 77,
        assignedTo: 3,
      })
    );
    expect(res.body.data).toEqual(
      expect.objectContaining({
        production_id: 501,
        assigned_to: 3,
        status: 'IN_PROGRESS',
      })
    );
  });

  test('GET /api/production-orders/staff-leaders returns workers with workload in the standard format', async () => {
    getWorkshopWorkers.mockResolvedValue([
      { user_account_id: 3, full_name: 'Lê Văn Hùng', active_order_count: 0 },
    ]);

    const res = await dispatchRoute(app, { method: 'GET', url: '/api/production-orders/staff-leaders' });

    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(
      expect.arrayContaining(['status', 'message', 'data', 'instance', 'traceId', 'timestamp'])
    );
    expect(res.body.data).toEqual([expect.objectContaining({ user_account_id: 3, active_order_count: 0 })]);
  });

  test('POST /api/production-orders returns 400 RFC7807 when required fields are missing', async () => {
    const res = await dispatchRoute(app, {
      method: 'POST',
      url: '/api/production-orders',
      body: { planned_start: '2026-12-01', planned_end: '2026-12-15' },
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(
      expect.objectContaining({
        status: 400,
        title: 'Bad Request',
        detail: expect.stringContaining('Vui lòng chọn đơn hàng'),
      })
    );
  });

  test('PATCH /api/production-orders/:id/status returns 200 on valid status update', async () => {
    findProductionOrderById.mockResolvedValue({ production_id: 501, status: 'IN_PROGRESS' });
    updateProductionOrderStatus.mockResolvedValue({
      production_id: 501,
      production_code: 'PO-20261201-0001',
      status: 'SUBMITTED',
      assigned_to: 3,
    });

    const res = await dispatchRoute(app, {
      method: 'PATCH',
      url: '/api/production-orders/501/status',
      body: { status: 'SUBMITTED' },
    });

    expect(res.status).toBe(200);
    expect(updateProductionOrderStatus).toHaveBeenCalledWith(501, 'SUBMITTED', 'owner@fssims.com');
    expect(res.body.data).toEqual(expect.objectContaining({ status: 'SUBMITTED' }));
  });

  test('PATCH /api/production-orders/:id/status returns 400 when trying to set COMPLETED directly', async () => {
    findProductionOrderById.mockResolvedValue({ production_id: 501, status: 'SUBMITTED' });

    const res = await dispatchRoute(app, {
      method: 'PATCH',
      url: '/api/production-orders/501/status',
      body: { status: 'COMPLETED' },
    });

    expect(res.status).toBe(400);
    expect(res.body.detail).toContain('Duyệt nghiệm thu');
  });

  test('PATCH /api/production-orders/:id/assign-leader returns 404 after removing manual staff assignment route', async () => {
    const res = await dispatchRoute(app, {
      method: 'PATCH',
      url: '/api/production-orders/501/assign-leader',
      body: { assigned_to: 3 },
    });

    expect(res.status).toBe(404);
  });

  test('POST /api/production-orders returns 403 for non-OWNER role', async () => {
    mockAuthUser = { sub: 2, email: 'sale@fssims.com', role: 2, roleCode: 'SALES' };

    const res = await dispatchRoute(app, {
      method: 'POST',
      url: '/api/production-orders',
      body: { order_id: 77, planned_start: '2026-12-01', planned_end: '2026-12-15' },
    });

    expect(res.status).toBe(403);
  });
});
