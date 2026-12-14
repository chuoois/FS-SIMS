// =========================================================
// productionOrderValidator.js
// Utility & Validator cho Lệnh Gia Công (Production Order)
// Hàm thuần túy (pure functions), dễ unit test độc lập
// =========================================================

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Chuẩn hóa giá trị ngày về chuỗi YYYY-MM-DD theo lịch local
 * @param {string|Date|null|undefined} value
 * @returns {string|null}
 */
function normalizeDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const str = String(value).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

/**
 * Kiểm tra ngày hoàn thành dự kiến (planned_end) phải sớm hơn ngày giao/hoàn thành đã cam kết (expected_date) ít nhất 1 ngày
 * @param {string|Date} plannedEnd
 * @param {string|Date|null|undefined} expectedDate
 * @returns {{ isValid: boolean, error?: string }}
 */
function validatePlannedEndBeforeExpectedDate(plannedEnd, expectedDate) {
  const normalizedEnd = normalizeDateOnly(plannedEnd);
  const normalizedExpected = normalizeDateOnly(expectedDate);
  if (!normalizedEnd || !normalizedExpected) {
    return { isValid: true };
  }

  if (normalizedEnd >= normalizedExpected) {
    const [y, m, d] = normalizedExpected.split('-');
    return {
      isValid: false,
      error: `Ngày hoàn thành dự kiến phải sớm hơn ngày giao/hoàn thành đã cam kết (${d}/${m}/${y}) ít nhất 1 ngày, không được trùng hoặc vượt quá.`,
    };
  }

  return { isValid: true };
}

/**
 * Validate dữ liệu đầu vào khi tạo lệnh gia công mới
 * @param {object} data
 * @returns {{ isValid: boolean, error?: string, value?: object }}
 */
function validateCreateProductionOrderInput(data = {}) {
  const { order_id, planned_start, planned_end, assigned_to, assignedTo, expected_date, expectedDate } = data;

  // 1. Kiểm tra order_id (bắt buộc, số nguyên dương)
  if (order_id === undefined || order_id === null || String(order_id).trim() === '') {
    return { isValid: false, error: 'Vui lòng chọn đơn hàng để tạo lệnh gia công.' };
  }
  const oId = Number(order_id);
  if (isNaN(oId) || !Number.isInteger(oId) || oId <= 0) {
    return { isValid: false, error: 'ID đơn hàng không hợp lệ.' };
  }

  // 2. Kiểm tra planned_start (bắt buộc, định dạng YYYY-MM-DD)
  if (!planned_start || typeof planned_start !== 'string' || !DATE_REGEX.test(planned_start.trim())) {
    return { isValid: false, error: 'Ngày bắt đầu dự kiến không hợp lệ. Định dạng yêu cầu là YYYY-MM-DD.' };
  }

  // 3. Kiểm tra planned_end (bắt buộc, định dạng YYYY-MM-DD, phải >= planned_start)
  if (!planned_end || typeof planned_end !== 'string' || !DATE_REGEX.test(planned_end.trim())) {
    return { isValid: false, error: 'Ngày kết thúc dự kiến không hợp lệ. Định dạng yêu cầu là YYYY-MM-DD.' };
  }

  if (planned_end.trim() < planned_start.trim()) {
    return { isValid: false, error: 'Ngày kết thúc dự kiến phải lớn hơn hoặc bằng ngày bắt đầu.' };
  }

  const commitmentCheck = validatePlannedEndBeforeExpectedDate(
    planned_end.trim(),
    expected_date || expectedDate
  );
  if (!commitmentCheck.isValid) {
    return { isValid: false, error: commitmentCheck.error };
  }

  const rawAssigned = assigned_to !== undefined && assigned_to !== null && String(assigned_to).trim() !== ''
    ? assigned_to
    : assignedTo;
  // Không chọn thợ -> null (hệ thống tự chọn); có chọn thì phải là ID hợp lệ
  const hasAssigned = rawAssigned !== undefined && rawAssigned !== null && String(rawAssigned).trim() !== '';
  const finalAssignedTo = hasAssigned ? Number(rawAssigned) : null;
  if (hasAssigned && (!Number.isInteger(finalAssignedTo) || finalAssignedTo <= 0)) {
    return { isValid: false, error: 'ID thợ được chọn không hợp lệ.' };
  }

  return {
    isValid: true,
    value: {
      order_id: oId,
      planned_start: planned_start.trim(),
      planned_end: planned_end.trim(),
      assigned_to: finalAssignedTo,
    },
  };
}

