const mockTransaction = {
  LOCK: { UPDATE: 'UPDATE' },
  commit: jest.fn(),
  rollback: jest.fn(),
};

const mockCustomerOrderModel = {
  findOne: jest.fn(),
};

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    transaction: jest.fn(),
    models: {
      CustomerOrder: mockCustomerOrderModel,
    },
  },
}));

jest.mock('../src/models/OrderRequestModel', () => ({
  OrderRequest: {
    findByPk: jest.fn(),
    findAndCountAll: jest.fn(),
    hasMany: jest.fn(),
    belongsTo: jest.fn(),
    hasOne: jest.fn(),
  },
}));

jest.mock('../src/models/OrderRequestItemModel', () => ({
  OrderRequestItem: {
    findOne: jest.fn(),
    hasMany: jest.fn(),
    belongsTo: jest.fn(),
  },
}));

jest.mock('../src/models/OrderRequestImageModel', () => ({
  OrderRequestImage: {
    findOne: jest.fn(),
    belongsTo: jest.fn(),
  },
}));

jest.mock('../src/models/userAccount.model', () => ({
  UserAccount: {
    belongsTo: jest.fn(),
  },
}));

jest.mock('../src/models/ContractModel', () => ({
  Contract: {
    findOne: jest.fn(),
    belongsTo: jest.fn(),
  },
  generateNextContractCode: jest.fn(),
}));

jest.mock('../src/models/ContractItemModel', () => ({
  ContractItem: {},
}));

jest.mock('../src/models/ProductModel', () => ({
  Product: {
    findByPk: jest.fn(),
  },
}));

const { sequelize } = require('../src/config/sequelize');
const { OrderRequest } = require('../src/models/OrderRequestModel');
const { Contract } = require('../src/models/ContractModel');
const { Product } = require('../src/models/ProductModel');
const {
  cancelOrderRequest,
  convertRequestToContract,
  updateDesignFile,
  deleteDesignImage,
  reviewOrderRequest,
} = require('../src/models/SaleRequestModel');

