// =========================================================
// categoryController.test.js
// Unit tests for Category Controller
// =========================================================

jest.mock('../src/models/ProductCategoryModel', () => ({
  findCategoryById: jest.fn(),
  findCategoryByCode: jest.fn(),
  findCategoryByName: jest.fn(),
  countProductsByCategoryId: jest.fn(),
  getCategoriesWithPagination: jest.fn(),
  getCategoryDetailWithProducts: jest.fn(),
  createCategory: jest.fn(),
  updateCategory: jest.fn(),
  deleteCategory: jest.fn(),
  generateNextCategoryCode: jest.fn(),
  getCategorySummary: jest.fn(),
}));

const {
  findCategoryById,
  findCategoryByCode,
  findCategoryByName,
  countProductsByCategoryId,
  getCategoriesWithPagination,
  getCategoryDetailWithProducts,
  createCategory: createCategoryModel,
  updateCategory: updateCategoryModel,
  deleteCategory: deleteCategoryModel,
  generateNextCategoryCode,
  getCategorySummary: getCategorySummaryModel,
} = require('../src/models/ProductCategoryModel');

const {
  getCategories,
  getCategorySummary,
  getNextCategoryCode,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../src/controllers/categoryController');

function createResponse() {
  const res = {};
  res.statusCode = 200;
  res.status = jest.fn((code) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((data) => {
    res.body = data;
    return res;
  });
  return res;
}

describe('Category Controller Unit Tests', () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      query: {},
      params: {},
      body: {},
      originalUrl: '/api/categories',
      user: { full_name: 'Test Owner' },
    };
    res = createResponse();
    next = jest.fn();
  });

  describe('getCategories', () => {
    it('returns 200 with category list and pagination meta', async () => {
      const mockResult = {
        categories: [
          {
            category_id: 1,
            category_code: 'TABLE',
            category_name: 'Bàn',
            description: 'Các loại bàn',
            product_count: 5,
            createdate: '2026-11-20T00:00:00Z',
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };
      getCategoriesWithPagination.mockResolvedValue(mockResult);

      await getCategories(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].category_code).toBe('TABLE');
      expect(res.body.meta.total).toBe(1);
    });

    it('passes error to next when query validation fails', async () => {
      req.query = { page: 'invalid' };
      await getCategories(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });
  });

  describe('getCategorySummary', () => {
    it('returns 200 with summary counts', async () => {
      getCategorySummaryModel.mockResolvedValue({
        totalCategories: 5,
        categoriesWithProducts: 4,
        emptyCategories: 1,
        totalProductsLinked: 25,
      });

      await getCategorySummary(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.totalCategories).toBe(5);
      expect(res.body.data.categoriesWithProducts).toBe(4);
    });
  });

  describe('getNextCategoryCode', () => {
    it('returns 200 with generated code', async () => {
      generateNextCategoryCode.mockResolvedValue('CAT-006');

      await getNextCategoryCode(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.next_code).toBe('CAT-006');
    });
  });

  describe('getCategoryById', () => {
    it('returns 400 when ID is invalid', async () => {
      req.params = { id: 'abc' };
      await getCategoryById(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('returns 404 when category does not exist', async () => {
      req.params = { id: '999' };
      getCategoryDetailWithProducts.mockResolvedValue(null);

      await getCategoryById(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('returns 200 with detail and products on success', async () => {
      req.params = { id: '1' };
      getCategoryDetailWithProducts.mockResolvedValue({
        category_id: 1,
        category_code: 'TABLE',
        category_name: 'Bàn',
        products: [
          {
            product_id: 10,
            product_code: 'TB001',
            product_name: 'Bàn ăn 6 người',
          },
        ],
      });

      await getCategoryById(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.category_name).toBe('Bàn');
      expect(res.body.data.products).toHaveLength(1);
    });
  });

  describe('createCategory', () => {
    it('returns 400 when category_code is missing', async () => {
      req.body = { category_name: 'Tủ giày' };
      await createCategory(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('returns 400 when category_name is missing', async () => {
      req.body = { category_code: 'SHOE-CABINET' };
      await createCategory(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(400);
    });

    it('returns 409 when category_code already exists', async () => {
      req.body = { category_code: 'TABLE', category_name: 'Bàn mới' };
      findCategoryByCode.mockResolvedValue({ category_id: 1, category_code: 'TABLE' });

      await createCategory(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(409);
    });

    it('returns 409 when category_name already exists', async () => {
      req.body = { category_code: 'DESK', category_name: 'Bàn' };
      findCategoryByCode.mockResolvedValue(null);
      findCategoryByName.mockResolvedValue({ category_id: 1, category_name: 'Bàn' });

      await createCategory(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(409);
    });

    it('returns 201 on success', async () => {
      req.body = { category_code: 'SOFA', category_name: 'Ghế Sofa', description: 'Sofa gỗ' };
      findCategoryByCode.mockResolvedValue(null);
      findCategoryByName.mockResolvedValue(null);
      createCategoryModel.mockResolvedValue({
        category_id: 6,
        category_code: 'SOFA',
        category_name: 'Ghế Sofa',
        description: 'Sofa gỗ',
        createby: 'Test Owner',
      });

      await createCategory(req, res, next);

      expect(res.statusCode).toBe(201);
      expect(res.body.data.category_code).toBe('SOFA');
      expect(res.body.data.category_name).toBe('Ghế Sofa');
    });
  });

  describe('updateCategory', () => {
    it('returns 404 when category does not exist', async () => {
      req.params = { id: '99' };
      req.body = { category_name: 'Tủ bếp' };
      findCategoryById.mockResolvedValue(null);

      await updateCategory(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('returns 409 when category_name belongs to another category', async () => {
      req.params = { id: '2' };
      req.body = { category_name: 'Bàn' };
      findCategoryById.mockResolvedValue({ category_id: 2, category_name: 'Ghế' });
      findCategoryByName.mockResolvedValue({ category_id: 1, category_name: 'Bàn' });

      await updateCategory(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(409);
    });

    it('returns 200 on successful update', async () => {
      req.params = { id: '2' };
      req.body = { category_name: 'Ghế ăn và làm việc', description: 'Cập nhật' };
      findCategoryById.mockResolvedValue({ category_id: 2, category_name: 'Ghế' });
      findCategoryByName.mockResolvedValue(null);
      updateCategoryModel.mockResolvedValue({
        category_id: 2,
        category_code: 'CHAIR',
        category_name: 'Ghế ăn và làm việc',
        description: 'Cập nhật',
      });
      countProductsByCategoryId.mockResolvedValue(3);

      await updateCategory(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.category_name).toBe('Ghế ăn và làm việc');
      expect(res.body.data.product_count).toBe(3);
    });
  });

  describe('deleteCategory', () => {
    it('returns 404 when category does not exist', async () => {
      req.params = { id: '999' };
      findCategoryById.mockResolvedValue(null);

      await deleteCategory(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(next.mock.calls[0][0].statusCode).toBe(404);
    });

    it('returns 409 with conflict details when category has linked products', async () => {
      req.params = { id: '1' };
      findCategoryById.mockResolvedValue({ category_id: 1, category_name: 'Bàn' });
      countProductsByCategoryId.mockResolvedValue(8);

      await deleteCategory(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(409);
      expect(err.conflict).toBe(true);
      expect(err.productCount).toBe(8);
      expect(deleteCategoryModel).not.toHaveBeenCalled();
    });

    it('returns 200 on successful deletion when 0 products linked', async () => {
      req.params = { id: '5' };
      findCategoryById.mockResolvedValue({
        category_id: 5,
        category_code: 'CUSTOM',
        category_name: 'Đồ đặt riêng',
      });
      countProductsByCategoryId.mockResolvedValue(0);
      deleteCategoryModel.mockResolvedValue(true);

      await deleteCategory(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(deleteCategoryModel).toHaveBeenCalledWith(5);
    });
  });
});
