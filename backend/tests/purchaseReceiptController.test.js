const {
  getReceipts,
  getReceiptSummary,
  getNextReceiptCode,
  getReceiptById,
  createReceipt,
  updateReceipt,
  confirmReceipt,
  cancelReceipt,
  deleteReceipt,
} = require('../src/controllers/purchaseReceiptController');

const {
  findReceiptById,
  findReceiptByCode,
  getReceiptsWithPagination,
  getReceiptStatistics,
  generateNextReceiptCode,
  createReceiptWithItems,
  updateReceiptWithItems,
  deleteReceipt: deleteReceiptModel,
} = require('../src/models/MaterialReceiptModel');

const { validateSupplierForReceipt } = require('../src/models/SupplierModel');
const { findRawMaterialById } = require('../src/models/RawMaterialModel');
const { ApiError } = require('../src/utils/ApiError');

jest.mock('../src/models/MaterialReceiptModel', () => ({
  findReceiptById: jest.fn(),
  findReceiptByCode: jest.fn(),
  getReceiptsWithPagination: jest.fn(),
  getReceiptStatistics: jest.fn(),
  generateNextReceiptCode: jest.fn(),
  createReceiptWithItems: jest.fn(),
  updateReceiptWithItems: jest.fn(),
  deleteReceipt: jest.fn(),
}));

jest.mock('../src/models/SupplierModel', () => ({
  validateSupplierForReceipt: jest.fn(),
}));

jest.mock('../src/models/RawMaterialModel', () => ({
  findRawMaterialById: jest.fn(),
}));

