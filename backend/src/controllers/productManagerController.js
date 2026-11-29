// =========================================================
// productManagerController.js
// Controller Quản lý Sản phẩm (Kho thành phẩm) dành cho Chủ xưởng (Owner)
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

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
} = require('../models/ProductModel');
const { createProductMaterial: createProductMaterialModel } = require('../models/ProductMaterialModel');
const { createProductColor: createProductColorModel } = require('../models/ProductColorModel');

const {
  validateCreateProductInput,
  validateUpdateProductInput,
  validateProductQueryParams,
  validateCreateMaterialInput,
  validateCreateColorInput,
  toProductDTO,
} = require('../utils/productValidator');

const { deleteImage, getPublicIdFromUrl } = require('../services/cloudinaryService');
const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

function getErrorForNext(error, detail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    return new ApiError(error.statusCode, error.message);
  }

  const apiError = new ApiError(500, detail);
  apiError.cause = error;
  return apiError;
}

/**
 * GET /api/product-manager
 * Lấy danh sách sản phẩm (tìm kiếm, lọc theo danh mục, phòng, chất liệu, màu sắc, tồn kho, phân trang)
 */
async function getProducts(req, res, next) {
  try {
    const params = validateProductQueryParams(req.query);
    const result = await getProductsWithPagination(params);

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy danh sách sản phẩm thành công',
      data: (result.products || []).map(toProductDTO),
      meta: {
        page: result.currentPage,
        limit: result.itemsPerPage,
        total: result.totalItems,
        totalPages: result.totalPages,
      },
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách sản phẩm'));
  }
}

/**
 * GET /api/product-manager/metadata
 * Lấy metadata danh mục, phòng, chất liệu, màu sắc phục vụ form tạo/sửa
 */
async function getProductMetadata(req, res, next) {
  try {
    const metadata = await getProductMetadataModel();
    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy thông tin danh mục thành công',
      data: metadata,
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy metadata sản phẩm'));
  }
}

/**
 * GET /api/product-manager/stock-summary
 * Xem tổng quan tồn kho sản phẩm
 */
async function getProductStockSummary(req, res, next) {
  try {
    const summary = await getProductStockSummaryModel();
    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy thống kê tồn kho sản phẩm thành công',
      data: summary,
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy thống kê tồn kho sản phẩm'));
  }
}

/**
 * GET /api/product-manager/next-code
 * Lấy mã sản phẩm tự sinh tiếp theo
 */
async function getNextProductCode(req, res, next) {
  try {
    const nextCode = await generateNextProductCode();
    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy mã sản phẩm tiếp theo thành công',
      data: { nextCode },
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi sinh mã sản phẩm'));
  }
}

/**
 * GET /api/product-manager/:id
 * Xem chi tiết 1 sản phẩm kèm thống kê sử dụng
 */
async function getProductById(req, res, next) {
  try {
    const productId = req.params.id;
    const product = await findProductById(productId);

    if (!product) {
      throw new ApiError(404, 'Không tìm thấy sản phẩm yêu cầu');
    }

    const usage = await countProductUsage(productId);

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Lấy chi tiết sản phẩm thành công',
      data: {
        ...toProductDTO(product),
        usage,
      },
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi lấy chi tiết sản phẩm'));
  }
}

/**
 * POST /api/product-manager
 * Thêm mới sản phẩm (hỗ trợ upload 1 ảnh lên Cloudinary)
 */
