const mockProductionOrder = {
  belongsTo: jest.fn(),
  hasMany: jest.fn(),
  findByPk: jest.fn(),
  findOne: jest.fn(),
  findAll: jest.fn(),
  create: jest.fn(),
};

const mockCustomerOrder = {
  findByPk: jest.fn(),
  findAll: jest.fn(),
  update: jest.fn(),
};

const mockCustomerOrderItem = {
  findAll: jest.fn(),
};

const mockProductionOrderItem = {
  bulkCreate: jest.fn(),
};

const mockGetStaffLeaders = jest.fn();

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    define: jest.fn(() => mockProductionOrder),
    transaction: jest.fn(async (fn) => fn({ id: 'mock-tx' })),
  },
}));

jest.mock('../src/models/userAccount.model', () => ({
  UserAccount: {},
  getStaffLeaders: mockGetStaffLeaders,
}));

jest.mock('../src/models/CustomerOrderModel', () => ({
  CustomerOrder: mockCustomerOrder,
}));

jest.mock('../src/models/CustomerOrderItemModel', () => ({
  CustomerOrderItem: mockCustomerOrderItem,
}));

jest.mock('../src/models/ProductionOrderItemModel', () => ({
  ProductionOrderItem: mockProductionOrderItem,
}));

jest.mock('../src/models/ProductModel', () => ({
  Product: {},
}));

const {
  getWorkshopWorkers,
  createProductionOrder,
  updateProductionOrderStatus,
  cancelProductionOrder,
} = require('../src/models/ProductionOrderModel');

