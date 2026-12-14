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

const {
  findProductionOrderById,
  getAllProductionOrders,
  getWorkshopWorkers,
  createProductionOrder,
  updateProductionOrderStatus,
  cancelProductionOrder,
  getEligibleCustomerOrders,
} = require('../src/models/ProductionOrderModel');

const { findOrderById, ownerInspectOrder } = require('../src/models/CustomerOrderModel');
const { CustomerOrderImage } = require('../src/models/CustomerOrderImageModel');

const {
  getProductionOrders,
  getEligibleOrders,
  getStaffLeadersList,
  createProductionOrderHandler,
  updateProductionOrderStatusHandler,
  cancelProductionOrderHandler,
  getProductionOrderDetail,
  uploadDesignImages,
  ownerInspectProductionOrder,
} = require('../src/controllers/productionOrderController');

const { ApiError } = require('../src/utils/ApiError');
const {
  normalizeProductionStatusFilter,
  resolveEffectiveProductionStatus,
  validateCreateProductionOrderInput,
  validatePlannedEndBeforeExpectedDate,
  rankWorkersByWorkload,
} = require('../src/utils/productionOrderValidator');
const { toOrderManagementDTO } = require('../src/utils/orderManagementValidator');
const { stripInspectionImageTagsFromNote } = require('../src/utils/saleOrderValidator');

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
    user: { full_name: 'Test Owner', email: 'owner@example.com' },
    params: {},
    query: {},
    body: {},
    originalUrl: '/api/production-orders',
    traceId: 'trace-test-po-123',
    ...overrides,
  };
}

