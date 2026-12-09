// ==============================================================================
// saleContractController.test.js
// Automated Unit Tests for Sale Contract Management
// Enterprise / Clean Architecture Standard:
// - Standard Identifier Codes: UTCID11 -> UTCID22
// - 3-Phase Structure: Arrange - Act - Assert
// - Function-level describe blocks matching project conventions
// ==============================================================================

jest.mock('../src/models/ContractModel', () => ({
  createOfflineContract: jest.fn(),
  signContract: jest.fn(),
  findContractById: jest.fn(),
  getContractsWithPagination: jest.fn(),
}));

jest.mock('../src/models/SaleRequestModel', () => ({
  convertRequestToContract: jest.fn(),
  convertRequestToOrder: jest.fn(),
  cancelOrderRequest: jest.fn(),
  createSalesOrderRequest: jest.fn(),
  updateSalesOrderRequest: jest.fn(),
  updateDesignFile: jest.fn(),
  deleteDesignImage: jest.fn(),
  finalizeOrderRequestQuote: jest.fn(),
  submitOrderRequestDesignAndQuote: jest.fn(),
}));

jest.mock('../src/models/OrderRequestModel', () => ({
  OrderRequest: {
    update: jest.fn().mockResolvedValue([1]),
  },
}));

const {
  createOfflineContract: createOfflineContractModel,
  signContract: signContractModel,
  findContractById: findContractByIdModel,
  getContractsWithPagination: getContractsModel,
} = require('../src/models/ContractModel');

const {
  convertRequestToContract: convertRequestToContractModel,
  convertRequestToOrder: convertRequestToOrderModel,
  cancelOrderRequest: cancelOrderRequestModel,
  createSalesOrderRequest: createSalesOrderRequestModel,
  updateSalesOrderRequest: updateSalesOrderRequestModel,
  updateDesignFile: updateDesignFileModel,
  deleteDesignImage: deleteDesignImageModel,
  finalizeOrderRequestQuote: finalizeOrderRequestQuoteModel,
  submitOrderRequestDesignAndQuote: submitOrderRequestDesignAndQuoteModel,
} = require('../src/models/SaleRequestModel');

const { OrderRequest } = require('../src/models/OrderRequestModel');
const { ApiError } = require('../src/utils/ApiError');
const { validateCreateSalesRequestInput } = require('../src/utils/saleOrderValidator');

const {
  createOfflineContract,
  signContract,
  getContracts,
  getContractById,
  convertRequestToContract,
  convertRequestToOrder,
  cancelRequest,
  createSalesRequest,
  updateSalesRequest,
  updateDesignFile,
  deleteDesignImage,
  finalizeRequestQuote,
  submitDesignAndQuote,
} = require('../src/controllers/saleContractController');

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
    file: null,
    user: { sub: 2, email: 'sales@fssims.local', full_name: 'Sales Staff' },
    ...overrides,
  };
}

const getFutureDateString = (days = 15) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

