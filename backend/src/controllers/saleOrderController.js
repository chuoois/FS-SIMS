// =========================================================
// saleOrderController.js
// Bộ điều khiển quản lý Đơn Hàng & Kho hàng cho Role Bán hàng (Sale)
// Chức năng: Tra cứu kho sản phẩm, tạo đơn từ hợp đồng, theo dõi đơn, giao hàng & hoàn tất đơn
//
// Đồng thời re-export các hàm từ saleCustomerController và saleContractController
// để đảm bảo tính tương thích ngược 100% cho toàn bộ hệ thống.
// =========================================================

const {
  getProductsWithPagination,
  getProductMetadata: getProductMetadataModel,
  findProductById,
} = require("../models/ProductModel");

const {
  createOrderFromContract: createOrderFromContractModel,
  createDirectOrder: createDirectOrderModel,
  findOrderById: findOrderByIdModel,
  getOrdersWithPagination: getOrdersModel,
  confirmDelivery: confirmDeliveryModel,
  completeDelivery: completeDeliveryModel,
} = require("../models/CustomerOrderModel");

const {
  validateCreateOrderFromContractInput,
  validateCreateDirectOrderInput,
  toOrderDTO,
} = require("../utils/saleOrderValidator");

const {
  validateProductQueryParams,
  toProductDTO,
} = require("../utils/productValidator");

// Import controllers thành phần để re-export
const saleCustomerController = require("./saleCustomerController");
const saleContractController = require("./saleContractController");
const { ApiError } = require("../utils/ApiError");
const { buildSuccessResponse } = require("../utils/successResponse");

/**
 * 1. GET /api/sale-orders/products
 * Lấy danh sách sản phẩm có trong kho dành cho bán hàng tại quầy
 */
async function getWarehouseProducts(req, res) {
  try {
    const params = validateProductQueryParams(req.query);
    const queryParams = {
      ...params,
      status: "ACTIVE",
      include_children: false,
    };

    const result = await getProductsWithPagination(queryParams);
    const dtoList = (result.products || []).map((product) =>
      toProductDTO(product, { showAvailableStock: true }),
    );

    const responsePayload = buildSuccessResponse({
      status: 200,
      message: "Lấy danh sách sản phẩm trong kho thành công",
      data: dtoList,
      meta: {
        page: result.currentPage,
        limit: result.itemsPerPage,
        total: result.totalItems,
        totalPages: result.totalPages,
      },
      req,
    });
    responsePayload.products = dtoList;
    responsePayload.pagination = {
      totalItems: result.totalItems,
      totalPages: result.totalPages,
      currentPage: result.currentPage,
      itemsPerPage: result.itemsPerPage,
    };
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.getWarehouseProducts]", error);
    return res.status(500).json({
      message: "Lỗi máy chủ khi lấy danh sách sản phẩm",
      error: error.message,
    });
  }
}

/**
 * 2. GET /api/sale-orders/products/:id
 * Lấy chi tiết thông tin sản phẩm phục vụ xem chi tiết tại quầy
 */
async function getProductDetail(req, res) {
  try {
    const { id } = req.params;
    const productId = parseInt(id, 10);
    if (!productId || isNaN(productId) || productId <= 0) {
      return res.status(400).json({ message: "Mã sản phẩm không hợp lệ." });
    }

    const product = await findProductById(productId);
    if (!product) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy sản phẩm trong kho." });
    }

    const productDTO = toProductDTO(product, { showAvailableStock: true });
    const responsePayload = buildSuccessResponse({
      status: 200,
      message: "Lấy thông tin chi tiết sản phẩm thành công",
      data: productDTO,
      req,
    });
    responsePayload.product = productDTO;
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.getProductDetail]", error);
    return res.status(500).json({
      message: "Lỗi máy chủ khi xem chi tiết sản phẩm",
      error: error.message,
    });
  }
}

/**
 * 3. GET /api/sale-orders/metadata
 * Lấy metadata danh mục, phòng phục vụ các dropdown lọc sản phẩm
 */
async function getProductMetadata(req, res) {
  try {
    const metadata = await getProductMetadataModel();
    return res.status(200).json(buildSuccessResponse({
      status: 200,
      message: "Lấy metadata thành công",
      data: metadata,
      req,
    }));
  } catch (error) {
    console.error("[saleOrderController.getProductMetadata]", error);
    return res.status(500).json({
      message: "Lỗi khi lấy metadata",
      error: error.message,
    });
  }
}

