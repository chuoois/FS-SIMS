// ==============================================================================
// saleOrderController.test.js
// Automated Unit Tests for Sale Order & Warehouse Management
// Enterprise / Clean Architecture Standard:
// - Standard Identifier Codes: UTCID23 -> UTCID30
// - 3-Phase Structure: Arrange - Act - Assert
// - Function-level describe blocks matching project conventions
// ==============================================================================

jest.mock('../src/models/CustomerOrderModel', () => ({
  createOrderFromContract: jest.fn(),
  createDirectOrder: jest.fn(),
  findOrderById: jest.fn(),
  getOrdersWithPagination: jest.fn(),
  confirmDelivery: jest.fn(),
  completeDelivery: jest.fn(),
}));

jest.mock('../src/models/ProductModel', () => ({
  getProductsWithPagination: jest.fn(),
  findProductById: jest.fn(),
}));

const {
  createOrderFromContract: createOrderFromContractModel,
  createDirectOrder: createDirectOrderModel,
  findOrderById: findOrderByIdModel,
  getOrdersWithPagination: getOrdersModel,
  confirmDelivery: confirmDeliveryModel,
  completeDelivery: completeDeliveryModel,
} = require('../src/models/CustomerOrderModel');

const {
  getProductsWithPagination,
  findProductById,
} = require('../src/models/ProductModel');

const {
  createOrderFromContract,
  createDirectOrder,
  getOrders,
  getOrderById,
  deliverOrder,
  completeOrder,
  getWarehouseProducts,
  getProductDetail,
} = require('../src/controllers/saleOrderController');
const { ApiError } = require('../src/utils/ApiError');
const { buildOrderSettlementUpdate } = require('../src/utils/saleOrderValidator');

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
    body: {},
    params: {},
    query: {},
    user: { sub: 2, email: 'sales@fssims.local', full_name: 'Sales Staff' },
    ...overrides,
  };
}

const getFutureDateString = (days = 2) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