describe('productionOrderController Unit Tests', () => {
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    next = jest.fn();
  });

  describe('getProductionOrders', () => {
    it('returns production order list with pagination metadata in standardized format', async () => {
      getAllProductionOrders.mockResolvedValue({
        productionOrders: [
          {
            production_id: 1,
            production_code: 'LGC-202611-0001',
            status: 'ASSIGNED',
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      });

      const req = createRequest({ query: { page: '1', limit: '10' } });
      const res = createResponse();

      await getProductionOrders(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách lệnh gia công thành công',
          data: expect.arrayContaining([
            expect.objectContaining({ production_id: 1 }),
          ]),
          meta: expect.objectContaining({
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1,
          }),
        })
      );
    });

    it('calls next with ApiError 500 when model throws an error', async () => {
      getAllProductionOrders.mockRejectedValue(new Error('DB failure'));

      const req = createRequest();
      const res = createResponse();

      await getProductionOrders(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });

    it('forwards status, production_type, search and includes meta.counts when returned', async () => {
      getAllProductionOrders.mockResolvedValue({
        productionOrders: [
          {
            production_id: 2,
            production_code: 'PO-202611-0002',
            production_type: 'CUSTOM',
            status: 'ASSIGNED',
            assigned_to: 10,
            customerOrder: { order_code: 'ORD-002', status: 'UNDER_INSPECTION', contact_name: 'Tuấn' },
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
        counts: { ALL: 5, ASSIGNED: 1, IN_PROGRESS: 2, SUBMITTED: 1, COMPLETED: 1, CANCELLED: 0 },
      });

      const req = createRequest({
        query: { page: '1', limit: '10', status: 'SUBMITTED', production_type: 'CUSTOM', search: 'ORD-002' },
      });
      const res = createResponse();

      await getProductionOrders(req, res, next);

      expect(getAllProductionOrders).toHaveBeenCalledWith({
        page: 1,
        limit: 10,
        status: 'SUBMITTED',
        production_type: 'CUSTOM',
        order_type: undefined,
        search: 'ORD-002',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [
            expect.objectContaining({
              production_id: 2,
              status: 'SUBMITTED',
              order_status: 'UNDER_INSPECTION',
            }),
          ],
          meta: expect.objectContaining({
            counts: expect.objectContaining({ ALL: 5, SUBMITTED: 1 }),
          }),
        })
      );
    });
  });

  describe('productionOrderValidator status helpers', () => {
    it('normalizes status filter aliases matching Order Management', () => {
      expect(normalizeProductionStatusFilter('DRAFT')).toBe('ASSIGNED');
      expect(normalizeProductionStatusFilter('IN_PRODUCTION')).toBe('IN_PROGRESS');
      expect(normalizeProductionStatusFilter('UNDER_INSPECTION')).toBe('SUBMITTED');
      expect(normalizeProductionStatusFilter('READY_TO_DELIVER')).toBe('COMPLETED');
      expect(normalizeProductionStatusFilter('DELIVERING')).toBe('COMPLETED');
      expect(normalizeProductionStatusFilter('CANCELLED')).toBe('CANCELLED');
      expect(normalizeProductionStatusFilter('ALL')).toBe('ALL');
    });

    it('resolves effective production status accurately from linked order status', () => {
      expect(resolveEffectiveProductionStatus('ASSIGNED', 'IN_PRODUCTION', null)).toBe('ASSIGNED');
      expect(resolveEffectiveProductionStatus('ASSIGNED', 'IN_PRODUCTION', 10)).toBe('IN_PROGRESS');
      expect(resolveEffectiveProductionStatus('ASSIGNED', 'UNDER_INSPECTION', 10)).toBe('SUBMITTED');
      expect(resolveEffectiveProductionStatus('ASSIGNED', 'READY_TO_DELIVER', 10)).toBe('COMPLETED');
      expect(resolveEffectiveProductionStatus('CANCELLED', 'CONFIRMED', 10)).toBe('CANCELLED');
      expect(resolveEffectiveProductionStatus('ASSIGNED', 'CANCELLED', 10)).toBe('CANCELLED');
    });

    it('validates planned_end must be at least 1 day earlier than committed expected_date', () => {
      expect(validatePlannedEndBeforeExpectedDate('2026-12-19', '2026-12-20')).toEqual({ isValid: true });
      expect(validatePlannedEndBeforeExpectedDate('2026-12-20', null)).toEqual({ isValid: true });

      const equalResult = validatePlannedEndBeforeExpectedDate('2026-12-20', '2026-12-20');
      expect(equalResult.isValid).toBe(false);
      expect(equalResult.error).toContain('sớm hơn ngày giao/hoàn thành đã cam kết (20/12/2026) ít nhất 1 ngày');

      const afterResult = validatePlannedEndBeforeExpectedDate('2026-12-21', '2026-12-20');
      expect(afterResult.isValid).toBe(false);
      expect(afterResult.error).toContain('không được trùng hoặc vượt quá');

      const inputResult = validateCreateProductionOrderInput({
        order_id: 1,
        planned_start: '2026-12-01',
        planned_end: '2026-12-20',
        expected_date: '2026-12-20',
      });
      expect(inputResult.isValid).toBe(false);
      expect(inputResult.error).toContain('20/12/2026');
    });
  });

  describe('rankWorkersByWorkload', () => {
    const workers = [{ user_account_id: 1 }, { user_account_id: 2 }, { user_account_id: 3 }];
    const ids = (list) => list.map((w) => w.user_account_id);
    const po = (assigned_to, planned_end, status = 'IN_PROGRESS', order_status = null) => ({
      assigned_to, planned_end, status, order_status,
    });

    it('puts the worker with the fewest active orders first', () => {
      const ranked = rankWorkersByWorkload(workers, [
        po(1, '2026-12-10'), po(1, '2026-12-11'), po('2', '2026-12-20', 'ASSIGNED'),
      ]);
      expect(ids(ranked)).toEqual([3, 2, 1]);
      expect(ranked.map((w) => w.active_order_count)).toEqual([0, 1, 2]);
    });

    it('breaks ties by earliest finish date, then by id', () => {
      expect(ids(rankWorkersByWorkload(workers, [
        po(1, '2026-12-20'), po(2, '2026-12-10'), po(3, null),
      ]))).toEqual([2, 1, 3]);
      expect(ids(rankWorkersByWorkload([...workers].reverse(), []))).toEqual([1, 2, 3]);
    });

    it('does not count submitted, finished or cancelled orders', () => {
      const ranked = rankWorkersByWorkload([{ user_account_id: 1 }], [
        po(1, '2026-12-10', 'SUBMITTED'),
        po(1, '2026-12-10', 'COMPLETED'),
        po(1, '2026-12-10', 'CANCELLED'),
        po(1, '2026-12-10', 'IN_PROGRESS', 'UNDER_INSPECTION'),
      ]);
      expect(ranked[0].active_order_count).toBe(0);
    });
  });

  describe('getEligibleOrders', () => {
    it('returns eligible orders in standardized format', async () => {
      getEligibleCustomerOrders.mockResolvedValue([
        { order_id: 101, order_code: 'ORD-202611-0001' },
      ]);

      const req = createRequest();
      const res = createResponse();

      await getEligibleOrders(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách đơn hàng đủ điều kiện thành công',
          data: expect.arrayContaining([
            expect.objectContaining({ order_id: 101 }),
          ]),
        })
      );
    });

    it('calls next with ApiError 500 on model error', async () => {
      getEligibleCustomerOrders.mockRejectedValue(new Error('DB Error'));

      const req = createRequest();
      const res = createResponse();

      await getEligibleOrders(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('getStaffLeadersList', () => {
    it('returns staff leaders in standardized format', async () => {
      getWorkshopWorkers.mockResolvedValue([
        { user_account_id: 10, full_name: 'Trần Văn Hưng', active_order_count: 1 },
      ]);

      const req = createRequest();
      const res = createResponse();

      await getStaffLeadersList(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách trưởng nhóm thành công',
          data: expect.arrayContaining([
            expect.objectContaining({ user_account_id: 10, active_order_count: 1 }),
          ]),
        })
      );
    });

    it('calls next with ApiError 500 on model error', async () => {
      getWorkshopWorkers.mockRejectedValue(new Error('DB Error'));

      const req = createRequest();
      const res = createResponse();

      await getStaffLeadersList(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('createProductionOrderHandler', () => {
    it('calls next with ApiError 400 when order_id is missing', async () => {
      const req = createRequest({
        body: { planned_start: '2026-11-25', planned_end: '2026-12-05' },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('Vui lòng chọn đơn hàng');
    });

    it('calls next with ApiError 400 when planned_end < planned_start', async () => {
      const req = createRequest({
        body: { order_id: 1, planned_start: '2026-12-05', planned_end: '2026-11-25' },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('phải lớn hơn hoặc bằng');
    });

    it('creates production order successfully with assigned_to provided', async () => {
      createProductionOrder.mockResolvedValue({ production_id: 101 });
      findProductionOrderById.mockResolvedValue({
        production_id: 101,
        production_code: 'LGC-202611-0001',
        production_type: 'CUSTOM',
        order_id: 1,
        status: 'ASSIGNED',
        assigned_to: 5,
        planned_start: '2026-11-25',
        planned_end: '2026-12-05',
      });

      const req = createRequest({
        body: {
          order_id: 1,
          planned_start: '2026-11-25',
          planned_end: '2026-12-05',
          assigned_to: 5,
        },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(createProductionOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 1,
          plannedStart: '2026-11-25',
          plannedEnd: '2026-12-05',
          assignedTo: 5,
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo lệnh gia công và giao việc cho thợ thành công.',
          data: expect.objectContaining({ production_id: 101 }),
        })
      );
    });

    it('leaves worker selection to the model when assigned_to is omitted', async () => {
      createProductionOrder.mockResolvedValue({ production_id: 102 });
      findProductionOrderById.mockResolvedValue({
        production_id: 102,
        production_code: 'LGC-202611-0002',
        production_type: 'CUSTOM',
        order_id: 2,
        status: 'ASSIGNED',
        assigned_to: 3,
        planned_start: '2026-11-25',
        planned_end: '2026-12-05',
      });

      const req = createRequest({
        body: {
          order_id: 2,
          planned_start: '2026-11-25',
          planned_end: '2026-12-05',
        },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(createProductionOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 2,
          plannedStart: '2026-11-25',
          plannedEnd: '2026-12-05',
          assignedTo: null,
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo lệnh gia công và giao việc cho thợ thành công.',
          data: expect.objectContaining({ production_id: 102, assigned_to: 3 }),
        })
      );
    });

    it('calls next with ApiError 400 when no active workshop worker exists', async () => {
      createProductionOrder.mockRejectedValue(
        new Error('Chưa có tài khoản thợ xưởng đang hoạt động để mặc định giao việc.')
      );

      const req = createRequest({
        body: {
          order_id: 2,
          planned_start: '2026-11-25',
          planned_end: '2026-12-05',
        },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('Chưa có tài khoản thợ xưởng');
    });

    it('calls next with ApiError 400 when the chosen worker is invalid or inactive', async () => {
      const body = { order_id: 2, planned_start: '2026-11-25', planned_end: '2026-12-05' };

      await createProductionOrderHandler(
        createRequest({ body: { ...body, assigned_to: 'abc' } }),
        createResponse(),
        next
      );
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(createProductionOrder).not.toHaveBeenCalled();

      createProductionOrder.mockRejectedValue(
        new Error('Thợ được chọn không tồn tại hoặc đã ngừng hoạt động. Vui lòng chọn thợ khác.')
      );
      await createProductionOrderHandler(
        createRequest({ body: { ...body, assigned_to: 99 } }),
        createResponse(),
        next
      );
      expect(next.mock.calls[1][0].statusCode).toBe(400);
      expect(next.mock.calls[1][0].detail).toContain('Thợ được chọn');
    });

    it('calls next with ApiError 400 when order already has production order', async () => {
      createProductionOrder.mockRejectedValue(
        new Error('Đơn hàng này đã có lệnh gia công đang hoạt động')
      );

      const req = createRequest({
        body: {
          order_id: 1,
          planned_start: '2026-11-25',
          planned_end: '2026-12-05',
        },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('đã có lệnh gia công');
    });

    it('calls next with ApiError 400 when planned_end is not earlier than committed expected_date', async () => {
      createProductionOrder.mockRejectedValue(
        new Error(
          'Ngày hoàn thành dự kiến phải sớm hơn ngày giao/hoàn thành đã cam kết (20/12/2026) ít nhất 1 ngày, không được trùng hoặc vượt quá.'
        )
      );

      const req = createRequest({
        body: {
          order_id: 1,
          planned_start: '2026-12-01',
          planned_end: '2026-12-20',
        },
      });
      const res = createResponse();

      await createProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('sớm hơn ngày giao/hoàn thành đã cam kết');
    });
  });

  describe('updateProductionOrderStatusHandler', () => {
    it('calls next with ApiError 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'abc' } });
      const res = createResponse();

      await updateProductionOrderStatusHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when production order is not found', async () => {
      findProductionOrderById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' }, body: { status: 'SUBMITTED' } });
      const res = createResponse();

      await updateProductionOrderStatusHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('calls next with ApiError 400 when validation fails or COMPLETED is sent directly', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101 });

      const req = createRequest({ params: { id: '101' }, body: { status: 'COMPLETED' } });
      const res = createResponse();

      await updateProductionOrderStatusHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('Duyệt nghiệm thu');
    });

    it('updates execution status successfully and returns 200 with data', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101, status: 'IN_PROGRESS' });
      updateProductionOrderStatus.mockResolvedValue({
        production_id: 101,
        production_code: 'LGC-202611-0001',
        status: 'SUBMITTED',
        assigned_to: 3,
      });

      const req = createRequest({
        params: { id: '101' },
        body: { status: 'SUBMITTED' },
      });
      const res = createResponse();

      await updateProductionOrderStatusHandler(req, res, next);

      expect(updateProductionOrderStatus).toHaveBeenCalledWith(101, 'SUBMITTED', 'owner@example.com');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật trạng thái lệnh gia công thành công.',
          data: expect.objectContaining({ production_id: 101, status: 'SUBMITTED', assigned_to: 3 }),
        })
      );
    });
  });

  describe('cancelProductionOrderHandler', () => {
    it('calls next with ApiError 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'invalid' } });
      const res = createResponse();

      await cancelProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when order is not found', async () => {
      findProductionOrderById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await cancelProductionOrderHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('cancels production order and returns 200 with data: null', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101 });
      cancelProductionOrder.mockResolvedValue(true);

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await cancelProductionOrderHandler(req, res, next);

      expect(cancelProductionOrder).toHaveBeenCalledWith(101, 'owner@example.com');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: expect.stringContaining('Hủy lệnh gia công thành công'),
          data: null,
        })
      );
    });
  });

  describe('getProductionOrderDetail', () => {
    it('calls next with ApiError 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'xyz' } });
      const res = createResponse();

      await getProductionOrderDetail(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when not found', async () => {
      findProductionOrderById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await getProductionOrderDetail(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('returns production order detail with enriched items and images', async () => {
      findProductionOrderById.mockResolvedValue({
        production_id: 101,
        production_code: 'LGC-202611-0001',
        order_id: 201,
        items: [],
      });
      CustomerOrderImage.findAll.mockResolvedValue([]);
      findOrderById.mockResolvedValue({
        order_id: 201,
        order_code: 'ORD-202611-0001',
        status: 'CONFIRMED',
        images: [],
      });

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await getProductionOrderDetail(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy chi tiết lệnh gia công thành công',
          data: expect.objectContaining({
            production_id: 101,
            orderId: 201,
          }),
        })
      );
    });

    it('includes order-level inspection images submitted by leader and inspection note', async () => {
      findProductionOrderById.mockResolvedValue({
        production_id: 101,
        production_code: 'LGC-202611-0001',
        order_id: 201,
        items: [
          {
            production_item_id: 1,
            order_item_id: 10,
            quantity_planned: 1,
            quantity_done: 0,
            orderItem: { order_item_id: 10, item_name: 'Tủ áo gỗ sồi' },
          },
        ],
      });
      CustomerOrderImage.findAll.mockResolvedValue([
        {
          order_image_id: 1,
          order_item_id: null,
          image_url: 'https://res.cloudinary.com/demo/inspection-general.jpg',
          image_type: 'INSPECTION',
        },
        {
          order_image_id: 2,
          order_item_id: 10,
          image_url: 'https://res.cloudinary.com/demo/inspection-item-10.jpg',
          image_type: 'FINISHED',
        },
      ]);
      findOrderById.mockResolvedValue({
        order_id: 201,
        order_code: 'ORD-202611-0001',
        status: 'UNDER_INSPECTION',
        note: '[Gửi nghiệm thu]: Đã sơn PU hoàn thiện',
        inspectionImages: [
          {
            order_image_id: 1,
            order_item_id: null,
            image_url: 'https://res.cloudinary.com/demo/inspection-general.jpg',
            image_type: 'INSPECTION',
          },
          {
            order_image_id: 2,
            order_item_id: 10,
            image_url: 'https://res.cloudinary.com/demo/inspection-item-10.jpg',
            image_type: 'FINISHED',
          },
        ],
        images: [],
      });

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await getProductionOrderDetail(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const payload = res.json.mock.calls[0][0].data;
      expect(payload.generalInspectionImages).toEqual([
        'https://res.cloudinary.com/demo/inspection-general.jpg',
      ]);
      expect(payload.inspectionImages).toEqual(
        expect.arrayContaining([
          'https://res.cloudinary.com/demo/inspection-general.jpg',
          'https://res.cloudinary.com/demo/inspection-item-10.jpg',
        ])
      );
      expect(payload.items[0].inspectionImages).toEqual([
        'https://res.cloudinary.com/demo/inspection-item-10.jpg',
      ]);
      expect(payload.inspectionNote).toBe('Đã sơn PU hoàn thiện');
    });

    it('falls back to inspection images stored in order note when CustomerOrderImage is empty', async () => {
      findProductionOrderById.mockResolvedValue({
        production_id: 102,
        production_code: 'LGC-202611-0002',
        order_id: 202,
        items: [],
      });
      CustomerOrderImage.findAll.mockResolvedValue([]);
      findOrderById.mockResolvedValue({
        order_id: 202,
        order_code: 'ORD-202611-0002',
        status: 'UNDER_INSPECTION',
        note: '[Ảnh nghiệm thu]: https://example.com/photo1.jpg, https://example.com/photo2.jpg',
        inspectionImages: [],
        images: [],
      });

      const req = createRequest({ params: { id: '102' } });
      const res = createResponse();

      await getProductionOrderDetail(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const payload = res.json.mock.calls[0][0].data;
      expect(payload.generalInspectionImages).toEqual([
        'https://example.com/photo1.jpg',
        'https://example.com/photo2.jpg',
      ]);
      expect(payload.inspectionImages).toEqual([
        'https://example.com/photo1.jpg',
        'https://example.com/photo2.jpg',
      ]);
      expect(payload.orderDetail.note).toBeNull();
    });

    it('sanitizes [Ảnh nghiệm thu] URLs from order note while preserving inspectionImages and rejectReason', () => {
      const dto = toOrderManagementDTO({
        order_id: 203,
        order_code: 'ORD-202611-0003',
        status: 'IN_PRODUCTION',
        note: '[Ảnh nghiệm thu]: https://res.cloudinary.com/demo/1.png, https://res.cloudinary.com/demo/2.png [Nghiệm thu KHÔNG ĐẠT - 30/11/2026]: Lỗi [Ảnh nghiệm thu]: https://res.cloudinary.com/demo/3.png',
        inspectionImages: [],
      });

      expect(dto.inspectionImages).toEqual(['https://res.cloudinary.com/demo/3.png']);
      expect(dto.rejectReason).toBe('Lỗi');
      expect(dto.note).toBe('[Nghiệm thu KHÔNG ĐẠT - 30/11/2026]: Lỗi');
      expect(stripInspectionImageTagsFromNote(dto.note)).toBe('[Nghiệm thu KHÔNG ĐẠT - 30/11/2026]: Lỗi');
    });
  });

  describe('uploadDesignImages', () => {
    it('calls next with ApiError 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'invalid' } });
      const res = createResponse();

      await uploadDesignImages(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when order is not found', async () => {
      findProductionOrderById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await uploadDesignImages(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('calls next with ApiError 400 when order has no order_id', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101, order_id: null });

      const req = createRequest({ params: { id: '101' } });
      const res = createResponse();

      await uploadDesignImages(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('không có đơn hàng liên kết');
    });

    it('calls next with ApiError 400 when no images are provided', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101, order_id: 201 });

      const req = createRequest({ params: { id: '101' }, files: [], body: {} });
      const res = createResponse();

      await uploadDesignImages(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('ít nhất 1 ảnh thiết kế');
    });

    it('uploads design images successfully and returns 200 with data', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101, order_id: 201 });
      CustomerOrderImage.destroy.mockResolvedValue(1);
      CustomerOrderImage.bulkCreate.mockResolvedValue([]);

      const req = createRequest({
        params: { id: '101' },
        files: [{ path: 'https://example.com/blueprint1.jpg' }],
        body: { urls: ['https://example.com/blueprint2.jpg'] },
      });
      const res = createResponse();

      await uploadDesignImages(req, res, next);

      expect(CustomerOrderImage.destroy).toHaveBeenCalled();
      expect(CustomerOrderImage.bulkCreate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ image_url: 'https://example.com/blueprint1.jpg' }),
          expect.objectContaining({ image_url: 'https://example.com/blueprint2.jpg' }),
        ])
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          data: expect.objectContaining({ count: 2 }),
        })
      );
    });
  });

  describe('ownerInspectProductionOrder', () => {
    it('calls next with ApiError 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'bad' } });
      const res = createResponse();

      await ownerInspectProductionOrder(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when production order not found', async () => {
      findProductionOrderById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await ownerInspectProductionOrder(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('inspects successfully as PASSED and returns 200 with data', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101, order_id: 201 });
      ownerInspectOrder.mockResolvedValue({
        order_id: 201,
        order_code: 'ORD-202611-0001',
        status: 'COMPLETED',
      });

      const req = createRequest({
        params: { id: '101' },
        body: { passed: true },
      });
      const res = createResponse();

      await ownerInspectProductionOrder(req, res, next);

      expect(ownerInspectOrder).toHaveBeenCalledWith(
        201,
        expect.objectContaining({ passed: true, inspectedBy: 'owner@example.com' })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Nghiệm thu ĐẠT — Đơn hàng sẵn sàng để giao',
          data: expect.objectContaining({ orderId: 201 }),
        })
      );
    });

    it('inspects as REJECTED and returns 200 with rejection message and data', async () => {
      findProductionOrderById.mockResolvedValue({ production_id: 101, order_id: 201 });
      ownerInspectOrder.mockResolvedValue({
        order_id: 201,
        order_code: 'ORD-202611-0001',
        status: 'IN_PRODUCTION',
      });

      const req = createRequest({
        params: { id: '101' },
        body: { passed: false, rejectReason: 'Màu sơn chưa đều' },
      });
      const res = createResponse();

      await ownerInspectProductionOrder(req, res, next);

      expect(ownerInspectOrder).toHaveBeenCalledWith(
        201,
        expect.objectContaining({
          passed: false,
          rejectReason: 'Màu sơn chưa đều',
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Đã từ chối nghiệm thu — Chuyển lại thợ xưởng xử lý',
          data: expect.objectContaining({ orderId: 201 }),
        })
      );
    });
  });
});
