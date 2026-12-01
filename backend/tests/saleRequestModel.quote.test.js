const mockTransaction = {
  LOCK: { UPDATE: 'UPDATE' },
  commit: jest.fn(),
  rollback: jest.fn(),
};

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    transaction: jest.fn(),
    models: {},
  },
}));

jest.mock('../src/models/OrderRequestModel', () => ({
  OrderRequest: {
    findByPk: jest.fn(),
    findOne: jest.fn(),
    findAndCountAll: jest.fn(),
    hasMany: jest.fn(),
    belongsTo: jest.fn(),
    hasOne: jest.fn(),
  },
}));

jest.mock('../src/models/OrderRequestItemModel', () => ({
  OrderRequestItem: {
    findOne: jest.fn(),
    update: jest.fn(),
    hasMany: jest.fn(),
    belongsTo: jest.fn(),
  },
}));

jest.mock('../src/models/OrderRequestImageModel', () => ({
  OrderRequestImage: {
    findOne: jest.fn(),
    findAll: jest.fn(),
    max: jest.fn(),
    create: jest.fn(),
    bulkCreate: jest.fn(),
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
    create: jest.fn(),
    belongsTo: jest.fn(),
  },
  generateNextContractCode: jest.fn(),
}));

jest.mock('../src/models/ContractItemModel', () => ({
  ContractItem: {
    bulkCreate: jest.fn(),
  },
}));

jest.mock('../src/models/ProductModel', () => ({
  Product: {
    findByPk: jest.fn(),
  },
}));

const { sequelize } = require('../src/config/sequelize');
const { OrderRequest } = require('../src/models/OrderRequestModel');
const { OrderRequestImage } = require('../src/models/OrderRequestImageModel');
const { Contract, generateNextContractCode } = require('../src/models/ContractModel');
const { ContractItem } = require('../src/models/ContractItemModel');
const {
  finalizeOrderRequestQuote,
  submitOrderRequestDesignAndQuote,
  convertRequestToContract,
  updateDesignFile,
  deleteDesignImage,
} = require('../src/models/SaleRequestModel');

