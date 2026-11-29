const {
  getMaterialExports,
  getMaterialExportSummary,
  getNextMaterialExportCode,
  getMaterialExportById,
  createMaterialExport,
  updateMaterialExport,
  confirmMaterialExport,
  cancelMaterialExport,
  deleteMaterialExport,
} = require('../src/controllers/materialExportController');

const {
  findIssueById,
  findIssueByCode,
  getIssuesWithPagination,
  getIssueStatistics,
  generateNextIssueCode,
  createIssueWithItems,
  updateIssueWithItems,
  deleteIssue,
} = require('../src/models/MaterialIssueModel');

const { findRawMaterialById } = require('../src/models/RawMaterialModel');
const { ApiError } = require('../src/utils/ApiError');

jest.mock('../src/models/MaterialIssueModel', () => ({
  findIssueById: jest.fn(),
  findIssueByCode: jest.fn(),
  getIssuesWithPagination: jest.fn(),
  getIssueStatistics: jest.fn(),
  generateNextIssueCode: jest.fn(),
  createIssueWithItems: jest.fn(),
  updateIssueWithItems: jest.fn(),
  deleteIssue: jest.fn(),
}));

jest.mock('../src/models/RawMaterialModel', () => ({
  findRawMaterialById: jest.fn(),
}));

