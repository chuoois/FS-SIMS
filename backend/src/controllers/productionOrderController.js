// =========================================================
// productionOrderController.js
// Controller Quản lý Lệnh Gia Công (Manage Production Orders)
// Tuân thủ đúng kiến trúc MVC chuẩn và response format chuẩn của dự án (AGENTS.md & CONVENTIONS.md):
// - Thành công: dùng buildSuccessResponse({ status, message, data, meta, req })
// - Thất bại: throw/dùng ApiError(status, detail) và chuyển qua next(err) cho errorHandler
// =========================================================

const {
  findProductionOrderById,
  getAllProductionOrders,
  createProductionOrder,
  updateProductionOrderStatus,
  cancelProductionOrder,
  getEligibleCustomerOrders,
} = require('../models/ProductionOrderModel');

const { getStaffLeaders } = require('../models/userAccount.model');

const {
  validateCreateProductionOrderInput,
  validateUpdateProductionOrderStatusInput,
  toProductionOrderDTO,
} = require('../utils/productionOrderValidator');

const {
  findOrderById,
  ownerInspectOrder,
} = require('../models/CustomerOrderModel');

const { CustomerOrderImage } = require('../models/CustomerOrderImageModel');

const { toOrderManagementDTO } = require('../utils/orderManagementValidator');

const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

function getErrorForNext(error, defaultDetail) {
  if (error instanceof ApiError) return error;

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    return new ApiError(error.statusCode, error.detail || error.message);
  }

  const apiError = new ApiError(500, defaultDetail || 'Lỗi máy chủ nội bộ');
  apiError.cause = error;
  return apiError;
}

function sendError(next, res, apiError) {
  if (typeof next === 'function') {
    return next(apiError);
  }
  return res.status(apiError.statusCode || 500).json({
    message: apiError.detail || apiError.message,
    detail: apiError.detail || apiError.message,
    error: apiError.detail || apiError.message,
    status: apiError.statusCode || 500,
  });
}

/**
 * GET /api/production-orders
 * Lấy danh sách lệnh gia công có tìm kiếm, lọc trạng thái, lọc loại và phân trang
 */
async function getProductionOrders(req, res, next) {
  try {
    const { page = 1, limit = 10, status, production_type, order_type, search } = req.query;

    const result = await getAllProductionOrders({
      page: Number(page),
      limit: Number(limit),
      status,
      production_type,
      order_type,
      search,
    });

    const orders = (result.productionOrders || []).map(toProductionOrderDTO);
    const meta = {
      page: Number(result.currentPage) || 1,
      limit: Number(result.itemsPerPage) || 10,
      total: Number(result.totalItems) || 0,
      totalPages: Number(result.totalPages) || 1,
      ...(result.counts ? { counts: result.counts } : {}),
    };

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách lệnh gia công thành công',
        data: orders,
        meta,
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.getProductionOrders]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách lệnh gia công')
    );
  }
}

/**
 * GET /api/production-orders/eligible-orders
 * Lấy danh sách đơn hàng CONFIRMED + CUSTOM chưa có lệnh gia công
 */
async function getEligibleOrders(req, res, next) {
  try {
    const orders = await getEligibleCustomerOrders();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách đơn hàng đủ điều kiện thành công',
        data: orders || [],
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.getEligibleOrders]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách đơn hàng')
    );
  }
}

/**
 * GET /api/production-orders/staff-leaders
 * Lấy danh sách người dùng có role LEADERSTAFF (trưởng nhóm)
 */
async function getStaffLeadersList(req, res, next) {
  try {
    const leaders = await getStaffLeaders();
    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy danh sách trưởng nhóm thành công',
        data: leaders || [],
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.getStaffLeadersList]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy danh sách trưởng nhóm')
    );
  }
}

/**
 * POST /api/production-orders
 * Tạo mới lệnh gia công từ đơn hàng khách hàng CONFIRMED/IN_PRODUCTION
 * Hệ thống mặc định giao công việc cho người thợ duy nhất tại xưởng
 */