describe('SaleRequestModel - finalizeOrderRequestQuote & contract guards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTransaction.commit.mockResolvedValue();
    mockTransaction.rollback.mockResolvedValue();
    sequelize.transaction.mockResolvedValue(mockTransaction);
    Contract.findOne.mockResolvedValue(null);
  });

  test('finalizes per-item prices, computes quoted_price, sets CONFIRMED, and commits', async () => {
    const item1 = {
      request_item_id: 101,
      item_name: 'Tủ bếp gỗ sồi',
      quantity: 1,
      unit_price: 0,
      update: jest.fn().mockResolvedValue(),
    };
    const item2 = {
      request_item_id: 102,
      item_name: 'Ghế quầy bar',
      quantity: 2,
      unit_price: 0,
      update: jest.fn().mockResolvedValue(),
    };
    const mockRequest = {
      request_id: 11,
      order_type: 'CUSTOM',
      status: 'DESIGNED',
      items: [item1, item2],
      update: jest.fn().mockResolvedValue(),
    };
    const refreshed = {
      request_id: 11,
      status: 'CONFIRMED',
      quoted_price: 25000000,
    };

    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequest)
      .mockResolvedValueOnce(refreshed);
    OrderRequestImage.findAll.mockResolvedValue([
      { request_image_id: 1, image_type: 'DESIGN', image_url: 'https://cdn.example/design.jpg' },
    ]);

    const result = await finalizeOrderRequestQuote(11, {
      items: [
        { requestItemId: 101, unitPrice: 20000000 },
        { requestItemId: 102, unitPrice: 2500000 },
      ],
      note: 'Đã chốt kích thước & giá hoàn thiện với anh Nam',
      quotedBy: 'owner@fssims.com',
    });

    expect(item1.update).toHaveBeenCalledWith(
      { unit_price: 20000000, modifieby: 'owner@fssims.com' },
      { transaction: mockTransaction }
    );
    expect(item2.update).toHaveBeenCalledWith(
      { unit_price: 2500000, modifieby: 'owner@fssims.com' },
      { transaction: mockTransaction }
    );
    expect(mockRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        quoted_price: 25000000,
        quoted_at: expect.any(Date),
        status: 'CONFIRMED',
        staff_note: 'Đã chốt kích thước & giá hoàn thiện với anh Nam',
        modifieby: 'owner@fssims.com',
      }),
      { transaction: mockTransaction }
    );
    expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
    expect(mockTransaction.rollback).not.toHaveBeenCalled();
    expect(result).toBe(refreshed);
  });

  test('rejects 400 and rolls back when request has no owner design image', async () => {
    OrderRequest.findByPk.mockResolvedValueOnce({
      request_id: 12,
      order_type: 'CUSTOM',
      status: 'DESIGNING',
      items: [{ request_item_id: 201, item_name: 'Kệ tivi', quantity: 1 }],
    });
    OrderRequestImage.findAll.mockResolvedValue([
      { request_image_id: 2, image_type: 'REFERENCE', image_url: 'https://cdn.example/ref.jpg', createby: 'sales@fssims.com' },
    ]);

    await expect(
      finalizeOrderRequestQuote(12, {
        items: [{ requestItemId: 201, unitPrice: 8000000 }],
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'Vui lòng tải lên ít nhất 1 bản vẽ thiết kế của xưởng trước khi chốt giá cuối cùng.',
    });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });

  test('rejects 409 when contract is already linked or status is terminal', async () => {
    OrderRequest.findByPk.mockResolvedValueOnce({
      request_id: 13,
      order_type: 'CUSTOM',
      status: 'DRAFT',
      items: [{ request_item_id: 301, quantity: 1 }],
    });

    await expect(
      finalizeOrderRequestQuote(13, { items: [{ requestItemId: 301, unitPrice: 10000000 }] })
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });

  test('convertRequestToContract blocks CUSTOM request that is still DESIGNED (not finalized price)', async () => {
    OrderRequest.findByPk.mockResolvedValueOnce({
      request_id: 14,
      order_type: 'CUSTOM',
      status: 'DESIGNED',
      items: [{ request_item_id: 401, item_name: 'Bàn ăn', quantity: 1, unit_price: 0 }],
    });

    await expect(convertRequestToContract({ requestId: 14 })).rejects.toMatchObject({
      statusCode: 409,
      message: 'Yêu cầu thiết kế riêng cần được Chủ xưởng chốt giá cuối cùng trước khi lập hợp đồng.',
    });
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });

  test('convertRequestToContract uses Owner finalized unit_price for CUSTOM CONFIRMED requests', async () => {
    const mockRequest = {
      request_id: 15,
      request_code: 'RQ-20261130-0015',
      order_type: 'CUSTOM',
      status: 'CONFIRMED',
      contact_name: 'Nguyễn Văn B',
      contact_phone: '0912345678',
      items: [
        { request_item_id: 501, item_name: 'Tủ quần áo', quantity: 1, unit_price: 22000000 },
      ],
      save: jest.fn().mockResolvedValue(),
    };
    OrderRequest.findByPk.mockResolvedValueOnce(mockRequest);
    generateNextContractCode.mockResolvedValue('CT-20261130-0015');
    Contract.create.mockResolvedValue({
      contract_id: 99,
      contract_code: 'CT-20261130-0015',
    });
    ContractItem.bulkCreate.mockResolvedValue([]);

    const result = await convertRequestToContract({
      requestId: 15,
      items: [{ request_item_id: 501, quantity: 1, unit_price: 1000 }], // tampered price from client
      createBy: 'sales@fssims.com',
    });

    expect(Contract.create).toHaveBeenCalledWith(
      expect.objectContaining({
        total_amount: 22000000,
        deposit_amount: 6600000,
      }),
      { transaction: mockTransaction }
    );
    expect(ContractItem.bulkCreate).toHaveBeenCalledWith(
      [expect.objectContaining({ unit_price: 22000000 })],
      { transaction: mockTransaction }
    );
    expect(result).toMatchObject({ totalAmount: 22000000, depositAmount: 6600000 });
  });

  test('updateDesignFile preserves CONFIRMED status after final quote and deleteDesignImage reverts when last drawing removed', async () => {
    const mockRequest = {
      request_id: 16,
      order_type: 'CUSTOM',
      status: 'CONFIRMED',
      save: jest.fn().mockResolvedValue(),
    };
    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequest)
      .mockResolvedValueOnce({ request_id: 16, status: 'CONFIRMED' });
    OrderRequestImage.max.mockResolvedValue(1);
    OrderRequestImage.create.mockResolvedValue({});

    await updateDesignFile(16, {
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/extra.jpg',
      updatedBy: 'owner@fssims.com',
    });

    expect(mockRequest.status).toBe('CONFIRMED');

    const mockImage = {
      request_image_id: 77,
      image_type: 'DESIGN',
      destroy: jest.fn().mockResolvedValue(),
    };
    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequest)
      .mockResolvedValueOnce({ request_id: 16, status: 'DESIGNING' });
    OrderRequestImage.findOne.mockResolvedValueOnce(mockImage);
    OrderRequestImage.findAll.mockResolvedValueOnce([]);

    await deleteDesignImage(16, 77, 'owner@fssims.com');
    expect(mockRequest.status).toBe('DESIGNING');
  });

  test('submitOrderRequestDesignAndQuote uploads files per item, updates description + unit_price, sets CONFIRMED in 1 transaction', async () => {
    const item1 = {
      request_item_id: 701,
      item_name: 'Tủ áo gỗ sồi',
      quantity: 1,
      update: jest.fn().mockResolvedValue(),
    };
    const item2 = {
      request_item_id: 702,
      item_name: 'Bàn trang điểm',
      quantity: 2,
      update: jest.fn().mockResolvedValue(),
    };
    const mockRequest = {
      request_id: 21,
      order_type: 'CUSTOM',
      status: 'DESIGNING',
      items: [item1, item2],
      update: jest.fn().mockResolvedValue(),
    };
    const refreshed = {
      request_id: 21,
      status: 'CONFIRMED',
      quoted_price: 26000000,
    };

    OrderRequest.findByPk
      .mockResolvedValueOnce(mockRequest)
      .mockResolvedValueOnce(refreshed);
    OrderRequestImage.findAll.mockResolvedValueOnce([
      { request_image_id: 50, request_item_id: 702, image_type: 'DESIGN', sort_order: 1 },
    ]);
    OrderRequestImage.bulkCreate.mockResolvedValueOnce([]);

    const result = await submitOrderRequestDesignAndQuote(21, {
      items: [
        { requestItemId: 701, description: 'Gỗ sồi sơn PU 200x240cm', unitPrice: 18000000 },
        { requestItemId: 702, description: 'Gỗ sồi kèm gương LED', unitPrice: 4000000 },
      ],
      uploadedFiles: [
        { requestItemId: 701, imageUrl: 'https://cdn.example/design-701.jpg' },
      ],
      note: 'Đã điền đủ và thống nhất với khách',
      designedBy: 1,
      updatedBy: 'owner@fssims.com',
    });

    expect(OrderRequestImage.bulkCreate).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          request_id: 21,
          request_item_id: 701,
          image_type: 'DESIGN',
          image_url: 'https://cdn.example/design-701.jpg',
        }),
      ],
      { transaction: mockTransaction }
    );
    expect(item1.update).toHaveBeenCalledWith(
      { description: 'Gỗ sồi sơn PU 200x240cm', unit_price: 18000000, modifieby: 'owner@fssims.com' },
      { transaction: mockTransaction }
    );
    expect(item2.update).toHaveBeenCalledWith(
      { description: 'Gỗ sồi kèm gương LED', unit_price: 4000000, modifieby: 'owner@fssims.com' },
      { transaction: mockTransaction }
    );
    expect(mockRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'CONFIRMED',
        quoted_price: 26000000,
        designed_by: 1,
        staff_note: 'Đã điền đủ và thống nhất với khách',
      }),
      { transaction: mockTransaction }
    );
    expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
    expect(result).toBe(refreshed);
  });

  test('submitOrderRequestDesignAndQuote rejects 400 and rolls back when any item still lacks a design drawing', async () => {
    const mockRequest = {
      request_id: 22,
      order_type: 'CUSTOM',
      status: 'DESIGNING',
      items: [
        { request_item_id: 801, item_name: 'Tủ sách', quantity: 1 },
        { request_item_id: 802, item_name: 'Kệ giày', quantity: 1 },
      ],
    };
    OrderRequest.findByPk.mockResolvedValueOnce(mockRequest);
    OrderRequestImage.findAll.mockResolvedValueOnce([]);

    await expect(
      submitOrderRequestDesignAndQuote(22, {
        items: [
          { requestItemId: 801, description: 'Quy cách 1', unitPrice: 5000000 },
          { requestItemId: 802, description: 'Quy cách 2', unitPrice: 3000000 },
        ],
        uploadedFiles: [{ requestItemId: 801, imageUrl: 'https://cdn.example/801.jpg' }],
        updatedBy: 'owner@fssims.com',
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'Vui lòng đính kèm ít nhất 1 bản vẽ thiết kế cho sản phẩm "Kệ giày" trước khi gửi sang Sales.',
    });
    expect(OrderRequestImage.bulkCreate).not.toHaveBeenCalled();
    expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
  });
});