/**
 * Validate trạng thái cập nhật thực hiện lệnh gia công bởi Chủ xưởng
 * @param {object} data
 * @returns {{ isValid: boolean, error?: string, value?: object }}
 */
function validateUpdateProductionOrderStatusInput(data = {}) {
  const rawStatus = data.status;
  if (!rawStatus || typeof rawStatus !== 'string' || !rawStatus.trim()) {
    return { isValid: false, error: 'Vui lòng chọn trạng thái cần cập nhật.' };
  }

  const normalized = rawStatus.trim().toUpperCase();
  if (normalized === 'COMPLETED') {
    return {
      isValid: false,
      error: 'Để hoàn thành lệnh gia công, vui lòng dùng chức năng Duyệt nghiệm thu.',
    };
  }
  if (normalized === 'CANCELLED') {
    return {
      isValid: false,
      error: 'Vui lòng dùng chức năng Hủy lệnh gia công.',
    };
  }

  const allowedStatuses = ['IN_PROGRESS', 'SUBMITTED'];
  if (!allowedStatuses.includes(normalized)) {
    return {
      isValid: false,
      error: 'Trạng thái cập nhật không hợp lệ. Chỉ hỗ trợ Đang gia công (IN_PROGRESS) hoặc Chờ nghiệm thu (SUBMITTED).',
    };
  }

  return {
    isValid: true,
    value: { status: normalized },
  };
}

/**
 * Chuyển đổi bản ghi lệnh gia công thành DTO sạch để trả về cho client
 * @param {object} raw - Sequelize model instance hoặc plain object
 * @returns {object}
 */
function formatDimensions(length, width, height, fallbackText = '') {
  if (length != null || width != null || height != null) {
    return `${length ?? '—'} × ${width ?? '—'} × ${height ?? '—'} cm`;
  }
  if (fallbackText && typeof fallbackText === 'string') {
    const match = fallbackText.match(/(\d+(?:\.\d+)?)\s*(?:[xX*×]|x)\s*(\d+(?:\.\d+)?)\s*(?:[xX*×]|x)\s*(\d+(?:\.\d+)?)(?:\s*(cm|mm|m))?/i);
    if (match) {
      const unit = match[4] ? match[4].toLowerCase() : 'cm';
      return `${match[1]} × ${match[2]} × ${match[3]} ${unit}`;
    }
  }
  return null;
}

/**
 * Chuẩn hóa tham số lọc trạng thái lệnh gia công (hỗ trợ cả mã cũ/trạng thái đơn hàng tương ứng)
 * @param {string} rawFilter
 * @returns {string}
 */
function normalizeProductionStatusFilter(rawFilter) {
  const val = String(rawFilter || '').trim().toUpperCase();
  if (!val || val === 'ALL') return 'ALL';
  if (val === 'DRAFT' || val === 'ASSIGNED') return 'ASSIGNED';
  if (val === 'IN_PROGRESS' || val === 'IN_PRODUCTION' || val === 'PROCESSING') return 'IN_PROGRESS';
  if (val === 'SUBMITTED' || val === 'UNDER_INSPECTION' || val === 'PENDING_APPROVAL') return 'SUBMITTED';
  if (val === 'COMPLETED' || val === 'READY_TO_DELIVER' || val === 'DELIVERING') return 'COMPLETED';
  if (val === 'CANCELLED') return 'CANCELLED';
  return val;
}

/**
 * Suy ra trạng thái gia công hiệu lực đồng bộ giữa bảng production_order và customer_order liên kết
 * @param {string} rawStatus
 * @param {string|null} orderStatus
 * @param {number|string|null} assignedTo
 * @returns {string}
 */
