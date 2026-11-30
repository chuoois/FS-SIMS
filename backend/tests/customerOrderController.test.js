// =========================================================
// customerOrderController.test.js
// Unit Tests cho Customer Order Controller
// Controller: src/controllers/customerOrderController.js
// Các hàm được test: getMyOrders | getMyOrderById | getMyOrderRequestById
// =========================================================

jest.mock('../src/models/CustomerOrderModel', () => ({
  getCustomerOrdersWithPagination: jest.fn(),
  findCustomerOrderById: jest.fn(),
  findCustomerOrderRequestById: jest.fn(),
}));

jest.mock('../src/utils/saleOrderValidator', () => ({
  toOrderDTO: jest.fn(),
}));

const {
  getCustomerOrdersWithPagination,
  findCustomerOrderById,
  findCustomerOrderRequestById,
} = require('../src/models/CustomerOrderModel');
const { toOrderDTO } = require('../src/utils/saleOrderValidator');
const { ApiError } = require('../src/utils/ApiError');
const {
  getMyOrders,
  getMyOrderById,
  getMyOrderRequestById,
} = require('../src/controllers/customerOrderController');

// ── Helpers ──────────────────────────────────────────────
function createResponse() {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

function createRequest(overrides = {}) {
  return {
    user: { sub: '9' },
    query: {},
    params: {},
    originalUrl: '/api/customer-orders',
    traceId: 'trace-customer-order-test',
    ...overrides,
  };
}

function expectApiError(next, statusCode, detail) {
  expect(next).toHaveBeenCalledTimes(1);
  expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
  expect(next.mock.calls[0][0]).toMatchObject({ statusCode, detail });
}

// ── Test Suites ───────────────────────────────────────────
describe('customerOrderController', () => {
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    next = jest.fn();
  });

  // ══════════════════════════════════════════════════════
  // 1. getMyOrders
  // ══════════════════════════════════════════════════════
  describe('getMyOrders', () => {
    test('UTCID01 - Returns mixed ORDER and REQUEST list with pagination metadata', async () => {
      const order = { order_id: 21 };
      const request = {
        request_id: 34,
        request_code: 'REQ-34',
        order_type: 'READY',
        title: 'Cart request',
        items: [{
          request_item_id: 1,
          item_name: 'Table',
          quantity: 2,
          unit_price: 1500,
        }],
      };
      getCustomerOrdersWithPagination.mockResolvedValue({
        orders: [
          { recordType: 'ORDER', record: order },
          { recordType: 'REQUEST', record: request },
        ],
        totalItems: 2,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      });
      toOrderDTO.mockReturnValue({ orderId: 21 });
      const req = createRequest({ query: { page: '1', limit: '10' } });
      const res = createResponse();

      await getMyOrders(req, res, next);

      expect(getCustomerOrdersWithPagination).toHaveBeenCalledWith(9, {
        page: '1',
        limit: '10',
      });
      expect(toOrderDTO).toHaveBeenCalledWith(order);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        status: 200,
        message: 'Lấy danh sách đơn hàng của bạn thành công',
        data: [
          { orderId: 21 },
          {
            requestId: 34,
            requestCode: 'REQ-34',
            orderType: 'READY',
            title: 'Cart request',
            description: undefined,
            contactName: undefined,
            contactPhone: undefined,
            deliveryAddress: undefined,
            status: undefined,
            expectedDate: undefined,
            budgetMin: undefined,
            budgetMax: undefined,
            quotedPrice: undefined,
            totalAmount: 3000,
            rejectReason: undefined,
            createdAt: undefined,
            items: [{
              requestItemId: 1,
              itemName: 'Table',
              quantity: 2,
              unitPrice: 1500,
              description: undefined,
              lengthCm: undefined,
              widthCm: undefined,
              heightCm: undefined,
            }],
          },
        ],
        meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
        instance: '/api/customer-orders',
        traceId: 'trace-customer-order-test',
        timestamp: expect.any(String),
      }));
      expect(next).not.toHaveBeenCalled();
    });

    test('UTCID02 - Rejects when user is undefined (unauthenticated)', async () => {
      await getMyOrders(createRequest({ user: undefined }), createResponse(), next);

      expectApiError(next, 401, 'Tài khoản khách hàng không hợp lệ.');
      expect(getCustomerOrdersWithPagination).not.toHaveBeenCalled();
    });

    test('UTCID03 - Rejects when user.sub is a non-numeric string', async () => {
      await getMyOrders(createRequest({ user: { sub: 'abc' } }), createResponse(), next);

      expectApiError(next, 401, 'Tài khoản khách hàng không hợp lệ.');
      expect(getCustomerOrdersWithPagination).not.toHaveBeenCalled();
    });

    test('UTCID04 - Rejects when user.sub is zero or negative', async () => {
      await getMyOrders(createRequest({ user: { sub: '0' } }), createResponse(), next);

      expectApiError(next, 401, 'Tài khoản khách hàng không hợp lệ.');
      expect(getCustomerOrdersWithPagination).not.toHaveBeenCalled();
    });

    test('UTCID05 - Returns empty list gracefully when no orders exist', async () => {
      getCustomerOrdersWithPagination.mockResolvedValue({
        orders: [],
        totalItems: 0,
        totalPages: 0,
        currentPage: 1,
        itemsPerPage: 10,
      });
      const res = createResponse();

      await getMyOrders(createRequest(), res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        status: 200,
        message: 'Lấy danh sách đơn hàng của bạn thành công',
        data: [],
        meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }));
      expect(next).not.toHaveBeenCalled();
    });

    test('UTCID06 - Passes model errors to error middleware without exposing internal details', async () => {
      const error = new Error('database unavailable');
      getCustomerOrdersWithPagination.mockRejectedValue(error);

      await getMyOrders(createRequest(), createResponse(), next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy đơn hàng của bạn.');
      expect(next.mock.calls[0][0].cause).toBe(error);
    });
  });

  // ══════════════════════════════════════════════════════
  // 2. getMyOrderRequestById
  // ══════════════════════════════════════════════════════
  describe('getMyOrderRequestById', () => {
    test('UTCID01 - Rejects when request ID is zero (non-positive)', async () => {
      await getMyOrderRequestById(
        createRequest({ params: { id: '0' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 400, 'Mã yêu cầu không hợp lệ.');
      expect(findCustomerOrderRequestById).not.toHaveBeenCalled();
    });

    test('UTCID02 - Rejects when request ID is non-numeric', async () => {
      await getMyOrderRequestById(
        createRequest({ params: { id: 'abc' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 400, 'Mã yêu cầu không hợp lệ.');
      expect(findCustomerOrderRequestById).not.toHaveBeenCalled();
    });

    test('UTCID03 - Rejects when customer account is invalid (user undefined)', async () => {
      await getMyOrderRequestById(
        createRequest({ user: undefined, params: { id: '34' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 401, 'Tài khoản khách hàng không hợp lệ.');
      expect(findCustomerOrderRequestById).not.toHaveBeenCalled();
    });

    test('UTCID04 - Returns the request in the standardized response format', async () => {
      const request = { request_id: 34, request_code: 'REQ-34', title: 'Custom table' };
      findCustomerOrderRequestById.mockResolvedValue(request);
      const req = createRequest({
        params: { id: '34' },
        originalUrl: '/api/customer-orders/requests/34',
      });
      const res = createResponse();

      await getMyOrderRequestById(req, res, next);

      expect(findCustomerOrderRequestById).toHaveBeenCalledWith(34, 9);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        status: 200,
        message: 'Lấy chi tiết yêu cầu thành công',
        data: expect.objectContaining({ requestId: 34, requestCode: 'REQ-34' }),
        instance: '/api/customer-orders/requests/34',
        traceId: 'trace-customer-order-test',
        timestamp: expect.any(String),
      }));
      expect(next).not.toHaveBeenCalled();
    });

    test('UTCID05 - Forwards missing request to 404 error middleware', async () => {
      findCustomerOrderRequestById.mockResolvedValue(null);

      await getMyOrderRequestById(
        createRequest({ params: { id: '34' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 404, 'Không tìm thấy yêu cầu.');
    });

    test('UTCID06 - Passes DB errors to 500 error middleware', async () => {
      const error = new Error('DB error');
      findCustomerOrderRequestById.mockRejectedValue(error);

      await getMyOrderRequestById(
        createRequest({ params: { id: '34' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy chi tiết yêu cầu.');
      expect(next.mock.calls[0][0].cause).toBe(error);
    });
  });

  // ══════════════════════════════════════════════════════
  // 3. getMyOrderById
  // ══════════════════════════════════════════════════════
  describe('getMyOrderById', () => {
    test('UTCID01 - Rejects when order ID is non-numeric', async () => {
      await getMyOrderById(
        createRequest({ params: { id: 'invalid' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 400, 'Mã đơn hàng không hợp lệ.');
      expect(findCustomerOrderById).not.toHaveBeenCalled();
    });

    test('UTCID02 - Rejects when order ID is zero', async () => {
      await getMyOrderById(
        createRequest({ params: { id: '0' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 400, 'Mã đơn hàng không hợp lệ.');
      expect(findCustomerOrderById).not.toHaveBeenCalled();
    });

    test('UTCID03 - Rejects when customer account is invalid (non-numeric sub)', async () => {
      await getMyOrderById(
        createRequest({ user: { sub: 'xyz' }, params: { id: '21' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 401, 'Tài khoản khách hàng không hợp lệ.');
      expect(findCustomerOrderById).not.toHaveBeenCalled();
    });

    test('UTCID04 - Returns the order in the standardized response format', async () => {
      const order = { order_id: 21 };
      findCustomerOrderById.mockResolvedValue(order);
      toOrderDTO.mockReturnValue({ orderId: 21 });
      const req = createRequest({
        params: { id: '21' },
        originalUrl: '/api/customer-orders/21',
      });
      const res = createResponse();

      await getMyOrderById(req, res, next);

      expect(findCustomerOrderById).toHaveBeenCalledWith(21, 9);
      expect(toOrderDTO).toHaveBeenCalledWith(order);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        status: 200,
        message: 'Lấy chi tiết đơn hàng thành công',
        data: { orderId: 21 },
        instance: '/api/customer-orders/21',
        traceId: 'trace-customer-order-test',
        timestamp: expect.any(String),
      }));
      expect(next).not.toHaveBeenCalled();
    });

    test('UTCID05 - Forwards missing order to 404 error middleware', async () => {
      findCustomerOrderById.mockResolvedValue(null);

      await getMyOrderById(
        createRequest({ params: { id: '21' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 404, 'Không tìm thấy đơn hàng.');
    });

    test('UTCID06 - Passes DB errors to 500 error middleware', async () => {
      const error = new Error('connection refused');
      findCustomerOrderById.mockRejectedValue(error);

      await getMyOrderById(
        createRequest({ params: { id: '21' } }),
        createResponse(),
        next,
      );

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy chi tiết đơn hàng.');
      expect(next.mock.calls[0][0].cause).toBe(error);
    });
  });
});