describe('SaleRequestModel - cancelOrderRequest & CANCELLED guards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTransaction.commit.mockResolvedValue();
    mockTransaction.rollback.mockResolvedValue();
    sequelize.transaction.mockResolvedValue(mockTransaction);
    mockCustomerOrderModel.findOne.mockResolvedValue(null);
    Contract.findOne.mockResolvedValue(null);
  });

  test('cancels a DESIGNING request, releases product hold_quantity, and commits', async () => {
    const mockProduct = {
      product_id: 10,
      hold_quantity: 5,
      decrement: jest.fn().mockResolvedValue(),
    };
    const mockRequestRecord = {
      request_id: 1,
      status: 'DESIGNING',
      items: [{ product_id: 10, quantity: 2 }],
      update: jest.fn().mockResolvedValue(),
    };
    const refreshedRecord = {
      request_id: 1,
      status: 'CANCELLED',
      reject_reason: 'Khách đổi kế hoạch',
    };

    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequestRecord)
      .mockResolvedValueOnce(refreshedRecord);
    Product.findByPk.mockResolvedValue(mockProduct);

    const result = await cancelOrderRequest(1, {
      reason: 'Khách đổi kế hoạch',
      cancelledBy: 'owner@fssims.com',
    });

    expect(Product.findByPk).toHaveBeenCalledWith(10, {
      transaction: mockTransaction,
      lock: 'UPDATE',
    });
    expect(mockProduct.decrement).toHaveBeenCalledWith('hold_quantity', {
      by: 2,
      transaction: mockTransaction,
    });
    expect(mockRequestRecord.update).toHaveBeenCalledWith(
      {
        status: 'CANCELLED',
        modifieby: 'owner@fssims.com',
        reject_reason: 'Khách đổi kế hoạch',
      },
      { transaction: mockTransaction }
    );
    expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
    expect(mockTransaction.rollback).not.toHaveBeenCalled();
    expect(result).toBe(refreshedRecord);
  });

  test('cancels a DRAFT request together with its unsigned DRAFT contract', async () => {
    const mockProduct = {
      product_id: 22,
      hold_quantity: 1,
      decrement: jest.fn().mockResolvedValue(),
    };
    const mockDraftContract = {
      contract_id: 99,
      status: 'DRAFT',
      items: [{ product_id: 22, quantity: 3 }],
      update: jest.fn().mockResolvedValue(),
    };
    const mockRequestRecord = {
      request_id: 2,
      status: 'DRAFT',
      items: [{ product_id: 22, quantity: 1 }],
      update: jest.fn().mockResolvedValue(),
    };

    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequestRecord)
      .mockResolvedValueOnce({ request_id: 2, status: 'CANCELLED' });
    Contract.findOne.mockResolvedValue(mockDraftContract);
    Product.findByPk.mockResolvedValue(mockProduct);

    await cancelOrderRequest(2, { cancelledBy: 'owner@fssims.com' });

    expect(mockDraftContract.update).toHaveBeenCalledWith(
      { status: 'CANCELLED', modifieby: 'owner@fssims.com' },
      { transaction: mockTransaction }
    );
    expect(mockProduct.decrement).toHaveBeenCalledWith('hold_quantity', {
      by: 1,
      transaction: mockTransaction,
    });
    expect(mockRequestRecord.update).toHaveBeenCalledWith(
      { status: 'CANCELLED', modifieby: 'owner@fssims.com' },
      { transaction: mockTransaction }
    );
    expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
  });

  test('throws 404 and rolls back when request does not exist', async () => {
    OrderRequest.findByPk.mockResolvedValueOnce(null);

    await expect(cancelOrderRequest(999)).rejects.toMatchObject({
      statusCode: 404,
      message: 'Không tìm thấy yêu cầu khách hàng.',
    });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
    expect(mockTransaction.commit).not.toHaveBeenCalled();
  });

  test.each([
    ['CANCELLED', 'Yêu cầu này đã được hủy trước đó.'],
    ['REJECTED', 'Không thể hủy yêu cầu đã bị từ chối.'],
    ['CONVERTED', 'Không thể hủy yêu cầu đã chuyển thành hợp đồng đã ký hoặc đơn hàng.'],
  ])('throws 409 and rolls back when request is already %s', async (status, message) => {
    OrderRequest.findByPk.mockResolvedValueOnce({ request_id: 3, status, items: [] });

    await expect(cancelOrderRequest(3)).rejects.toMatchObject({
      statusCode: 409,
      message,
    });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });

  test('throws 409 and rolls back when linked contract is SIGNED', async () => {
    OrderRequest.findByPk.mockResolvedValueOnce({ request_id: 4, status: 'DRAFT', items: [] });
    Contract.findOne.mockResolvedValueOnce({ contract_id: 88, status: 'SIGNED', items: [] });

    await expect(cancelOrderRequest(4)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Không thể hủy yêu cầu vì hợp đồng liên kết đã được ký kết.',
    });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });

  test('throws 409 and rolls back when linked CustomerOrder already exists', async () => {
    OrderRequest.findByPk.mockResolvedValueOnce({ request_id: 5, status: 'DRAFT', items: [] });
    Contract.findOne.mockResolvedValueOnce({ contract_id: 89, status: 'DRAFT', items: [] });
    mockCustomerOrderModel.findOne.mockResolvedValueOnce({ order_id: 500 });

    await expect(cancelOrderRequest(5)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Không thể hủy yêu cầu vì đã phát sinh đơn hàng liên kết.',
    });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });

  test('reviewOrderRequest delegates CANCEL action to cancelOrderRequest', async () => {
    const mockRequestRecord = {
      request_id: 6,
      status: 'DESIGNED',
      items: [],
      update: jest.fn().mockResolvedValue(),
    };
    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequestRecord)
      .mockResolvedValueOnce({ request_id: 6, status: 'CANCELLED' });

    const res = await reviewOrderRequest(6, 'CANCEL', {
      reason: 'Hủy qua review',
      reviewedBy: 'owner@fssims.com',
    });

    expect(res).toEqual({ request_id: 6, status: 'CANCELLED' });
    expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
  });

  test('blocks convertRequestToContract, updateDesignFile, and deleteDesignImage on CANCELLED requests', async () => {
    OrderRequest.findByPk.mockResolvedValue({
      request_id: 7,
      order_type: 'CUSTOM',
      status: 'CANCELLED',
      items: [],
    });

    await expect(convertRequestToContract({ requestId: 7 })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(updateDesignFile(7, { imageUrl: 'https://example.com/a.jpg' })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(deleteDesignImage(7, 1)).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});
