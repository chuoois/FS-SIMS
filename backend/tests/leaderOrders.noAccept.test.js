const { Op } = require('sequelize');

const mockCustomerOrder = {
  hasMany: jest.fn(),
  belongsTo: jest.fn(),
  findAndCountAll: jest.fn(),
  findByPk: jest.fn(),
  update: jest.fn(),
  associations: {},
};

const mockCustomerOrderImage = {
  destroy: jest.fn(),
  bulkCreate: jest.fn(),
};

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    define: jest.fn(() => mockCustomerOrder),
    transaction: jest.fn(),
    query: jest.fn(),
  },
}));

jest.mock('../src/models/CustomerOrderItemModel', () => ({
  CustomerOrderItem: {
    belongsTo: jest.fn(),
    findAll: jest.fn().mockResolvedValue([]),
    associations: {},
  },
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
jest.mock('../src/models/CustomerOrderImageModel', () => ({ CustomerOrderImage: mockCustomerOrderImage }));

const { sequelize } = require('../src/config/sequelize');
const {
  getOrdersForLeader,
  leaderSubmitInspection,
} = require('../src/models/CustomerOrderModel');

describe('CustomerOrderModel - Leader orders skip acceptance step', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getOrdersForLeader promotes legacy CONFIRMED/ASSIGNED production orders directly to IN_PRODUCTION', async () => {
    const legacyRow = {
      order_id: 201,
      status: 'CONFIRMED',
      setDataValue: jest.fn((key, val) => {
        legacyRow[key] = val;
      }),
    };

    sequelize.query
      .mockResolvedValueOnce([[{ order_id: 201 }]])
      .mockResolvedValueOnce([[]]);
    mockCustomerOrder.update.mockResolvedValueOnce([1]);
    mockCustomerOrder.findAndCountAll.mockResolvedValueOnce({ rows: [legacyRow], count: 1 });

    const result = await getOrdersForLeader(3, { status: 'IN_PRODUCTION' });

    expect(mockCustomerOrder.update).toHaveBeenCalledWith(
      { status: 'IN_PRODUCTION' },
      expect.objectContaining({
        where: {
          order_id: { [Op.in]: [201] },
          status: { [Op.in]: ['CONFIRMED', 'ASSIGNED'] },
        },
      })
    );
    expect(mockCustomerOrder.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { [Op.in]: ['IN_PRODUCTION', 'IN_PROGRESS', 'CONFIRMED', 'ASSIGNED'] },
        }),
      })
    );
    expect(result.orders[0].status).toBe('IN_PRODUCTION');
  });

  test('leaderSubmitInspection accepts assigned legacy CONFIRMED order directly without leaderAcceptOrder', async () => {
    const mockOrderRecord = {
      order_id: 202,
      assigned_to: 3,
      status: 'CONFIRMED',
      note: null,
      update: jest.fn().mockResolvedValue(true),
    };

    mockCustomerOrder.findByPk
      .mockResolvedValueOnce(mockOrderRecord)
      .mockResolvedValueOnce({ order_id: 202, status: 'UNDER_INSPECTION', items: [] });
    sequelize.query.mockResolvedValue([[]]);

    const updated = await leaderSubmitInspection(202, 3, { note: 'Xong thành phẩm', images: [] });

    expect(mockOrderRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'UNDER_INSPECTION',
        modifieby: '3',
      })
    );
    expect(updated.status).toBe('UNDER_INSPECTION');
  });
});