/**
 * 4. POST /api/sale-orders/orders/from-contract/:contractId
 * Tạo đơn hàng từ hợp đồng đã ký kết
 */
async function createOrderFromContract(req, res) {
  try {
    const { contractId } = req.params;
    const validation = validateCreateOrderFromContractInput(contractId);
    if (!validation.isValid) {
      return res.status(400).json({ message: validation.error });
    }

    const order = await createOrderFromContractModel(validation.value, {
      assignedTo: req.user?.sub,
      createBy: req.user?.email || "STAFF",
    });

    const orderDTO = toOrderDTO(order);
    const responsePayload = buildSuccessResponse({
      status: 201,
      message: "Tạo đơn hàng từ hợp đồng thành công",
      data: orderDTO,
      req,
    });
    responsePayload.order = orderDTO;
    return res.status(201).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.createOrderFromContract]", error);
    const isConflict =
      error.message && error.message.includes("đã được tạo đơn hàng");
    const isClientError =
      error.message &&
      (error.message.includes("chưa được ký") ||
        error.message.includes("không đủ để xuất") ||
        error.message.includes("không tìm thấy"));
    const status = isConflict ? 409 : isClientError ? 400 : 500;

    return res.status(status).json({
      message: error.message || "Lỗi hệ thống khi tạo đơn hàng",
      error: error.message,
    });
  }
}

/**
 * 4b. POST /api/sale-orders/orders/direct
 * Tạo đơn hàng bán lẻ trực tiếp tại quầy (<= 10.000.000 VNĐ, không qua hợp đồng)
 */
async function createDirectOrder(req, res, next) {
  try {
    const validation = validateCreateDirectOrderInput(req.body);
    if (!validation.isValid) {
      return next(new ApiError(400, validation.error));
    }

    const {
      customer_account_id,
      customer_name,
      customer_phone,
      customer_address,
      deposit_amount,
      delivery_date,
      note,
      items,
    } = validation.value;

    const order = await createDirectOrderModel({
      customerAccountId: customer_account_id,
      customerName: customer_name,
      customerPhone: customer_phone,
      customerAddress: customer_address,
      depositAmount: deposit_amount,
      deliveryDate: delivery_date,
      note,
      items,
      assignedTo: req.user?.sub,
      createBy: req.user?.email || "STAFF",
    });

    const orderDTO = toOrderDTO(order);
    const responsePayload = buildSuccessResponse({
      status: 201,
      message: "Tạo đơn hàng trực tiếp thành công",
      data: orderDTO,
      req,
    });
    responsePayload.order = orderDTO;
    return res.status(201).json(responsePayload);
  } catch (error) {
    if (error instanceof ApiError) {
      return next(error);
    }
    if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
      return next(new ApiError(error.statusCode, error.detail || error.message));
    }
    const apiError = new ApiError(500, "Lỗi hệ thống khi tạo đơn hàng trực tiếp.");
    apiError.cause = error;
    return next(apiError);
  }
}

/**
 * 5. GET /api/sale-orders/orders
 * Lấy danh sách đơn hàng
 */
async function getOrders(req, res) {
  try {
    const {
      search,
      search_by,
      order_code,
      customer_name,
      status,
      order_type,
      sort,
      page = 1,
      limit = 10,
    } = req.query;

    const result = await getOrdersModel({
      search: typeof search === "string" ? search.trim() : "",
      search_by:
        typeof search_by === "string" ? search_by.trim().toUpperCase() : "ALL",
      order_code: typeof order_code === "string" ? order_code.trim() : "",
      customer_name:
        typeof customer_name === "string" ? customer_name.trim() : "",
      status: typeof status === "string" ? status.trim().toUpperCase() : "ALL",
      order_type:
        typeof order_type === "string"
          ? order_type.trim().toUpperCase()
          : "ALL",
      sort: typeof sort === "string" ? sort.trim().toUpperCase() : "NEWEST",
      page: Math.max(1, parseInt(page, 10) || 1),
      limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 10)),
      excludeCancelled: true,
    });

    const ordersDTO = (result.orders || []).map(toOrderDTO);
    const responsePayload = buildSuccessResponse({
      status: 200,
      message: "Lấy danh sách đơn hàng thành công",
      data: ordersDTO,
      meta: {
        page: result.currentPage,
        limit: result.itemsPerPage,
        total: result.totalItems,
        totalPages: result.totalPages,
      },
      req,
    });
    responsePayload.orders = ordersDTO;
    responsePayload.pagination = {
      totalItems: result.totalItems,
      totalPages: result.totalPages,
      currentPage: result.currentPage,
      itemsPerPage: result.itemsPerPage,
    };
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.getOrders]", error);
    return res.status(500).json({
      message: "Lỗi khi lấy danh sách đơn hàng",
      error: error.message,
    });
  }
}

