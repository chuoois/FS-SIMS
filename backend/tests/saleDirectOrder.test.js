// ==============================================================================
// saleDirectOrder.test.js
// Unit tests cho luồng Tạo đơn hàng bán lẻ trực tiếp (không cần hợp đồng, <= 10M)
// - Validators thuần trong saleOrderValidator.js
// - CustomerOrderModel.createDirectOrder
// - SaleRequestModel.convertRequestToOrder
// ==============================================================================

const mockTransaction = {
  LOCK: { UPDATE: 'UPDATE' },
  commit: jest.fn(),
  rollback: jest.fn(),
};

const mockCustomerOrder = {
  hasMany: jest.fn(),
  belongsTo: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  findByPk: jest.fn(),
  associations: {},
};

const mockCustomerOrderItem = {
  belongsTo: jest.fn(),
  bulkCreate: jest.fn(),
  associations: {},
};

const mockProduct = {
  findByPk: jest.fn(),
  hasMany: jest.fn(),
  belongsTo: jest.fn(),
  associations: {},
};

const mockOrderRequest = {
  findByPk: jest.fn(),
  hasMany: jest.fn(),
  belongsTo: jest.fn(),
  hasOne: jest.fn(),
  associations: {},
};

const mockContract = {
  findOne: jest.fn(),
  belongsTo: jest.fn(),
  associations: {},
};

const mockUserAccount = {
  findByPk: jest.fn(),
  belongsTo: jest.fn(),
};

jest.mock('../src/config/sequelize', () => ({
  sequelize: {
    define: jest.fn(() => mockCustomerOrder),
    transaction: jest.fn(async () => mockTransaction),
    query: jest.fn(),
  },
}));

jest.mock('../src/models/CustomerOrderItemModel', () => ({
  CustomerOrderItem: mockCustomerOrderItem,
}));
jest.mock('../src/models/ContractModel', () => ({ Contract: mockContract }));
jest.mock('../src/models/ContractItemModel', () => ({ ContractItem: {} }));
jest.mock('../src/models/ProductModel', () => ({ Product: mockProduct }));
jest.mock('../src/models/ProductSetItemModel', () => ({ ProductSetItem: {} }));
jest.mock('../src/models/ProductCategoryModel', () => ({ ProductCategory: {} }));
jest.mock('../src/models/ProductRoomModel', () => ({ ProductRoom: {} }));
jest.mock('../src/models/ProductMaterialModel', () => ({ ProductMaterial: {} }));
jest.mock('../src/models/ProductColorModel', () => ({ ProductColor: {} }));
jest.mock('../src/models/userAccount.model', () => ({ UserAccount: mockUserAccount }));
jest.mock('../src/models/OrderRequestModel', () => ({ OrderRequest: mockOrderRequest }));
jest.mock('../src/models/OrderRequestItemModel', () => ({ OrderRequestItem: {} }));
jest.mock('../src/models/OrderRequestImageModel', () => ({ OrderRequestImage: {} }));
jest.mock('../src/models/CustomerOrderImageModel', () => ({ CustomerOrderImage: {} }));

const {
  DIRECT_ORDER_MAX_AMOUNT,
  validateCreateDirectOrderInput,
  validateConvertRequestToOrderInput,
} = require('../src/utils/saleOrderValidator');
const { createDirectOrder } = require('../src/models/CustomerOrderModel');
const { convertRequestToOrder } = require('../src/models/SaleRequestModel');

const getDateOffset = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

