jest.mock('../src/models/RawMaterialModel', () => ({
  findRawMaterialById: jest.fn(),
  findRawMaterialByCode: jest.fn(),
  getRawMaterialsWithPagination: jest.fn(),
  countRawMaterialUsage: jest.fn(),
  createRawMaterial: jest.fn(),
  updateRawMaterial: jest.fn(),
  deleteRawMaterial: jest.fn(),
  generateNextRawMaterialCode: jest.fn(),
  getRawMaterialStockSummary: jest.fn(),
}));

const {
  findRawMaterialById,
  findRawMaterialByCode,
  getRawMaterialsWithPagination,
  countRawMaterialUsage,
  createRawMaterial: createRawMaterialModel,
  updateRawMaterial: updateRawMaterialModel,
  deleteRawMaterial: deleteRawMaterialModel,
  generateNextRawMaterialCode,
  getRawMaterialStockSummary: getRawMaterialStockSummaryModel,
} = require('../src/models/RawMaterialModel');

const {
  getRawMaterials,
  getRawMaterialStockSummary,
  getNextRawMaterialCode,
  getRawMaterialById,
  createRawMaterial,
  updateRawMaterial,
  deleteRawMaterial,
} = require('../src/controllers/rawMaterialController');

const { ApiError } = require('../src/utils/ApiError');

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
    originalUrl: '/api/raw-materials',
    traceId: 'trace-test-rm-123',
    ...overrides,
  };
}