describe('purchaseReceiptController Unit Tests', () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      query: {},
      params: {},
      body: {},
      user: { sub: 1, email: 'owner@example.com' },
      originalUrl: '/api/purchase-receipts',
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
  });

  describe('getReceipts', () => {
    test('returns receipts with pagination metadata in standardized format', async () => {
      req.query = { page: '1', limit: '10' };
      const mockResult = {
        receipts: [
          {
            receipt_id: 1,
            receipt_code: 'PNK-20261124-001',
            supplier_id: 10,
            supplier: { supplier_name: 'NCC A', supplier_code: 'NCC001' },
            receipt_date: '2026-11-24',
            total_amount: 5000000,
            status: 'CONFIRMED',
            items: [{ quantity: 10 }],
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };

      getReceiptsWithPagination.mockResolvedValueOnce(mockResult);

      await getReceipts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách phiếu nhập thành công',
          data: expect.any(Array),
          meta: {
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1,
          },
        })
      );
      expect(res.json.mock.calls[0][0].data[0].receipt_code).toBe('PNK-20261124-001');
    });

    test('calls next with ApiError 500 when model throws an error', async () => {
      getReceiptsWithPagination.mockRejectedValueOnce(new Error('DB failure'));

      await getReceipts(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
    });
  });

  describe('getReceiptSummary', () => {
    test('returns summary statistics in standardized format', async () => {
      const mockSummary = {
        totalReceipts: 10,
        draftCount: 2,
        confirmedCount: 7,
        cancelledCount: 1,
        confirmedTotalAmount: 150000000,
      };

      getReceiptStatistics.mockResolvedValueOnce(mockSummary);

      await getReceiptSummary(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy thống kê phiếu nhập thành công',
          data: mockSummary,
        })
      );
    });

    test('calls next with ApiError 500 on model error', async () => {
      getReceiptStatistics.mockRejectedValueOnce(new Error('Stats error'));

      await getReceiptSummary(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
    });
  });

  describe('getNextReceiptCode', () => {
    test('returns generated next code in standardized format', async () => {
      req.query = { date: '2026-11-25' };
      generateNextReceiptCode.mockResolvedValueOnce('PNK-20261125-001');

      await getNextReceiptCode(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy mã phiếu nhập tiếp theo thành công',
          data: { nextCode: 'PNK-20261125-001' },
        })
      );
    });

    test('calls next with ApiError 500 on model error', async () => {
      generateNextReceiptCode.mockRejectedValueOnce(new Error('Sequence error'));

      await getNextReceiptCode(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
    });
  });

  describe('getReceiptById', () => {
    test('calls next with ApiError 400 when id is invalid', async () => {
      req.params = { id: 'invalid-id' };

      await getReceiptById(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('ID phiếu nhập không hợp lệ.');
    });

    test('calls next with ApiError 404 when receipt is not found', async () => {
      req.params = { id: '999' };
      findReceiptById.mockResolvedValueOnce(null);

      await getReceiptById(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(404);
      expect(error.detail).toBe('Không tìm thấy phiếu nhập.');
    });

    test('returns receipt details when found', async () => {
      req.params = { id: '1' };
      const mockReceipt = {
        receipt_id: 1,
        receipt_code: 'PNK-20261124-001',
        receipt_date: '2026-11-24',
        total_amount: 5000000,
        status: 'CONFIRMED',
        supplier: { supplier_id: 10, supplier_name: 'NCC A' },
        items: [
          {
            receipt_item_id: 1,
            raw_material_id: 101,
            quantity: 5,
            unit_price: 1000000,
            rawMaterial: { raw_name: 'Gỗ sồi', unit: 'TAM' },
          },
        ],
      };

      findReceiptById.mockResolvedValueOnce(mockReceipt);

      await getReceiptById(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy chi tiết phiếu nhập thành công',
          data: expect.objectContaining({
            receipt_code: 'PNK-20261124-001',
            purchase_receipt_id: 1,
          }),
        })
      );
    });
  });

  describe('createReceipt', () => {
    test('calls next with ApiError 400 when input validation fails', async () => {
      req.body = { supplier_id: null };

      await createReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
    });

    test('calls next with ApiError 400 when supplier is not active or invalid', async () => {
      req.body = {
        supplier_id: 10,
        receipt_date: '2026-11-25',
        items: [{ raw_material_id: 101, quantity: 5, unit_price: 100000 }],
      };

      validateSupplierForReceipt.mockResolvedValueOnce({
        isValid: false,
        message: 'Nhà cung cấp đã ngừng hoạt động',
      });

      await createReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('Nhà cung cấp đã ngừng hoạt động');
    });

    test('calls next with ApiError 400 when raw material does not exist', async () => {
      req.body = {
        supplier_id: 10,
        receipt_date: '2026-11-25',
        items: [{ raw_material_id: 999, quantity: 5, unit_price: 100000 }],
      };

      validateSupplierForReceipt.mockResolvedValueOnce({ isValid: true });
      findRawMaterialById.mockResolvedValueOnce(null);

      await createReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('không tồn tại trong hệ thống');
    });

    test('calls next with ApiError 409 when receipt_code already exists', async () => {
      req.body = {
        receipt_code: 'PNK-EXISTING',
        supplier_id: 10,
        receipt_date: '2026-11-25',
        items: [{ raw_material_id: 101, quantity: 5, unit_price: 100000 }],
      };

      validateSupplierForReceipt.mockResolvedValueOnce({ isValid: true });
      findRawMaterialById.mockResolvedValueOnce({ raw_name: 'Gỗ sồi', status: 'ACTIVE' });
      findReceiptByCode.mockResolvedValueOnce({ receipt_id: 5 });

      await createReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(409);
      expect(error.detail).toContain('đã tồn tại trong hệ thống');
    });

    test('creates DRAFT receipt successfully and returns 201', async () => {
      req.body = {
        supplier_id: 10,
        receipt_date: '2026-11-25',
        status: 'DRAFT',
        items: [{ raw_material_id: 101, quantity: 5, unit_price: 100000 }],
      };

      validateSupplierForReceipt.mockResolvedValueOnce({ isValid: true });
      findRawMaterialById.mockResolvedValueOnce({ raw_name: 'Gỗ sồi', status: 'ACTIVE' });
      generateNextReceiptCode.mockResolvedValueOnce('PNK-20261125-001');

      const mockCreated = {
        receipt_id: 1,
        receipt_code: 'PNK-20261125-001',
        supplier_id: 10,
        receipt_date: '2026-11-25',
        status: 'DRAFT',
        items: [],
      };
      createReceiptWithItems.mockResolvedValueOnce(mockCreated);

      await createReceipt(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo phiếu nhập nháp thành công.',
          data: expect.objectContaining({
            receipt_code: 'PNK-20261125-001',
          }),
        })
      );
    });

    test('creates CONFIRMED receipt successfully and returns 201 with confirmed message', async () => {
      req.body = {
        supplier_id: 10,
        receipt_date: '2026-11-25',
        status: 'CONFIRMED',
        items: [{ raw_material_id: 101, quantity: 5, unit_price: 100000 }],
      };

      validateSupplierForReceipt.mockResolvedValueOnce({ isValid: true });
      findRawMaterialById.mockResolvedValueOnce({ raw_name: 'Gỗ sồi', status: 'ACTIVE' });
      generateNextReceiptCode.mockResolvedValueOnce('PNK-20261125-002');

      const mockCreated = {
        receipt_id: 2,
        receipt_code: 'PNK-20261125-002',
        supplier_id: 10,
        receipt_date: '2026-11-25',
        status: 'CONFIRMED',
        items: [],
      };
      createReceiptWithItems.mockResolvedValueOnce(mockCreated);

      await createReceipt(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo phiếu nhập và xác nhận nhập kho thành công. Tồn kho đã được cộng.',
        })
      );
    });
  });

  describe('updateReceipt', () => {
    test('calls next with ApiError 400 when receipt is not DRAFT', async () => {
      req.params = { id: '1' };
      req.body = { supplier_id: 10, receipt_date: '2026-11-25' };

      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'CONFIRMED',
      });

      await updateReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('Chỉ được phép chỉnh sửa phiếu nhập khi ở trạng thái nháp');
    });

    test('updates DRAFT receipt successfully and returns 200', async () => {
      req.params = { id: '1' };
      req.body = {
        supplier_id: 10,
        receipt_date: '2026-11-25',
        status: 'DRAFT',
        items: [{ raw_material_id: 101, quantity: 10, unit_price: 100000 }],
      };

      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        supplier_id: 10,
        status: 'DRAFT',
      });
      findRawMaterialById.mockResolvedValueOnce({ raw_name: 'Gỗ sồi', status: 'ACTIVE' });

      const mockUpdated = {
        receipt_id: 1,
        receipt_code: 'PNK-20261125-001',
        supplier_id: 10,
        receipt_date: '2026-11-25',
        status: 'DRAFT',
        items: [],
      };
      updateReceiptWithItems.mockResolvedValueOnce(mockUpdated);

      await updateReceipt(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật phiếu nhập nháp thành công.',
          data: expect.objectContaining({
            receipt_code: 'PNK-20261125-001',
          }),
        })
      );
    });
  });

  describe('confirmReceipt', () => {
    test('calls next with ApiError 400 when receipt is already CONFIRMED', async () => {
      req.params = { id: '1' };
      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'CONFIRMED',
      });

      await confirmReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('Phiếu nhập đã được xác nhận nhập kho trước đó.');
    });

    test('confirms DRAFT receipt and returns 200', async () => {
      req.params = { id: '1' };
      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'DRAFT',
      });

      const mockUpdated = {
        receipt_id: 1,
        receipt_code: 'PNK-20261125-001',
        status: 'CONFIRMED',
        items: [],
      };
      updateReceiptWithItems.mockResolvedValueOnce(mockUpdated);

      await confirmReceipt(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xác nhận nhập kho thành công. Số lượng tồn kho nguyên vật liệu đã được cập nhật.',
        })
      );
    });
  });

  describe('cancelReceipt', () => {
    test('calls next with ApiError 400 when receipt is CONFIRMED', async () => {
      req.params = { id: '1' };
      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'CONFIRMED',
      });

      await cancelReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('Phiếu nhập đã xác nhận nhập kho (CONFIRMED) không thể hủy.');
    });

    test('cancels DRAFT receipt and returns 200', async () => {
      req.params = { id: '1' };
      req.body = { note: 'Lý do hủy test' };

      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'DRAFT',
        note: 'Ghi chú cũ',
      });

      const mockCancelled = {
        receipt_id: 1,
        receipt_code: 'PNK-20261125-001',
        status: 'CANCELLED',
        note: 'Lý do hủy test',
        items: [],
      };
      updateReceiptWithItems.mockResolvedValueOnce(mockCancelled);

      await cancelReceipt(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Hủy phiếu nhập thành công.',
          data: expect.objectContaining({
            status: 'CANCELLED',
          }),
        })
      );
    });
  });

  describe('deleteReceipt', () => {
    test('calls next with ApiError 400 when receipt is CONFIRMED', async () => {
      req.params = { id: '1' };
      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'CONFIRMED',
      });

      await deleteReceipt(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('Không thể xóa phiếu nhập đã xác nhận');
    });

    test('deletes DRAFT or CANCELLED receipt and returns 200 with data: null', async () => {
      req.params = { id: '1' };
      findReceiptById.mockResolvedValueOnce({
        receipt_id: 1,
        status: 'DRAFT',
      });
      deleteReceiptModel.mockResolvedValueOnce(true);

      await deleteReceipt(req, res, next);

      expect(deleteReceiptModel).toHaveBeenCalledWith(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xóa phiếu nhập thành công.',
          data: null,
        })
      );
    });
  });
});