describe('saleDirectOrder validators & models', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateCreateDirectOrderInput', () => {
    test('accepts order <= 10,000,000 VND with today or omitted deliveryDate', () => {
      const resOmittedDate = validateCreateDirectOrderInput({
        customer_name: 'Nguyen Van A',
        customer_phone: '0909123456',
        deposit_amount: 0,
        items: [{ productId: 2, quantity: 2, unitPrice: 2500000 }],
      });
      expect(resOmittedDate.isValid).toBe(true);
      expect(resOmittedDate.value.total_amount).toBe(5000000);
      expect(resOmittedDate.value.delivery_date).toBeNull();

      const today = getDateOffset(0);
      const resToday = validateCreateDirectOrderInput({
        customer_name: 'Nguyen Van B',
        customer_phone: '0909123456',
        deposit_amount: 10000000,
        delivery_date: today,
        items: [{ productId: 2, quantity: 4, unitPrice: 2500000 }],
      });
      expect(resToday.isValid).toBe(true);
      expect(resToday.value.total_amount).toBe(DIRECT_ORDER_MAX_AMOUNT);
      expect(resToday.value.delivery_date).toBe(today);
    });

    test('rejects order > 10,000,000 VND requiring contract', () => {
      const res = validateCreateDirectOrderInput({
        customer_name: 'Nguyen Van A',
        customer_phone: '0909123456',
        items: [{ productId: 1, quantity: 1, unitPrice: 10000001 }],
      });
      expect(res.isValid).toBe(false);
      expect(res.error).toMatch(/hợp đồng/i);
    });

    test('rejects past deliveryDate and prepayment greater than total', () => {
      const pastRes = validateCreateDirectOrderInput({
        customer_name: 'Nguyen Van A',
        customer_phone: '0909123456',
        delivery_date: getDateOffset(-1),
        items: [{ productId: 2, quantity: 1, unitPrice: 2500000 }],
      });
      expect(pastRes.isValid).toBe(false);

      const overpayRes = validateCreateDirectOrderInput({
        customer_name: 'Nguyen Van A',
        customer_phone: '0909123456',
        deposit_amount: 3000000,
        items: [{ productId: 2, quantity: 1, unitPrice: 2500000 }],
      });
      expect(overpayRes.isValid).toBe(false);
    });
  });

  describe('validateConvertRequestToOrderInput', () => {
    test('rejects when item sum > 10,000,000 VND and accepts <= 10,000,000 VND', () => {
      const overRes = validateConvertRequestToOrderInput({
        customerName: 'Le Thu Huong',
        customerPhone: '0977665544',
        items: [{ request_item_id: 2, quantity: 2, unit_price: 9200000 }],
      });
      expect(overRes.isValid).toBe(false);

      const okRes = validateConvertRequestToOrderInput({
        customerName: 'Le Thu Huong',
        customerPhone: '0977665544',
        depositAmount: 9200000,
        deliveryDate: getDateOffset(0),
        items: [{ request_item_id: 2, quantity: 1, unit_price: 9200000 }],
      });
      expect(okRes.isValid).toBe(true);
    });
  });

  describe('CustomerOrderModel.createDirectOrder', () => {
    test('creates CustomerOrder with contract_id = null and deducts stock_quantity without altering hold_quantity', async () => {
      const mockProd = {
        product_id: 2,
        product_name: 'Ghế ăn Grace bọc da',
        status: 'ACTIVE',
        price: 2500000,
        stock_quantity: 10,
        hold_quantity: 2,
        category_id: 1,
        room_id: 2,
        material_id: 3,
        color_id: 4,
        length_cm: 50,
        width_cm: 50,
        height_cm: 80,
        description: 'Gỗ sồi tự nhiên',
        update: jest.fn().mockResolvedValue(true),
      };
      mockProduct.findByPk.mockResolvedValueOnce(mockProd);
      mockCustomerOrder.findOne.mockResolvedValueOnce(null);
      mockCustomerOrder.create.mockResolvedValueOnce({ order_id: 501, order_code: 'ORD-20261208-0001' });
      mockCustomerOrderItem.bulkCreate.mockResolvedValueOnce([]);
      const finalOrder = { order_id: 501, order_code: 'ORD-20261208-0001', contract_id: null };
      mockCustomerOrder.findByPk.mockResolvedValueOnce(finalOrder);

      const res = await createDirectOrder({
        customerName: 'Tran Van Tam',
        customerPhone: '0909888777',
        depositAmount: 2500000,
        items: [{ product_id: 2, quantity: 2, unit_price: 2500000 }],
        assignedTo: 5,
        createBy: 'sale@fssims.local',
      });

      expect(mockProd.update).toHaveBeenCalledWith({ stock_quantity: 8 }, { transaction: mockTransaction });
      expect(mockCustomerOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          contract_id: null,
          order_type: 'READY',
          total_amount: 5000000,
          deposit_amount: 2500000,
          paid_amount: 2500000,
          status: 'CONFIRMED',
        }),
        { transaction: mockTransaction }
      );
      expect(mockCustomerOrderItem.bulkCreate).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            order_id: 501,
            contract_item_id: null,
            product_id: 2,
            quantity: 2,
            unit_price: 2500000,
          }),
        ],
        { transaction: mockTransaction }
      );
      expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
      expect(res).toEqual(finalOrder);
    });

    test('rolls back and throws 409 when stock_quantity - hold_quantity is insufficient', async () => {
      mockProduct.findByPk.mockResolvedValueOnce({
        product_id: 2,
        product_name: 'Ghế ăn Grace',
        status: 'ACTIVE',
        price: 2500000,
        stock_quantity: 4,
        hold_quantity: 3, // only 1 available
        update: jest.fn(),
      });

      await expect(
        createDirectOrder({
          customerName: 'Tran Van Tam',
          customerPhone: '0909888777',
          items: [{ product_id: 2, quantity: 2, unit_price: 2500000 }],
        })
      ).rejects.toMatchObject({ statusCode: 409 });

      expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
      expect(mockCustomerOrder.create).not.toHaveBeenCalled();
    });
  });

  describe('SaleRequestModel.convertRequestToOrder', () => {
    test('rejects CUSTOM requests with 409 conflict', async () => {
      mockOrderRequest.findByPk.mockResolvedValueOnce({
        request_id: 204,
        order_type: 'CUSTOM',
        status: 'CONFIRMED',
        items: [],
      });

      await expect(
        convertRequestToOrder({ requestId: 204 })
      ).rejects.toMatchObject({ statusCode: 409 });

      expect(mockTransaction.rollback).toHaveBeenCalledTimes(1);
    });

    test('converts READY request <= 10M directly, releases hold_quantity, deducts stock_quantity, marks CONVERTED', async () => {
      const requestInstance = {
        request_id: 202,
        request_code: 'RQ-20261208-0002',
        order_type: 'READY',
        status: 'PENDING',
        customer_account_id: 11,
        contact_name: 'Le Thu Huong',
        contact_phone: '0977665544',
        delivery_address: 'Ha Noi',
        expected_date: null,
        items: [
          {
            request_item_id: 2,
            product_id: 10,
            item_name: 'Kệ tivi gỗ sồi',
            quantity: 1,
            unit_price: 9200000,
          },
        ],
        save: jest.fn().mockResolvedValue(true),
      };
      const prodInstance = {
        product_id: 10,
        product_name: 'Kệ tivi gỗ sồi',
        status: 'ACTIVE',
        price: 9200000,
        stock_quantity: 5,
        hold_quantity: 1, // held when READY request was created
        update: jest.fn().mockResolvedValue(true),
      };

      mockOrderRequest.findByPk.mockResolvedValueOnce(requestInstance);
      mockContract.findOne.mockResolvedValueOnce(null);
      mockProduct.findByPk.mockResolvedValueOnce(prodInstance);
      mockCustomerOrder.findOne.mockResolvedValueOnce(null);
      mockCustomerOrder.create.mockResolvedValueOnce({ order_id: 601, order_code: 'ORD-20261208-0002' });
      mockCustomerOrderItem.bulkCreate.mockResolvedValueOnce([]);
      const finalOrder = { order_id: 601, order_code: 'ORD-20261208-0002', contract_id: null };
      mockCustomerOrder.findByPk.mockResolvedValueOnce(finalOrder);

      const res = await convertRequestToOrder({
        requestId: 202,
        depositAmount: 9200000,
        createBy: 'sale@fssims.local',
      });

      expect(prodInstance.update).toHaveBeenCalledWith(
        { stock_quantity: 4, hold_quantity: 0 },
        { transaction: mockTransaction }
      );
      expect(mockCustomerOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          contract_id: null,
          order_type: 'READY',
          total_amount: 9200000,
          deposit_amount: 9200000,
          paid_amount: 9200000,
          status: 'CONFIRMED',
        }),
        { transaction: mockTransaction }
      );
      expect(requestInstance.status).toBe('CONVERTED');
      expect(requestInstance.save).toHaveBeenCalledWith({ transaction: mockTransaction });
      expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
      expect(res).toEqual(finalOrder);
    });
  });
});