async function createProductionOrderHandler(req, res, next) {
  try {
    const validation = validateCreateProductionOrderInput(req.body);
    if (!validation.isValid) {
      return sendError(next, res, new ApiError(400, validation.error));
    }

    const { order_id, planned_start, planned_end, assigned_to } = validation.value;
    const userEmail = req.user ? req.user.email : 'system';

    let targetAssignedTo = assigned_to || req.body.assigned_to || req.body.assignedTo || null;
    if (!targetAssignedTo) {
      const leaders = await getStaffLeaders();
      const soleWorker = Array.isArray(leaders) && leaders.length > 0 ? leaders[0] : null;
      targetAssignedTo = soleWorker ? (soleWorker.user_account_id || soleWorker.userAccountId || null) : null;
    }

    if (!targetAssignedTo) {
      return sendError(
        next,
        res,
        new ApiError(400, 'Chưa có tài khoản thợ xưởng đang hoạt động để mặc định giao việc.')
      );
    }

    const po = await createProductionOrder({
      orderId: order_id,
      plannedStart: planned_start,
      plannedEnd: planned_end,
      assignedTo: targetAssignedTo,
      createBy: userEmail,
    });

    const poDetail = await findProductionOrderById(po.production_id);

    return res.status(201).json(
      buildSuccessResponse({
        status: 201,
        message: 'Tạo lệnh gia công và giao việc cho thợ thành công.',
        data: toProductionOrderDTO(poDetail),
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.createProductionOrderHandler]', error);
    // Business logic errors return 400
    const clientErrors = [
      'Đơn hàng không tồn tại',
      'phải ở trạng thái',
      'Chỉ đơn hàng',
      'đã có lệnh gia công',
      'Chưa có tài khoản thợ xưởng',
      'Ngày hoàn thành dự kiến',
      'đã cam kết',
    ];
    const isClientError = clientErrors.some((msg) => error.message && error.message.includes(msg));
    if (isClientError) {
      return sendError(next, res, new ApiError(400, error.message));
    }
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi tạo lệnh gia công')
    );
  }
}

/**
 * PATCH /api/production-orders/:id/status
 * Chủ xưởng cập nhật trạng thái thực hiện lệnh gia công (IN_PROGRESS / SUBMITTED)
 */
async function updateProductionOrderStatusHandler(req, res, next) {
  const { id } = req.params;
  const productionId = Number(id);

  if (!productionId || isNaN(productionId) || productionId <= 0) {
    return sendError(next, res, new ApiError(400, 'ID lệnh gia công không hợp lệ.'));
  }

  try {
    const existing = await findProductionOrderById(productionId);
    if (!existing) {
      return sendError(next, res, new ApiError(404, 'Không tìm thấy lệnh gia công.'));
    }

    const validation = validateUpdateProductionOrderStatusInput(req.body);
    if (!validation.isValid) {
      return sendError(next, res, new ApiError(400, validation.error));
    }

    const { status } = validation.value;
    const userEmail = req.user ? req.user.email : 'system';

    const updated = await updateProductionOrderStatus(productionId, status, userEmail);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Cập nhật trạng thái lệnh gia công thành công.',
        data: toProductionOrderDTO(updated),
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.updateProductionOrderStatusHandler]', error);
    const clientErrors = ['đã hủy', 'đã hoàn thành', 'đã bị hủy', 'đã hoàn tất'];
    if (clientErrors.some((msg) => error.message && error.message.includes(msg))) {
      return sendError(next, res, new ApiError(400, error.message));
    }
    return sendError(
      next,
      res,
      getErrorForNext(error, error.message || 'Lỗi khi cập nhật trạng thái lệnh gia công')
    );
  }
}

/**
 * POST /api/production-orders/:id/cancel
 * Hủy lệnh gia công (DRAFT hoặc IN_PROGRESS)
 */
async function cancelProductionOrderHandler(req, res, next) {
  const { id } = req.params;
  const productionId = Number(id);

  if (!productionId || isNaN(productionId) || productionId <= 0) {
    return sendError(next, res, new ApiError(400, 'ID lệnh gia công không hợp lệ.'));
  }

  try {
    const existing = await findProductionOrderById(productionId);
    if (!existing) {
      return sendError(next, res, new ApiError(404, 'Không tìm thấy lệnh gia công.'));
    }

    const userEmail = req.user ? req.user.email : 'system';
    await cancelProductionOrder(productionId, userEmail);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Hủy lệnh gia công thành công. Đơn hàng liên kết đã được hoàn trả về trạng thái CONFIRMED.',
        data: null,
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.cancelProductionOrderHandler]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, error.message || 'Lỗi khi hủy lệnh gia công')
    );
  }
}

