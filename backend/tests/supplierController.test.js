jest.mock('../src/models/SupplierModel', () => ({
  findSupplierById: jest.fn(),
  findSupplierByCode: jest.fn(),
  findSupplierByPhone: jest.fn(),
  getSuppliersWithPagination: jest.fn(),
  getSupplierWithReceiptHistory: jest.fn(),
  countMaterialReceiptsBySupplierId: jest.fn(),
  createSupplier: jest.fn(),
  updateSupplier: jest.fn(),
  deleteSupplier: jest.fn(),
  getActiveSuppliers: jest.fn(),
  generateNextSupplierCode: jest.fn(),
}));

const {
  findSupplierById,
  findSupplierByCode,
  findSupplierByPhone,
  getSuppliersWithPagination,
  getSupplierWithReceiptHistory,
  countMaterialReceiptsBySupplierId,
  createSupplier: createSupplierModel,
  updateSupplier: updateSupplierModel,
  deleteSupplier: deleteSupplierModel,
  getActiveSuppliers: getActiveSuppliersModel,
  generateNextSupplierCode,
} = require('../src/models/SupplierModel');

const { ApiError } = require('../src/utils/ApiError');

const {
  getSuppliers,
  getActiveSuppliers,
  getNextSupplierCode,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} = require('../src/controllers/supplierController');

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
    user: { full_name: 'Test Owner', email: 'owner@example.com' },
    params: {},
    query: {},
    body: {},
    originalUrl: '/api/suppliers',
    traceId: 'trace-test-123',
    ...overrides,
  };
}

function expectApiError(next, statusCode, detail) {
  expect(next).toHaveBeenCalledTimes(1);
  const error = next.mock.calls[0][0];
  expect(error).toBeInstanceOf(ApiError);
  expect(error.statusCode).toBe(statusCode);
  if (typeof detail === 'string') {
    expect(error.detail).toBe(detail);
  } else if (detail instanceof RegExp) {
    expect(error.detail).toMatch(detail);
  } else if (typeof detail === 'object' && detail !== null) {
    expect(error.detail).toEqual(expect.stringContaining(detail.toString()));
  }
}