describe('rawMaterialController Unit Tests', () => {
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    next = jest.fn();
  });

  describe('getRawMaterials', () => {
    it('returns raw materials list with pagination metadata in standardized format', async () => {
      getRawMaterialsWithPagination.mockResolvedValue({
        materials: [
          {
            raw_material_id: 1,
            raw_code: 'RAW-WOOD-01',
            raw_name: 'Gỗ thông Chile',
            quantity_on_hand: 50,
            min_quantity: 10,
            unit: 'BOARD',
            status: 'ACTIVE',
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      });

      const req = createRequest({ query: { page: '1', limit: '10' } });
      const res = createResponse();

      await getRawMaterials(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách nguyên vật liệu thành công',
          data: expect.arrayContaining([
            expect.objectContaining({ raw_material_id: 1, raw_code: 'RAW-WOOD-01' }),
          ]),
          meta: expect.objectContaining({
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1,
          }),
        })
      );
    });

    it('calls next with ApiError 500 when model throws an error', async () => {
      getRawMaterialsWithPagination.mockRejectedValue(new Error('DB failure'));

      const req = createRequest();
      const res = createResponse();

      await getRawMaterials(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('getRawMaterialStockSummary', () => {
    it('returns stock summary in standardized format', async () => {
      getRawMaterialStockSummaryModel.mockResolvedValue({
        totalMaterials: 25,
        lowStockMaterials: 3,
        outOfStockMaterials: 1,
        normalStockMaterials: 21,
      });

      const req = createRequest();
      const res = createResponse();

      await getRawMaterialStockSummary(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy thống kê tồn kho nguyên vật liệu thành công',
          data: expect.objectContaining({
            totalMaterials: 25,
            lowStockMaterials: 3,
          }),
        })
      );
    });

    it('calls next with ApiError 500 on model error', async () => {
      getRawMaterialStockSummaryModel.mockRejectedValue(new Error('Summary DB error'));

      const req = createRequest();
      const res = createResponse();

      await getRawMaterialStockSummary(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('getNextRawMaterialCode', () => {
    it('returns generated nextCode in standardized format', async () => {
      generateNextRawMaterialCode.mockResolvedValue('RAW-WOOD-02');

      const req = createRequest();
      const res = createResponse();

      await getNextRawMaterialCode(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy mã nguyên vật liệu tiếp theo thành công',
          data: { nextCode: 'RAW-WOOD-02' },
        })
      );
    });

    it('calls next with ApiError 500 on model error', async () => {
      generateNextRawMaterialCode.mockRejectedValue(new Error('Code generation error'));

      const req = createRequest();
      const res = createResponse();

      await getNextRawMaterialCode(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('getRawMaterialById', () => {
    it('calls next with ApiError 400 when ID is invalid', async () => {
      const req = createRequest({ params: { id: 'invalid' } });
      const res = createResponse();

      await getRawMaterialById(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when material is not found', async () => {
      findRawMaterialById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await getRawMaterialById(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('returns material details and usage when found', async () => {
      findRawMaterialById.mockResolvedValue({
        raw_material_id: 1,
        raw_code: 'RAW-WOOD-01',
        raw_name: 'Gỗ thông Chile',
        unit: 'BOARD',
        status: 'ACTIVE',
      });
      countRawMaterialUsage.mockResolvedValue({
        receiptItemCount: 2,
        issueItemCount: 1,
        totalUsage: 3,
      });

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await getRawMaterialById(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy chi tiết nguyên vật liệu thành công',
          data: expect.objectContaining({
            raw_material_id: 1,
            usage: expect.objectContaining({ totalUsage: 3 }),
          }),
        })
      );
    });

    it('calls next with ApiError 500 on model error', async () => {
      findRawMaterialById.mockRejectedValue(new Error('DB error'));

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await getRawMaterialById(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('createRawMaterial', () => {
    it('calls next with ApiError 400 when validation fails', async () => {
      const req = createRequest({ body: {} });
      const res = createResponse();

      await createRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 409 when raw_code already exists', async () => {
      findRawMaterialByCode.mockResolvedValue({ raw_material_id: 2, raw_code: 'RAW-EXISTING' });

      const req = createRequest({
        body: {
          raw_code: 'RAW-EXISTING',
          raw_name: 'Gỗ sồi nhập khẩu',
          unit: 'BOARD',
        },
      });
      const res = createResponse();

      await createRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(409);
    });

    it('creates raw material successfully with auto-generated code and returns 201', async () => {
      generateNextRawMaterialCode.mockResolvedValue('RAW-AUTO-01');
      createRawMaterialModel.mockResolvedValue({
        raw_material_id: 10,
        raw_code: 'RAW-AUTO-01',
        raw_name: 'Gỗ thông mới',
      });
      findRawMaterialById.mockResolvedValue({
        raw_material_id: 10,
        raw_code: 'RAW-AUTO-01',
        raw_name: 'Gỗ thông mới',
        unit: 'BOARD',
        status: 'ACTIVE',
      });

      const req = createRequest({
        body: {
          raw_name: 'Gỗ thông mới',
          unit: 'BOARD',
        },
      });
      const res = createResponse();

      await createRawMaterial(req, res, next);

      expect(createRawMaterialModel).toHaveBeenCalledWith(
        expect.objectContaining({
          raw_code: 'RAW-AUTO-01',
          raw_name: 'Gỗ thông mới',
          createby: 'owner@example.com',
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Thêm mới nguyên vật liệu thành công',
          data: expect.objectContaining({
            raw_material_id: 10,
            raw_code: 'RAW-AUTO-01',
          }),
        })
      );
    });

    it('creates raw material successfully with explicit valid code', async () => {
      findRawMaterialByCode.mockResolvedValue(null);
      createRawMaterialModel.mockResolvedValue({
        raw_material_id: 11,
        raw_code: 'RAW-CUSTOM-01',
        raw_name: 'Gỗ sồi Mỹ',
      });
      findRawMaterialById.mockResolvedValue({
        raw_material_id: 11,
        raw_code: 'RAW-CUSTOM-01',
        raw_name: 'Gỗ sồi Mỹ',
        unit: 'BOARD',
        status: 'ACTIVE',
      });

      const req = createRequest({
        body: {
          raw_code: 'RAW-CUSTOM-01',
          raw_name: 'Gỗ sồi Mỹ',
          unit: 'BOARD',
        },
      });
      const res = createResponse();

      await createRawMaterial(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          data: expect.objectContaining({ raw_code: 'RAW-CUSTOM-01' }),
        })
      );
    });

    it('calls next with ApiError 500 when creation throws error', async () => {
      generateNextRawMaterialCode.mockResolvedValue('RAW-AUTO-02');
      createRawMaterialModel.mockRejectedValue(new Error('Insert error'));

      const req = createRequest({
        body: {
          raw_name: 'Gỗ thông mới',
          unit: 'BOARD',
        },
      });
      const res = createResponse();

      await createRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('updateRawMaterial', () => {
    it('calls next with ApiError 400 when ID is invalid', async () => {
      const req = createRequest({ params: { id: 'abc' } });
      const res = createResponse();

      await updateRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when material is not found', async () => {
      findRawMaterialById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' }, body: { raw_name: 'Updated Name' } });
      const res = createResponse();

      await updateRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('calls next with ApiError 400 when update validation fails', async () => {
      findRawMaterialById.mockResolvedValue({ raw_material_id: 1, raw_name: 'Old Name' });

      const req = createRequest({
        params: { id: '1' },
        body: { raw_name: '' }, // empty name invalid
      });
      const res = createResponse();

      await updateRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('updates raw material successfully and returns 200 with data', async () => {
      findRawMaterialById
        .mockResolvedValueOnce({
          raw_material_id: 1,
          raw_code: 'RAW-WOOD-01',
          raw_name: 'Old Name',
        })
        .mockResolvedValueOnce({
          raw_material_id: 1,
          raw_code: 'RAW-WOOD-01',
          raw_name: 'Updated Wood Name',
          unit: 'BOARD',
          status: 'ACTIVE',
        });
      updateRawMaterialModel.mockResolvedValue(true);

      const req = createRequest({
        params: { id: '1' },
        body: {
          raw_name: 'Updated Wood Name',
          unit: 'BOARD',
        },
      });
      const res = createResponse();

      await updateRawMaterial(req, res, next);

      expect(updateRawMaterialModel).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          raw_name: 'Updated Wood Name',
          modifieby: 'owner@example.com',
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật thông tin nguyên vật liệu thành công',
          data: expect.objectContaining({
            raw_material_id: 1,
            raw_name: 'Updated Wood Name',
          }),
        })
      );
    });

    it('calls next with ApiError 500 when update model throws error', async () => {
      findRawMaterialById.mockResolvedValue({
        raw_material_id: 1,
        raw_name: 'Old Name',
      });
      updateRawMaterialModel.mockRejectedValue(new Error('Update DB error'));

      const req = createRequest({
        params: { id: '1' },
        body: { raw_name: 'New Name' },
      });
      const res = createResponse();

      await updateRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });

  describe('deleteRawMaterial', () => {
    it('calls next with ApiError 400 when ID is invalid', async () => {
      const req = createRequest({ params: { id: 'invalid' } });
      const res = createResponse();

      await deleteRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('calls next with ApiError 404 when material is not found', async () => {
      findRawMaterialById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await deleteRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('calls next with ApiError 400 when material has usage (receipts or issues)', async () => {
      findRawMaterialById.mockResolvedValue({ raw_material_id: 1, raw_name: 'In use material' });
      countRawMaterialUsage.mockResolvedValue({
        receiptItemCount: 1,
        issueItemCount: 1,
        totalUsage: 2,
      });

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(400);
      expect(next.mock.calls[0][0].detail).toContain('Không thể xóa nguyên vật liệu do đã có');
    });

    it('deletes material successfully when totalUsage is 0 and returns 200 with data: null', async () => {
      findRawMaterialById.mockResolvedValue({ raw_material_id: 1, raw_name: 'Unused material' });
      countRawMaterialUsage.mockResolvedValue({
        receiptItemCount: 0,
        issueItemCount: 0,
        totalUsage: 0,
      });
      deleteRawMaterialModel.mockResolvedValue(true);

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteRawMaterial(req, res, next);

      expect(deleteRawMaterialModel).toHaveBeenCalledWith(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xóa nguyên vật liệu thành công',
          data: null,
        })
      );
    });

    it('calls next with ApiError 500 when delete model throws error', async () => {
      findRawMaterialById.mockResolvedValue({ raw_material_id: 1, raw_name: 'Material' });
      countRawMaterialUsage.mockResolvedValue({ totalUsage: 0 });
      deleteRawMaterialModel.mockRejectedValue(new Error('Delete DB error'));

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteRawMaterial(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(ApiError));
      expect(next.mock.calls[0][0].statusCode).toBe(500);
    });
  });
});