describe('ProductionOrderModel - worker assignment & execution status', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStaffLeaders.mockResolvedValue([
      { user_account_id: 3, full_name: 'Lê Văn Hùng' },
    ]);
    mockProductionOrder.findAll.mockResolvedValue([]);
    mockCustomerOrder.findAll.mockResolvedValue([]);
  });

  test('createProductionOrder defaults to the sole active worker and starts IN_PROGRESS / IN_PRODUCTION without waiting for acceptance', async () => {
    mockCustomerOrder.findByPk.mockResolvedValue({
      order_id: 50,
      order_type: 'CUSTOM',
      status: 'CONFIRMED',
      assigned_to: null,
      expected_date: '2026-12-16',
    });
    mockProductionOrder.findOne.mockResolvedValue(null);
    mockProductionOrder.create.mockResolvedValue({
      production_id: 901,
      production_code: 'PO-20261201-0001',
      status: 'IN_PROGRESS',
      assigned_to: 3,
    });
    mockCustomerOrderItem.findAll.mockResolvedValue([]);
    mockCustomerOrder.update.mockResolvedValue([1]);

    const po = await createProductionOrder({
      orderId: 50,
      plannedStart: '2026-12-01',
      plannedEnd: '2026-12-15',
      createBy: 'owner@fssims.com',
    });

    expect(mockGetStaffLeaders).toHaveBeenCalledTimes(1);
    expect(mockProductionOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        order_id: 50,
        status: 'IN_PROGRESS',
        assigned_to: 3,
      }),
      expect.objectContaining({ transaction: expect.any(Object) })
    );
    expect(mockCustomerOrder.update).toHaveBeenCalledWith(
      { status: 'IN_PRODUCTION', assigned_to: 3, modifieby: 'owner@fssims.com' },
      expect.objectContaining({ where: { order_id: 50 }, transaction: expect.any(Object) })
    );
    expect(po.assigned_to).toBe(3);
  });

  describe('with several workers', () => {
    const input = { orderId: 50, plannedStart: '2026-12-01', plannedEnd: '2026-12-15' };

    beforeEach(() => {
      mockGetStaffLeaders.mockResolvedValue([
        { user_account_id: 3, full_name: 'An' },
        { user_account_id: 4, full_name: 'Bình' },
      ]);
      mockProductionOrder.findAll.mockResolvedValue([
        { assigned_to: 3, status: 'IN_PROGRESS', order_id: 60, planned_end: '2026-12-10' },
      ]);
      mockCustomerOrder.findAll.mockResolvedValue([{ order_id: 60, status: 'IN_PRODUCTION' }]);
      mockCustomerOrder.findByPk.mockResolvedValue({ order_id: 50, order_type: 'CUSTOM', status: 'CONFIRMED' });
      mockProductionOrder.findOne.mockResolvedValue(null);
      mockProductionOrder.create.mockResolvedValue({ production_id: 902 });
      mockCustomerOrderItem.findAll.mockResolvedValue([]);
    });

    const assignedWorker = () => mockProductionOrder.create.mock.calls[0][0].assigned_to;

    test('defaults to the least busy worker, not the first by name', async () => {
      await createProductionOrder(input);
      expect(assignedWorker()).toBe(4);
    });

    test('respects the worker chosen by the owner', async () => {
      await createProductionOrder({ ...input, assignedTo: 3 });
      expect(assignedWorker()).toBe(3);
    });

    test('rejects a chosen account that is not an active workshop worker', async () => {
      await expect(createProductionOrder({ ...input, assignedTo: 99 })).rejects.toThrow('Thợ được chọn');
      expect(mockProductionOrder.create).not.toHaveBeenCalled();
    });

    test('starts IN_PROGRESS when the order is already in production', async () => {
      mockCustomerOrder.findByPk.mockResolvedValue({ order_id: 50, order_type: 'CUSTOM', status: 'IN_PRODUCTION' });
      await createProductionOrder(input);
      expect(mockProductionOrder.create.mock.calls[0][0].status).toBe('IN_PROGRESS');
    });

    test('getWorkshopWorkers ignores production orders whose customer order is already finished', async () => {
      mockCustomerOrder.findAll.mockResolvedValue([{ order_id: 60, status: 'READY_TO_DELIVER' }]);
      const workers = await getWorkshopWorkers();
      expect(workers.map((w) => [w.user_account_id, w.active_order_count])).toEqual([[3, 0], [4, 0]]);
    });
  });

  test('cancelProductionOrder returns the order to CONFIRMED and removes the old worker', async () => {
    mockProductionOrder.findByPk.mockResolvedValue({
      order_id: 50,
      status: 'ASSIGNED',
      assigned_to: 3,
      update: jest.fn().mockResolvedValue(true),
    });

    await cancelProductionOrder(901, 'owner@fssims.com');

    expect(mockCustomerOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'CONFIRMED' }),
      expect.objectContaining({ where: { order_id: 50 } })
    );
    expect(mockCustomerOrder.update).toHaveBeenCalledWith(
      { assigned_to: null },
      expect.objectContaining({ where: { order_id: 50, assigned_to: 3 } })
    );
  });

  test('createProductionOrder rejects when plannedEnd equals or exceeds order expected_date', async () => {
    mockCustomerOrder.findByPk.mockResolvedValue({
      order_id: 50,
      order_type: 'CUSTOM',
      status: 'CONFIRMED',
      assigned_to: null,
      expected_date: '2026-12-15',
    });

    await expect(
      createProductionOrder({
        orderId: 50,
        plannedStart: '2026-12-01',
        plannedEnd: '2026-12-15',
        createBy: 'owner@fssims.com',
      })
    ).rejects.toThrow('sớm hơn ngày giao/hoàn thành đã cam kết (15/12/2026) ít nhất 1 ngày');

    await expect(
      createProductionOrder({
        orderId: 50,
        plannedStart: '2026-12-01',
        plannedEnd: '2026-12-16',
        createBy: 'owner@fssims.com',
      })
    ).rejects.toThrow('không được trùng hoặc vượt quá');

    expect(mockProductionOrder.create).not.toHaveBeenCalled();
  });

  test('createProductionOrder throws clear Vietnamese error when no active workshop worker exists', async () => {
    mockGetStaffLeaders.mockResolvedValue([]);

    await expect(
      createProductionOrder({
        orderId: 50,
        plannedStart: '2026-12-01',
        plannedEnd: '2026-12-15',
        createBy: 'owner@fssims.com',
      })
    ).rejects.toThrow('Chưa có tài khoản thợ xưởng đang hoạt động');

    expect(mockCustomerOrder.findByPk).not.toHaveBeenCalled();
  });

  test('updateProductionOrderStatus transitions order to SUBMITTED and syncs customer order to UNDER_INSPECTION', async () => {
    const poInstance = {
      production_id: 901,
      order_id: 50,
      status: 'IN_PROGRESS',
      assigned_to: 3,
      update: jest.fn().mockResolvedValue(true),
    };
    const updatedDetail = {
      production_id: 901,
      order_id: 50,
      status: 'SUBMITTED',
      assigned_to: 3,
    };

    mockProductionOrder.findByPk
      .mockResolvedValueOnce(poInstance)
      .mockResolvedValueOnce(updatedDetail);
    mockCustomerOrder.findByPk.mockResolvedValue({
      order_id: 50,
      status: 'IN_PRODUCTION',
    });
    mockCustomerOrder.update.mockResolvedValue([1]);

    const result = await updateProductionOrderStatus(901, 'SUBMITTED', 'owner@fssims.com');

    expect(poInstance.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'SUBMITTED',
        assigned_to: 3,
        modifieby: 'owner@fssims.com',
      }),
      expect.objectContaining({ transaction: expect.any(Object) })
    );
    expect(mockCustomerOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'UNDER_INSPECTION',
        assigned_to: 3,
      }),
      expect.objectContaining({ where: { order_id: 50 }, transaction: expect.any(Object) })
    );
    expect(result).toEqual(updatedDetail);
  });
});
