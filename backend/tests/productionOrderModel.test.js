const mockProductionOrder = {
  belongsTo: jest.fn(),
  hasMany: jest.fn(),
  findByPk: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
};

const mockCustomerOrder = {
  findByPk: jest.fn(),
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
  createProductionOrder,
  updateProductionOrderStatus,
} = require('../src/models/ProductionOrderModel');

describe('ProductionOrderModel - single workshop worker & execution status', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStaffLeaders.mockResolvedValue([
      { user_account_id: 3, full_name: 'Lê Văn Hùng' },
    ]);
  });

  test('createProductionOrder defaults assigned_to to sole active worker and starts IN_PROGRESS', async () => {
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
      expect.objectContaining({
        status: 'IN_PRODUCTION',
        assigned_to: 3,
      }),
      expect.objectContaining({ where: { order_id: 50 }, transaction: expect.any(Object) })
    );
    expect(po.assigned_to).toBe(3);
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
