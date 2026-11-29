jest.mock('../src/models/ProductModel', () => ({
  findProductById: jest.fn(),
  findProductByCode: jest.fn(),
  getProductsWithPagination: jest.fn(),
  countProductUsage: jest.fn(),
  createProduct: jest.fn(),
  updateProduct: jest.fn(),
  updateProductSetItems: jest.fn(),
  deleteProduct: jest.fn(),
  generateNextProductCode: jest.fn(),
  getProductMetadata: jest.fn(),
  getProductStockSummary: jest.fn(),
}));

jest.mock('../src/models/ProductMaterialModel', () => ({
  createProductMaterial: jest.fn(),
}));

jest.mock('../src/models/ProductColorModel', () => ({
  createProductColor: jest.fn(),
}));

jest.mock('../src/services/cloudinaryService', () => ({
  deleteImage: jest.fn().mockResolvedValue(true),
  getPublicIdFromUrl: jest.fn().mockReturnValue('sample_public_id'),
}));

const {
  findProductById,
  findProductByCode,
  getProductsWithPagination,
  countProductUsage,
  createProduct: createProductModel,
  updateProduct: updateProductModel,
  updateProductSetItems,
  deleteProduct: deleteProductModel,
  generateNextProductCode,
  getProductMetadata: getProductMetadataModel,
  getProductStockSummary: getProductStockSummaryModel,
} = require('../src/models/ProductModel');

const { createProductMaterial: createProductMaterialModel } = require('../src/models/ProductMaterialModel');
const { createProductColor: createProductColorModel } = require('../src/models/ProductColorModel');
const { deleteImage } = require('../src/services/cloudinaryService');
const { ApiError } = require('../src/utils/ApiError');

const {
  getProducts,
  getProductMetadata,
  getProductStockSummary,
  getNextProductCode,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  createProductMaterial,
  createProductColor,
} = require('../src/controllers/productManagerController');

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
    query: {},
    params: {},
    body: {},
    originalUrl: '/api/product-manager',
    traceId: 'trace-test-123',
    user: { email: 'manager@test.com' },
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
  }
}