describe('saleContractController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createOfflineContract', () => {
    test('UTCID1 - SALE creates a draft offline sales contract successfully at counter', async () => {
      // Arrange
      const validContractPayload = {
        customer_name: 'Lê Văn Tám',
        customer_phone: '0912345678',
        deposit_amount: 1000000,
        delivery_date: getFutureDateString(15),
        signed_place: 'Showroom 01',
        items: [
          { productId: 1, quantity: 2, unitPrice: 2000000 },
        ],
      };
      const req = createRequest({ body: validContractPayload });
      const res = createResponse();
      const mockCreatedContract = {
        contract_id: 50,
        contract_code: 'CT-20261120-0050',
        customer_name: 'Lê Văn Tám',
        customer_phone: '0912345678',
        total_amount: 4000000,
        deposit_amount: 1000000,
        status: 'DRAFT',
        items: [],
      };
      createOfflineContractModel.mockResolvedValue(mockCreatedContract);

      // Act
      await createOfflineContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lập biên bản hợp đồng thành công',
          data: expect.objectContaining({ contractId: 50, contractCode: 'CT-20261120-0050' }),
        })
      );
      expect(createOfflineContractModel).toHaveBeenCalledTimes(1);
    });

    test('UTCID2 - Returns 400 Bad Request when contract items list is empty', async () => {
      // Arrange
      const invalidPayload = {
        customer_name: 'Lê Văn Tám',
        customer_phone: '0912345678',
        delivery_date: getFutureDateString(15),
        items: [],
      };
      const req = createRequest({ body: invalidPayload });
      const res = createResponse();

      // Act
      await createOfflineContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('Hợp đồng phải có ít nhất một sản phẩm'),
        })
      );
      expect(createOfflineContractModel).not.toHaveBeenCalled();
    });

    test('UTCID3 - Returns 400 Bad Request when delivery date is less than 10 days from creation', async () => {
      // Arrange
      const invalidPayload = {
        customer_name: 'Lê Văn Tám',
        customer_phone: '0912345678',
        delivery_date: getFutureDateString(3),
        items: [{ productId: 1, quantity: 1, unitPrice: 1000000 }],
      };
      const req = createRequest({ body: invalidPayload });
      const res = createResponse();

      // Act
      await createOfflineContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('phải cách thời điểm tạo'),
        })
      );
      expect(createOfflineContractModel).not.toHaveBeenCalled();
    });

    test('UTCID4 - Returns 400 Bad Request when inventory stock is insufficient to fulfill contract', async () => {
      // Arrange
      const contractPayload = {
        customer_name: 'Lê Văn Tám',
        customer_phone: '0912345678',
        delivery_date: getFutureDateString(15),
        items: [{ productId: 1, quantity: 999, unitPrice: 1000000 }],
      };
      const req = createRequest({ body: contractPayload });
      const res = createResponse();
      createOfflineContractModel.mockRejectedValue(
        new Error('Sản phẩm "Bàn ăn" chỉ còn 5 trong kho, không đủ số lượng yêu cầu (999).')
      );

      // Act
      await createOfflineContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('chỉ còn 5 trong kho'),
        })
      );
      expect(createOfflineContractModel).toHaveBeenCalledTimes(1);
    });
  });

  describe('signContract', () => {
    test('UTCID1 - SALE signs contract successfully with uploaded proof file attached via req.file', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '50' },
        file: { path: 'https://res.cloudinary.com/fssims/contracts/signed_proof_123.jpg' },
        body: { signed_place: 'Góc Nhà Store' },
      });
      const res = createResponse();
      const mockSignedContract = {
        contract_id: 50,
        contract_code: 'CT-20261120-0050',
        status: 'SIGNED',
        contract_file_url: 'https://res.cloudinary.com/fssims/contracts/signed_proof_123.jpg',
        signed_place: 'Góc Nhà Store',
        items: [],
      };
      signContractModel.mockResolvedValue(mockSignedContract);

      // Act
      await signContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Chốt và ký hợp đồng thành công',
          data: expect.objectContaining({ status: 'SIGNED', contractId: 50 }),
        })
      );
      expect(signContractModel).toHaveBeenCalledTimes(1);
      expect(signContractModel).toHaveBeenCalledWith(
        50,
        expect.objectContaining({
          contractFileUrl: 'https://res.cloudinary.com/fssims/contracts/signed_proof_123.jpg',
        })
      );
    });

    test('UTCID2 - SALE signs contract successfully with proof image URL provided via req.body.contract_file_url', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '50' },
        body: {
          signed_place: 'Northern Showroom',
          contract_file_url: 'https://res.cloudinary.com/fssims/contracts/scanned_doc.pdf',
        },
      });
      const res = createResponse();
      const mockSignedContract = {
        contract_id: 50,
        status: 'SIGNED',
        contract_file_url: 'https://res.cloudinary.com/fssims/contracts/scanned_doc.pdf',
        items: [],
      };
      signContractModel.mockResolvedValue(mockSignedContract);

      // Act
      await signContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Chốt và ký hợp đồng thành công' })
      );
      expect(signContractModel).toHaveBeenCalledTimes(1);
    });

    test('UTCID3 - Returns 400 Bad Request when signing contract without proof document image', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '50' },
        body: { signed_place: 'Northern Showroom', contract_file_url: '' },
      });
      const res = createResponse();

      // Act
      await signContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('Ảnh chụp/bản scan hợp đồng đã ký là bắt buộc'),
        })
      );
      expect(signContractModel).not.toHaveBeenCalled();
    });

    test('UTCID5 - SALE signs contract linked to an order request and updates order_request status to CONVERTED', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '55' },
        file: { path: 'https://res.cloudinary.com/fssims/contracts/signed_proof_55.jpg' },
        body: { signed_place: 'Góc Nhà Store' },
      });
      const res = createResponse();
      const mockSignedContract = {
        contract_id: 55,
        contract_code: 'CT-20261120-0055',
        request_id: 201,
        status: 'SIGNED',
        contract_file_url: 'https://res.cloudinary.com/fssims/contracts/signed_proof_55.jpg',
        signed_place: 'Góc Nhà Store',
        items: [],
      };
      signContractModel.mockResolvedValue(mockSignedContract);
      OrderRequest.update.mockResolvedValue([1]);

      // Act
      await signContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(OrderRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'CONVERTED' }),
        { where: { request_id: 201 } }
      );
    });

    test('UTCID4 - Returns 400 Bad Request when contract ID param is not a valid number', async () => {
      // Arrange
      const req = createRequest({
        params: { id: 'abc_invalid' },
        body: { contract_file_url: 'https://res.cloudinary.com/image.jpg' },
      });
      const res = createResponse();

      // Act
      await signContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Mã hợp đồng không hợp lệ.' })
      );
      expect(signContractModel).not.toHaveBeenCalled();
    });
  });

  describe('getContracts', () => {
    test('UTCID1 - SALE retrieves contract list with search and status filters', async () => {
      // Arrange
      const req = createRequest({
        query: { page: '1', limit: '10', status: 'SIGNED', search: '0912' },
      });
      const res = createResponse();
      const mockContractsData = {
        contracts: [
          { contract_id: 1, contract_code: 'CT-01', status: 'SIGNED', items: [] },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };
      getContractsModel.mockResolvedValue(mockContractsData);

      // Act
      await getContracts(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lấy danh sách hợp đồng thành công',
          pagination: expect.objectContaining({ totalItems: 1 }),
        })
      );
      expect(getContractsModel).toHaveBeenCalledTimes(1);
    });
  });

  describe('getContractById', () => {
    test('UTCID1 - SALE views contract details by ID successfully', async () => {
      // Arrange
      const req = createRequest({ params: { id: '77' } });
      const res = createResponse();
      const mockContractDetail = {
        contract_id: 77,
        contract_code: 'CT-2026-0077',
        customer_name: 'Hoàng Thùy Linh',
        status: 'SIGNED',
        items: [{ contract_item_id: 1, item_name: 'Kệ tivi', quantity: 1, unit_price: 3500000 }],
      };
      findContractByIdModel.mockResolvedValue(mockContractDetail);

      // Act
      await getContractById(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Lấy thông tin hợp đồng thành công',
          data: expect.objectContaining({ contractId: 77, customerName: 'Hoàng Thùy Linh' }),
        })
      );
      expect(findContractByIdModel).toHaveBeenCalledWith(77);
    });
  });

  describe('convertRequestToContract', () => {
    test('UTCID1 - SALE converts custom design request to contract successfully', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '30' },
        body: {
          customer_name: 'Nguyễn Bính',
          customer_phone: '0988776655',
          deposit_amount: 2000000,
          delivery_date: getFutureDateString(14),
          signed_place: 'Góc Nhà Studio',
        },
      });
      const res = createResponse();
      const mockConvertedContract = {
        contract_id: 88,
        contract_code: 'CT-CUSTOM-88',
        contract_type: 'CUSTOM',
        customer_name: 'Nguyễn Bính',
        status: 'DRAFT',
        items: [],
      };
      convertRequestToContractModel.mockResolvedValue(mockConvertedContract);

      // Act
      await convertRequestToContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Chuyển yêu cầu thành hợp đồng thành công',
          data: expect.objectContaining({ contract_id: 88 }),
        })
      );
      expect(convertRequestToContractModel).toHaveBeenCalledTimes(1);
    });

    test('UTCID2 - Returns 400 Bad Request when converting request with delivery date under 10 days', async () => {
      // Arrange
      const req = createRequest({
        params: { id: '30' },
        body: {
          customer_name: 'Nguyễn Bính',
          customer_phone: '0988776655',
          delivery_date: getFutureDateString(4),
        },
      });
      const res = createResponse();

      // Act
      await convertRequestToContract(req, res);

      // Assert
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('phải cách thời điểm tạo hợp đồng ít nhất 10 ngày'),
        })
      );
      expect(convertRequestToContractModel).not.toHaveBeenCalled();
    });
  });

  describe('cancelRequest', () => {
    test('UTCID1 - OWNER cancels a customer request without reason successfully', async () => {
      const req = createRequest({
        params: { id: '30' },
        body: {},
        user: { sub: 1, email: 'owner@fssims.com', full_name: 'Owner' },
        originalUrl: '/api/sale-orders/requests/30/cancel',
        traceId: 'trace-cancel-1',
      });
      const res = createResponse();
      const next = jest.fn();
      cancelOrderRequestModel.mockResolvedValue({
        request_id: 30,
        request_code: 'RQ-20261124-0030',
        status: 'CANCELLED',
        items: [],
        images: [],
      });

      await cancelRequest(req, res, next);

      expect(cancelOrderRequestModel).toHaveBeenCalledWith(30, {
        reason: null,
        cancelledBy: 'owner@fssims.com',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Hủy yêu cầu khách hàng thành công.',
          data: expect.objectContaining({ requestId: 30, status: 'CANCELLED' }),
          traceId: 'trace-cancel-1',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('UTCID2 - OWNER cancels a customer request with reason successfully', async () => {
      const req = createRequest({
        params: { id: '31' },
        body: { reason: '  Khách hàng đổi ý  ' },
        user: { sub: 1, email: 'owner@fssims.com' },
      });
      const res = createResponse();
      const next = jest.fn();
      cancelOrderRequestModel.mockResolvedValue({
        request_id: 31,
        request_code: 'RQ-20261124-0031',
        status: 'CANCELLED',
        reject_reason: 'Khách hàng đổi ý',
        items: [],
        images: [],
      });

      await cancelRequest(req, res, next);

      expect(cancelOrderRequestModel).toHaveBeenCalledWith(31, {
        reason: 'Khách hàng đổi ý',
        cancelledBy: 'owner@fssims.com',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            requestId: 31,
            status: 'CANCELLED',
            rejectReason: 'Khách hàng đổi ý',
          }),
        })
      );
    });

    test('UTCID3 - Forwards 400 ApiError when request id is invalid or reason exceeds 500 chars', async () => {
      const next = jest.fn();

      await cancelRequest(createRequest({ params: { id: 'abc' } }), createResponse(), next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400, detail: 'Mã yêu cầu không hợp lệ.' });

      next.mockClear();
      await cancelRequest(
        createRequest({ params: { id: '30' }, body: { reason: 'x'.repeat(501) } }),
        createResponse(),
        next
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 400,
        detail: 'Lý do hủy yêu cầu không được vượt quá 500 ký tự.',
      });
      expect(cancelOrderRequestModel).not.toHaveBeenCalled();
    });

    test('UTCID4 - Forwards 404 / 409 / 500 errors to error middleware', async () => {
      const next = jest.fn();
      const notFoundErr = new Error('Không tìm thấy yêu cầu khách hàng.');
      notFoundErr.statusCode = 404;
      cancelOrderRequestModel.mockRejectedValueOnce(notFoundErr);

      await cancelRequest(createRequest({ params: { id: '999' } }), createResponse(), next);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 404,
        detail: 'Không tìm thấy yêu cầu khách hàng.',
      });

      next.mockClear();
      const conflictErr = new Error('Yêu cầu này đã được hủy trước đó.');
      conflictErr.statusCode = 409;
      cancelOrderRequestModel.mockRejectedValueOnce(conflictErr);

      await cancelRequest(createRequest({ params: { id: '30' } }), createResponse(), next);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 409,
        detail: 'Yêu cầu này đã được hủy trước đó.',
      });

      next.mockClear();
      const dbErr = new Error('DB down');
      cancelOrderRequestModel.mockRejectedValueOnce(dbErr);

      await cancelRequest(createRequest({ params: { id: '30' } }), createResponse(), next);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 500,
        detail: 'Lỗi máy chủ khi hủy yêu cầu khách hàng.',
      });
      expect(next.mock.calls[0][0].cause).toBe(dbErr);
    });
  });

  describe('createSalesRequest', () => {
    const buildValidRequestPayload = (overrides = {}) => ({
      title: 'Tủ áo phòng master',
      contactName: 'Nguyễn Văn An',
      contactPhone: '0912345678',
      contactEmail: 'an@example.com',
      deliveryAddress: '123 Lê Lợi, Hà Nội',
      expectedDate: getFutureDateString(14),
      orderType: 'CUSTOM',
      items: [
        {
          itemName: 'Tủ áo 4 cánh',
          categoryId: 1,
          roomId: 1,
          materialId: 1,
          colorId: 1,
          quantity: 1,
          lengthCm: 200,
          widthCm: 60,
          heightCm: 240,
          unitPrice: 12000000,
          technicalNotes: 'Cánh lùa gỗ sồi',
        },
      ],
      ...overrides,
    });

    test('UTCID1 - Returns 400 when deliveryAddress is missing or blank', async () => {
      const req = createRequest({
        body: buildValidRequestPayload({ deliveryAddress: '   ' }),
      });
      const res = createResponse();

      await createSalesRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Địa chỉ giao hàng là bắt buộc.' })
      );
      expect(createSalesOrderRequestModel).not.toHaveBeenCalled();

      const missingAddress = validateCreateSalesRequestInput(
        buildValidRequestPayload({ deliveryAddress: '' })
      );
      expect(missingAddress).toEqual({
        isValid: false,
        error: 'Địa chỉ giao hàng là bắt buộc.',
      });
    });

    test('UTCID2 - Rejects missing title, email, expectedDate, or item technical fields', () => {
      expect(validateCreateSalesRequestInput(buildValidRequestPayload({ title: '' }))).toEqual({
        isValid: false,
        error: 'Tên đơn hàng là bắt buộc.',
      });
      expect(
        validateCreateSalesRequestInput(buildValidRequestPayload({ contactEmail: '' }))
      ).toEqual({
        isValid: false,
        error: 'Địa chỉ email khách hàng là bắt buộc.',
      });
      expect(
        validateCreateSalesRequestInput(buildValidRequestPayload({ expectedDate: '' }))
      ).toEqual({
        isValid: false,
        error: 'Ngày hẹn hoàn thiện là bắt buộc.',
      });
      expect(
        validateCreateSalesRequestInput(
          buildValidRequestPayload({
            items: [{ ...buildValidRequestPayload().items[0], materialId: null }],
          })
        )
      ).toEqual({
        isValid: false,
        error: 'Sản phẩm "Tủ áo 4 cánh" phải chọn chất liệu gỗ.',
      });
      expect(
        validateCreateSalesRequestInput(
          buildValidRequestPayload({
            items: [{ ...buildValidRequestPayload().items[0], technicalNotes: '   ' }],
          })
        )
      ).toEqual({
        isValid: false,
        error: 'Mô tả chi tiết & yêu cầu kỹ thuật của sản phẩm "Tủ áo 4 cánh" là bắt buộc.',
      });
    });
  });

  describe('updateSalesRequest', () => {
    const validUpdateItem = {
      itemName: 'Tủ áo 4 cánh',
      categoryId: 1,
      roomId: 1,
      materialId: 1,
      colorId: 1,
      quantity: 1,
      lengthCm: 200,
      widthCm: 60,
      heightCm: 240,
      unitPrice: 12000000,
      technicalNotes: 'Cánh lùa gỗ sồi',
    };

    test('UTCID1 - SALE updates custom request successfully before owner approval', async () => {
      const req = createRequest({
        params: { id: '30' },
        body: {
          contactName: 'Nguyễn Văn An',
          contactPhone: '0912345678',
          contactEmail: 'an@example.com',
          deliveryAddress: '123 Lê Lợi, Hà Nội',
          title: 'Tủ áo phòng ngủ (Cập nhật)',
          expectedDate: getFutureDateString(14),
          orderType: 'CUSTOM',
          items: [validUpdateItem],
        },
      });
      const res = createResponse();
      const mockUpdatedRequest = {
        request_id: 30,
        request_code: 'RQ-20261127-0030',
        order_type: 'CUSTOM',
        status: 'DESIGNING',
        contact_name: 'Nguyễn Văn An',
        contact_phone: '0912345678',
        contact_email: 'an@example.com',
        delivery_address: '123 Lê Lợi, Hà Nội',
        title: 'Tủ áo phòng ngủ (Cập nhật)',
        items: [],
        images: [],
      };
      updateSalesOrderRequestModel.mockResolvedValue(mockUpdatedRequest);

      await updateSalesRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Cập nhật yêu cầu thiết kế thành công',
          data: expect.objectContaining({ requestId: 30, status: 'DESIGNING' }),
        })
      );
      expect(updateSalesOrderRequestModel).toHaveBeenCalledWith(
        30,
        expect.objectContaining({
          contactName: 'Nguyễn Văn An',
          contactEmail: 'an@example.com',
          deliveryAddress: '123 Lê Lợi, Hà Nội',
          updatedBy: 'sales@fssims.local',
        })
      );
    });

    test('UTCID2 - Returns 400 when request ID is invalid', async () => {
      const req = createRequest({
        params: { id: 'invalid' },
        body: {
          title: 'Đơn test',
          contactName: 'An',
          contactPhone: '0912345678',
          contactEmail: 'an@example.com',
          deliveryAddress: '123 Lê Lợi, Hà Nội',
          expectedDate: getFutureDateString(14),
          items: [validUpdateItem],
        },
      });
      const res = createResponse();

      await updateSalesRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Mã yêu cầu không hợp lệ.' })
      );
      expect(updateSalesOrderRequestModel).not.toHaveBeenCalled();
    });

    test('UTCID3 - Returns 409 when request was already approved or designed by owner', async () => {
      const req = createRequest({
        params: { id: '30' },
        body: {
          title: 'Tủ áo 4 cánh',
          contactName: 'Nguyễn Văn An',
          contactPhone: '0912345678',
          contactEmail: 'an@example.com',
          deliveryAddress: '123 Lê Lợi, Hà Nội',
          expectedDate: getFutureDateString(14),
          items: [validUpdateItem],
        },
      });
      const res = createResponse();
      const err = new Error('Không thể chỉnh sửa yêu cầu ở trạng thái "DESIGNED".');
      err.statusCode = 409;
      updateSalesOrderRequestModel.mockRejectedValue(err);

      await updateSalesRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('Không thể chỉnh sửa yêu cầu'),
        })
      );
    });
  });

  describe('updateDesignFile & deleteDesignImage', () => {
    test('updateDesignFile returns normalized toRequestDTO with camelCase item images immediately', async () => {
      const req = createRequest({
        params: { id: '501' },
        body: { request_item_id: '101', description: 'Gỗ sồi sơn PU mờ' },
        file: { path: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve.jpg' },
        user: { user_account_id: 1, email: 'owner@fssims.com' },
      });
      const res = createResponse();

      updateDesignFileModel.mockResolvedValue({
        request_id: 501,
        request_code: 'REQ-WOOD-202611-001',
        order_type: 'CUSTOM',
        status: 'DESIGNED',
        contact_name: 'Trần Văn Long',
        items: [
          {
            request_item_id: 101,
            item_name: 'Bàn họp gỗ sồi',
            quantity: 1,
            description: 'Gỗ sồi sơn PU mờ',
            images: [
              {
                request_image_id: 901,
                request_item_id: 101,
                image_url: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve.jpg',
                image_type: 'DESIGN',
                createby: 'owner@fssims.com',
              },
            ],
          },
        ],
        images: [],
      });

      await updateDesignFile(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            requestId: 501,
            requestCode: 'REQ-WOOD-202611-001',
            status: 'DESIGNED',
            items: [
              expect.objectContaining({
                requestItemId: 101,
                itemName: 'Bàn họp gỗ sồi',
                images: [
                  expect.objectContaining({
                    imageId: 901,
                    imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve.jpg',
                    isOwnerDesign: true,
                  }),
                ],
              }),
            ],
          }),
        })
      );
    });

    test('deleteDesignImage returns updated normalized toRequestDTO', async () => {
      const req = createRequest({
        params: { id: '501', imageId: '901' },
        user: { email: 'owner@fssims.com' },
      });
      const res = createResponse();

      deleteDesignImageModel.mockResolvedValue({
        request_id: 501,
        request_code: 'REQ-WOOD-202611-001',
        status: 'DESIGNED',
        items: [{ request_item_id: 101, item_name: 'Bàn họp gỗ sồi', quantity: 1, images: [] }],
        images: [],
      });

      await deleteDesignImage(req, res);

      expect(deleteDesignImageModel).toHaveBeenCalledWith(501, 901, 'owner@fssims.com');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Xóa ảnh thiết kế thành công',
          data: expect.objectContaining({
            requestId: 501,
            items: [expect.objectContaining({ requestItemId: 101, images: [] })],
          }),
        })
      );
    });
  });

  describe('finalizeRequestQuote', () => {
    test('OWNER finalizes quote and returns standardized 200 DTO', async () => {
      const req = createRequest({
        params: { id: '501' },
        body: {
          items: [{ requestItemId: 101, unitPrice: 18500000 }],
          note: 'Đã thống nhất gỗ sồi tự nhiên với khách.',
        },
        user: { sub: 1, email: 'owner@fssims.com', full_name: 'Owner' },
        originalUrl: '/api/sale-orders/requests/501/quote',
        traceId: 'trace-quote-501',
      });
      const res = createResponse();
      const next = jest.fn();

      finalizeOrderRequestQuoteModel.mockResolvedValue({
        request_id: 501,
        request_code: 'REQ-WOOD-202611-001',
        order_type: 'CUSTOM',
        status: 'CONFIRMED',
        quoted_price: 18500000,
        quoted_at: '2026-11-30T16:00:00.000Z',
        staff_note: 'Đã thống nhất gỗ sồi tự nhiên với khách.',
        items: [
          {
            request_item_id: 101,
            item_name: 'Bàn họp gỗ sồi',
            quantity: 1,
            unit_price: 18500000,
            images: [],
          },
        ],
        images: [],
      });

      await finalizeRequestQuote(req, res, next);

      expect(finalizeOrderRequestQuoteModel).toHaveBeenCalledWith(501, {
        items: [{ requestItemId: 101, unitPrice: 18500000 }],
        note: 'Đã thống nhất gỗ sồi tự nhiên với khách.',
        quotedBy: 'owner@fssims.com',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Chốt giá cuối cùng cho yêu cầu thành công.',
          data: expect.objectContaining({
            requestId: 501,
            status: 'CONFIRMED',
            quotedPrice: 18500000,
            staffNote: 'Đã thống nhất gỗ sồi tự nhiên với khách.',
          }),
          traceId: 'trace-quote-501',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('forwards 400 ApiError when input is invalid', async () => {
      const next = jest.fn();

      await finalizeRequestQuote(
        createRequest({ params: { id: '501' }, body: { items: [] } }),
        createResponse(),
        next
      );

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 400,
        detail: 'Vui lòng cung cấp danh sách đơn giá chốt cho từng sản phẩm.',
      });
      expect(finalizeOrderRequestQuoteModel).not.toHaveBeenCalled();
    });

    test('forwards 400 / 409 / 500 errors to error middleware', async () => {
      const next = jest.fn();
      const conflictErr = new Error('Yêu cầu này đã được lập hợp đồng, không thể thay đổi giá chốt.');
      conflictErr.statusCode = 409;
      finalizeOrderRequestQuoteModel.mockRejectedValueOnce(conflictErr);

      await finalizeRequestQuote(
        createRequest({
          params: { id: '501' },
          body: { items: [{ requestItemId: 101, unitPrice: 15000000 }] },
        }),
        createResponse(),
        next
      );
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 409,
        detail: 'Yêu cầu này đã được lập hợp đồng, không thể thay đổi giá chốt.',
      });

      next.mockClear();
      const dbErr = new Error('DB timeout');
      finalizeOrderRequestQuoteModel.mockRejectedValueOnce(dbErr);

      await finalizeRequestQuote(
        createRequest({
          params: { id: '501' },
          body: { items: [{ requestItemId: 101, unitPrice: 15000000 }] },
        }),
        createResponse(),
        next
      );
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 500,
        detail: 'Lỗi máy chủ khi chốt giá cuối cùng cho yêu cầu.',
      });
      expect(next.mock.calls[0][0].cause).toBe(dbErr);
    });
  });

  describe('submitDesignAndQuote', () => {
    test('OWNER submits drawings + specs + prices in one request and gets 200 DTO', async () => {
      const req = createRequest({
        params: { id: '501' },
        body: {
          items: JSON.stringify([
            { requestItemId: 101, description: 'Gỗ sồi sơn PU mờ', unitPrice: 18500000 },
          ]),
          file_item_ids: JSON.stringify([101]),
          note: 'Đã gửi đủ bản vẽ & chốt giá',
        },
        files: [{ path: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve.jpg' }],
        user: { user_account_id: 1, email: 'owner@fssims.com', full_name: 'Owner' },
      });
      const res = createResponse();
      const next = jest.fn();

      submitOrderRequestDesignAndQuoteModel.mockResolvedValue({
        request_id: 501,
        request_code: 'REQ-WOOD-202611-001',
        order_type: 'CUSTOM',
        status: 'CONFIRMED',
        quoted_price: 18500000,
        quoted_at: '2026-11-30T16:30:00.000Z',
        staff_note: 'Đã gửi đủ bản vẽ & chốt giá',
        items: [
          {
            request_item_id: 101,
            item_name: 'Bàn họp gỗ sồi',
            quantity: 1,
            unit_price: 18500000,
            description: 'Gỗ sồi sơn PU mờ',
            images: [],
          },
        ],
        images: [],
      });

      await submitDesignAndQuote(req, res, next);

      expect(submitOrderRequestDesignAndQuoteModel).toHaveBeenCalledWith(501, {
        items: [{ requestItemId: 101, description: 'Gỗ sồi sơn PU mờ', unitPrice: 18500000 }],
        uploadedFiles: [
          {
            requestItemId: 101,
            imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve.jpg',
          },
        ],
        note: 'Đã gửi đủ bản vẽ & chốt giá',
        designedBy: 1,
        updatedBy: 'owner@fssims.com',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          data: expect.objectContaining({ status: 'CONFIRMED', quotedPrice: 18500000 }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('forwards 400 ApiError when any item lacks description or valid price', async () => {
      const next = jest.fn();

      await submitDesignAndQuote(
        createRequest({
          params: { id: '501' },
          body: { items: JSON.stringify([{ requestItemId: 101, description: 'OK', unitPrice: 0 }]) },
        }),
        createResponse(),
        next
      );

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
      expect(submitOrderRequestDesignAndQuoteModel).not.toHaveBeenCalled();
    });
  });

  describe('convertRequestToOrder', () => {
    test('converts READY request <= 10,000,000 VND directly into order without contract (201)', async () => {
      const req = createRequest({
        params: { id: '202' },
        body: {
          customerName: 'Le Thu Huong',
          customerPhone: '0977665544',
          depositAmount: 9200000,
          items: [{ request_item_id: 2, product_id: 10, quantity: 1, unit_price: 9200000 }],
        },
      });
      const res = createResponse();
      const next = jest.fn();

      convertRequestToOrderModel.mockResolvedValue({
        order_id: 301,
        order_code: 'ORD-20261208-0301',
        order_type: 'READY',
        contract_id: null,
        contact_name: 'Le Thu Huong',
        contact_phone: '0977665544',
        total_amount: 9200000,
        deposit_amount: 9200000,
        paid_amount: 9200000,
        status: 'CONFIRMED',
        items: [],
      });

      await convertRequestToOrder(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(convertRequestToOrderModel).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: 202,
          customerName: 'Le Thu Huong',
          depositAmount: 9200000,
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          data: expect.objectContaining({
            orderCode: 'ORD-20261208-0301',
            contractId: null,
          }),
        })
      );
    });

    test('forwards 400 ApiError when request amount exceeds 10,000,000 VND', async () => {
      const req = createRequest({
        params: { id: '202' },
        body: {
          customerName: 'Le Thu Huong',
          customerPhone: '0977665544',
          items: [{ request_item_id: 2, product_id: 10, quantity: 2, unit_price: 9200000 }],
        },
      });
      const next = jest.fn();

      await convertRequestToOrder(req, createResponse(), next);

      expect(convertRequestToOrderModel).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
    });

    test('forwards 409 ApiError when model rejects CUSTOM request', async () => {
      const req = createRequest({
        params: { id: '204' },
        body: {
          customerName: 'Nguyen Gia Bao',
          customerPhone: '0988112233',
          items: [{ request_item_id: 4, quantity: 1, unit_price: 8500000 }],
        },
      });
      const next = jest.fn();
      const customErr = new Error('Yêu cầu CUSTOM bắt buộc lập hợp đồng');
      customErr.statusCode = 409;
      convertRequestToOrderModel.mockRejectedValue(customErr);

      await convertRequestToOrder(req, createResponse(), next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
      expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });
    });
  });
});
