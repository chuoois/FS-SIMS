const { Op } = require('sequelize');

const mockCustomerOrder = {
  hasMany: jest.fn(),
  belongsTo: jest.fn(),
  findAndCountAll: jest.fn(),
  findByPk: jest.fn(),
  associations: {},
};

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    define: jest.fn(() => mockCustomerOrder),
    transaction: jest.fn(),
    query: jest.fn(),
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

const { sequelize } = require('../src/config/sequelize');
const { toOrderManagementDTO } = require('../src/utils/orderManagementValidator');
const {
  getOrdersWithPagination,
  verifyLeaderOrderPermission,
  cancelOrder,
  updateOrderStatus,
} = require('../src/models/CustomerOrderModel');

describe('CustomerOrderModel - Disable order cancellation & exclude CANCELLED listings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getOrdersWithPagination excludes CANCELLED orders when excludeCancelled is true', async () => {
    mockCustomerOrder.findAndCountAll.mockResolvedValue({ rows: [], count: 0 });

    await getOrdersWithPagination({ status: 'ALL', excludeCancelled: true });

    expect(mockCustomerOrder.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { [Op.ne]: 'CANCELLED' },
        }),
      })
    );
  });

  test('getOrdersWithPagination returns empty result immediately when status is CANCELLED and excludeCancelled is true', async () => {
    const result = await getOrdersWithPagination({ status: 'CANCELLED', excludeCancelled: true });

    expect(result).toEqual({
      orders: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 1,
      itemsPerPage: 10,
    });
    expect(mockCustomerOrder.findAndCountAll).not.toHaveBeenCalled();
  });

  test('getOrdersWithPagination flags orders that already have an active production order', async () => {
    const makeRow = (id) => {
      const dataValues = { order_id: id, status: 'CONFIRMED', items: [] };
      return {
        order_id: id,
        setDataValue: (key, value) => { dataValues[key] = value; },
        toJSON: () => ({ ...dataValues }),
      };
    };
    mockCustomerOrder.findAndCountAll.mockResolvedValue({ rows: [makeRow(1), makeRow(2)], count: 2 });
    sequelize.query.mockResolvedValueOnce([[{ order_id: 2 }]]);

    const { orders } = await getOrdersWithPagination();

    expect(orders.map((o) => toOrderManagementDTO(o).hasProductionOrder)).toEqual([false, true]);
    expect(sequelize.query.mock.calls[0][0]).toContain("status <> 'CANCELLED'");
  });

  test('verifyLeaderOrderPermission ignores cancelled production orders', async () => {
    sequelize.query.mockResolvedValueOnce([[]]);

    await expect(verifyLeaderOrderPermission({ order_id: 1, assigned_to: 4 }, 3)).resolves.toBe(false);
    expect(sequelize.query.mock.calls[0][0]).toContain("status <> 'CANCELLED'");
  });

  test('cancelOrder throws because signed-contract orders cannot be cancelled', async () => {
    await expect(cancelOrder(1)).rejects.toThrow('Đơn hàng đã ký hợp đồng không thể hủy.');
  });

  test('updateOrderStatus rejects CANCELLED transition', async () => {
    await expect(updateOrderStatus(1, 'CANCELLED')).rejects.toThrow(
      'Đơn hàng đã ký hợp đồng không thể hủy.'
    );
    expect(mockCustomerOrder.findByPk).not.toHaveBeenCalled();
  });
});