function resolveEffectiveProductionStatus(rawStatus, orderStatus = null, assignedTo = null) {
  const poStatus = String(rawStatus || '').trim().toUpperCase();
  const linkedOrderStatus = String(orderStatus || '').trim().toUpperCase();

  if (poStatus === 'CANCELLED' || linkedOrderStatus === 'CANCELLED') {
    return 'CANCELLED';
  }

  if (
    poStatus === 'COMPLETED' ||
    ['READY_TO_DELIVER', 'DELIVERING', 'COMPLETED'].includes(linkedOrderStatus)
  ) {
    return 'COMPLETED';
  }

  if (
    poStatus === 'SUBMITTED' ||
    ['UNDER_INSPECTION', 'PENDING_APPROVAL'].includes(linkedOrderStatus)
  ) {
    return 'SUBMITTED';
  }

  if (
    poStatus === 'IN_PROGRESS' ||
    (['IN_PRODUCTION', 'IN_PROGRESS', 'PROCESSING'].includes(linkedOrderStatus) && Boolean(assignedTo))
  ) {
    return 'IN_PROGRESS';
  }

  if (poStatus === 'DRAFT' || poStatus === 'ASSIGNED') {
    return poStatus;
  }

  return poStatus || 'ASSIGNED';
}

/**
 * Xếp hạng thợ theo khối lượng việc, người phù hợp nhất để giao việc đứng đầu:
 * 1. Ít lệnh đang chờ làm / đang làm nhất (lệnh chờ nghiệm thu không tính)
 * 2. Bằng nhau thì ưu tiên người xong việc sớm hơn (planned_end muộn nhất nhỏ hơn)
 * 3. Vẫn bằng nhau thì lấy ID nhỏ hơn để kết quả ổn định
 * @param {Array<object>} workers - { user_account_id, ... }
 * @param {Array<object>} productionOrders - { assigned_to, status, order_status, planned_end }
 * @returns {Array<object>} thợ kèm active_order_count và latest_planned_end
 */
function rankWorkersByWorkload(workers = [], productionOrders = []) {
  const workloads = new Map();
  productionOrders.forEach((po) => {
    const status = resolveEffectiveProductionStatus(po.status, po.order_status, po.assigned_to);
    if (!['DRAFT', 'ASSIGNED', 'IN_PROGRESS'].includes(status)) return;

    const key = String(po.assigned_to);
    const current = workloads.get(key) || { count: 0, latestEnd: null };
    const plannedEnd = normalizeDateOnly(po.planned_end);
    current.count += 1;
    if (plannedEnd && (!current.latestEnd || plannedEnd > current.latestEnd)) {
      current.latestEnd = plannedEnd;
    }
    workloads.set(key, current);
  });

  return workers
    .map((worker) => {
      const workload = workloads.get(String(worker.user_account_id));
      return {
        ...worker,
        active_order_count: workload?.count || 0,
        latest_planned_end: workload?.latestEnd || null,
      };
    })
    .sort((a, b) => {
      if (a.active_order_count !== b.active_order_count) {
        return a.active_order_count - b.active_order_count;
      }
      // Có việc nhưng không rõ ngày xong thì xếp sau
      const endA = a.latest_planned_end || '9999-12-31';
      const endB = b.latest_planned_end || '9999-12-31';
      if (endA !== endB) return endA < endB ? -1 : 1;
      return Number(a.user_account_id) - Number(b.user_account_id);
    });
}