describe('supplierController', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('getSuppliers', () => {
    it('returns supplier list with pagination on valid query', async () => {
      const mockResult = {
        suppliers: [
          {
            supplier_id: 1,
            supplier_code: 'NCC001',
            supplier_name: 'Gỗ An Cường',
            status: 'ACTIVE',
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };
      getSuppliersWithPagination.mockResolvedValue(mockResult);

      const req = createRequest({ query: { page: 1, limit: 10 } });
      const res = createResponse();
      const next = jest.fn();

      await getSuppliers(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách nhà cung cấp thành công',
          data: expect.any(Array),
          meta: expect.objectContaining({ total: 1, page: 1, limit: 10 }),
        })
      );
    });

    it('calls next with ApiError when model throws error', async () => {
      getSuppliersWithPagination.mockRejectedValue(new Error('DB Error'));

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await getSuppliers(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy danh sách nhà cung cấp');
    });
  });

  describe('getActiveSuppliers', () => {
    it('returns active suppliers list successfully', async () => {
      getActiveSuppliersModel.mockResolvedValue([
        { supplier_id: 1, supplier_code: 'NCC001', supplier_name: 'NCC A', status: 'ACTIVE' },
      ]);

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await getActiveSuppliers(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách nhà cung cấp khả dụng thành công',
          data: expect.any(Array),
        })
      );
    });

    it('calls next with ApiError when model throws error', async () => {
      getActiveSuppliersModel.mockRejectedValue(new Error('DB connection failed'));

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await getActiveSuppliers(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy danh sách nhà cung cấp khả dụng');
    });
  });

  describe('getSupplierById', () => {
    it('calls next with 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'invalid' } });
      const res = createResponse();
      const next = jest.fn();

      await getSupplierById(req, res, next);

      expectApiError(next, 400, 'ID nhà cung cấp không hợp lệ');
    });

    it('calls next with 404 when supplier is not found', async () => {
      getSupplierWithReceiptHistory.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();
      const next = jest.fn();

      await getSupplierById(req, res, next);

      expectApiError(next, 404, 'Không tìm thấy thông tin nhà cung cấp');
    });

    it('returns supplier details and receipt history on valid id', async () => {
      const mockSupplier = {
        supplier_id: 1,
        supplier_code: 'NCC001',
        supplier_name: 'Gỗ Đức Thành',
        phone_number: '0901234567',
        address: 'Hà Nội',
        status: 'ACTIVE',
        materialReceiptSupplierIdRecords: [
          {
            receipt_id: 10,
            receipt_code: 'PNK-202611-0001',
            receipt_date: '2026-11-20',
            total_amount: 5000000,
            status: 'COMPLETED',
          },
        ],
      };
      getSupplierWithReceiptHistory.mockResolvedValue(mockSupplier);

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();
      const next = jest.fn();

      await getSupplierById(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy thông tin chi tiết nhà cung cấp thành công',
          data: expect.objectContaining({
            supplier_id: 1,
            supplier_name: 'Gỗ Đức Thành',
            totalReceipts: 1,
          }),
        })
      );
    });

    it('calls next with ApiError when model throws error', async () => {
      getSupplierWithReceiptHistory.mockRejectedValue(new Error('DB Error'));

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();
      const next = jest.fn();

      await getSupplierById(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy thông tin nhà cung cấp');
    });
  });

  describe('getNextSupplierCode', () => {
    it('returns generated next supplier code', async () => {
      generateNextSupplierCode.mockResolvedValue('NCC005');

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await getNextSupplierCode(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy mã nhà cung cấp tiếp theo thành công',
          data: { nextCode: 'NCC005' },
        })
      );
    });

    it('calls next with ApiError when model throws error', async () => {
      generateNextSupplierCode.mockRejectedValue(new Error('Generator error'));

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await getNextSupplierCode(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi tạo mã nhà cung cấp');
    });
  });

  describe('createSupplier', () => {
    it('calls next with 400 when supplier_name is missing', async () => {
      const req = createRequest({ body: { supplier_name: '' } });
      const res = createResponse();
      const next = jest.fn();

      await createSupplier(req, res, next);

      expectApiError(next, 400, 'Tên nhà cung cấp là bắt buộc');
    });

    it('calls next with 409 when supplier_code already exists', async () => {
      findSupplierByCode.mockResolvedValue({ supplier_id: 1, supplier_code: 'NCC001' });

      const req = createRequest({
        body: { supplier_code: 'NCC001', supplier_name: 'Nhà Cung Cấp Trùng' },
      });
      const res = createResponse();
      const next = jest.fn();

      await createSupplier(req, res, next);

      expectApiError(next, 409, "Mã nhà cung cấp 'NCC001' đã tồn tại trên hệ thống");
    });

    it('calls next with 409 when phone_number already exists', async () => {
      findSupplierByCode.mockResolvedValue(null);
      generateNextSupplierCode.mockResolvedValue('NCC001');
      findSupplierByPhone.mockResolvedValue({
        supplier_id: 1,
        supplier_code: 'NCC001',
        supplier_name: 'Gỗ Đức Thành',
      });

      const req = createRequest({
        body: { supplier_name: 'NCC Trùng SĐT', phone_number: '0901234567' },
      });
      const res = createResponse();
      const next = jest.fn();

      await createSupplier(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const err = next.mock.calls[0][0];
      expect(err).toBeInstanceOf(ApiError);
      expect(err.statusCode).toBe(409);
      expect(err.detail).toContain("Số điện thoại '0901234567' đã được đăng ký bởi nhà cung cấp 'Gỗ Đức Thành'");
      expect(createSupplierModel).not.toHaveBeenCalled();
    });

    it('creates supplier successfully when data is valid', async () => {
      findSupplierByCode.mockResolvedValue(null);
      generateNextSupplierCode.mockResolvedValue('NCC002');
      createSupplierModel.mockResolvedValue({
        supplier_id: 2,
        supplier_code: 'NCC002',
        supplier_name: 'Công ty Gỗ Nam Định',
        status: 'ACTIVE',
      });

      const req = createRequest({
        body: { supplier_name: 'Công ty Gỗ Nam Định' },
      });
      const res = createResponse();
      const next = jest.fn();

      await createSupplier(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo nhà cung cấp mới thành công',
          data: expect.objectContaining({ supplier_id: 2 }),
        })
      );
    });

    it('calls next with ApiError when creation fails in model', async () => {
      findSupplierByCode.mockResolvedValue(null);
      generateNextSupplierCode.mockResolvedValue('NCC002');
      createSupplierModel.mockRejectedValue(new Error('Insert error'));

      const req = createRequest({
        body: { supplier_name: 'Công ty Gỗ Nam Định' },
      });
      const res = createResponse();
      const next = jest.fn();

      await createSupplier(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi tạo nhà cung cấp');
    });
  });

  describe('updateSupplier', () => {
    it('calls next with 400 when id is invalid', async () => {
      const req = createRequest({
        params: { id: 'not-a-number' },
        body: { supplier_name: 'Tên mới' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expectApiError(next, 400, 'ID nhà cung cấp không hợp lệ');
    });

    it('calls next with 400 when client tries to change supplier_code', async () => {
      const req = createRequest({
        params: { id: '1' },
        body: { supplier_code: 'NCC999' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expectApiError(next, 400, 'Không được phép thay đổi mã nhà cung cấp (supplier_code)');
    });

    it('calls next with 400 when supplier_name is empty string', async () => {
      const req = createRequest({
        params: { id: '1' },
        body: { supplier_name: '   ' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expectApiError(next, 400, 'Tên nhà cung cấp không được để trống');
    });

    it('calls next with 404 when supplier to update is not found', async () => {
      findSupplierById.mockResolvedValue(null);

      const req = createRequest({
        params: { id: '99' },
        body: { supplier_name: 'Tên mới' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expectApiError(next, 404, 'Không tìm thấy thông tin nhà cung cấp');
    });

    it('calls next with 409 when updated phone_number already belongs to another supplier', async () => {
      findSupplierById.mockResolvedValue({ supplier_id: 2, supplier_name: 'Công ty Hiện Tại' });
      findSupplierByPhone.mockResolvedValue({
        supplier_id: 1,
        supplier_code: 'NCC001',
        supplier_name: 'Gỗ Đức Thành',
      });

      const req = createRequest({
        params: { id: '2' },
        body: { phone_number: '0901234567' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const err = next.mock.calls[0][0];
      expect(err).toBeInstanceOf(ApiError);
      expect(err.statusCode).toBe(409);
      expect(err.detail).toContain("Số điện thoại '0901234567' đã được đăng ký bởi nhà cung cấp 'Gỗ Đức Thành'");
      expect(updateSupplierModel).not.toHaveBeenCalled();
    });

    it('updates supplier successfully', async () => {
      findSupplierById.mockResolvedValue({ supplier_id: 1, supplier_name: 'Tên cũ' });
      updateSupplierModel.mockResolvedValue({
        supplier_id: 1,
        supplier_code: 'NCC001',
        supplier_name: 'Tên đã cập nhật',
        status: 'ACTIVE',
      });

      const req = createRequest({
        params: { id: '1' },
        body: { supplier_name: 'Tên đã cập nhật' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật thông tin nhà cung cấp thành công',
          data: expect.objectContaining({ supplier_name: 'Tên đã cập nhật' }),
        })
      );
    });

    it('calls next with ApiError when update model fails', async () => {
      findSupplierById.mockResolvedValue({ supplier_id: 1, supplier_name: 'Tên cũ' });
      updateSupplierModel.mockRejectedValue(new Error('DB error on update'));

      const req = createRequest({
        params: { id: '1' },
        body: { supplier_name: 'Tên đã cập nhật' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateSupplier(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi cập nhật nhà cung cấp');
    });
  });

  describe('deleteSupplier', () => {
    it('calls next with 400 when id is invalid', async () => {
      const req = createRequest({ params: { id: 'abc' } });
      const res = createResponse();
      const next = jest.fn();

      await deleteSupplier(req, res, next);

      expectApiError(next, 400, 'ID nhà cung cấp không hợp lệ');
    });

    it('calls next with 404 when supplier to delete is not found', async () => {
      findSupplierById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '99' } });
      const res = createResponse();
      const next = jest.fn();

      await deleteSupplier(req, res, next);

      expectApiError(next, 404, 'Không tìm thấy thông tin nhà cung cấp');
    });

    it('calls next with 409 when supplier has existing material receipts', async () => {
      findSupplierById.mockResolvedValue({ supplier_id: 1, supplier_name: 'Gỗ Sao Mai' });
      countMaterialReceiptsBySupplierId.mockResolvedValue(3);

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();
      const next = jest.fn();

      await deleteSupplier(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const err = next.mock.calls[0][0];
      expect(err).toBeInstanceOf(ApiError);
      expect(err.statusCode).toBe(409);
      expect(err.detail).toContain("Không thể xóa vì nhà cung cấp 'Gỗ Sao Mai' đã phát sinh 3 phiếu nhập kho");
      expect(err.suggestAction).toBe('INACTIVE');
      expect(err.receiptCount).toBe(3);
    });

    it('deletes supplier successfully when no receipts exist', async () => {
      findSupplierById.mockResolvedValue({ supplier_id: 1, supplier_name: 'Gỗ Mới' });
      countMaterialReceiptsBySupplierId.mockResolvedValue(0);
      deleteSupplierModel.mockResolvedValue(true);

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();
      const next = jest.fn();

      await deleteSupplier(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xóa nhà cung cấp thành công',
          data: null,
        })
      );
    });

    it('calls next with ApiError when delete model fails', async () => {
      findSupplierById.mockResolvedValue({ supplier_id: 1, supplier_name: 'Gỗ Mới' });
      countMaterialReceiptsBySupplierId.mockResolvedValue(0);
      deleteSupplierModel.mockRejectedValue(new Error('DB delete failure'));

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();
      const next = jest.fn();

      await deleteSupplier(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi xóa nhà cung cấp');
    });
  });
});