/**
 * GET /api/production-orders/:id
 * Lấy chi tiết lệnh gia công kèm thông tin đơn hàng và ảnh thiết kế / nghiệm thu
 */
async function getProductionOrderDetail(req, res, next) {
  const { id } = req.params;
  const productionId = Number(id);

  if (!productionId || isNaN(productionId) || productionId <= 0) {
    return sendError(next, res, new ApiError(400, 'ID lệnh gia công không hợp lệ.'));
  }

  try {
    const po = await findProductionOrderById(productionId);
    if (!po) {
      return sendError(next, res, new ApiError(404, 'Không tìm thấy lệnh gia công.'));
    }

    const poDto = toProductionOrderDTO(po);

    // Lấy ảnh của đơn hàng liên kết (cả DESIGN và INSPECTION)
    const generalDesignImages = [];
    const generalInspectionImages = [];
    const allDesignImages = [];
    const allInspectionImages = [];
    let orderDetail = null;

    const addUniqueUrl = (list, url) => {
      const trimmed = typeof url === 'string' ? url.trim() : '';
      if (trimmed && !list.includes(trimmed)) {
        list.push(trimmed);
      }
    };

    const getRecordImageType = (record) => String(record?.image_type || 'INSPECTION').trim().toUpperCase();
    const isDesignType = (imgType) => imgType === 'DESIGN';
    const isInspectionType = (imgType) => imgType === 'INSPECTION' || imgType === 'FINISHED';

    // Danh sách ảnh từ bảng CustomerOrderImage
    let orderImageRecords = [];
    if (po.order_id) {
      try {
        orderImageRecords = await CustomerOrderImage.findAll({
          where: { order_id: po.order_id },
          order: [['sort_order', 'ASC'], ['createdate', 'ASC']],
          attributes: ['order_image_id', 'order_item_id', 'image_url', 'image_type', 'sort_order', 'createdate'],
        });
      } catch (imgErr) {
        console.warn('[productionOrderController.getProductionOrderDetail] Không thể tải ảnh CustomerOrderImage:', imgErr.message);
      }

      // Ảnh chung từ CustomerOrderImage (order_item_id = null)
      const itemSpecificInspectionUrls = new Set();
      orderImageRecords.forEach((i) => {
        const imgType = getRecordImageType(i);
        if (i.order_item_id) {
          if (isInspectionType(imgType) && i.image_url) {
            itemSpecificInspectionUrls.add(String(i.image_url).trim());
          }
          return;
        }
        if (isDesignType(imgType)) {
          addUniqueUrl(generalDesignImages, i.image_url);
        } else if (isInspectionType(imgType)) {
          addUniqueUrl(generalInspectionImages, i.image_url);
        }
      });

      // 1. Tải chi tiết đơn hàng (hồ sơ thiết kế gốc từ order_request_image, contract, item images)
      try {
        const orderRaw = await findOrderById(po.order_id);
        if (orderRaw) {
          orderDetail = toOrderManagementDTO(orderRaw);
          // Ảnh thiết kế chung của toàn đơn hàng
          if (Array.isArray(orderDetail.images)) {
            orderDetail.images.forEach((img) => {
              const url = typeof img === 'string' ? img : (img.imageUrl || img.image_url);
              addUniqueUrl(generalDesignImages, url);
            });
          }
          // Ảnh nghiệm thu chung từ orderDetail (gồm fallback từ note hoặc ảnh chung không gắn riêng item)
          if (Array.isArray(orderDetail.inspectionImages)) {
            orderDetail.inspectionImages.forEach((img) => {
              const url = typeof img === 'string' ? img : (img?.imageUrl || img?.image_url);
              const trimmed = typeof url === 'string' ? url.trim() : '';
              if (trimmed && !itemSpecificInspectionUrls.has(trimmed)) {
                addUniqueUrl(generalInspectionImages, trimmed);
              }
            });
          }
        }
      } catch (ordErr) {
        console.warn('[productionOrderController.getProductionOrderDetail] Không thể tải orderDetail:', ordErr.message);
      }
    }

    // 2. Gắn ảnh thiết kế và ảnh nghiệm thu riêng cho TỪNG sản phẩm
    const enrichedItems = (poDto.items || []).map((it, idx) => {
      const matchedOrderItem = (orderDetail?.items || []).find(
        (oi) => Number(oi.orderItemId) === Number(it.order_item_id)
      ) || (orderDetail?.items || [])[idx];

      const itemDesignImages = [];
      const itemInspectionImages = [];

      // Ảnh từ đơn hàng gốc (order_request_item images)
      if (matchedOrderItem) {
        if (matchedOrderItem.imageUrl) {
          addUniqueUrl(itemDesignImages, matchedOrderItem.imageUrl);
        }
        if (Array.isArray(matchedOrderItem.images)) {
          matchedOrderItem.images.forEach((img) => {
            const url = typeof img === 'string' ? img : (img.imageUrl || img.image_url);
            addUniqueUrl(itemDesignImages, url);
          });
        }
      }

      // Ảnh riêng từ bảng CustomerOrderImage gắn với order_item_id này
      orderImageRecords.forEach((i) => {
        if (i.order_item_id && Number(i.order_item_id) === Number(it.order_item_id)) {
          const imgType = getRecordImageType(i);
          if (isDesignType(imgType)) {
            addUniqueUrl(itemDesignImages, i.image_url);
          } else if (isInspectionType(imgType)) {
            addUniqueUrl(itemInspectionImages, i.image_url);
          }
        }
      });

      // Gom vào danh sách tổng
      itemDesignImages.forEach((u) => addUniqueUrl(allDesignImages, u));
      itemInspectionImages.forEach((u) => addUniqueUrl(allInspectionImages, u));

      return {
        ...it,
        designImages: itemDesignImages,
        inspectionImages: itemInspectionImages,
        imageUrl: itemDesignImages[0] || it.imageUrl || null,
        materialName: matchedOrderItem?.materialName || null,
        colorName: matchedOrderItem?.colorName || null,
        roomName: matchedOrderItem?.roomName || null,
        categoryName: matchedOrderItem?.categoryName || null,
      };
    });

    // Tổng hợp tất cả ảnh (cả riêng và chung) để tương thích ngược
    generalDesignImages.forEach((u) => addUniqueUrl(allDesignImages, u));
    generalInspectionImages.forEach((u) => addUniqueUrl(allInspectionImages, u));

    const dataPayload = {
      ...poDto,
      items: enrichedItems,
      generalDesignImages,
      generalInspectionImages,
      designImages: allDesignImages,
      inspectionImages: allInspectionImages,
      inspectionNote: orderDetail?.inspectionNote || null,
      orderStatus: orderDetail?.status || po.customerOrder?.status || null,
      order_status: orderDetail?.status || po.customerOrder?.status || null,
      orderId: po.order_id,
      orderDetail,
    };

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: 'Lấy chi tiết lệnh gia công thành công',
        data: dataPayload,
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.getProductionOrderDetail]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lấy chi tiết lệnh gia công')
    );
  }
}