/**
 * 6. GET /api/sale-orders/orders/:id
 * Lấy chi tiết đơn hàng
 */
async function getOrderById(req, res) {
  try {
    const { id } = req.params;
    const orderId = parseInt(id, 10);
    if (!orderId || isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({ message: "Mã đơn hàng không hợp lệ." });
    }

    const order = await findOrderByIdModel(orderId);
    if (!order) {
      return res.status(404).json({ message: "Không tìm thấy đơn hàng." });
    }

    const orderDTO = toOrderDTO(order);
    const responsePayload = buildSuccessResponse({
      status: 200,
      message: "Lấy chi tiết đơn hàng thành công",
      data: orderDTO,
      req,
    });
    responsePayload.order = orderDTO;
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.getOrderById]", error);
    return res.status(500).json({
      message: "Lỗi máy chủ khi lấy chi tiết đơn hàng",
      error: error.message,
    });
  }
}

/**
 * 7. POST /api/sale-orders/orders/:id/deliver
 * Sales cập nhật trạng thái bàn giao / giao hàng
 */
async function deliverOrder(req, res) {
  try {
    const { id } = req.params;
    const orderId = parseInt(id, 10);
    if (!orderId || isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({ message: "Mã đơn hàng không hợp lệ." });
    }

    const updatedBy = req.user?.email || req.user?.full_name || "Sales";
    const order = await confirmDeliveryModel(orderId, {
      deliveryAddress: req.body.deliveryAddress,
      deliveryDate: req.body.deliveryDate,
      note: req.body.note,
      updatedBy,
    });

    const orderDTO = toOrderDTO(order);
    const responsePayload = buildSuccessResponse({
      status: 200,
      message: "Kích hoạt giao hàng thành công",
      data: orderDTO,
      req,
    });
    responsePayload.order = orderDTO;
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.deliverOrder]", error);
    return res.status(400).json({
      message: error.message || "Lỗi khi kích hoạt giao hàng",
      error: error.message,
    });
  }
}

/**
 * 8. POST /api/sale-orders/orders/:id/complete
 * Sales xác nhận giao hàng thành công & tất toán -> Hoàn tất đơn COMPLETED
 */
async function completeOrder(req, res) {
  try {
    const { id } = req.params;
    const orderId = parseInt(id, 10);
    if (!orderId || isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({ message: "Mã đơn hàng không hợp lệ." });
    }

    const updatedBy = req.user?.email || req.user?.full_name || "Sales";
    const { settleRemaining, paymentNote, note } = req.body || {};
    const order = await completeDeliveryModel(orderId, {
      updatedBy,
      settleRemaining,
      paymentNote: paymentNote ?? note,
    });

    const orderDTO = toOrderDTO(order);
    const responsePayload = buildSuccessResponse({
      status: 200,
      message: "Hoàn tất đơn hàng thành công (COMPLETED)",
      data: orderDTO,
      req,
    });
    responsePayload.order = orderDTO;
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error("[saleOrderController.completeOrder]", error);
    return res.status(400).json({
      message: error.message || "Lỗi khi hoàn tất đơn hàng",
      error: error.message,
    });
  }
}

module.exports = {
  // Order & Catalog methods
  getWarehouseProducts,
  getProductDetail,
  getProductMetadata,
  createOrderFromContract,
  createDirectOrder,
  getOrders,
  getOrderById,
  deliverOrder,
  completeOrder,

  // Re-export Customer methods for full backward compatibility
  ...saleCustomerController,

  // Re-export Contract & Request methods for full backward compatibility
  ...saleContractController,
};
