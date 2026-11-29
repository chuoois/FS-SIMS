// =========================================================
// leaderStaffController.test.js
// Unit Tests cho Leader Staff Controller
// Controller: src/controllers/leaderStaffController.js
// Các hàm được test:
//   getLeaderOrders | getLeaderOrderDetail | leaderAccept
//   leaderProgress  | leaderSubmit
// =========================================================

jest.mock('../src/models/CustomerOrderModel', () => ({
  getOrdersForLeader: jest.fn(),
  findOrderById: jest.fn(),
  leaderAcceptOrder: jest.fn(),
  leaderUpdateProgress: jest.fn(),
  leaderSubmitInspection: jest.fn(),
}));

jest.mock('../src/utils/orderManagementValidator', () => ({
  toOrderManagementDTO: jest.fn((val) => val),
}));

const {
  getOrdersForLeader,
  findOrderById,
  leaderAcceptOrder,
  leaderUpdateProgress,
  leaderSubmitInspection,
} = require('../src/models/CustomerOrderModel');

const {
  getLeaderOrders,
  getLeaderOrderDetail,
  leaderAccept,
  leaderProgress,
  leaderSubmit,
} = require('../src/controllers/leaderStaffController');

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
    user: { user_account_id: 12 },
    query: {},
    params: {},
    body: {},
    ...overrides,
  };
}