/**
 * POST /api/production-orders/:id/upload-design-images
 * Chủ xưởng upload ảnh thiết kế / bản vẽ mẫu cho lệnh gia công
 * Hình ảnh được lưu vào customer_order_image (image_type='DESIGN') gắn với order_id của lệnh
 */
async function uploadDesignImages(req, res, next) {
  const { id } = req.params;
  const productionId = Number(id);

  if (!productionId || isNaN(productionId) || productionId <= 0) {
    return sendError(next, res, new ApiError(400, 'ID lệnh gia công không hợp lệ.'));
  }

  try {
    const po = await findProductionOrderById(productionId);
    if (!po) {
      return sendError(next, res, new ApiError(404, 'Không tìm thấy lệnh gia công.'));
    }
    if (!po.order_id) {
      return sendError(next, res, new ApiError(400, 'Lệnh gia công này không có đơn hàng liên kết để gắn ảnh.'));
    }

    const uploadedUrls = (req.files || []).map((f) => f.path || f.url || f.secure_url).filter(Boolean);

    // Thêm URL thủ công từ body (nếu FE gửi kèm)
    const manualUrls = req.body?.urls
      ? (Array.isArray(req.body.urls) ? req.body.urls : [req.body.urls]).filter(Boolean)
      : [];

    const allUrls = [...uploadedUrls, ...manualUrls];

    if (allUrls.length === 0) {
      return sendError(next, res, new ApiError(400, 'Vui lòng cung cấp ít nhất 1 ảnh thiết kế.'));
    }

    const uploadedBy = req.user?.email || 'owner';
    const targetOrderItemId = req.body?.order_item_id ? Number(req.body.order_item_id) : null;

    // Xóa ảnh DESIGN cũ (nếu upload cho item thì xóa của item đó, nếu upload chung thì xóa ảnh chung)
    const destroyWhere = {
      order_id: po.order_id,
      image_type: 'DESIGN',
      order_item_id: targetOrderItemId,
    };
    await CustomerOrderImage.destroy({ where: destroyWhere });

    const imageRecords = allUrls.map((url, idx) => ({
      order_id: po.order_id,
      order_item_id: targetOrderItemId,
      image_url: url,
      image_type: 'DESIGN',
      sort_order: idx,
      createby: uploadedBy,
    }));

    await CustomerOrderImage.bulkCreate(imageRecords);

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: `Đã lưu ${allUrls.length} ảnh thiết kế cho lệnh gia công thành công`,
        data: {
          urls: allUrls,
          count: allUrls.length,
        },
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.uploadDesignImages]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, 'Lỗi máy chủ khi lưu ảnh thiết kế')
    );
  }
}