describe('productManagerController', () => {
  let next;

  beforeEach(() => {
    jest.clearAllMocks();
    next = jest.fn();
  });

  // ── getProducts ──────────────────────────────────────────────
  describe('getProducts', () => {
    test('returns products list and meta on success', async () => {
      const mockResult = {
        products: [
          {
            product_id: 1,
            product_code: 'PRD-0001',
            product_name: 'Bàn ăn',
            product_type: 'SINGLE',
            price: 5000000,
            stock_quantity: 10,
            hold_quantity: 2,
            status: 'ACTIVE',
            toJSON: () => ({
              product_id: 1,
              product_code: 'PRD-0001',
              product_name: 'Bàn ăn',
              product_type: 'SINGLE',
              price: 5000000,
              stock_quantity: 10,
              hold_quantity: 2,
              status: 'ACTIVE',
            }),
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      };
      getProductsWithPagination.mockResolvedValue(mockResult);

      const req = createRequest({ query: { page: '1', limit: '10' } });
      const res = createResponse();

      await getProducts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách sản phẩm thành công',
          data: expect.any(Array),
          meta: {
            total: 1,
            totalPages: 1,
            page: 1,
            limit: 10,
          },
          instance: '/api/product-manager',
          traceId: 'trace-test-123',
          timestamp: expect.any(String),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('returns empty data array when model result has no products', async () => {
      getProductsWithPagination.mockResolvedValue({
        products: null,
        totalItems: 0,
        totalPages: 0,
        currentPage: 1,
        itemsPerPage: 10,
      });

      const req = createRequest();
      const res = createResponse();

      await getProducts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [],
          meta: { total: 0, totalPages: 0, page: 1, limit: 10 },
        })
      );
    });

    test('calls next with ApiError 500 when model throws error', async () => {
      getProductsWithPagination.mockRejectedValue(new Error('DB Error'));

      const req = createRequest();
      const res = createResponse();

      await getProducts(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy danh sách sản phẩm');
    });

    test('preserves statusCode when error has 4xx statusCode', async () => {
      const customErr = new Error('Custom 422 error');
      customErr.statusCode = 422;
      getProductsWithPagination.mockRejectedValue(customErr);

      const req = createRequest();
      const res = createResponse();

      await getProducts(req, res, next);

      expectApiError(next, 422, 'Custom 422 error');
    });
  });

  // ── getProductMetadata ───────────────────────────────────────
  describe('getProductMetadata', () => {
    test('returns metadata on success', async () => {
      const mockMeta = { categories: [], rooms: [], materials: [], colors: [] };
      getProductMetadataModel.mockResolvedValue(mockMeta);

      const req = createRequest();
      const res = createResponse();

      await getProductMetadata(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy thông tin danh mục thành công',
          data: mockMeta,
          instance: '/api/product-manager',
          traceId: 'trace-test-123',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 500 on error', async () => {
      getProductMetadataModel.mockRejectedValue(new Error('Meta error'));

      const req = createRequest();
      const res = createResponse();

      await getProductMetadata(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy metadata sản phẩm');
    });
  });

  // ── getProductStockSummary ───────────────────────────────────
  describe('getProductStockSummary', () => {
    test('returns stock summary on success', async () => {
      const mockSummary = {
        totalProducts: 5,
        inStock: 4,
        outOfStock: 1,
        lowStock: 1,
        totalQuantity: 20,
        totalHoldQuantity: 3,
        totalAvailableQuantity: 17,
      };
      getProductStockSummaryModel.mockResolvedValue(mockSummary);

      const req = createRequest();
      const res = createResponse();

      await getProductStockSummary(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy thống kê tồn kho sản phẩm thành công',
          data: mockSummary,
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 500 on error', async () => {
      getProductStockSummaryModel.mockRejectedValue(new Error('Summary error'));

      const req = createRequest();
      const res = createResponse();

      await getProductStockSummary(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy thống kê tồn kho sản phẩm');
    });
  });

  // ── getNextProductCode ───────────────────────────────────────
  describe('getNextProductCode', () => {
    test('returns next product code successfully', async () => {
      generateNextProductCode.mockResolvedValue('PRD-0005');

      const req = createRequest();
      const res = createResponse();

      await getNextProductCode(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy mã sản phẩm tiếp theo thành công',
          data: { nextCode: 'PRD-0005' },
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 500 on error', async () => {
      generateNextProductCode.mockRejectedValue(new Error('Gen error'));

      const req = createRequest();
      const res = createResponse();

      await getNextProductCode(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi sinh mã sản phẩm');
    });
  });

  // ── getProductById ───────────────────────────────────────────
  describe('getProductById', () => {
    test('returns product details and usage when product exists', async () => {
      const mockProduct = {
        product_id: 1,
        product_code: 'PRD-0001',
        product_name: 'Bàn ăn',
        price: 5000000,
        stock_quantity: 10,
        hold_quantity: 2,
        toJSON: () => ({
          product_id: 1,
          product_code: 'PRD-0001',
          product_name: 'Bàn ăn',
          price: 5000000,
          stock_quantity: 10,
          hold_quantity: 2,
        }),
      };
      const mockUsage = { totalUsage: 0, cartCount: 0 };
      findProductById.mockResolvedValue(mockProduct);
      countProductUsage.mockResolvedValue(mockUsage);

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await getProductById(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy chi tiết sản phẩm thành công',
          data: expect.objectContaining({
            productId: 1,
            productCode: 'PRD-0001',
            usage: mockUsage,
          }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 404 when product is not found', async () => {
      findProductById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await getProductById(req, res, next);

      expectApiError(next, 404, 'Không tìm thấy sản phẩm yêu cầu');
    });

    test('calls next with ApiError 500 on error', async () => {
      findProductById.mockRejectedValue(new Error('Detail error'));

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await getProductById(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy chi tiết sản phẩm');
    });
  });

  // ── createProduct ────────────────────────────────────────────
  describe('createProduct', () => {
    const validBody = {
      product_name: 'Ghế gỗ sồi',
      category_id: 1,
      room_id: 1,
      material_id: 1,
      color_id: 1,
      price: 1500000,
      stock_quantity: 5,
    };

    test('creates product successfully with auto-generated product_code and hold_quantity = 0', async () => {
      generateNextProductCode.mockResolvedValue('PRD-0002');
      createProductModel.mockResolvedValue({ product_id: 2 });
      findProductById.mockResolvedValue({
        product_id: 2,
        product_code: 'PRD-0002',
        product_name: 'Ghế gỗ sồi',
        price: 1500000,
        stock_quantity: 5,
        hold_quantity: 0,
        toJSON: () => ({
          product_id: 2,
          product_code: 'PRD-0002',
          product_name: 'Ghế gỗ sồi',
          price: 1500000,
          stock_quantity: 5,
          hold_quantity: 0,
        }),
      });

      const req = createRequest({ body: validBody });
      const res = createResponse();

      await createProduct(req, res, next);

      expect(createProductModel).toHaveBeenCalledWith(
        expect.objectContaining({
          product_code: 'PRD-0002',
          hold_quantity: 0,
          createby: 'manager@test.com',
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Thêm mới sản phẩm thành công',
          data: expect.objectContaining({
            productId: 2,
            productCode: 'PRD-0002',
          }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('creates SET product and calls updateProductSetItems', async () => {
      createProductModel.mockResolvedValue({ product_id: 5 });
      findProductById.mockResolvedValue({
        product_id: 5,
        product_code: 'SET-0005',
        product_name: 'Bộ bàn ghế ăn',
        product_type: 'SET',
        price: 10000000,
        stock_quantity: 1,
        toJSON: () => ({
          product_id: 5,
          product_code: 'SET-0005',
          product_name: 'Bộ bàn ghế ăn',
          product_type: 'SET',
          price: 10000000,
        }),
      });

      const setItems = [{ item_product_id: 1, quantity: 4 }];
      const req = createRequest({
        body: {
          ...validBody,
          product_code: 'SET-0005',
          product_type: 'SET',
          set_items: setItems,
        },
      });
      const res = createResponse();

      await createProduct(req, res, next);

      expect(updateProductSetItems).toHaveBeenCalledWith(5, setItems, 'manager@test.com');
      expect(res.status).toHaveBeenCalledWith(201);
    });

    test('auto-creates material and color when name is provided without valid id', async () => {
      createProductMaterialModel.mockResolvedValue({ material_id: 10 });
      createProductColorModel.mockResolvedValue({ color_id: 20 });
      generateNextProductCode.mockResolvedValue('PRD-0003');
      createProductModel.mockResolvedValue({ product_id: 3 });
      findProductById.mockResolvedValue({
        product_id: 3,
        product_code: 'PRD-0003',
        product_name: 'Bàn làm việc mới',
        price: 3000000,
        toJSON: () => ({ product_id: 3, product_code: 'PRD-0003', price: 3000000 }),
      });

      const req = createRequest({
        body: {
          product_name: 'Bàn làm việc mới',
          category_id: 1,
          room_id: 1,
          material_name: 'Gỗ tràm',
          color_name: 'Xanh navy',
          price: 3000000,
          stock_quantity: 2,
        },
      });
      const res = createResponse();

      await createProduct(req, res, next);

      expect(createProductMaterialModel).toHaveBeenCalledWith(
        expect.objectContaining({ material_name: 'Gỗ tràm' })
      );
      expect(createProductColorModel).toHaveBeenCalledWith(
        expect.objectContaining({ color_name: 'Xanh navy' })
      );
      expect(createProductModel).toHaveBeenCalledWith(
        expect.objectContaining({ material_id: 10, color_id: 20 })
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });

    test('uses req.file.secure_url when available and cleans up image on validation fail', async () => {
      const req = createRequest({
        body: { product_name: '' }, // invalid: empty name
        file: { secure_url: 'https://cloudinary.com/secure_url.jpg' },
      });
      const res = createResponse();

      await createProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalledWith('sample_public_id');
      expectApiError(next, 400, expect.any(String));
    });

    test('calls next with ApiError 409 and deletes image when product_code already exists with uploaded file', async () => {
      findProductByCode.mockResolvedValue({ product_id: 100, product_code: 'PRD-0001' });

      const req = createRequest({
        body: {
          ...validBody,
          product_code: 'PRD-0001',
        },
        file: { path: 'https://cloudinary.com/test.jpg' },
      });
      const res = createResponse();

      await createProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalledWith('sample_public_id');
      expectApiError(next, 409, 'Mã sản phẩm "PRD-0001" đã tồn tại trên hệ thống');
    });

    test('calls next with ApiError 409 when product_code already exists without file', async () => {
      findProductByCode.mockResolvedValue({ product_id: 100, product_code: 'PRD-0001' });

      const req = createRequest({
        body: {
          ...validBody,
          product_code: 'PRD-0001',
        },
      });
      const res = createResponse();

      await createProduct(req, res, next);

      expectApiError(next, 409, 'Mã sản phẩm "PRD-0001" đã tồn tại trên hệ thống');
    });

    test('cleans up image and calls next with 500 when unexpected error occurs', async () => {
      createProductModel.mockRejectedValue(new Error('Unexpected create error'));

      const req = createRequest({
        body: validBody,
        file: { path: 'https://cloudinary.com/test.jpg' },
      });
      const res = createResponse();

      await createProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalled();
      expectApiError(next, 500, 'Lỗi máy chủ khi thêm sản phẩm');
    });
  });

  // ── updateProduct ────────────────────────────────────────────
  describe('updateProduct', () => {
    test('updates product successfully without file', async () => {
      findProductById
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Bàn ăn cũ',
          hold_quantity: 2,
          stock_quantity: 10,
          image_url: 'old_url',
        })
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Bàn ăn mới',
          hold_quantity: 2,
          stock_quantity: 12,
          toJSON: () => ({
            product_id: 1,
            product_name: 'Bàn ăn mới',
            hold_quantity: 2,
            stock_quantity: 12,
          }),
        });

      updateProductModel.mockResolvedValue(true);

      const req = createRequest({
        params: { id: '1' },
        body: {
          product_name: 'Bàn ăn mới',
          stock_quantity: 12,
        },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(updateProductModel).toHaveBeenCalledWith(
        '1',
        expect.objectContaining({
          product_name: 'Bàn ăn mới',
          stock_quantity: 12,
          modifieby: 'manager@test.com',
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật thông tin sản phẩm thành công',
          data: expect.objectContaining({
            productId: 1,
            productName: 'Bàn ăn mới',
          }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('updates product with new image uploaded and deletes old image', async () => {
      findProductById
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Sản phẩm có ảnh',
          hold_quantity: 0,
          stock_quantity: 10,
          image_url: 'https://cloudinary.com/old_image.jpg',
        })
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Sản phẩm có ảnh',
          image_url: 'https://cloudinary.com/new_image.jpg',
          toJSON: () => ({ product_id: 1, image_url: 'https://cloudinary.com/new_image.jpg' }),
        });

      updateProductModel.mockResolvedValue(true);

      const req = createRequest({
        params: { id: '1' },
        body: { product_name: 'Sản phẩm có ảnh' },
        file: { path: 'https://cloudinary.com/new_image.jpg' },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalledWith('sample_public_id');
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('updates product with new image_url in body and set_items', async () => {
      findProductById
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Bộ sản phẩm',
          hold_quantity: 0,
          stock_quantity: 5,
        })
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Bộ sản phẩm',
          toJSON: () => ({ product_id: 1 }),
        });

      const setItems = [{ item_product_id: 2, quantity: 2 }];
      const req = createRequest({
        params: { id: '1' },
        body: {
          product_name: 'Bộ sản phẩm',
          image_url: 'https://example.com/manual_image.jpg',
          set_items: setItems,
        },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(updateProductSetItems).toHaveBeenCalledWith('1', setItems, 'manager@test.com');
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('auto-creates material and color when updating product', async () => {
      createProductMaterialModel.mockResolvedValue({ material_id: 15 });
      createProductColorModel.mockResolvedValue({ color_id: 25 });

      findProductById
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Bàn cũ',
          hold_quantity: 0,
        })
        .mockResolvedValueOnce({
          product_id: 1,
          product_name: 'Bàn mới',
          toJSON: () => ({ product_id: 1, material_id: 15, color_id: 25 }),
        });

      const req = createRequest({
        params: { id: '1' },
        body: {
          product_name: 'Bàn mới',
          material_name: 'Gỗ óc chó',
          color_name: 'Nâu socola',
          hex_value: '#4B2E1E',
        },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(createProductMaterialModel).toHaveBeenCalledWith(
        expect.objectContaining({ material_name: 'Gỗ óc chó' })
      );
      expect(createProductColorModel).toHaveBeenCalledWith(
        expect.objectContaining({ color_name: 'Nâu socola', hex_value: '#4B2E1E' })
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('calls next with ApiError 404 and cleans up image when product to update does not exist', async () => {
      findProductById.mockResolvedValue(null);

      const req = createRequest({
        params: { id: '999' },
        body: { product_name: 'Không tồn tại' },
        file: { path: 'https://cloudinary.com/temp.jpg' },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalled();
      expectApiError(next, 404, 'Không tìm thấy sản phẩm cần cập nhật');
    });

    test('calls next with ApiError 400 and cleans up image when update validation fails', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        product_name: 'Bàn',
      });

      const req = createRequest({
        params: { id: '1' },
        body: { price: -500 }, // invalid price
        file: { path: 'https://cloudinary.com/temp.jpg' },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalled();
      expectApiError(next, 400, expect.any(String));
    });

    test('calls next with ApiError 400 and cleans up image when stock_quantity < hold_quantity', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        hold_quantity: 5,
        stock_quantity: 10,
      });

      const req = createRequest({
        params: { id: '1' },
        body: { stock_quantity: 3 }, // 3 < hold_quantity 5
        file: { path: 'https://cloudinary.com/temp.jpg' },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalled();
      expectApiError(next, 400, expect.stringContaining('không được nhỏ hơn số lượng đang giữ chỗ'));
    });

    test('cleans up image and calls next with 500 when error occurs during update', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        hold_quantity: 0,
      });
      updateProductModel.mockRejectedValue(new Error('Update failed'));

      const req = createRequest({
        params: { id: '1' },
        body: { product_name: 'Bàn mới' },
        file: { path: 'https://cloudinary.com/temp.jpg' },
      });
      const res = createResponse();

      await updateProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalled();
      expectApiError(next, 500, 'Lỗi máy chủ khi cập nhật sản phẩm');
    });
  });

  // ── deleteProduct ────────────────────────────────────────────
  describe('deleteProduct', () => {
    test('deletes product successfully when not in use and hold_quantity is 0 and deletes image', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        hold_quantity: 0,
        image_url: 'https://cloudinary.com/test.jpg',
      });
      countProductUsage.mockResolvedValue({ totalUsage: 0 });
      deleteProductModel.mockResolvedValue(true);

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteProduct(req, res, next);

      expect(deleteImage).toHaveBeenCalledWith('sample_public_id');
      expect(deleteProductModel).toHaveBeenCalledWith('1');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Xóa sản phẩm thành công',
          data: null,
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('deletes product without image_url successfully', async () => {
      findProductById.mockResolvedValue({
        product_id: 2,
        hold_quantity: 0,
        image_url: null,
      });
      countProductUsage.mockResolvedValue({ totalUsage: 0 });
      deleteProductModel.mockResolvedValue(true);

      const req = createRequest({ params: { id: '2' } });
      const res = createResponse();

      await deleteProduct(req, res, next);

      expect(deleteProductModel).toHaveBeenCalledWith('2');
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('calls next with ApiError 404 when product to delete is not found', async () => {
      findProductById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();

      await deleteProduct(req, res, next);

      expectApiError(next, 404, 'Không tìm thấy sản phẩm cần xóa');
    });

    test('calls next with ApiError 400 when hold_quantity > 0', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        hold_quantity: 3,
      });

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteProduct(req, res, next);

      expectApiError(next, 400, expect.stringContaining('đang được giữ chỗ'));
      expect(deleteProductModel).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 400 when product has transactions / usage in orders or contracts', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        hold_quantity: 0,
      });
      countProductUsage.mockResolvedValue({
        totalUsage: 2,
        customerOrderCount: 1,
        contractCount: 1,
      });

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteProduct(req, res, next);

      expectApiError(next, 400, expect.stringContaining('Không thể xóa sản phẩm do đã có đơn hàng'));
      expect(deleteProductModel).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 500 when error occurs during delete', async () => {
      findProductById.mockResolvedValue({
        product_id: 1,
        hold_quantity: 0,
      });
      countProductUsage.mockResolvedValue({ totalUsage: 0 });
      deleteProductModel.mockRejectedValue(new Error('Delete error'));

      const req = createRequest({ params: { id: '1' } });
      const res = createResponse();

      await deleteProduct(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi xóa sản phẩm');
    });
  });

  // ── createProductMaterial ────────────────────────────────────
  describe('createProductMaterial', () => {
    test('creates material successfully with valid input', async () => {
      createProductMaterialModel.mockResolvedValue({
        material_id: 1,
        material_name: 'Gỗ căm xe',
        material_code: 'GO_CAM_XE',
      });

      const req = createRequest({
        body: { material_name: 'Gỗ căm xe' },
      });
      const res = createResponse();

      await createProductMaterial(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Thêm mới chất liệu thành công',
          data: expect.objectContaining({ material_name: 'Gỗ căm xe' }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 400 when material_name is empty', async () => {
      const req = createRequest({ body: { material_name: '' } });
      const res = createResponse();

      await createProductMaterial(req, res, next);

      expectApiError(next, 400, expect.any(String));
    });

    test('calls next with ApiError 500 on model error', async () => {
      createProductMaterialModel.mockRejectedValue(new Error('DB material error'));

      const req = createRequest({ body: { material_name: 'Gỗ mới' } });
      const res = createResponse();

      await createProductMaterial(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi tạo chất liệu mới');
    });
  });

  // ── createProductColor ───────────────────────────────────────
  describe('createProductColor', () => {
    test('creates color successfully with valid input', async () => {
      createProductColorModel.mockResolvedValue({
        color_id: 1,
        color_name: 'Trắng sứ',
        color_code: 'TRANG_SU',
        hex_value: '#FFFFFF',
      });

      const req = createRequest({
        body: { color_name: 'Trắng sứ', hex_value: '#FFFFFF' },
      });
      const res = createResponse();

      await createProductColor(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Thêm mới màu sắc thành công',
          data: expect.objectContaining({ color_name: 'Trắng sứ' }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    test('calls next with ApiError 400 when color_name is missing', async () => {
      const req = createRequest({ body: {} });
      const res = createResponse();

      await createProductColor(req, res, next);

      expectApiError(next, 400, expect.any(String));
    });

    test('calls next with ApiError 500 on model error', async () => {
      createProductColorModel.mockRejectedValue(new Error('DB color error'));

      const req = createRequest({ body: { color_name: 'Đỏ ruby' } });
      const res = createResponse();

      await createProductColor(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi tạo màu sắc mới');
    });
  });
});