describe('materialExportController Unit Tests', () => {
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
      originalUrl: '/api/material-exports',
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
  });

  describe('getMaterialExports', () => {
    test('returns material export list with pagination metadata in standardized format', async () => {
      req.query = { page: '1', limit: '10' };
      const mockResult = {
        issues: [
          {
            issue_id: 1,
            issue_code: 'PXK-20261125-001',
            production_id: 10,
            productionOrder: { production_code: 'LGC-001', production_type: 'CUSTOM' },
            issue_date: '2026-11-25',
            status: 'CONFIRMED',
            items: [{ quantity: 5 }],
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };

      getIssuesWithPagination.mockResolvedValueOnce(mockResult);

      await getMaterialExports(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách phiếu xuất kho thành công',
          data: expect.any(Array),
          meta: {
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1,
          },
        })
      );
      expect(res.json.mock.calls[0][0].data[0].issue_code).toBe('PXK-20261125-001');
    });

    test('calls next with ApiError 500 when model throws an error', async () => {
      getIssuesWithPagination.mockRejectedValueOnce(new Error('DB failure'));

      await getMaterialExports(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
    });
  });

  describe('getMaterialExportSummary', () => {
    test('returns summary statistics in standardized format', async () => {
      const mockSummary = {
        totalIssues: 15,
        draftCount: 3,
        confirmedCount: 11,
        cancelledCount: 1,
        totalQuantityIssued: 350,
      };

      getIssueStatistics.mockResolvedValueOnce(mockSummary);

      await getMaterialExportSummary(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy thống kê phiếu xuất kho thành công',
          data: mockSummary,
        })
      );
    });

    test('calls next with ApiError 500 on model error', async () => {
      getIssueStatistics.mockRejectedValueOnce(new Error('Stats error'));

      await getMaterialExportSummary(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
    });
  });

  describe('getNextMaterialExportCode', () => {
    test('returns generated next code in standardized format', async () => {
      req.query = { date: '2026-11-25' };
      generateNextIssueCode.mockResolvedValueOnce('PXK-20261125-001');

      await getNextMaterialExportCode(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy mã phiếu xuất tiếp theo thành công',
          data: { nextCode: 'PXK-20261125-001' },
        })
      );
    });

    test('calls next with ApiError 500 on model error', async () => {
      generateNextIssueCode.mockRejectedValueOnce(new Error('Sequence error'));

      await getNextMaterialExportCode(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(500);
    });
  });

  describe('getMaterialExportById', () => {
    test('calls next with ApiError 400 when id is invalid', async () => {
      req.params = { id: 'invalid-id' };

      await getMaterialExportById(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('ID phiếu xuất kho không hợp lệ.');
    });

    test('calls next with ApiError 404 when issue is not found', async () => {
      req.params = { id: '999' };
      findIssueById.mockResolvedValueOnce(null);

      await getMaterialExportById(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(404);
      expect(error.detail).toBe('Không tìm thấy phiếu xuất kho.');
    });

    test('returns issue details when found', async () => {
      req.params = { id: '1' };
      const mockIssue = {
        issue_id: 1,
        issue_code: 'PXK-20261125-001',
        issue_date: '2026-11-25',
        status: 'CONFIRMED',
        production_id: 10,
        productionOrder: { production_id: 10, production_code: 'LGC-001' },
        items: [
          {
            issue_item_id: 1,
            raw_material_id: 101,
            quantity: 5,
            rawMaterial: { raw_name: 'Gỗ sồi', unit: 'TAM', quantity_on_hand: 50 },
          },
        ],
      };

      findIssueById.mockResolvedValueOnce(mockIssue);

      await getMaterialExportById(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy chi tiết phiếu xuất kho thành công',
          data: expect.objectContaining({
            issue_code: 'PXK-20261125-001',
            issue_id: 1,
          }),
        })
      );
    });
  });

  describe('createMaterialExport', () => {
    test('calls next with ApiError 400 when input validation fails', async () => {
      req.body = { issue_date: 'invalid-date' };

      await createMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
    });

    test('calls next with ApiError 400 when raw material does not exist', async () => {
      req.body = {
        issue_date: '2026-11-25',
        items: [{ raw_material_id: 999, quantity: 5 }],
      };

      findRawMaterialById.mockResolvedValueOnce(null);

      await createMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('không tồn tại trong hệ thống');
    });

    test('calls next with ApiError 400 when raw material is inactive', async () => {
      req.body = {
        issue_date: '2026-11-25',
        items: [{ raw_material_id: 101, quantity: 5 }],
      };

      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        status: 'INACTIVE',
      });

      await createMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('đang ở trạng thái ngừng hoạt động');
    });

    test('calls next with ApiError 400 when stock is insufficient on CONFIRMED create', async () => {
      req.body = {
        issue_date: '2026-11-25',
        status: 'CONFIRMED',
        items: [{ raw_material_id: 101, quantity: 50 }],
      };

      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        status: 'ACTIVE',
        quantity_on_hand: 20,
      });

      await createMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('Không đủ tồn kho để xuất');
    });

    test('calls next with ApiError 409 when issue_code already exists', async () => {
      req.body = {
        issue_code: 'PXK-EXISTING',
        issue_date: '2026-11-25',
        items: [{ raw_material_id: 101, quantity: 5 }],
      };

      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        status: 'ACTIVE',
        quantity_on_hand: 50,
      });
      findIssueByCode.mockResolvedValueOnce({ issue_id: 5 });

      await createMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(409);
      expect(error.detail).toContain('đã tồn tại trong hệ thống');
    });

    test('creates DRAFT export slip successfully and returns 201', async () => {
      req.body = {
        issue_date: '2026-11-25',
        status: 'DRAFT',
        items: [{ raw_material_id: 101, quantity: 5 }],
      };

      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        status: 'ACTIVE',
        quantity_on_hand: 50,
      });
      generateNextIssueCode.mockResolvedValueOnce('PXK-20261125-001');

      const mockCreated = {
        issue_id: 1,
        issue_code: 'PXK-20261125-001',
        issue_date: '2026-11-25',
        status: 'DRAFT',
        items: [],
      };
      createIssueWithItems.mockResolvedValueOnce(mockCreated);

      await createMaterialExport(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo phiếu xuất kho nháp thành công.',
          data: expect.objectContaining({
            issue_code: 'PXK-20261125-001',
          }),
        })
      );
    });

    test('creates CONFIRMED export slip successfully and returns 201 with confirmed message', async () => {
      req.body = {
        issue_date: '2026-11-25',
        status: 'CONFIRMED',
        items: [{ raw_material_id: 101, quantity: 5 }],
      };

      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        status: 'ACTIVE',
        quantity_on_hand: 50,
      });
      generateNextIssueCode.mockResolvedValueOnce('PXK-20261125-002');

      const mockCreated = {
        issue_id: 2,
        issue_code: 'PXK-20261125-002',
        issue_date: '2026-11-25',
        status: 'CONFIRMED',
        items: [],
      };
      createIssueWithItems.mockResolvedValueOnce(mockCreated);

      await createMaterialExport(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo phiếu xuất và xác nhận xuất kho thành công. Tồn kho đã được trừ.',
        })
      );
    });
  });

  describe('updateMaterialExport', () => {
    test('calls next with ApiError 400 when issue is not DRAFT', async () => {
      req.params = { id: '1' };
      req.body = { issue_date: '2026-11-25' };

      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'CONFIRMED',
      });

      await updateMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('Chỉ được phép chỉnh sửa phiếu xuất kho khi ở trạng thái nháp');
    });

    test('updates DRAFT export slip successfully and returns 200', async () => {
      req.params = { id: '1' };
      req.body = {
        issue_date: '2026-11-25',
        status: 'DRAFT',
        items: [{ raw_material_id: 101, quantity: 10 }],
      };

      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'DRAFT',
      });
      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        status: 'ACTIVE',
        quantity_on_hand: 50,
      });

      const mockUpdated = {
        issue_id: 1,
        issue_code: 'PXK-20261125-001',
        issue_date: '2026-11-25',
        status: 'DRAFT',
        items: [],
      };
      updateIssueWithItems.mockResolvedValueOnce(mockUpdated);

      await updateMaterialExport(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật phiếu xuất kho nháp thành công.',
          data: expect.objectContaining({
            issue_code: 'PXK-20261125-001',
          }),
        })
      );
    });
  });

  describe('confirmMaterialExport', () => {
    test('calls next with ApiError 400 when issue is already CONFIRMED', async () => {
      req.params = { id: '1' };
      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'CONFIRMED',
      });

      await confirmMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('Phiếu xuất kho đã được xác nhận trước đó.');
    });

    test('calls next with ApiError 400 when stock is insufficient on confirm', async () => {
      req.params = { id: '1' };
      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'DRAFT',
        items: [{ raw_material_id: 101, quantity: 30 }],
      });
      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        quantity_on_hand: 10,
      });

      await confirmMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('Không đủ tồn kho để xuất');
    });

    test('confirms DRAFT export slip and returns 200 when stock is sufficient', async () => {
      req.params = { id: '1' };
      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'DRAFT',
        items: [{ raw_material_id: 101, quantity: 10 }],
      });
      findRawMaterialById.mockResolvedValueOnce({
        raw_name: 'Gỗ sồi',
        quantity_on_hand: 50,
      });

      const mockUpdated = {
        issue_id: 1,
        issue_code: 'PXK-20261125-001',
        status: 'CONFIRMED',
        items: [],
      };
      updateIssueWithItems.mockResolvedValueOnce(mockUpdated);

      await confirmMaterialExport(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xác nhận xuất kho thành công. Số lượng tồn kho nguyên vật liệu đã được trừ.',
        })
      );
    });
  });

  describe('cancelMaterialExport', () => {
    test('calls next with ApiError 400 when issue is CONFIRMED', async () => {
      req.params = { id: '1' };
      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'CONFIRMED',
      });

      await cancelMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toBe('Phiếu xuất kho đã xác nhận (CONFIRMED) không thể hủy.');
    });

    test('cancels DRAFT export slip and returns 200', async () => {
      req.params = { id: '1' };
      req.body = { note: 'Lý do hủy test' };

      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'DRAFT',
        note: 'Ghi chú cũ',
      });

      const mockCancelled = {
        issue_id: 1,
        issue_code: 'PXK-20261125-001',
        status: 'CANCELLED',
        note: 'Lý do hủy test',
        items: [],
      };
      updateIssueWithItems.mockResolvedValueOnce(mockCancelled);

      await cancelMaterialExport(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Hủy phiếu xuất kho thành công.',
          data: expect.objectContaining({
            status: 'CANCELLED',
          }),
        })
      );
    });
  });

  describe('deleteMaterialExport', () => {
    test('calls next with ApiError 400 when issue is CONFIRMED', async () => {
      req.params = { id: '1' };
      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'CONFIRMED',
      });

      await deleteMaterialExport(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ApiError);
      expect(error.statusCode).toBe(400);
      expect(error.detail).toContain('Không thể xóa phiếu xuất kho đã xác nhận');
    });

    test('deletes DRAFT or CANCELLED export slip and returns 200 with data: null', async () => {
      req.params = { id: '1' };
      findIssueById.mockResolvedValueOnce({
        issue_id: 1,
        status: 'DRAFT',
      });
      deleteIssue.mockResolvedValueOnce(true);

      await deleteMaterialExport(req, res, next);

      expect(deleteIssue).toHaveBeenCalledWith(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xóa phiếu xuất kho thành công.',
          data: null,
        })
      );
    });
  });
});