describe('saleOrderController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createOrderFromContract', () => {
    test('UTCID01 - SALE creates order from signed contract successfully', async () => {
      // Arrange
      const req = createRequest({ params: { contractId: '50' } });
      const res = createResponse();
      const mockCreatedOrder = {
        order_id: 100,
        order_code: 'ORD-20261120-0100',
        contract_id: 50,
        status: 'CONFIRMED',
        total_amount: 4000000,
        deposit_amount: 1000000,
        items: [],
      };
      createOrderFromContractModel.mockResolvedValue(mockCreatedOrder);

      // Act
      await createOrderFromContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Tạo đơn hàng từ hợp đồng thành công',
          data: expect.objectContaining({ orderId: 100, orderCode: 'ORD-20261120-0100' }),
        })
      );
      expect(createOrderFromContractModel).toHaveBeenCalledWith(
        50,
        expect.objectContaining({ assignedTo: 2 })
      );
    });

    test('UTCID02 - Returns 409 Conflict when contract has already been converted to an order', async () => {
      // Arrange
      const req = createRequest({ params: { contractId: '50' } });
      const res = createResponse();
      createOrderFromContractModel.mockRejectedValue(
        new Error('Hợp đồng này đã được tạo đơn hàng (ORD-20261120-0099).')
      );

      // Act
      await createOrderFromContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('đã được tạo đơn hàng'),
        })
      );
      expect(createOrderFromContractModel).toHaveBeenCalledTimes(1);
    });
  });

  describe('getOrders', () => {
    test('UTCID01 - SALE retrieves paginated order list with status filter successfully', async () => {
      // Arrange
      const req = createRequest({
        query: { page: '1', limit: '10', status: 'CONFIRMED' },
      });
      const res = createResponse();
      const mockOrdersResult = {
        orders: [
          { order_id: 1, order_code: 'ORD-01', status: 'CONFIRMED', items: [] },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };
      getOrdersModel.mockResolvedValue(mockOrdersResult);

      // Act
      await getOrders(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lấy danh sách đơn hàng thành công',
          pagination: expect.objectContaining({ totalItems: 1 }),
        })
      );
      expect(getOrdersModel).toHaveBeenCalledTimes(1);
      expect(getOrdersModel).toHaveBeenCalledWith(
        expect.objectContaining({ excludeCancelled: true })
      );
    });
  });

  describe('getOrderById', () => {
    test('UTCID01 - SALE views order details by orderId successfully', async () => {
      // Arrange
      const req = createRequest({ params: { id: '100' } });
      const res = createResponse();
      const mockOrderDetail = {
        order_id: 100,
        order_code: 'ORD-100',
        status: 'DELIVERING',
        total_amount: 5000000,
        items: [],
      };
      findOrderByIdModel.mockResolvedValue(mockOrderDetail);

      // Act
      await getOrderById(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lấy chi tiết đơn hàng thành công',
          data: expect.objectContaining({ orderId: 100, orderCode: 'ORD-100', status: 'DELIVERING' }),
        })
      );
      expect(findOrderByIdModel).toHaveBeenCalledWith(100);
    });
  });

  describe('deliverOrder', () => {
    test('UTCID01 - SALE confirms and activates order delivery successfully', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '100' },
        body: {
          deliveryAddress: 'Số 9 Võ Văn Tần, Q3',
          deliveryDate: getFutureDateString(2),
          note: 'Deliver during office hours',
        },
      });
      const res = createResponse();
      const mockDeliveringOrder = {
        order_id: 100,
        status: 'DELIVERING',
        items: [],
      };
      confirmDeliveryModel.mockResolvedValue(mockDeliveringOrder);

      // Act
      await deliverOrder(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Kích hoạt giao hàng thành công',
          data: expect.objectContaining({ status: 'DELIVERING', orderId: 100 }),
        })
      );
      expect(confirmDeliveryModel).toHaveBeenCalledTimes(1);
      expect(confirmDeliveryModel).toHaveBeenCalledWith(
        100,
        expect.objectContaining({ deliveryAddress: 'Số 9 Võ Văn Tần, Q3' })
      );
    });
  });

  describe('completeOrder', () => {
    test('UTCID01 - SALE confirms customer receipt and completes order successfully', async () => {
      // Arrange
      const req = createRequest({ params: { id: '100' } });
      const res = createResponse();
      const mockCompletedOrder = {
        order_id: 100,
        status: 'COMPLETED',
        items: [],
      };
      completeDeliveryModel.mockResolvedValue(mockCompletedOrder);

      // Act
      await completeOrder(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Hoàn tất đơn hàng thành công (COMPLETED)',
          data: expect.objectContaining({ status: 'COMPLETED', orderId: 100 }),
        })
      );
      expect(completeDeliveryModel).toHaveBeenCalledTimes(1);
      expect(completeDeliveryModel).toHaveBeenCalledWith(100, expect.any(Object));
    });

    test('UTCID02 - SALE completes order and forwards settlement confirmation & paymentNote', async () => {
      const req = createRequest({
        params: { id: '100' },
        body: {
          settleRemaining: true,
          paymentNote: 'Đã thu đủ phần còn lại',
        },
      });
      const res = createResponse();
      completeDeliveryModel.mockResolvedValue({
        order_id: 100,
        status: 'COMPLETED',
        total_amount: 10000000,
        deposit_amount: 3000000,
        paid_amount: 10000000,
        items: [],
      });

      await completeOrder(req, res);

      expect(completeDeliveryModel).toHaveBeenCalledWith(100, {
        updatedBy: 'sales@fssims.local',
        settleRemaining: true,
        paymentNote: 'Đã thu đủ phần còn lại',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'COMPLETED',
            paidAmount: 10000000,
            remainingAmount: 0,
          }),
        })
      );
    });

    test('UTCID03 - Returns 400 when completeDelivery rejects unpaid order without settlement confirmation', async () => {
      const req = createRequest({
        params: { id: '100' },
        body: { settleRemaining: false },
      });
      const res = createResponse();
      completeDeliveryModel.mockRejectedValue(
        new Error('Đơn hàng còn thiếu 7.000.000 đ chưa tất toán. Vui lòng xác nhận thu đủ trước khi hoàn tất.')
      );

      await completeOrder(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('chưa tất toán'),
        })
      );
    });
  });

  describe('buildOrderSettlementUpdate', () => {
    test('settles remaining balance to totalAmount and appends settlement note', () => {
      const result = buildOrderSettlementUpdate(
        { total_amount: 15000000, paid_amount: 5000000, note: 'Cọc đợt 1' },
        { settleRemaining: true, paymentNote: 'Đã nhận đủ khi giao' }
      );

      expect(result.isValid).toBe(true);
      expect(result.value.remainingAmount).toBe(10000000);
      expect(result.value.nextPaidAmount).toBe(15000000);
      expect(result.value.nextNote).toContain('Cọc đợt 1');
      expect(result.value.nextNote).toContain('[Tất toán -');
      expect(result.value.nextNote).toContain('Đã nhận đủ khi giao');
    });

    test('rejects settlement when remaining > 0 and settleRemaining is false', () => {
      const result = buildOrderSettlementUpdate(
        { total_amount: 10000000, paid_amount: 3000000 },
        { settleRemaining: false }
      );

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('chưa tất toán');
    });

    test('keeps paid_amount unchanged when order is already fully paid', () => {
      const result = buildOrderSettlementUpdate(
        { total_amount: 4200000, paid_amount: 4200000, note: null },
        { settleRemaining: true }
      );

      expect(result.isValid).toBe(true);
      expect(result.value.remainingAmount).toBe(0);
      expect(result.value.nextPaidAmount).toBe(4200000);
      expect(result.value.nextNote).toBeNull();
    });
  });

  describe('getWarehouseProducts', () => {
    test('UTCID01 - SALE queries warehouse products catalog for counter sales', async () => {
      // Arrange
      const req = createRequest({
        query: { page: '1', limit: '12', search: 'Sofa' },
      });
      const res = createResponse();
      const mockProductsData = {
        products: [
          { product_id: 1, product_name: 'Luxury Leather Sofa', stock_quantity: 8 },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 12,
      };
      getProductsWithPagination.mockResolvedValue(mockProductsData);

      // Act
      await getWarehouseProducts(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lấy danh sách sản phẩm trong kho thành công',
          pagination: expect.objectContaining({ totalItems: 1 }),
          data: expect.arrayContaining([
            expect.objectContaining({ productId: 1, productName: 'Luxury Leather Sofa' }),
          ]),
        })
      );
      expect(getProductsWithPagination).toHaveBeenCalledTimes(1);
    });
  });

  describe('getProductDetail', () => {
    test('UTCID01 - SALE views counter product details by productId successfully (accounting for hold_quantity)', async () => {
      // Arrange
      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();
      const mockProduct = {
        product_id: 1,
        product_name: 'Oak Wood Tea Table',
        product_code: 'TBL-OAK-01',
        price: 2500000,
        stock_quantity: 10,
        hold_quantity: 2,
      };
      findProductById.mockResolvedValue(mockProduct);

      // Act
      await getProductDetail(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lấy thông tin chi tiết sản phẩm thành công',
          data: expect.objectContaining({
            productId: 1,
            productName: 'Oak Wood Tea Table',
            stockQuantity: 8,
          }),
        })
      );
      expect(findProductById).toHaveBeenCalledTimes(1);
      expect(findProductById).toHaveBeenCalledWith(1);
    });
  });

  describe('createDirectOrder', () => {
    test('UTCID01 - SALE creates direct retail order without contract (<= 10,000,000 VND) returns 201', async () => {
      const req = createRequest({
        body: {
          customer_name: 'Nguyen Van An',
          customer_phone: '0909123456',
          deposit_amount: 2500000,
          delivery_date: getFutureDateString(1),
          items: [{ productId: 2, quantity: 1, unitPrice: 2500000 }],
        },
      });
      const res = createResponse();
      const next = jest.fn();

      createDirectOrderModel.mockResolvedValue({
        order_id: 210,
        order_code: 'ORD-20261208-0210',
        order_type: 'READY',
        contract_id: null,
        contact_name: 'Nguyen Van An',
        contact_phone: '0909123456',
        total_amount: 2500000,
        deposit_amount: 2500000,
        paid_amount: 2500000,
        status: 'CONFIRMED',
        items: [],
      });

      await createDirectOrder(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(createDirectOrderModel).toHaveBeenCalledWith(
        expect.objectContaining({
          customerName: 'Nguyen Van An',
          customerPhone: '0909123456',
          depositAmount: 2500000,
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          data: expect.objectContaining({
            orderCode: 'ORD-20261208-0210',
            contractId: null,
            totalAmount: 2500000,
          }),
        })
      );
    });

    test('UTCID02 - forwards 400 ApiError when total amount exceeds 10,000,000 VND', async () => {
      const req = createRequest({
        body: {
          customer_name: 'Nguyen Van An',
          customer_phone: '0909123456',
          items: [{ productId: 1, quantity: 1, unitPrice: 12000000 }],
        },
      });
      const res = createResponse();
      const next = jest.fn();

      await createDirectOrder(req, res, next);

      expect(createDirectOrderModel).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    test('UTCID03 - forwards 409 ApiError when model reports insufficient stock', async () => {
      const req = createRequest({
        body: {
          customer_name: 'Nguyen Van An',
          customer_phone: '0909123456',
          items: [{ productId: 2, quantity: 2, unitPrice: 2500000 }],
        },
      });
      const res = createResponse();
      const next = jest.fn();
      const stockErr = new Error('Sản phẩm trong kho chỉ còn 1');
      stockErr.statusCode = 409;
      createDirectOrderModel.mockRejectedValue(stockErr);

      await createDirectOrder(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0].statusCode).toBe(409);
    });
  });
});
