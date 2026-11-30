const mockCustomerOrder = {
  hasMany: jest.fn(),
  belongsTo: jest.fn(),
  findAndCountAll: jest.fn(),
  findByPk: jest.fn(),
  associations: {},
};

const mockSequelizeQuery = jest.fn();

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    define: jest.fn(() => mockCustomerOrder),
    transaction: jest.fn(),
    query: mockSequelizeQuery,
  },
}));

jest.mock('../src/models/CustomerOrderItemModel', () => ({
  CustomerOrderItem: { belongsTo: jest.fn(), associations: {} },
}));
jest.mock('../src/models/ContractModel', () => ({ Contract: { belongsTo: jest.fn() } }));
jest.mock('../src/models/ContractItemModel', () => ({ ContractItem: {} }));
jest.mock('../src/models/ProductModel', () => ({ Product: {} }));
jest.mock('../src/models/ProductCategoryModel', () => ({ ProductCategory: {} }));
jest.mock('../src/models/ProductRoomModel', () => ({ ProductRoom: {} }));
jest.mock('../src/models/ProductMaterialModel', () => ({ ProductMaterial: {} }));
jest.mock('../src/models/ProductColorModel', () => ({ ProductColor: {} }));
jest.mock('../src/models/userAccount.model', () => ({ UserAccount: {} }));
jest.mock('../src/models/OrderRequestModel', () => ({ OrderRequest: {} }));
jest.mock('../src/models/OrderRequestItemModel', () => ({ OrderRequestItem: {} }));
jest.mock('../src/models/OrderRequestImageModel', () => ({ OrderRequestImage: {} }));
jest.mock('../src/models/CustomerOrderImageModel', () => ({ CustomerOrderImage: {} }));

const { completeDelivery } = require('../src/models/CustomerOrderModel');

describe('CustomerOrderModel - completeDelivery with buildOrderSettlementUpdate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSequelizeQuery.mockResolvedValue([]);
  });

  test('completes READY_TO_DELIVER order, settles remaining balance, and syncs production order', async () => {
    const updatedOrder = {
      order_id: 100,
      status: 'COMPLETED',
      total_amount: 10000000,
      paid_amount: 10000000,
    };
    const mockOrderInstance = {
      order_id: 100,
      status: 'READY_TO_DELIVER',
      total_amount: 10000000,
      paid_amount: 3000000,
      note: 'Đã đặt cọc 30%',
      update: jest.fn().mockResolvedValue(true),
    };

    mockCustomerOrder.findByPk
      .mockResolvedValueOnce(mockOrderInstance)
      .mockResolvedValueOnce(updatedOrder);

    const result = await completeDelivery(100, {
      updatedBy: 'sales@fssims.local',
      settleRemaining: true,
      paymentNote: 'Chuyển khoản đủ',
    });

    expect(mockOrderInstance.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'COMPLETED',
        paid_amount: 10000000,
        delivered_date: expect.any(Date),
        note: expect.stringContaining('Thu nốt 7.000.000đ - Chuyển khoản đủ'),
        modifieby: 'sales@fssims.local',
      })
    );
    expect(mockSequelizeQuery).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE production_order SET'),
      expect.objectContaining({
        replacements: expect.objectContaining({
          orderId: 100,
          newStatus: 'COMPLETED',
          updatedBy: 'sales@fssims.local',
        }),
      })
    );
    expect(result).toEqual(updatedOrder);
  });

  test('rejects completion when remaining amount exists and settleRemaining is false', async () => {
    const mockOrderInstance = {
      order_id: 101,
      status: 'READY_TO_DELIVER',
      total_amount: 10000000,
      paid_amount: 3000000,
      note: null,
      update: jest.fn(),
    };

    mockCustomerOrder.findByPk.mockResolvedValueOnce(mockOrderInstance);

    await expect(
      completeDelivery(101, {
        updatedBy: 'sales@fssims.local',
        settleRemaining: false,
      })
    ).rejects.toThrow('chưa tất toán');

    expect(mockOrderInstance.update).not.toHaveBeenCalled();
    expect(mockSequelizeQuery).not.toHaveBeenCalled();
  });

  test('throws when order is not READY_TO_DELIVER or DELIVERING', async () => {
    mockCustomerOrder.findByPk.mockResolvedValueOnce({
      order_id: 102,
      status: 'IN_PRODUCTION',
      update: jest.fn(),
    });

    await expect(completeDelivery(102, { updatedBy: 'sales@fssims.local' })).rejects.toThrow(
      'READY_TO_DELIVER'
    );
  });
});