function toProductionOrderDTO(raw) {
  if (!raw) return null;

  const plain = raw.get ? raw.get({ plain: true }) : raw;
  const linkedOrderStatus = plain.customerOrder?.status || plain.order_status || null;
  const effectiveStatus = resolveEffectiveProductionStatus(
    plain.status,
    linkedOrderStatus,
    plain.assigned_to
  );

  // Lấy danh sách sản phẩm cần gia công (từ production_order_item hoặc từ customerOrder.items)
  let items = [];
  if (Array.isArray(plain.items) && plain.items.length > 0) {
    items = plain.items.map((it) => {
      const p = it.get ? it.get({ plain: true }) : it;
      const orderItem = p.orderItem ? (p.orderItem.get ? p.orderItem.get({ plain: true }) : p.orderItem) : null;
      const product = p.product ? (p.product.get ? p.product.get({ plain: true }) : p.product) : null;
      const itemProduct = orderItem?.product ? (orderItem.product.get ? orderItem.product.get({ plain: true }) : orderItem.product) : null;

      const len = orderItem?.length_cm ?? product?.length_cm ?? itemProduct?.length_cm ?? null;
      const wid = orderItem?.width_cm ?? product?.width_cm ?? itemProduct?.width_cm ?? null;
      const hei = orderItem?.height_cm ?? product?.height_cm ?? itemProduct?.height_cm ?? null;
      const desc = orderItem?.description || p.note || '';

      return {
        production_item_id: p.production_item_id,
        order_item_id: p.order_item_id,
        product_id: p.product_id || orderItem?.product_id || null,
        item_name: orderItem?.item_name || product?.product_name || itemProduct?.product_name || p.item_name || 'Sản phẩm gia công',
        product_code: product?.product_code || itemProduct?.product_code || null,
        description: orderItem?.description || null,
        dimensions: formatDimensions(len, wid, hei, desc),
        length_cm: len,
        width_cm: wid,
        height_cm: hei,
        quantity_planned: p.quantity_planned !== undefined ? p.quantity_planned : (orderItem?.quantity || 1),
        quantity_done: p.quantity_done || 0,
        note: p.note || null,
      };
    });
  } else if (Array.isArray(plain.customerOrder?.items) && plain.customerOrder.items.length > 0) {
    items = plain.customerOrder.items.map((it) => {
      const oi = it.get ? it.get({ plain: true }) : it;
      const prod = oi.product ? (oi.product.get ? oi.product.get({ plain: true }) : oi.product) : null;
      const len = oi.length_cm ?? prod?.length_cm ?? null;
      const wid = oi.width_cm ?? prod?.width_cm ?? null;
      const hei = oi.height_cm ?? prod?.height_cm ?? null;
      const desc = oi.description || '';

      return {
        order_item_id: oi.order_item_id,
        item_name: oi.item_name || prod?.product_name || 'Sản phẩm đặt làm',
        product_code: prod?.product_code || null,
        description: oi.description || null,
        dimensions: formatDimensions(len, wid, hei, desc),
        length_cm: len,
        width_cm: wid,
        height_cm: hei,
        quantity_planned: oi.quantity || 1,
        quantity_done: 0,
      };
    });
  }

  return {
    production_id: plain.production_id,
    production_code: plain.production_code,
    production_type: plain.production_type,
    order_id: plain.order_id,
    // Customer order info
    order_code: plain.customerOrder?.order_code || null,
    order_type: plain.customerOrder?.order_type || null,
    customer_name: plain.customerOrder?.contact_name || null,
    order_status: linkedOrderStatus,
    expected_date: plain.customerOrder?.expected_date || null,
    // Status & dates
    status: effectiveStatus,
    raw_status: plain.status || effectiveStatus,
    planned_start: plain.planned_start,
    planned_end: plain.planned_end,
    completed_date: plain.completed_date || null,
    // Assigned leader
    assigned_to: plain.assigned_to,
    leader_name: plain.supervisor?.full_name || null,
    leader_email: plain.supervisor?.email || null,
    leader_phone: plain.supervisor?.phone_number || null,
    // Items
    items,
    // Audit
    note: plain.note || null,
    createby: plain.createby || null,
    modifieby: plain.modifieby || null,
    createdate: plain.createdate || null,
    modifiedate: plain.modifiedate || null,
  };
}

module.exports = {
  validateCreateProductionOrderInput,
  validatePlannedEndBeforeExpectedDate,
  validateUpdateProductionOrderStatusInput,
  normalizeDateOnly,
  toProductionOrderDTO,
  formatDimensions,
  normalizeProductionStatusFilter,
  resolveEffectiveProductionStatus,
  rankWorkersByWorkload,
};

