// =========================================================
// orderManagementValidator.js
// Validation & DTO chuyên biệt cho Quản lý Đơn hàng (Owner)
// Thuộc utils/ -> Dễ unit test, hàm thuần không phụ thuộc DB/network
// =========================================================

const {
  extractOrderDesignContext,
  mapOrderItemDesignFields,
  stripInspectionImageTagsFromNote,
  extractInspectionImagesFromOrder,
} = require('./saleOrderValidator');

const VALID_STATUSES = [
  'NEW',
  'CONFIRMED',
  'ASSIGNED',
  'IN_PRODUCTION',
  'IN_PROGRESS',
  'PROCESSING',
  'UNDER_INSPECTION',
  'PENDING_APPROVAL',
  'READY_TO_DELIVER',
  'DELIVERING',
  'COMPLETED',
];

const STATUS_LABELS = {
  NEW: 'Mới tạo',
  CONFIRMED: 'Đã xác nhận',
  ASSIGNED: 'Đã giao thợ',
  IN_PRODUCTION: 'Đang gia công',
  IN_PROGRESS: 'Đang gia công',
  PROCESSING: 'Đang gia công',
  UNDER_INSPECTION: 'Chờ duyệt nghiệm thu',
  PENDING_APPROVAL: 'Chờ duyệt nghiệm thu',
  READY_TO_DELIVER: 'Sẵn sàng giao',
  DELIVERING: 'Đang giao hàng',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

const ORDER_TYPE_LABELS = {
  READY: 'Hàng sẵn',
  CUSTOM: 'Đặt theo yêu cầu',
};

// Quy trình chuyển trạng thái đơn hàng tuần tự
const NEXT_ORDER_STATUS = {
  NEW: 'CONFIRMED',
  CONFIRMED: 'IN_PRODUCTION',
  ASSIGNED: 'IN_PRODUCTION',
  IN_PRODUCTION: 'UNDER_INSPECTION',
  IN_PROGRESS: 'UNDER_INSPECTION',
  PROCESSING: 'UNDER_INSPECTION',
  UNDER_INSPECTION: 'READY_TO_DELIVER',
  PENDING_APPROVAL: 'READY_TO_DELIVER',
  READY_TO_DELIVER: 'DELIVERING',
  DELIVERING: 'COMPLETED',
};

/**
 * Lấy trạng thái kế tiếp hợp lệ trong quy trình
 */
function getNextOrderStatus(currentStatus) {
  if (!currentStatus) return null;
  return NEXT_ORDER_STATUS[currentStatus] || null;
}

/**
 * Validate input cập nhật trạng thái đơn hàng
 */
function validateUpdateStatusInput(data = {}) {
  const { status } = data;

  if (!status || typeof status !== 'string' || !status.trim()) {
    return { isValid: false, error: 'Trạng thái đơn hàng là bắt buộc.' };
  }

  let trimmed = status.trim().toUpperCase();
  if (trimmed === 'PROCESSING') {
    trimmed = 'IN_PRODUCTION';
  }

  if (trimmed === 'CANCELLED') {
    return {
      isValid: false,
      error: 'Đơn hàng đã ký hợp đồng không thể hủy.',
    };
  }

  if (!VALID_STATUSES.includes(trimmed)) {
    return {
      isValid: false,
      error: `Trạng thái "${trimmed}" không hợp lệ. Các trạng thái hợp lệ: NEW, CONFIRMED, IN_PRODUCTION, COMPLETED.`,
    };
  }

  return { isValid: true, value: { status: trimmed } };
}

/**
 * Trích xuất danh sách sản phẩm con (unit items) nếu dòng đơn hàng là một BỘ sản phẩm (SET)
 */
function extractOrderItemSetFields(it = {}) {
  const prod = it.product ? (it.product.toJSON ? it.product.toJSON() : it.product) : null;
  const rawSetItems =
    prod?.setItems ||
    prod?.productSetItemSetProductIdRecords ||
    it.setItems ||
    [];

  const setItems = Array.isArray(rawSetItems)
    ? rawSetItems.map((si) => {
        const plainSi = si?.toJSON ? si.toJSON() : (si || {});
        const itemProd =
          plainSi.itemProduct ||
          plainSi.productSetItemItemProductId ||
          {};
        const lengthCm = plainSi.lengthCm ?? itemProd.length_cm ?? null;
        const widthCm = plainSi.widthCm ?? itemProd.width_cm ?? null;
        const heightCm = plainSi.heightCm ?? itemProd.height_cm ?? null;
        const dim = [lengthCm, widthCm, heightCm].filter((v) => v !== null && v !== undefined && v !== '').join(' × ');
        return {
          setItemId: plainSi.setItemId ?? plainSi.set_item_id ?? null,
          productId: plainSi.productId ?? plainSi.item_product_id ?? itemProd.product_id ?? null,
          productCode: plainSi.productCode ?? itemProd.product_code ?? null,
          productName: plainSi.productName ?? itemProd.product_name ?? 'Sản phẩm trong bộ',
          quantity: Number(plainSi.quantity) || 1,
          lengthCm,
          widthCm,
          heightCm,
          dimensions: plainSi.dimensions ?? (dim ? `${dim} cm` : null),
          materialName: plainSi.materialName ?? itemProd.material?.material_name ?? null,
          colorName: plainSi.colorName ?? itemProd.color?.color_name ?? null,
          colorHex: plainSi.colorHex ?? itemProd.color?.hex_value ?? null,
          imageUrl: plainSi.imageUrl ?? itemProd.image_url ?? null,
          description: plainSi.description ?? itemProd.description ?? null,
        };
      })
    : [];

  const productType = prod?.product_type || it.productType || (setItems.length > 0 ? 'SET' : 'SINGLE');
  const isSet = productType === 'SET' || Boolean(it.isSet) || setItems.length > 0;
  const totalSetItems = setItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

  return {
    productType,
    isSet,
    setItems,
    totalSetItems,
  };
}

/**
 * Chuyển đổi dữ liệu CustomerOrder sang DTO đầy đủ (Order Management)
 */
function toOrderManagementDTO(raw) {
  if (!raw) return null;
  const order = raw.toJSON ? raw.toJSON() : raw;
  const nextStatus = getNextOrderStatus(order.status);
  const designContext = extractOrderDesignContext(order);
  const rawOrderItems = order.items || [];
  let inspectionImages = [];
  let inspectionNote = null;

  // 1. Lấy ảnh nghiệm thu (ưu tiên customer_order_image, fallback note) & phân nhóm theo từng item + gộp ảnh DESIGN
  const tableImages = order.inspectionImages || order.customerOrderImages || order.customerOrderImageOrderIdRecords;
  inspectionImages = extractInspectionImagesFromOrder(order);

  const itemInspectionMap = new Map();
  const itemSpecificInspectionUrls = new Set();
  const generalInspectionImages = [];

  const pushUnique = (list, url) => {
    const trimmed = typeof url === 'string' ? url.trim() : '';
    if (trimmed && !list.includes(trimmed)) {
      list.push(trimmed);
    }
  };

  if (Array.isArray(tableImages) && tableImages.length > 0) {
    const sortedRecords = [...tableImages].sort((a, b) => (a?.sort_order ?? 0) - (b?.sort_order ?? 0));
    sortedRecords.forEach((img) => {
      const imgType = img?.image_type ? String(img.image_type).trim().toUpperCase() : 'INSPECTION';
      const url = typeof img === 'string' ? img : (img?.image_url || img?.imageUrl);
      const trimmed = typeof url === 'string' ? url.trim() : '';
      if (!trimmed) return;

      if (imgType === 'INSPECTION' || imgType === 'FINISHED') {
        const itemId = img?.order_item_id ?? img?.orderItemId ?? null;
        if (itemId && Number(itemId) > 0) {
          const numericId = Number(itemId);
          if (!itemInspectionMap.has(numericId)) {
            itemInspectionMap.set(numericId, []);
          }
          pushUnique(itemInspectionMap.get(numericId), trimmed);
          itemSpecificInspectionUrls.add(trimmed);
        } else {
          pushUnique(generalInspectionImages, trimmed);
        }
      }
    });

    const extraDesignImages = sortedRecords
      .filter((img) => img.image_type === 'DESIGN')
      .map((img) => (typeof img === 'string' ? img : img.image_url))
      .filter(Boolean);
    if (extraDesignImages.length > 0) {
      extraDesignImages.forEach((url) => {
        if (!designContext.images.some((d) => (d.imageUrl || d.image_url) === url)) {
          designContext.images.push({ imageUrl: url, isOwnerDesign: true });
        }
      });
    }
  }

  // Fallback các URL nghiệm thu đọc từ note cũ (nếu chưa gắn cho item nào)
  inspectionImages.forEach((url) => {
    const trimmed = typeof url === 'string' ? url.trim() : '';
    if (trimmed && !itemSpecificInspectionUrls.has(trimmed)) {
      pushUnique(generalInspectionImages, trimmed);
    }
  });

  // 2. Trích xuất ghi chú gửi nghiệm thu & lý do từ chối từ note gốc trước khi làm sạch
  if (order.note) {
    const noteMatches = Array.from(order.note.matchAll(/\[Gửi nghiệm thu\]:\s*([^\n\r[]+)/gi));
    const lastNoteMatch = noteMatches[noteMatches.length - 1];
    if (lastNoteMatch && lastNoteMatch[1]) {
      inspectionNote = lastNoteMatch[1].trim();
    }
  }

  let rejectReason = null;
  if (order.note) {
    const rejectMatch = order.note.match(/\[Nghiệm thu KHÔNG ĐẠT[^\]]*\]:\s*([^\n\r]+)/i);
    if (rejectMatch && rejectMatch[1]) {
      rejectReason = rejectMatch[1].trim();
    }
  }

  return {
    orderId: order.order_id,
    orderCode: order.order_code,
    orderType: order.order_type,
    orderTypeLabel: ORDER_TYPE_LABELS[order.order_type] || order.order_type,
    contractId: order.contract_id,
    contractCode: order.contract?.contract_code || null,
    requestId: designContext.requestId,
    requestCode: designContext.requestCode,
    requestTitle: designContext.requestTitle,
    requestDescription: designContext.requestDescription,
    customerAccountId: order.customer_account_id,
    contactName: order.contact_name,
    contactPhone: order.contact_phone,
    deliveryAddress: order.delivery_address,
    totalAmount: Number(order.total_amount) || 0,
    depositAmount: Number(order.deposit_amount) || 0,
    paidAmount: Number(order.paid_amount) || 0,
    remainingAmount: Math.max(
      0,
      (Number(order.total_amount) || 0) - (Number(order.paid_amount) || 0)
    ),
    status: order.status,
    statusLabel: STATUS_LABELS[order.status] || order.status,
    nextStatus,
    nextStatusLabel: nextStatus ? STATUS_LABELS[nextStatus] || nextStatus : null,
    expectedDate: order.expected_date,
    deliveredDate: order.delivered_date,
    assignedTo: order.assigned_to,
    leaderId: order.assigned_to,
    hasProductionOrder: Boolean(order.hasProductionOrder),
    staffName: order.staff?.full_name || null,
    leaderName: order.staff?.full_name || null,
    inspectionImages,
    generalInspectionImages,
    inspectionNote,
    rejectReason,
    note: stripInspectionImageTagsFromNote(order.note),
    createdAt: order.createdate,
    updatedAt: order.modifiedate,
    images: designContext.images,
    items: rawOrderItems.map((it) => {
      const designFields = mapOrderItemDesignFields(
        it,
        designContext.requestItems,
        rawOrderItems.length
      );
      const setFields = extractOrderItemSetFields(it);
      return {
        orderItemId: it.order_item_id,
        contractItemId: it.contract_item_id,
        productId: it.product_id,
        productCode: it.product?.product_code || null,
        productName: it.item_name || it.product?.product_name || null,
        quantity: it.quantity,
        unitPrice: Number(it.unit_price) || 0,
        totalPrice: it.quantity * (Number(it.unit_price) || 0),
        ...designFields,
        ...setFields,
        inspectionImages: itemInspectionMap.get(Number(it.order_item_id)) || [],
      };
    }),
  };
}

module.exports = {
  VALID_STATUSES,
  STATUS_LABELS,
  ORDER_TYPE_LABELS,
  NEXT_ORDER_STATUS,
  getNextOrderStatus,
  validateUpdateStatusInput,
  toOrderManagementDTO,
};