/**
 * POST /api/production-orders/:id/inspect
 * Chủ xưởng nghiệm thu (Duyệt / Từ chối) lệnh gia công
 * Chuyển tiếp đến ownerInspectOrder dùng order_id liên kết
 * Body: { passed: boolean, rejectReason?: string }
 */
async function ownerInspectProductionOrder(req, res, next) {
  const { id } = req.params;
  const productionId = Number(id);

  if (!productionId || isNaN(productionId) || productionId <= 0) {
    return sendError(next, res, new ApiError(400, 'ID lệnh gia công không hợp lệ.'));
  }

  try {
    const po = await findProductionOrderById(productionId);
    if (!po) {
      return sendError(next, res, new ApiError(404, 'Không tìm thấy lệnh gia công.'));
    }
    if (!po.order_id) {
      return sendError(next, res, new ApiError(400, 'Lệnh gia công này không có đơn hàng liên kết.'));
    }

    const { passed, rejectReason, reason } = req.body;
    const isPassed = passed !== undefined ? Boolean(passed) : false;
    const finalReason = rejectReason || reason;
    const inspectedBy = req.user?.email || req.user?.full_name || 'Owner';

    const order = await ownerInspectOrder(po.order_id, {
      passed: isPassed,
      rejectReason: finalReason,
      inspectedBy,
    });

    return res.status(200).json(
      buildSuccessResponse({
        status: 200,
        message: isPassed
          ? 'Nghiệm thu ĐẠT — Đơn hàng sẵn sàng để giao'
          : 'Đã từ chối nghiệm thu — Chuyển lại thợ xưởng xử lý',
        data: toOrderManagementDTO(order),
        req,
      })
    );
  } catch (error) {
    console.error('[productionOrderController.ownerInspectProductionOrder]', error);
    return sendError(
      next,
      res,
      getErrorForNext(error, error.message || 'Lỗi khi nghiệm thu lệnh gia công')
    );
  }
}

module.exports = {
  getProductionOrders,
  getEligibleOrders,
  getStaffLeadersList,
  createProductionOrderHandler,
  updateProductionOrderStatusHandler,
  cancelProductionOrderHandler,
  uploadDesignImages,
  getProductionOrderDetail,
  ownerInspectProductionOrder,
};