async function createProduct(req, res, next) {
  try {
    // Nếu có file upload từ multer-cloudinary
    const imageUrl = req.file ? (req.file.path || req.file.secure_url) : (req.body.image_url || null);

    // Tự động tạo chất liệu mới nếu truyền material_name mà chưa có material_id hợp lệ
    if ((!req.body.material_id || isNaN(parseInt(req.body.material_id, 10))) && req.body.material_name) {
      const newMat = await createProductMaterialModel({
        material_name: req.body.material_name,
        createby: req.user?.email || 'SYSTEM',
      });
      req.body.material_id = newMat.material_id;
    }

    // Tự động tạo màu sắc mới nếu truyền color_name mà chưa có color_id hợp lệ
    if ((!req.body.color_id || isNaN(parseInt(req.body.color_id, 10))) && req.body.color_name) {
      const newCol = await createProductColorModel({
        color_name: req.body.color_name,
        hex_value: req.body.hex_value,
        createby: req.user?.email || 'SYSTEM',
      });
      req.body.color_id = newCol.color_id;
    }

    const validation = validateCreateProductInput({
      ...req.body,
      image_url: imageUrl,
    });

    if (!validation.isValid) {
      // Nếu có upload ảnh mà validation fail, xóa ảnh vừa up trên Cloudinary
      if (req.file) {
        const publicId = getPublicIdFromUrl(imageUrl);
        await deleteImage(publicId).catch(() => null);
      }
      throw new ApiError(400, validation.error);
    }

    let productData = { ...validation.value };

    // Tự sinh mã nếu chưa có
    if (!productData.product_code) {
      productData.product_code = await generateNextProductCode();
    } else {
      // Kiểm tra trùng mã
      const existing = await findProductByCode(productData.product_code);
      if (existing) {
        if (req.file) {
          const publicId = getPublicIdFromUrl(imageUrl);
          await deleteImage(publicId).catch(() => null);
        }
        throw new ApiError(409, `Mã sản phẩm "${productData.product_code}" đã tồn tại trên hệ thống`);
      }
    }

    productData.hold_quantity = 0;
    productData.createby = req.user?.email || 'SYSTEM';

    const newProduct = await createProductModel(productData);
    if (productData.set_items && productData.product_type === 'SET') {
      await updateProductSetItems(newProduct.product_id, productData.set_items, productData.createby);
    }
    const createdWithAssociations = await findProductById(newProduct.product_id);

    return res.status(201).json(buildSuccessResponse({
      status: 201,
      message: 'Thêm mới sản phẩm thành công',
      data: toProductDTO(createdWithAssociations || newProduct),
      req,
    }));
  } catch (error) {
    if (req.file) {
      const publicId = getPublicIdFromUrl(req.file.path || req.file.secure_url);
      await deleteImage(publicId).catch(() => null);
    }
    return next(getErrorForNext(error, 'Lỗi máy chủ khi thêm sản phẩm'));
  }
}

/**
 * PUT /api/product-manager/:id
 * Cập nhật thông tin sản phẩm (có thể upload ảnh mới thay thế)
 */
async function updateProduct(req, res, next) {
  try {
    const productId = req.params.id;
    const currentProduct = await findProductById(productId);

    if (!currentProduct) {
      if (req.file) {
        const publicId = getPublicIdFromUrl(req.file.path || req.file.secure_url);
        await deleteImage(publicId).catch(() => null);
      }
      throw new ApiError(404, 'Không tìm thấy sản phẩm cần cập nhật');
    }

    let imageUrl = currentProduct.image_url;
    let oldImageUrl = currentProduct.image_url;

    if (req.file) {
      imageUrl = req.file.path || req.file.secure_url;
    } else if (req.body.image_url !== undefined) {
      imageUrl = req.body.image_url;
    }

    // Tự động tạo chất liệu mới nếu truyền material_name khi update
    if ((!req.body.material_id || isNaN(parseInt(req.body.material_id, 10))) && req.body.material_name) {
      const newMat = await createProductMaterialModel({
        material_name: req.body.material_name,
        createby: req.user?.email || 'SYSTEM',
      });
      req.body.material_id = newMat.material_id;
    }

    // Tự động tạo màu sắc mới nếu truyền color_name khi update
    if ((!req.body.color_id || isNaN(parseInt(req.body.color_id, 10))) && req.body.color_name) {
      const newCol = await createProductColorModel({
        color_name: req.body.color_name,
        hex_value: req.body.hex_value,
        createby: req.user?.email || 'SYSTEM',
      });
      req.body.color_id = newCol.color_id;
    }

    const validation = validateUpdateProductInput({
      ...req.body,
      image_url: imageUrl,
    });

    if (!validation.isValid) {
      if (req.file) {
        const publicId = getPublicIdFromUrl(imageUrl);
        await deleteImage(publicId).catch(() => null);
      }
      throw new ApiError(400, validation.error);
    }

    const updateData = {
      ...validation.value,
      modifieby: req.user?.email || 'SYSTEM',
    };

    // Kiểm tra số lượng tồn kho không được nhỏ hơn số lượng đang giữ chỗ
    const holdQty = Number(currentProduct.hold_quantity || 0);
    if (updateData.stock_quantity !== undefined && updateData.stock_quantity < holdQty) {
      if (req.file) {
        const publicId = getPublicIdFromUrl(imageUrl);
        await deleteImage(publicId).catch(() => null);
      }
      throw new ApiError(400, `Số lượng tồn kho (${updateData.stock_quantity}) không được nhỏ hơn số lượng đang giữ chỗ (${holdQty}).`);
    }

    await updateProductModel(productId, updateData);

    if (updateData.set_items !== undefined) {
      await updateProductSetItems(productId, updateData.set_items, updateData.modifieby);
    }

    // Nếu upload ảnh mới thành công và có ảnh cũ trên Cloudinary, xóa ảnh cũ
    if (req.file && oldImageUrl && oldImageUrl !== imageUrl) {
      const oldPublicId = getPublicIdFromUrl(oldImageUrl);
      await deleteImage(oldPublicId).catch(() => null);
    }

    const updated = await findProductById(productId);

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Cập nhật thông tin sản phẩm thành công',
      data: toProductDTO(updated),
      req,
    }));
  } catch (error) {
    if (req.file) {
      const publicId = getPublicIdFromUrl(req.file.path || req.file.secure_url);
      await deleteImage(publicId).catch(() => null);
    }
    return next(getErrorForNext(error, 'Lỗi máy chủ khi cập nhật sản phẩm'));
  }
}