// ── Test Suites ───────────────────────────────────────────
describe('leaderStaffController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ══════════════════════════════════════════════════════
  // 1. getLeaderOrders
  // ══════════════════════════════════════════════════════
  describe('getLeaderOrders', () => {
    test('UTCID01 - Valid leader (user_account_id) with assigned orders and all query params', async () => {
      const mockResult = {
        orders: [{ orderId: 101, status: 'CONFIRMED' }],
        totalItems: 11,
        totalPages: 3,
        currentPage: 2,
        itemsPerPage: 5,
      };
      getOrdersForLeader.mockResolvedValue(mockResult);

      const req = createRequest({
        query: { search: 'ORD', status: 'CONFIRMED', page: '2', limit: '5' },
      });
      const res = createResponse();

      await getLeaderOrders(req, res);

      expect(getOrdersForLeader).toHaveBeenCalledWith(12, {
        search: 'ORD',
        status: 'CONFIRMED',
        page: '2',
        limit: '5',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Lấy danh sách đơn hàng sản xuất thành công',
        orders: mockResult.orders,
        pagination: {
          totalItems: 11,
          totalPages: 3,
          currentPage: 2,
          itemsPerPage: 5,
        },
      });
    });

    test('UTCID02 - Valid leader (user.sub) with omitted query params returns empty list', async () => {
      getOrdersForLeader.mockResolvedValue({
        orders: undefined,
        totalItems: 0,
        totalPages: 0,
        currentPage: 1,
        itemsPerPage: 10,
      });

      const req = createRequest({
        user: { sub: 99 },
        query: {},
      });
      const res = createResponse();

      await getLeaderOrders(req, res);

      expect(getOrdersForLeader).toHaveBeenCalledWith(99, {
        search: undefined,
        status: undefined,
        page: 1,
        limit: 10,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Lấy danh sách đơn hàng sản xuất thành công',
        orders: [],
        pagination: {
          totalItems: 0,
          totalPages: 0,
          currentPage: 1,
          itemsPerPage: 10,
        },
      });
    });

    test('UTCID03 - Only IN_PRODUCTION orders returned when status filter applied', async () => {
      const mockResult = {
        orders: [{ orderId: 55, status: 'IN_PRODUCTION' }],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };
      getOrdersForLeader.mockResolvedValue(mockResult);

      const req = createRequest({ query: { status: 'IN_PRODUCTION' } });
      const res = createResponse();

      await getLeaderOrders(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        orders: [{ orderId: 55, status: 'IN_PRODUCTION' }],
      }));
    });

    test('UTCID04 - Database throws unexpected error returns 500', async () => {
      getOrdersForLeader.mockRejectedValue(new Error('DB connection lost'));

      const req = createRequest();
      const res = createResponse();

      await getLeaderOrders(req, res);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Lỗi máy chủ khi lấy danh sách đơn của Tổ trưởng',
        error: 'DB connection lost',
      });
    });
  });

  // ══════════════════════════════════════════════════════
  // 2. getLeaderOrderDetail
  // ══════════════════════════════════════════════════════
  describe('getLeaderOrderDetail', () => {
    test('UTCID01 - Order ID param is non-numeric returns 400', async () => {
      const req = createRequest({ params: { id: 'abc' } });
      const res = createResponse();

      await getLeaderOrderDetail(req, res);

      expect(findOrderById).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID02 - Order ID param is zero (non-positive) returns 400', async () => {
      const req = createRequest({ params: { id: '0' } });
      const res = createResponse();

      await getLeaderOrderDetail(req, res);

      expect(findOrderById).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID03 - Order does not exist in database returns 404', async () => {
      findOrderById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await getLeaderOrderDetail(req, res);

      expect(findOrderById).toHaveBeenCalledWith(999);
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Không tìm thấy đơn hàng.',
      });
    });

    test('UTCID04 - Order exists with status IN_PRODUCTION returns 200 with detail', async () => {
      const mockOrder = { orderId: 101, status: 'IN_PRODUCTION' };
      findOrderById.mockResolvedValue(mockOrder);

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await getLeaderOrderDetail(req, res);

      expect(findOrderById).toHaveBeenCalledWith(101);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Lấy chi tiết đơn hàng sản xuất thành công',
        order: mockOrder,
      });
    });

    test('UTCID05 - Database throws query timeout error returns 500', async () => {
      findOrderById.mockRejectedValue(new Error('Query timeout'));

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await getLeaderOrderDetail(req, res);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Lỗi máy chủ khi lấy chi tiết đơn hàng',
        error: 'Query timeout',
      });
    });
  });

  // ══════════════════════════════════════════════════════
  // 3. leaderAccept
  // ══════════════════════════════════════════════════════
  describe('leaderAccept', () => {
    test('UTCID01 - Order ID param is zero (non-positive) returns 400', async () => {
      const req = createRequest({ params: { id: '0' } });
      const res = createResponse();

      await leaderAccept(req, res);

      expect(leaderAcceptOrder).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID02 - Order ID param is non-numeric returns 400', async () => {
      const req = createRequest({ params: { id: 'xyz' } });
      const res = createResponse();

      await leaderAccept(req, res);

      expect(leaderAcceptOrder).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID03 - Order is CONFIRMED and assigned to leader — accepts successfully', async () => {
      const mockOrder = { orderId: 101, status: 'IN_PRODUCTION' };
      leaderAcceptOrder.mockResolvedValue(mockOrder);

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await leaderAccept(req, res);

      expect(leaderAcceptOrder).toHaveBeenCalledWith(101, 12);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Tiếp nhận đơn hàng vào sản xuất thành công',
        order: mockOrder,
      });
    });

    test('UTCID04 - Order status is not CONFIRMED — returns 400 business error', async () => {
      leaderAcceptOrder.mockRejectedValue(
        new Error('Chỉ có thể tiếp nhận đơn hàng đang ở trạng thái Chờ tiếp nhận (CONFIRMED).')
      );

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await leaderAccept(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Chỉ có thể tiếp nhận đơn hàng đang ở trạng thái Chờ tiếp nhận (CONFIRMED).',
        error: 'Chỉ có thể tiếp nhận đơn hàng đang ở trạng thái Chờ tiếp nhận (CONFIRMED).',
      });
    });

    test('UTCID05 - Leader not assigned to this order — returns 400 permission error', async () => {
      leaderAcceptOrder.mockRejectedValue(
        new Error('Bạn không có quyền tiếp nhận đơn hàng này.')
      );

      const req = createRequest({ params: { id: '202' } });
      const res = createResponse();

      await leaderAccept(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Bạn không có quyền tiếp nhận đơn hàng này.',
        error: 'Bạn không có quyền tiếp nhận đơn hàng này.',
      });
    });
  });

  // ══════════════════════════════════════════════════════
  // 4. leaderProgress
  // ══════════════════════════════════════════════════════
  describe('leaderProgress', () => {
    test('UTCID01 - Order ID param is zero (non-positive) returns 400', async () => {
      const req = createRequest({ params: { id: '0' } });
      const res = createResponse();

      await leaderProgress(req, res);

      expect(leaderUpdateProgress).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID02 - Order is IN_PRODUCTION and progress is updated with note field', async () => {
      const mockOrder = { orderId: 101, status: 'IN_PRODUCTION', workshopNote: 'Gia công hoàn tất 80%' };
      leaderUpdateProgress.mockResolvedValue(mockOrder);

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Gia công hoàn tất 80%', isCompleted: false },
      });
      const res = createResponse();

      await leaderProgress(req, res);

      expect(leaderUpdateProgress).toHaveBeenCalledWith(101, 12, {
        note: 'Gia công hoàn tất 80%',
        isCompleted: false,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Cập nhật tiến độ sản xuất thành công',
        order: mockOrder,
      });
    });

    test('UTCID03 - Uses progressNote as fallback when note is absent', async () => {
      const mockOrder = { orderId: 101, status: 'IN_PRODUCTION' };
      leaderUpdateProgress.mockResolvedValue(mockOrder);

      const req = createRequest({
        params: { id: '101' },
        body: { progressNote: 'Fallback note', isCompleted: true },
      });
      const res = createResponse();

      await leaderProgress(req, res);

      expect(leaderUpdateProgress).toHaveBeenCalledWith(101, 12, {
        note: 'Fallback note',
        isCompleted: true,
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('UTCID04 - Marks order as completed (isCompleted: true)', async () => {
      const mockOrder = { orderId: 101, status: 'IN_PRODUCTION', isCompleted: true };
      leaderUpdateProgress.mockResolvedValue(mockOrder);

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Hoàn thành', isCompleted: true },
      });
      const res = createResponse();

      await leaderProgress(req, res);

      expect(leaderUpdateProgress).toHaveBeenCalledWith(101, 12, {
        note: 'Hoàn thành',
        isCompleted: true,
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('UTCID05 - Order status is invalid or not IN_PRODUCTION returns 400', async () => {
      leaderUpdateProgress.mockRejectedValue(
        new Error('Đơn hàng không ở trạng thái sản xuất.')
      );

      const req = createRequest({
        params: { id: '101' },
        body: { progressNote: 'Test note' },
      });
      const res = createResponse();

      await leaderProgress(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Đơn hàng không ở trạng thái sản xuất.',
        error: 'Đơn hàng không ở trạng thái sản xuất.',
      });
    });

    test('UTCID06 - Unexpected server error returns 400 with error message', async () => {
      leaderUpdateProgress.mockRejectedValue(new Error('Unexpected DB failure'));

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Test' },
      });
      const res = createResponse();

      await leaderProgress(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Unexpected DB failure',
        error: 'Unexpected DB failure',
      });
    });
  });

  // ══════════════════════════════════════════════════════
  // 5. leaderSubmit
  // ══════════════════════════════════════════════════════
  describe('leaderSubmit', () => {
    test('UTCID01 - Order ID param is non-numeric returns 400', async () => {
      const req = createRequest({ params: { id: 'invalid' } });
      const res = createResponse();

      await leaderSubmit(req, res);

      expect(leaderSubmitInspection).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID02 - Order ID param is zero (non-positive) returns 400', async () => {
      const req = createRequest({ params: { id: '0' } });
      const res = createResponse();

      await leaderSubmit(req, res);

      expect(leaderSubmitInspection).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Mã đơn hàng không hợp lệ.',
      });
    });

    test('UTCID03 - Order is IN_PRODUCTION with valid inspection images — submits successfully', async () => {
      const mockOrder = {
        orderId: 101,
        status: 'UNDER_INSPECTION',
        inspectionImages: ['img1.png'],
      };
      leaderSubmitInspection.mockResolvedValue(mockOrder);

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Đã xong, mời Chủ xưởng nghiệm thu', images: ['img1.png'] },
      });
      const res = createResponse();

      await leaderSubmit(req, res);

      expect(leaderSubmitInspection).toHaveBeenCalledWith(101, 12, {
        note: 'Đã xong, mời Chủ xưởng nghiệm thu',
        images: ['img1.png'],
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Đã gửi yêu cầu nghiệm thu lên Chủ xưởng thành công',
        order: mockOrder,
      });
    });

    test('UTCID04 - Submits re-inspection after owner rejection with empty images array', async () => {
      const mockOrder = {
        orderId: 101,
        status: 'UNDER_INSPECTION',
        inspectionImages: [],
      };
      leaderSubmitInspection.mockResolvedValue(mockOrder);

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Đã khắc phục xong', images: [] },
      });
      const res = createResponse();

      await leaderSubmit(req, res);

      expect(leaderSubmitInspection).toHaveBeenCalledWith(101, 12, {
        note: 'Đã khắc phục xong',
        images: [],
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Đã gửi yêu cầu nghiệm thu lên Chủ xưởng thành công',
        order: mockOrder,
      });
    });

    test('UTCID05 - Order is not in IN_PRODUCTION status — returns 400 business error', async () => {
      leaderSubmitInspection.mockRejectedValue(
        new Error('Chỉ có thể gửi nghiệm thu khi đơn hàng đang trong tiến trình sản xuất (IN_PRODUCTION).')
      );

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Gửi duyệt', images: [] },
      });
      const res = createResponse();

      await leaderSubmit(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Chỉ có thể gửi nghiệm thu khi đơn hàng đang trong tiến trình sản xuất (IN_PRODUCTION).',
        error: 'Chỉ có thể gửi nghiệm thu khi đơn hàng đang trong tiến trình sản xuất (IN_PRODUCTION).',
      });
    });

    test('UTCID06 - Unexpected server error returns 400 with error message', async () => {
      leaderSubmitInspection.mockRejectedValue(new Error('Storage service unavailable'));

      const req = createRequest({
        params: { id: '101' },
        body: { note: 'Test', images: ['img.png'] },
      });
      const res = createResponse();

      await leaderSubmit(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Storage service unavailable',
        error: 'Storage service unavailable',
      });
    });
  });
});