/**
 * DELETE /api/product-manager/:id
 * Xóa sản phẩm (chỉ cho phép khi sản phẩm chưa được sử dụng trong đơn hàng, hợp đồng, giỏ hàng...)
 */
async function deleteProduct(req, res, next) {
  try {
    const productId = req.params.id;
    const currentProduct = await findProductById(productId);

    if (!currentProduct) {
      throw new ApiError(404, 'Không tìm thấy sản phẩm cần xóa');
    }

    const holdQty = Number(currentProduct.hold_quantity || 0);
    if (holdQty > 0) {
      throw new ApiError(400, `Không thể xóa sản phẩm do đang có ${holdQty} sản phẩm đang được giữ chỗ trong các đơn hàng hoặc hợp đồng. Bạn có thể chuyển trạng thái sang "Ngừng kinh doanh" (INACTIVE).`);
    }

    // Kiểm tra ràng buộc sử dụng
    const usage = await countProductUsage(productId);
    if (usage.totalUsage > 0) {
      throw new ApiError(400, 'Không thể xóa sản phẩm do đã có đơn hàng, hợp đồng hoặc giao dịch liên quan. Bạn có thể chuyển trạng thái sang "Ngừng kinh doanh" (INACTIVE).');
    }

    // Xóa ảnh trên Cloudinary nếu có
    if (currentProduct.image_url) {
      const publicId = getPublicIdFromUrl(currentProduct.image_url);
      await deleteImage(publicId).catch(() => null);
    }

    await deleteProductModel(productId);

    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: 'Xóa sản phẩm thành công',
      data: null,
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi xóa sản phẩm'));
  }
}

/**
 * POST /api/product-manager/materials
 * Thêm mới chất liệu
 */
async function createProductMaterial(req, res, next) {
  try {
    const validation = validateCreateMaterialInput(req.body);
    if (!validation.isValid) {
      throw new ApiError(400, validation.error);
    }
    const createby = req.user?.email || 'SYSTEM';
    const material = await createProductMaterialModel({
      ...validation.value,
      createby,
    });
    return res.status(201).json(buildSuccessResponse({
      status: 201,
      message: 'Thêm mới chất liệu thành công',
      data: material,
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo chất liệu mới'));
  }
}

/**
 * POST /api/product-manager/colors
 * Thêm mới màu sắc
 */
async function createProductColor(req, res, next) {
  try {
    const validation = validateCreateColorInput(req.body);
    if (!validation.isValid) {
      throw new ApiError(400, validation.error);
    }
    const createby = req.user?.email || 'SYSTEM';
    const color = await createProductColorModel({
      ...validation.value,
      createby,
    });
    return res.status(201).json(buildSuccessResponse({
      status: 201,
      message: 'Thêm mới màu sắc thành công',
      data: color,
      req,
    }));
  } catch (error) {
    return next(getErrorForNext(error, 'Lỗi máy chủ khi tạo màu sắc mới'));
  }
}

module.exports = {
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
};
