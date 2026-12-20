// =========================================================
// saleOrderValidator.js
// Validation & DTO chuyên biệt cho Luồng Bán hàng tại quầy (Role Sale) & May đo (Order Request)
// Thuộc utils/ -> Dễ unit test, hàm thuần không phụ thuộc DB/network
// =========================================================

const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIRECT_ORDER_MAX_AMOUNT = 10000000;

function parseContactFields(data = {}, { requireName = true, requirePhone = true } = {}) {
  const rawName = data.customer_name ?? data.customerName;
  const rawPhone = data.customer_phone ?? data.customerPhone;

  let trimmedName = null;
  if (rawName !== undefined && rawName !== null && String(rawName).trim() !== '') {
    if (typeof rawName !== 'string') {
      return { error: 'Họ tên khách hàng không hợp lệ.' };
    }
    trimmedName = rawName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 150) {
      return { error: 'Họ tên khách hàng phải từ 2 đến 150 ký tự.' };
    }
  } else if (requireName) {
    return { error: 'Họ tên khách hàng là bắt buộc và không được để trống.' };
  }

  let trimmedPhone = null;
  if (rawPhone !== undefined && rawPhone !== null && String(rawPhone).trim() !== '') {
    if (typeof rawPhone !== 'string') {
      return { error: 'Số điện thoại khách hàng không hợp lệ.' };
    }
    trimmedPhone = rawPhone.trim();
    if (!PHONE_REGEX.test(trimmedPhone)) {
      return { error: 'Số điện thoại không hợp lệ (từ 7 đến 20 ký tự số).' };
    }
  } else if (requirePhone) {
    return { error: 'Số điện thoại khách hàng là bắt buộc.' };
  }

  return { customerName: trimmedName, customerPhone: trimmedPhone };
}

function parseDeliveryDateField(
  rawDate,
  {
    required = false,
    minDays = 0,
    requiredMessage = 'Ngày hẹn giao hàng là bắt buộc.',
    minDaysMessage = `Ngày hẹn giao hàng phải cách thời điểm tạo đơn ít nhất ${minDays} ngày.`,
  } = {}
) {
  if (rawDate === undefined || rawDate === null || String(rawDate).trim() === '') {
    if (required) {
      return { error: requiredMessage };
    }
    return { value: null };
  }
  const trimmed = String(rawDate).trim();
  const dateObj = new Date(trimmed);
  if (isNaN(dateObj.getTime())) {
    return { error: 'Ngày hẹn giao hàng không đúng định dạng.' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { error: 'Ngày hẹn giao hàng không thể ở trong quá khứ.' };
  }
  if (minDays > 0 && diffDays < minDays) {
    return { error: minDaysMessage };
  }
  return { value: trimmed };
}

function validateCreateDirectOrderInput(data = {}) {
  const contactResult = parseContactFields(data, { requireName: true, requirePhone: true });
  if (contactResult.error) {
    return { isValid: false, error: contactResult.error };
  }

  const rawDeposit =
    data.deposit_amount ?? data.depositAmount ?? data.paid_amount ?? data.paidAmount;
  const deposit =
    rawDeposit !== undefined && rawDeposit !== null && rawDeposit !== ''
      ? Number(rawDeposit)
      : 0;
  if (isNaN(deposit) || deposit < 0) {
    return { isValid: false, error: 'Số tiền thanh toán trước phải là số không âm.' };
  }

  const dateResult = parseDeliveryDateField(data.delivery_date ?? data.deliveryDate, {
    required: false,
    minDays: 0,
  });
  if (dateResult.error) {
    return { isValid: false, error: dateResult.error };
  }

  const { items } = data;
  if (!Array.isArray(items) || items.length === 0) {
    return { isValid: false, error: 'Đơn hàng phải có ít nhất một sản phẩm được chọn.' };
  }

  const validatedItems = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i] || {};
    const productId = parseInt(item.product_id || item.productId, 10);
    const quantity = parseInt(item.quantity, 10);
    const rawPrice = item.unit_price ?? item.unitPrice ?? item.price;
    const unitPrice = rawPrice !== undefined && rawPrice !== null && rawPrice !== '' ? Number(rawPrice) : null;

    if (!productId || isNaN(productId) || productId <= 0) {
      return { isValid: false, error: `Sản phẩm thứ ${i + 1} có mã ID không hợp lệ.` };
    }
    if (isNaN(quantity) || quantity <= 0) {
      return { isValid: false, error: `Số lượng cho sản phẩm thứ ${i + 1} phải lớn hơn 0.` };
    }
    if (unitPrice !== null && (isNaN(unitPrice) || unitPrice < 0)) {
      return { isValid: false, error: `Đơn giá cho sản phẩm thứ ${i + 1} phải là số không âm.` };
    }

    validatedItems.push({
      product_id: productId,
      quantity,
      unit_price: unitPrice !== null ? Math.round(unitPrice) : null,
      description: item.description ? String(item.description).trim().slice(0, 500) : null,
    });
  }

  const allHavePrice = validatedItems.every((it) => it.unit_price !== null);
  const totalAmount = allHavePrice
    ? validatedItems.reduce((acc, curr) => acc + curr.quantity * curr.unit_price, 0)
    : 0;

  if (allHavePrice) {
    if (totalAmount <= 0) {
      return { isValid: false, error: 'Tổng giá trị đơn hàng phải lớn hơn 0.' };
    }
    if (totalAmount > DIRECT_ORDER_MAX_AMOUNT) {
      return {
        isValid: false,
        error: `Đơn hàng trên ${DIRECT_ORDER_MAX_AMOUNT.toLocaleString('vi-VN')} VNĐ bắt buộc phải lập và ký hợp đồng trước khi tạo đơn.`,
      };
    }
    if (deposit > totalAmount) {
      return {
        isValid: false,
        error: 'Số tiền thanh toán trước không được vượt quá tổng giá trị đơn hàng.',
      };
    }
  }

  const rawAddress = data.customer_address ?? data.customerAddress;
  const rawAccountId = data.customer_account_id ?? data.customerAccountId;
  const rawNote = data.note;

  return {
    isValid: true,
    value: {
      customer_account_id: rawAccountId ? parseInt(rawAccountId, 10) || null : null,
      customer_name: contactResult.customerName,
      customer_phone: contactResult.customerPhone,
      customer_address: rawAddress ? String(rawAddress).trim().slice(0, 255) : null,
      deposit_amount: Math.round(deposit),
      total_amount: totalAmount,
      delivery_date: dateResult.value,
      note: rawNote ? String(rawNote).trim().slice(0, 500) : null,
      items: validatedItems,
    },
  };
}

function validateConvertRequestToOrderInput(data = {}) {
  const contactResult = parseContactFields(data, { requireName: false, requirePhone: false });
  if (contactResult.error) {
    return { isValid: false, error: contactResult.error };
  }

  const rawDeposit =
    data.deposit_amount ?? data.depositAmount ?? data.paid_amount ?? data.paidAmount;
  const deposit =
    rawDeposit !== undefined && rawDeposit !== null && rawDeposit !== ''
      ? Number(rawDeposit)
      : 0;
  if (isNaN(deposit) || deposit < 0) {
    return { isValid: false, error: 'Số tiền thanh toán trước phải là số không âm.' };
  }

  const dateResult = parseDeliveryDateField(data.delivery_date ?? data.deliveryDate, {
    required: false,
    minDays: 0,
  });
  if (dateResult.error) {
    return { isValid: false, error: dateResult.error };
  }

  let validatedItems = undefined;
  if (data.items !== undefined && data.items !== null) {
    if (!Array.isArray(data.items) || data.items.length === 0) {
      return { isValid: false, error: 'Đơn hàng phải có ít nhất một sản phẩm được chọn.' };
    }
    validatedItems = [];
    let sumKnownPrices = 0;
    let allKnownPrices = true;

    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i] || {};
      const quantity = parseInt(item.quantity, 10);
      if (isNaN(quantity) || quantity <= 0) {
        return { isValid: false, error: `Số lượng cho sản phẩm thứ ${i + 1} phải lớn hơn 0.` };
      }

      const rawPrice = item.unit_price ?? item.unitPrice ?? item.price;
      let unitPrice = null;
      if (rawPrice !== undefined && rawPrice !== null && rawPrice !== '') {
        unitPrice = Number(rawPrice);
        if (isNaN(unitPrice) || unitPrice < 0) {
          return { isValid: false, error: `Đơn giá cho sản phẩm thứ ${i + 1} phải là số không âm.` };
        }
        unitPrice = Math.round(unitPrice);
        sumKnownPrices += quantity * unitPrice;
      } else {
        allKnownPrices = false;
      }

      validatedItems.push({
        ...item,
        request_item_id: item.request_item_id || item.requestItemId || null,
        product_id: item.product_id || item.productId || null,
        quantity,
        ...(unitPrice !== null ? { unit_price: unitPrice } : {}),
      });
    }

    if (allKnownPrices && sumKnownPrices > DIRECT_ORDER_MAX_AMOUNT) {
      return {
        isValid: false,
        error: `Đơn hàng trên ${DIRECT_ORDER_MAX_AMOUNT.toLocaleString('vi-VN')} VNĐ bắt buộc phải lập và ký hợp đồng trước khi tạo đơn.`,
      };
    }
    if (allKnownPrices && sumKnownPrices > 0 && deposit > sumKnownPrices) {
      return {
        isValid: false,
        error: 'Số tiền thanh toán trước không được vượt quá tổng giá trị đơn hàng.',
      };
    }
  }

  const rawAddress = data.customer_address ?? data.customerAddress;
  const rawNote = data.note;

  return {
    isValid: true,
    value: {
      customer_name: contactResult.customerName,
      customer_phone: contactResult.customerPhone,
      customer_address: rawAddress ? String(rawAddress).trim().slice(0, 255) : null,
      deposit_amount: Math.round(deposit),
      delivery_date: dateResult.value,
      note: rawNote ? String(rawNote).trim().slice(0, 500) : null,
      items: validatedItems,
    },
  };
}

/**
 * Validate dữ liệu đầu vào khi sale tạo hợp đồng OFFLINE tại quầy
 */
function validateCreateOfflineContractInput(data = {}) {
  const {
    customer_name,
    customer_phone,
    customer_address,
    customer_account_id,
    customerAccountId,
    deposit_amount,
    delivery_date,
    signed_place,
    terms,
    note,
    items,
  } = data;

  // 1. Tên khách hàng
  if (!customer_name || typeof customer_name !== 'string' || !customer_name.trim()) {
    return { isValid: false, error: 'Họ tên khách hàng là bắt buộc và không được để trống.' };
  }
  const trimmedName = customer_name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 150) {
    return { isValid: false, error: 'Họ tên khách hàng phải từ 2 đến 150 ký tự.' };
  }

  // 2. Số điện thoại
  if (!customer_phone || typeof customer_phone !== 'string' || !customer_phone.trim()) {
    return { isValid: false, error: 'Số điện thoại khách hàng là bắt buộc.' };
  }
  const trimmedPhone = customer_phone.trim();
  if (!PHONE_REGEX.test(trimmedPhone)) {
    return { isValid: false, error: 'Số điện thoại không hợp lệ (từ 7 đến 20 ký tự số).' };
  }

  // 3. Tiền đặt cọc sơ bộ (nếu có truyền)
  let deposit =
    deposit_amount !== undefined && deposit_amount !== null && deposit_amount !== ''
      ? Number(deposit_amount)
      : null;
  if (deposit !== null && (isNaN(deposit) || deposit < 0)) {
    return { isValid: false, error: 'Tiền đặt cọc phải là số không âm.' };
  }

  // 3b. Ngày hẹn giao hàng (bắt buộc, không ở quá khứ và cách ít nhất 10 ngày)
  if (!delivery_date || typeof delivery_date !== 'string' || !delivery_date.trim()) {
    return { isValid: false, error: 'Ngày hẹn giao hàng là bắt buộc.' };
  }
  const deliveryDateObj = new Date(delivery_date.trim());
  if (isNaN(deliveryDateObj.getTime())) {
    return { isValid: false, error: 'Ngày hẹn giao hàng không đúng định dạng.' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDeliveryDate = new Date(
    deliveryDateObj.getFullYear(),
    deliveryDateObj.getMonth(),
    deliveryDateObj.getDate()
  );
  const diffDays = Math.round((targetDeliveryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { isValid: false, error: 'Ngày hẹn giao hàng không thể ở trong quá khứ.' };
  }
  if (diffDays < 10) {
    return { isValid: false, error: 'Ngày hẹn giao hàng phải cách thời điểm tạo đơn ít nhất 10 ngày.' };
  }

  // 4. Danh sách sản phẩm (items)
  if (!Array.isArray(items) || items.length === 0) {
    return { isValid: false, error: 'Hợp đồng phải có ít nhất một sản phẩm được chọn.' };
  }

  const validatedItems = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const productId = parseInt(item.product_id || item.productId, 10);
    const quantity = parseInt(item.quantity, 10);
    const unitPrice = parseInt(item.unit_price ?? item.unitPrice ?? item.price, 10);

    if (!productId || isNaN(productId) || productId <= 0) {
      return { isValid: false, error: `Sản phẩm thứ ${i + 1} có mã ID không hợp lệ.` };
    }
    if (isNaN(quantity) || quantity <= 0) {
      return { isValid: false, error: `Số lượng cho sản phẩm thứ ${i + 1} phải lớn hơn 0.` };
    }
    if (isNaN(unitPrice) || unitPrice < 0) {
      return { isValid: false, error: `Đơn giá cho sản phẩm thứ ${i + 1} phải là số không âm.` };
    }

    validatedItems.push({
      product_id: productId,
      quantity,
      unit_price: unitPrice,
      description: item.description ? String(item.description).trim().slice(0, 500) : null,
    });
  }

  // 5. Kiểm tra tổng tiền
  const totalAmount = validatedItems.reduce((acc, curr) => acc + curr.quantity * curr.unit_price, 0);
  if (totalAmount <= 0) {
    return { isValid: false, error: 'Tổng giá trị hợp đồng phải lớn hơn 0.' };
  }

  // Quy định đặt cọc: Đơn hàng > 10.000.000 VNĐ mặc định cọc 30%
  const minRequiredDeposit = totalAmount > 10000000 ? Math.round(totalAmount * 0.3) : 0;
  if (deposit === null) {
    deposit = minRequiredDeposit;
  } else if (totalAmount > 10000000 && deposit < minRequiredDeposit) {
    return {
      isValid: false,
      error: `Đơn hàng trên 10 triệu đồng yêu cầu đặt cọc tối thiểu 30% (${minRequiredDeposit.toLocaleString('vi-VN')} VND).`,
    };
  }

  if (deposit > totalAmount) {
    return { isValid: false, error: 'Số tiền đặt cọc không được vượt quá tổng giá trị hợp đồng.' };
  }

  return {
    isValid: true,
    value: {
      customer_account_id: customer_account_id || customerAccountId ? parseInt(customer_account_id || customerAccountId, 10) || null : null,
      customer_name: trimmedName,
      customer_phone: trimmedPhone,
      customer_address: customer_address ? String(customer_address).trim().slice(0, 255) : null,
      deposit_amount: deposit,
      total_amount: totalAmount,
      delivery_date: delivery_date ? String(delivery_date).trim() : null,
      signed_place: signed_place ? String(signed_place).trim().slice(0, 255) : 'Cửa hàng Góc Nhà',
      terms: terms ? String(terms).trim() : null,
      note: note ? String(note).trim().slice(0, 500) : null,
      items: validatedItems,
    },
  };
}

/**
 * Validate khi chốt và ký hợp đồng
 */
function validateSignContractInput(data = {}) {
  const { signed_place, note, contract_file_url } = data;

  if (!contract_file_url || typeof contract_file_url !== 'string' || !contract_file_url.trim()) {
    return {
      isValid: false,
      error: 'Ảnh chụp/bản scan hợp đồng đã ký là bắt buộc để làm bằng chứng xác nhận ký kết.',
    };
  }

  return {
    isValid: true,
    value: {
      signed_place: signed_place ? String(signed_place).trim().slice(0, 255) : 'Cửa hàng Góc Nhà',
      note: note ? String(note).trim().slice(0, 500) : null,
      contract_file_url: String(contract_file_url).trim().slice(0, 500),
    },
  };
}

/**
 * Validate khi tạo đơn hàng từ hợp đồng đã ký
 */
function validateCreateOrderFromContractInput(contractId) {
  const parsedId = parseInt(contractId, 10);
  if (!parsedId || isNaN(parsedId) || parsedId <= 0) {
    return { isValid: false, error: 'Mã hợp đồng (contractId) không hợp lệ.' };
  }
  return { isValid: true, value: parsedId };
}

const OWNER_CANCELLABLE_REQUEST_STATUSES = ['DESIGNING', 'PENDING', 'REQUEST_CHANGE'];

/**
 * Kiểm tra điều kiện được phép hủy yêu cầu khách hàng (chỉ cho hủy khi Sales mới gửi sang, chưa chốt giá/lập hợp đồng)
 */
function evaluateCancelRequestEligibility(request, linkedContract = null, { hasLinkedOrder = false } = {}) {
  if (!request) {
    return { canCancel: false, statusCode: 404, error: 'Không tìm thấy yêu cầu khách hàng.' };
  }
  if (request.status === 'CANCELLED') {
    return { canCancel: false, statusCode: 409, error: 'Yêu cầu này đã được hủy trước đó.' };
  }
  if (request.status === 'REJECTED') {
    return { canCancel: false, statusCode: 409, error: 'Không thể hủy yêu cầu đã bị từ chối.' };
  }
  if (request.status === 'CONVERTED') {
    return {
      canCancel: false,
      statusCode: 409,
      error: 'Không thể hủy yêu cầu đã chuyển thành hợp đồng đã ký hoặc đơn hàng.',
    };
  }
  if (linkedContract) {
    if (linkedContract.status === 'SIGNED') {
      return {
        canCancel: false,
        statusCode: 409,
        error: 'Không thể hủy yêu cầu vì hợp đồng liên kết đã được ký kết.',
      };
    }
    if (hasLinkedOrder) {
      return {
        canCancel: false,
        statusCode: 409,
        error: 'Không thể hủy yêu cầu vì đã phát sinh đơn hàng liên kết.',
      };
    }
    if (linkedContract.status && linkedContract.status !== 'CANCELLED') {
      return {
        canCancel: false,
        statusCode: 409,
        error: 'Không thể hủy yêu cầu đã được tạo hợp đồng. Chỉ được hủy khi Sales mới gửi sang.',
      };
    }
  }
  if (
    request.quoted_at ||
    request.quotedAt ||
    !OWNER_CANCELLABLE_REQUEST_STATUSES.includes(request.status)
  ) {
    return {
      canCancel: false,
      statusCode: 409,
      error: 'Chỉ có thể hủy yêu cầu khi Sales mới gửi sang (chờ thiết kế), chưa chốt giá hoặc lập hợp đồng.',
    };
  }
  return { canCancel: true, statusCode: 200, error: null };
}

/**
 * Validate dữ liệu đầu vào khi hủy yêu cầu khách hàng (Owner)
 */
function validateCancelRequestInput(requestId, data = {}) {
  const rawId = String(requestId ?? '').trim();
  const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return { isValid: false, error: 'Mã yêu cầu không hợp lệ.' };
  }

  const rawReason = data?.reason ?? data?.reject_reason ?? data?.cancel_reason;
  let reason = null;

  if (rawReason !== undefined && rawReason !== null) {
    if (typeof rawReason !== 'string') {
      return { isValid: false, error: 'Lý do hủy yêu cầu không hợp lệ.' };
    }
    const trimmed = rawReason.trim();
    if (trimmed.length > 500) {
      return { isValid: false, error: 'Lý do hủy yêu cầu không được vượt quá 500 ký tự.' };
    }
    reason = trimmed || null;
  }

  return {
    isValid: true,
    value: {
      requestId: parsedId,
      reason,
    },
  };
}

const MAX_ORDER_AMOUNT_VND = 2000000000;

/**
 * Tính tổng giá chốt cuối cùng từ danh sách sản phẩm (đơn giá * số lượng)
 */
function calculateQuotedPrice(items = []) {
  return (items || []).reduce((sum, item) => {
    const price = Math.max(0, Number(item.unitPrice ?? item.unit_price) || 0);
    const qty = Math.max(1, Number(item.quantity) || 1);
    return sum + Math.round(price) * qty;
  }, 0);
}

/**
 * Validate dữ liệu đầu vào khi Chủ xưởng chốt giá cuối cùng cho yêu cầu (CUSTOM)
 */
function validateFinalizeQuoteInput(requestId, data = {}) {
  const rawId = String(requestId ?? '').trim();
  const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return { isValid: false, error: 'Mã yêu cầu không hợp lệ.' };
  }

  const rawItems = data?.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { isValid: false, error: 'Vui lòng cung cấp danh sách đơn giá chốt cho từng sản phẩm.' };
  }

  const normalizedItems = [];
  const seenIds = new Set();

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i] || {};
    const rawItemId = it.requestItemId ?? it.request_item_id;
    const itemId = /^\d+$/.test(String(rawItemId ?? '').trim()) ? Number(rawItemId) : NaN;
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return { isValid: false, error: `Sản phẩm thứ ${i + 1} có mã không hợp lệ.` };
    }
    if (seenIds.has(itemId)) {
      return { isValid: false, error: 'Danh sách sản phẩm chốt giá bị trùng lặp.' };
    }
    seenIds.add(itemId);

    const rawPrice = it.unitPrice ?? it.unit_price;
    if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
      return { isValid: false, error: `Vui lòng nhập đơn giá chốt cho sản phẩm thứ ${i + 1}.` };
    }
    const parsedPrice = Number(rawPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return { isValid: false, error: `Đơn giá chốt cho sản phẩm thứ ${i + 1} phải lớn hơn 0.` };
    }
    const roundedPrice = Math.round(parsedPrice);
    if (roundedPrice > MAX_ORDER_AMOUNT_VND) {
      return { isValid: false, error: `Đơn giá chốt cho sản phẩm thứ ${i + 1} vượt quá giới hạn cho phép.` };
    }

    normalizedItems.push({
      requestItemId: itemId,
      unitPrice: roundedPrice,
    });
  }

  const rawNote = data?.note ?? data?.staffNote ?? data?.staff_note;
  let note;
  if (rawNote !== undefined) {
    if (rawNote !== null && typeof rawNote !== 'string') {
      return { isValid: false, error: 'Ghi chú chốt giá không hợp lệ.' };
    }
    const trimmed = rawNote ? rawNote.trim() : '';
    if (trimmed.length > 500) {
      return { isValid: false, error: 'Ghi chú chốt giá không được vượt quá 500 ký tự.' };
    }
    note = trimmed || null;
  }

  return {
    isValid: true,
    value: {
      requestId: parsedId,
      items: normalizedItems,
      note,
    },
  };
}

/**
 * Validate dữ liệu đầu vào khi Chủ xưởng điền đủ & gửi 1 lần toàn bộ bản thiết kế + quy cách + đơn giá chốt sang Sales
 */
function validateSubmitDesignAndQuoteInput(requestId, rawBody = {}, files = []) {
  const rawId = String(requestId ?? '').trim();
  const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return { isValid: false, error: 'Mã yêu cầu không hợp lệ.' };
  }

  let parsedItems = rawBody?.items;
  if (typeof parsedItems === 'string') {
    try {
      parsedItems = JSON.parse(parsedItems);
    } catch {
      return { isValid: false, error: 'Dữ liệu danh sách sản phẩm không đúng định dạng JSON.' };
    }
  }

  if (!Array.isArray(parsedItems) || parsedItems.length === 0) {
    return { isValid: false, error: 'Vui lòng cung cấp đầy đủ thông tin thiết kế và đơn giá cho từng sản phẩm.' };
  }

  const normalizedItems = [];
  const seenIds = new Set();

  for (let i = 0; i < parsedItems.length; i++) {
    const it = parsedItems[i] || {};
    const rawItemId = it.requestItemId ?? it.request_item_id;
    const itemId = /^\d+$/.test(String(rawItemId ?? '').trim()) ? Number(rawItemId) : NaN;
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return { isValid: false, error: `Sản phẩm thứ ${i + 1} có mã không hợp lệ.` };
    }
    if (seenIds.has(itemId)) {
      return { isValid: false, error: 'Danh sách sản phẩm gửi đi bị trùng lặp.' };
    }
    seenIds.add(itemId);

    const rawDesc = it.description ?? it.technicalNotes ?? it.technical_notes;
    if (typeof rawDesc !== 'string' || !rawDesc.trim()) {
      return { isValid: false, error: `Vui lòng nhập mô tả quy cách kỹ thuật cho sản phẩm thứ ${i + 1}.` };
    }
    const trimmedDesc = rawDesc.trim();
    if (trimmedDesc.length > 500) {
      return { isValid: false, error: `Mô tả quy cách kỹ thuật cho sản phẩm thứ ${i + 1} không được vượt quá 500 ký tự.` };
    }

    const rawPrice = it.unitPrice ?? it.unit_price;
    if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
      return { isValid: false, error: `Vui lòng nhập đơn giá chốt cho sản phẩm thứ ${i + 1}.` };
    }
    const parsedPrice = Number(rawPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return { isValid: false, error: `Đơn giá chốt cho sản phẩm thứ ${i + 1} phải lớn hơn 0.` };
    }
    const roundedPrice = Math.round(parsedPrice);
    if (roundedPrice > MAX_ORDER_AMOUNT_VND) {
      return { isValid: false, error: `Đơn giá chốt cho sản phẩm thứ ${i + 1} vượt quá giới hạn cho phép.` };
    }

    normalizedItems.push({
      requestItemId: itemId,
      description: trimmedDesc,
      unitPrice: roundedPrice,
    });
  }

  const fileList = Array.isArray(files) ? files : [];
  let fileItemIds = [];
  if (fileList.length > 0) {
    let rawFileItemIds = rawBody?.file_item_ids ?? rawBody?.fileItemIds;
    if (typeof rawFileItemIds === 'string') {
      const trimmedFileIds = rawFileItemIds.trim();
      if (trimmedFileIds.startsWith('[')) {
        try {
          rawFileItemIds = JSON.parse(trimmedFileIds);
        } catch {
          return { isValid: false, error: 'Danh sách ánh xạ file bản vẽ không hợp lệ.' };
        }
      } else if (trimmedFileIds) {
        rawFileItemIds = [trimmedFileIds];
      } else {
        rawFileItemIds = [];
      }
    } else if (rawFileItemIds !== undefined && !Array.isArray(rawFileItemIds)) {
      rawFileItemIds = [rawFileItemIds];
    }

    if (!Array.isArray(rawFileItemIds) || rawFileItemIds.length !== fileList.length) {
      return { isValid: false, error: 'Thông tin sản phẩm gắn với từng file bản vẽ chưa khớp.' };
    }

    for (let i = 0; i < rawFileItemIds.length; i++) {
      const fid = /^\d+$/.test(String(rawFileItemIds[i] ?? '').trim()) ? Number(rawFileItemIds[i]) : NaN;
      if (!Number.isInteger(fid) || fid <= 0 || !seenIds.has(fid)) {
        return { isValid: false, error: `File bản vẽ thứ ${i + 1} không gắn với sản phẩm hợp lệ.` };
      }
      fileItemIds.push(fid);
    }
  }

  const rawNote = rawBody?.note ?? rawBody?.staffNote ?? rawBody?.staff_note;
  let note;
  if (rawNote !== undefined) {
    if (rawNote !== null && typeof rawNote !== 'string') {
      return { isValid: false, error: 'Ghi chú chốt giá không hợp lệ.' };
    }
    const trimmed = rawNote ? rawNote.trim() : '';
    if (trimmed.length > 500) {
      return { isValid: false, error: 'Ghi chú chốt giá không được vượt quá 500 ký tự.' };
    }
    note = trimmed || null;
  }

  return {
    isValid: true,
    value: {
      requestId: parsedId,
      items: normalizedItems,
      fileItemIds,
      note,
    },
  };
}

function parseOptionalPositiveInt(rawValue, label) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { value: null };
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    return { error: `${label} phải là số nguyên dương.` };
  }
  return { value: num };
}

function parseOptionalNonNegativeInt(rawValue, label, max = MAX_ORDER_AMOUNT_VND) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { value: null };
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num) || num < 0) {
    return { error: `${label} phải là số không âm.` };
  }
  const rounded = Math.round(num);
  if (rounded > max) {
    return { error: `${label} vượt quá giới hạn cho phép.` };
  }
  return { value: rounded };
}

/**
 * Validate dữ liệu đầu vào khi Chủ xưởng (Owner) chỉnh sửa toàn bộ thông tin chi tiết yêu cầu CUSTOM trước khi gửi lại cho Sales
 */
function validateOwnerUpdateRequestInput(requestId, data = {}) {
  const rawId = String(requestId ?? '').trim();
  const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return { isValid: false, error: 'Mã yêu cầu không hợp lệ.' };
  }

  const body = data && typeof data === 'object' ? data : {};

  // Thông tin khách hàng
  const contactResult = parseContactFields(
    {
      customer_name: body.contactName ?? body.contact_name ?? body.customerName ?? body.customer_name,
      customer_phone: body.contactPhone ?? body.contact_phone ?? body.customerPhone ?? body.customer_phone,
    },
    { requireName: true, requirePhone: true }
  );
  if (contactResult.error) {
    return { isValid: false, error: contactResult.error };
  }

  const rawEmail = body.contactEmail ?? body.contact_email ?? body.customerEmail ?? body.customer_email;
  let contactEmail = null;
  if (rawEmail !== undefined && rawEmail !== null && String(rawEmail).trim() !== '') {
    if (typeof rawEmail !== 'string') {
      return { isValid: false, error: 'Địa chỉ email khách hàng không hợp lệ.' };
    }
    const trimmedEmail = rawEmail.trim();
    if (trimmedEmail.length > 255 || !EMAIL_REGEX.test(trimmedEmail)) {
      return { isValid: false, error: 'Địa chỉ email khách hàng không đúng định dạng.' };
    }
    contactEmail = trimmedEmail;
  }

  const rawAddress = body.deliveryAddress ?? body.delivery_address;
  let deliveryAddress = null;
  if (rawAddress !== undefined && rawAddress !== null && String(rawAddress).trim() !== '') {
    if (typeof rawAddress !== 'string') {
      return { isValid: false, error: 'Địa chỉ giao hàng không hợp lệ.' };
    }
    const trimmedAddress = rawAddress.trim();
    if (trimmedAddress.length > 255) {
      return { isValid: false, error: 'Địa chỉ giao hàng không được vượt quá 255 ký tự.' };
    }
    deliveryAddress = trimmedAddress;
  }

  // Thông tin yêu cầu
  const rawTitle = body.title;
  if (!rawTitle || typeof rawTitle !== 'string' || !rawTitle.trim()) {
    return { isValid: false, error: 'Tiêu đề đặt đóng là bắt buộc.' };
  }
  const title = rawTitle.trim();
  if (title.length > 200) {
    return { isValid: false, error: 'Tiêu đề đặt đóng không được vượt quá 200 ký tự.' };
  }

  const rawDescription = body.description;
  let description = null;
  if (rawDescription !== undefined && rawDescription !== null) {
    if (typeof rawDescription !== 'string') {
      return { isValid: false, error: 'Mô tả yêu cầu không hợp lệ.' };
    }
    const trimmedDesc = rawDescription.trim();
    description = trimmedDesc || null;
  }

  const rawStaffNote = body.staffNote ?? body.staff_note;
  let staffNote = undefined;
  if (rawStaffNote !== undefined) {
    if (rawStaffNote !== null && typeof rawStaffNote !== 'string') {
      return { isValid: false, error: 'Ghi chú nội bộ không hợp lệ.' };
    }
    const trimmedNote = rawStaffNote ? rawStaffNote.trim() : '';
    if (trimmedNote.length > 500) {
      return { isValid: false, error: 'Ghi chú nội bộ không được vượt quá 500 ký tự.' };
    }
    staffNote = trimmedNote || null;
  }

  const budgetMinResult = parseOptionalNonNegativeInt(
    body.budgetMin ?? body.budget_min,
    'Ngân sách tối thiểu'
  );
  if (budgetMinResult.error) return { isValid: false, error: budgetMinResult.error };

  const budgetMaxResult = parseOptionalNonNegativeInt(
    body.budgetMax ?? body.budget_max,
    'Ngân sách tối đa'
  );
  if (budgetMaxResult.error) return { isValid: false, error: budgetMaxResult.error };

  if (
    budgetMinResult.value !== null &&
    budgetMaxResult.value !== null &&
    budgetMaxResult.value < budgetMinResult.value
  ) {
    return {
      isValid: false,
      error: 'Ngân sách tối đa phải lớn hơn hoặc bằng ngân sách tối thiểu.',
    };
  }

  const rawExpectedDate = body.expectedDate ?? body.expected_date;
  let expectedDate = null;
  if (rawExpectedDate !== undefined && rawExpectedDate !== null && String(rawExpectedDate).trim() !== '') {
    const trimmedDate = String(rawExpectedDate).trim().slice(0, 10);
    const parsedDate = new Date(trimmedDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate) || isNaN(parsedDate.getTime())) {
      return { isValid: false, error: 'Ngày mong muốn hoàn thiện không đúng định dạng (YYYY-MM-DD).' };
    }
    expectedDate = trimmedDate;
  }

  // Danh sách sản phẩm
  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { isValid: false, error: 'Yêu cầu phải có ít nhất một sản phẩm.' };
  }

  const seenItemIds = new Set();
  const normalizedItems = [];

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i] || {};
    const label = `Sản phẩm thứ ${i + 1}`;

    const rawItemId = it.requestItemId ?? it.request_item_id;
    let requestItemId = null;
    if (rawItemId !== undefined && rawItemId !== null && String(rawItemId).trim() !== '') {
      const idStr = String(rawItemId).trim();
      if (!/^\d+$/.test(idStr) || Number(idStr) <= 0) {
        return { isValid: false, error: `${label} có mã sản phẩm không hợp lệ.` };
      }
      requestItemId = Number(idStr);
      if (seenItemIds.has(requestItemId)) {
        return { isValid: false, error: 'Danh sách sản phẩm bị trùng lặp mã.' };
      }
      seenItemIds.add(requestItemId);
    }

    const rawName = it.itemName ?? it.item_name;
    if (!rawName || typeof rawName !== 'string' || !rawName.trim()) {
      return { isValid: false, error: `${label} phải có tên sản phẩm.` };
    }
    const itemName = rawName.trim();
    if (itemName.length > 200) {
      return { isValid: false, error: `Tên sản phẩm "${itemName.slice(0, 40)}..." không được vượt quá 200 ký tự.` };
    }

    const categoryResult = parseOptionalPositiveInt(it.categoryId ?? it.category_id, `Danh mục của ${label}`);
    if (categoryResult.error) return { isValid: false, error: categoryResult.error };

    const roomResult = parseOptionalPositiveInt(it.roomId ?? it.room_id, `Không gian phòng của ${label}`);
    if (roomResult.error) return { isValid: false, error: roomResult.error };

    const materialResult = parseOptionalPositiveInt(it.materialId ?? it.material_id, `Chất liệu của ${label}`);
    if (materialResult.error) return { isValid: false, error: materialResult.error };

    const colorResult = parseOptionalPositiveInt(it.colorId ?? it.color_id, `Màu sắc của ${label}`);
    if (colorResult.error) return { isValid: false, error: colorResult.error };

    const lengthResult = parseOptionalPositiveInt(it.lengthCm ?? it.length_cm, `Chiều dài (cm) của ${label}`);
    if (lengthResult.error) return { isValid: false, error: lengthResult.error };

    const widthResult = parseOptionalPositiveInt(it.widthCm ?? it.width_cm, `Chiều rộng (cm) của ${label}`);
    if (widthResult.error) return { isValid: false, error: widthResult.error };

    const heightResult = parseOptionalPositiveInt(it.heightCm ?? it.height_cm, `Chiều cao (cm) của ${label}`);
    if (heightResult.error) return { isValid: false, error: heightResult.error };

    const qty = Number(it.quantity);
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) {
      return { isValid: false, error: `Số lượng của ${label} phải là số nguyên lớn hơn 0.` };
    }

    const unitPriceResult = parseOptionalNonNegativeInt(
      it.unitPrice ?? it.unit_price,
      `Đơn giá của ${label}`
    );
    if (unitPriceResult.error) return { isValid: false, error: unitPriceResult.error };

    const rawItemDesc = it.description ?? it.technicalNotes ?? it.technical_notes;
    let itemDescription = null;
    if (rawItemDesc !== undefined && rawItemDesc !== null) {
      if (typeof rawItemDesc !== 'string') {
        return { isValid: false, error: `Mô tả quy cách của ${label} không hợp lệ.` };
      }
      const trimmedItemDesc = rawItemDesc.trim();
      if (trimmedItemDesc.length > 500) {
        return { isValid: false, error: `Mô tả quy cách của ${label} không được vượt quá 500 ký tự.` };
      }
      itemDescription = trimmedItemDesc || null;
    }

    normalizedItems.push({
      requestItemId,
      itemName,
      categoryId: categoryResult.value,
      roomId: roomResult.value,
      materialId: materialResult.value,
      colorId: colorResult.value,
      lengthCm: lengthResult.value,
      widthCm: widthResult.value,
      heightCm: heightResult.value,
      quantity: qty,
      unitPrice: unitPriceResult.value,
      description: itemDescription,
    });
  }

  return {
    isValid: true,
    value: {
      requestId: parsedId,
      contactName: contactResult.customerName,
      contactPhone: contactResult.customerPhone,
      contactEmail,
      deliveryAddress,
      title,
      description,
      staffNote,
      budgetMin: budgetMinResult.value,
      budgetMax: budgetMaxResult.value,
      expectedDate,
      items: normalizedItems,
    },
  };
}

/**
 * Validate dữ liệu đầu vào khi Sales tạo đơn đặt hàng may đo/thiết kế (Order Request)
 */
function validateCreateSalesRequestInput(data = {}, { isUpdate = false } = {}) {
  const {
    customerAccountId,
    contactName,
    contactPhone,
    contactEmail,
    deliveryAddress,
    title,
    description,
    budgetMin,
    budgetMax,
    expectedDate,
    orderType = 'CUSTOM',
    items = [],
    images = [],
  } = data;

  if (!title || typeof title !== 'string' || !title.trim()) {
    return { isValid: false, error: 'Tên đơn hàng là bắt buộc.' };
  }
  if (!contactName || typeof contactName !== 'string' || !contactName.trim()) {
    return { isValid: false, error: 'Họ tên khách hàng là bắt buộc.' };
  }
  if (!contactPhone || typeof contactPhone !== 'string' || !contactPhone.trim()) {
    return { isValid: false, error: 'Số điện thoại khách hàng là bắt buộc.' };
  }
  if (!PHONE_REGEX.test(contactPhone.trim())) {
    return { isValid: false, error: 'Số điện thoại khách hàng không hợp lệ.' };
  }
  if (!contactEmail || typeof contactEmail !== 'string' || !contactEmail.trim()) {
    return { isValid: false, error: 'Địa chỉ email khách hàng là bắt buộc.' };
  }
  if (!EMAIL_REGEX.test(contactEmail.trim())) {
    return { isValid: false, error: 'Địa chỉ email khách hàng không đúng định dạng.' };
  }
  if (!deliveryAddress || typeof deliveryAddress !== 'string' || !deliveryAddress.trim()) {
    return { isValid: false, error: 'Địa chỉ giao hàng là bắt buộc.' };
  }
  if (!expectedDate || !String(expectedDate).trim()) {
    return { isValid: false, error: 'Ngày hẹn hoàn thiện là bắt buộc.' };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { isValid: false, error: 'Yêu cầu phải có ít nhất một sản phẩm.' };
  }

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const name = it.itemName || it.item_name;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return { isValid: false, error: `Sản phẩm thứ ${i + 1} phải có tên sản phẩm.` };
    }
    const categoryId = Number(it.categoryId ?? it.category_id);
    if (!categoryId || isNaN(categoryId) || categoryId <= 0) {
      return { isValid: false, error: `Sản phẩm "${name}" phải chọn danh mục.` };
    }
    const roomId = Number(it.roomId ?? it.room_id);
    if (!roomId || isNaN(roomId) || roomId <= 0) {
      return { isValid: false, error: `Sản phẩm "${name}" phải chọn không gian phòng.` };
    }
    const materialId = Number(it.materialId ?? it.material_id);
    if (!materialId || isNaN(materialId) || materialId <= 0) {
      return { isValid: false, error: `Sản phẩm "${name}" phải chọn chất liệu gỗ.` };
    }
    const colorId = Number(it.colorId ?? it.color_id);
    if (!colorId || isNaN(colorId) || colorId <= 0) {
      return { isValid: false, error: `Sản phẩm "${name}" phải chọn màu sắc.` };
    }
    const qty = Number(it.quantity);
    if (isNaN(qty) || qty <= 0) {
      return { isValid: false, error: `Số lượng của sản phẩm "${name}" phải lớn hơn 0.` };
    }
    const lengthCm = Number(it.lengthCm ?? it.length_cm);
    if (isNaN(lengthCm) || lengthCm <= 0) {
      return { isValid: false, error: `Chiều dài (cm) của sản phẩm "${name}" phải lớn hơn 0.` };
    }
    const widthCm = Number(it.widthCm ?? it.width_cm);
    if (isNaN(widthCm) || widthCm <= 0) {
      return { isValid: false, error: `Chiều rộng (cm) của sản phẩm "${name}" phải lớn hơn 0.` };
    }
    const heightCm = Number(it.heightCm ?? it.height_cm);
    if (isNaN(heightCm) || heightCm <= 0) {
      return { isValid: false, error: `Chiều cao (cm) của sản phẩm "${name}" phải lớn hơn 0.` };
    }
    const unitPrice = Number(it.unitPrice ?? it.unit_price);
    if (isNaN(unitPrice) || unitPrice <= 0) {
      return { isValid: false, error: `Đơn giá tạm tính của sản phẩm "${name}" phải lớn hơn 0.` };
    }
    const technicalNotes = it.technicalNotes ?? it.technical_notes ?? it.description;
    if (!technicalNotes || typeof technicalNotes !== 'string' || !technicalNotes.trim()) {
      return { isValid: false, error: `Mô tả chi tiết & yêu cầu kỹ thuật của sản phẩm "${name}" là bắt buộc.` };
    }
  }

  // Ngày hẹn giao / mong muốn hoàn thiện (không ở quá khứ; khi tạo mới phải cách ít nhất 10 ngày)
  const expDateObj = new Date(String(expectedDate).trim());
  if (isNaN(expDateObj.getTime())) {
    return { isValid: false, error: 'Ngày hẹn giao hàng không đúng định dạng.' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetExpDate = new Date(expDateObj.getFullYear(), expDateObj.getMonth(), expDateObj.getDate());
  const diffDays = Math.round((targetExpDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { isValid: false, error: 'Ngày hẹn giao hàng không thể ở trong quá khứ.' };
  }
  if (!isUpdate && diffDays < 10) {
    return { isValid: false, error: 'Ngày hẹn giao hàng phải cách thời điểm tạo yêu cầu ít nhất 10 ngày.' };
  }

  return {
    isValid: true,
    data: {
      customerAccountId: customerAccountId ? Number(customerAccountId) : null,
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      contactEmail: contactEmail.trim(),
      deliveryAddress: deliveryAddress.trim(),
      title: title.trim(),
      description: description ? String(description).trim() : null,
      budgetMin: budgetMin !== undefined && budgetMin !== null ? Number(budgetMin) : null,
      budgetMax: budgetMax !== undefined && budgetMax !== null ? Number(budgetMax) : null,
      expectedDate: String(expectedDate).trim(),
      orderType: orderType || 'CUSTOM',
      items,
      images,
    },
  };
}

function buildOrderSettlementUpdate(
  order,
  { settleRemaining = true, paymentNote } = {}
) {
  const totalAmount = Math.max(0, Number(order?.total_amount) || 0);
  const currentPaid = Math.max(0, Number(order?.paid_amount) || 0);
  const remainingAmount = Math.max(0, totalAmount - currentPaid);

  if (remainingAmount > 0 && settleRemaining === false) {
    return {
      isValid: false,
      error: `Đơn hàng còn thiếu ${remainingAmount.toLocaleString('vi-VN')} đ chưa tất toán. Vui lòng xác nhận thu đủ trước khi hoàn tất.`,
    };
  }

  const cleanNote = typeof paymentNote === 'string' ? paymentNote.trim() : '';

  let settlementNoteLine = null;
  if (remainingAmount > 0) {
    const dateStr = new Date().toLocaleDateString('vi-VN');
    settlementNoteLine = `[Tất toán - ${dateStr}]: Thu nốt ${remainingAmount.toLocaleString('vi-VN')}đ${cleanNote ? ` - ${cleanNote}` : ''}`;
  } else if (cleanNote) {
    settlementNoteLine = `[Hoàn tất]: ${cleanNote}`;
  }

  const nextNote = settlementNoteLine
    ? (order?.note ? `${order.note}\n${settlementNoteLine}` : settlementNoteLine).slice(-490)
    : (order?.note || null);

  return {
    isValid: true,
    value: {
      totalAmount,
      previousPaidAmount: currentPaid,
      remainingAmount,
      nextPaidAmount: remainingAmount > 0 ? totalAmount : currentPaid,
      nextNote,
    },
  };
}

/**
 * Chuyển đổi dữ liệu Contract sang DTO
 */
function toContractDTO(raw) {
  if (!raw) return null;
  const contract = raw.toJSON ? raw.toJSON() : raw;

  return {
    contractId: contract.contract_id,
    contractCode: contract.contract_code,
    contractType: contract.contract_type,
    requestId: contract.request_id,
    customerAccountId: contract.customer_account_id,
    customerName: contract.customer_name,
    customerPhone: contract.customer_phone,
    customerAddress: contract.customer_address,
    totalAmount: Number(contract.total_amount) || 0,
    depositAmount: Number(contract.deposit_amount) || 0,
    remainingAmount: Math.max(0, (Number(contract.total_amount) || 0) - (Number(contract.deposit_amount) || 0)),
    status: contract.status,
    signedDate: contract.signed_date,
    signedPlace: contract.signed_place,
    deliveryDate: contract.delivery_date,
    contractFileUrl: contract.contract_file_url,
    terms: contract.terms,
    signedBy: contract.signed_by,
    signerName: contract.signer?.full_name || null,
    note: contract.note,
    createdAt: contract.createdate,
    updatedAt: contract.modifiedate,
    items: (contract.items || []).map((it) => ({
      contractItemId: it.contract_item_id,
      productId: it.product_id,
      productCode: it.product?.product_code || null,
      productName: it.item_name || it.product?.product_name || null,
      imageUrl: it.product?.image_url || null,
      quantity: it.quantity,
      unitPrice: it.unit_price,
      totalPrice: it.quantity * it.unit_price,
      description: it.description,
    })),
  };
}

/**
 * Chuyển đổi dữ liệu CustomerOrder sang DTO
 */
function classifyRequestImage(img, fallbackItemId = null) {
  if (!img) return null;
  const url = typeof img === 'string' ? img : (img.image_url || img.imageUrl || null);
  const createdBy = typeof img === 'object' ? (img.createby || img.createBy || img.createdBy || null) : null;
  const isOwner = Boolean(
    (createdBy && String(createdBy).toUpperCase().includes('OWNER')) ||
    (typeof url === 'string' && url.includes('design_files')) ||
    (typeof img === 'object' && (
      img.imageType === 'OWNER_DESIGN' ||
      img.isOwnerDesign ||
      String(img.image_type || img.imageType || '').toUpperCase() === 'DESIGN'
    ))
  );
  const id = typeof img === 'object' ? (img.request_image_id || img.requestImageId || img.imageId || null) : null;

  return {
    imageId: id,
    requestImageId: id,
    imageUrl: url,
    requestItemId:
      typeof img === 'object'
        ? (img.request_item_id ?? img.requestItemId ?? fallbackItemId)
        : fallbackItemId,
    sortOrder: typeof img === 'object' ? (img.sort_order ?? img.sortOrder ?? 0) : 0,
    createdBy,
    imageType: isOwner ? 'OWNER_DESIGN' : 'CUSTOMER_REF',
    isOwnerDesign: isOwner,
  };
}

function findMatchingRequestItem(orderItem, requestItems = [], totalOrderItems = 0) {
  if (!Array.isArray(requestItems) || requestItems.length === 0) return null;
  const linkedRequestItemId =
    orderItem.contractItem?.request_item_id ?? orderItem.contractItem?.requestItemId ?? null;
  if (linkedRequestItemId) {
    const byId = requestItems.find(
      (ri) => Number(ri.request_item_id ?? ri.requestItemId) === Number(linkedRequestItemId)
    );
    if (byId) return byId;
  }
  if (orderItem.product_id) {
    const byProd = requestItems.find(
      (ri) => ri.product_id && Number(ri.product_id) === Number(orderItem.product_id)
    );
    if (byProd) return byProd;
  }
  const orderName = String(orderItem.item_name || orderItem.product?.product_name || '')
    .trim()
    .toLowerCase();
  if (orderName) {
    const byName = requestItems.find(
      (ri) => String(ri.item_name || ri.itemName || '').trim().toLowerCase() === orderName
    );
    if (byName) return byName;
  }
  if (totalOrderItems === 1 && requestItems.length === 1) {
    return requestItems[0];
  }
  return null;
}

function extractOrderDesignContext(order) {
  const rawReqDetail = order.requestDetail || order.contract?.request || null;
  const requestDetail = rawReqDetail
    ? (typeof rawReqDetail.toJSON === 'function' ? rawReqDetail.toJSON() : rawReqDetail)
    : null;
  const requestItems = requestDetail?.items || [];
  const images = (requestDetail?.images || order.images || [])
    .map((img) => classifyRequestImage(img, null))
    .filter((img) => img && img.imageUrl);

  return {
    requestDetail,
    requestItems,
    requestId: order.contract?.request_id || requestDetail?.request_id || null,
    requestCode: requestDetail?.request_code || null,
    requestTitle: requestDetail?.title || null,
    requestDescription: requestDetail?.description || null,
    images,
  };
}

function mapOrderItemDesignFields(it, requestItems = [], totalOrderItems = 0) {
  const matchedReqItem = findMatchingRequestItem(it, requestItems, totalOrderItems);
  const reqItemId = matchedReqItem?.request_item_id || matchedReqItem?.requestItemId || null;
  const mappedImages = (matchedReqItem?.images || it.images || [])
    .map((img) => classifyRequestImage(img, reqItemId))
    .filter((img) => img && img.imageUrl);

  return {
    imageUrl: it.product?.image_url || mappedImages[0]?.imageUrl || null,
    categoryName: it.category?.category_name || null,
    roomName: it.room?.room_name || null,
    materialName: it.material?.material_name || null,
    colorName: it.color?.color_name || null,
    colorHex: it.color?.hex_value || null,
    description: it.description || matchedReqItem?.description || null,
    lengthCm: it.length_cm ?? matchedReqItem?.length_cm ?? null,
    widthCm: it.width_cm ?? matchedReqItem?.width_cm ?? null,
    heightCm: it.height_cm ?? matchedReqItem?.height_cm ?? null,
    images: mappedImages,
  };
}

/**
 * Loại bỏ các tag/URL ảnh nghiệm thu ([Ảnh nghiệm thu]: ..., [INSPECTION_IMAGES]: ...)
 * và URL Cloudinary còn sót khỏi chuỗi note hiển thị.
 */
function stripInspectionImageTagsFromNote(rawNote) {
  if (!rawNote || typeof rawNote !== 'string') return null;

  const cleaned = rawNote
    .replace(/\[(?:Ảnh nghiệm thu|INSPECTION_IMAGES)\]:[^\n\r[]*/gi, '')
    .replace(/https?:\/\/res\.cloudinary\.com\/[^\s,\]]+(?:,\s*https?:\/\/res\.cloudinary\.com\/[^\s,\]]+)*/gi, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^[,;\s]+|[,;\s]+$/g, '').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();

  return cleaned || null;
}

/**
 * Lấy danh sách URL ảnh nghiệm thu của đơn hàng:
 * - Ưu tiên bản ghi trong bảng customer_order_image (image_type = INSPECTION)
 * - Fallback đọc từ note cũ nếu bảng chưa có ảnh
 */
function extractInspectionImagesFromOrder(order = {}) {
  const seen = new Set();
  const urls = [];
  const addUrl = (rawUrl) => {
    const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      urls.push(trimmed);
    }
  };

  const tableImages =
    order.inspectionImages ||
    order.customerOrderImages ||
    order.customerOrderImageOrderIdRecords;

  if (Array.isArray(tableImages) && tableImages.length > 0) {
    tableImages
      .filter((img) => !img?.image_type || img.image_type === 'INSPECTION')
      .forEach((img) => addUrl(typeof img === 'string' ? img : (img?.image_url || img?.imageUrl)));
  }

  if (urls.length === 0 && typeof order.note === 'string' && order.note) {
    const imgMatches = Array.from(
      order.note.matchAll(/\[(?:Ảnh nghiệm thu|INSPECTION_IMAGES)\]:\s*([^\n\r[]+)/gi)
    );
    const lastImgMatch = imgMatches[imgMatches.length - 1];
    if (lastImgMatch && lastImgMatch[1]) {
      lastImgMatch[1]
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s))
        .forEach(addUrl);
    }
  }

  return urls;
}

function toOrderDTO(raw) {
  if (!raw) return null;
  const order = raw.toJSON ? raw.toJSON() : raw;
  const designContext = extractOrderDesignContext(order);
  const rawOrderItems = order.items || [];
  const inspectionImages = extractInspectionImagesFromOrder(order);

  return {
    orderId: order.order_id,
    orderCode: order.order_code,
    orderType: order.order_type,
    contractId: order.contract_id,
    contractCode: order.contract?.contract_code || null,
    contractSignedDate: order.contract?.signed_date || null,
    contractDeliveryDate: order.contract?.delivery_date || null,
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
    remainingAmount: Math.max(0, (Number(order.total_amount) || 0) - (Number(order.paid_amount) || 0)),
    status: order.status,
    expectedDate: order.expected_date,
    deliveredDate: order.delivered_date,
    assignedTo: order.assigned_to,
    staffName: order.staff?.full_name || null,
    leaderId: order.assigned_to,
    leaderName: order.leader?.full_name || order.staff?.full_name || null,
    inspectionImages,
    note: stripInspectionImageTagsFromNote(order.note),
    createdAt: order.createdate,
    updatedAt: order.modifiedate,
    images: designContext.images,
    items: rawOrderItems.map((it) => ({
      orderItemId: it.order_item_id,
      contractItemId: it.contract_item_id,
      productId: it.product_id,
      productCode: it.product?.product_code || null,
      productName: it.item_name || it.product?.product_name || null,
      quantity: it.quantity,
      unitPrice: it.unit_price,
      totalPrice: it.quantity * it.unit_price,
      ...mapOrderItemDesignFields(it, designContext.requestItems, rawOrderItems.length),
    })),
  };
}

/**
 * Chuyển đổi dữ liệu OrderRequest sang DTO
 */
function toRequestDTO(raw) {
  if (!raw) return null;
  const req = raw.toJSON ? raw.toJSON() : raw;

  return {
    requestId: req.request_id || req.requestId,
    requestCode: req.request_code || req.requestCode,
    orderType: req.order_type || req.orderType || 'CUSTOM',
    customerAccountId: req.customer_account_id || req.customerAccountId || null,
    customerName: req.customer?.full_name || req.customerName || req.contact_name || req.contactName || null,
    contactName: req.contact_name || req.contactName || null,
    contactPhone: req.contact_phone || req.contactPhone || null,
    contactEmail: req.contact_email || req.contactEmail || null,
    deliveryAddress: req.delivery_address || req.deliveryAddress || null,
    title: req.title || null,
    description: req.description || null,
    budgetMin: Number(req.budget_min ?? req.budgetMin) || 0,
    budgetMax: Number(req.budget_max ?? req.budgetMax) || 0,
    expectedDate: req.expected_date || req.expectedDate || null,
    status: req.status || 'PENDING',
    quotedPrice: req.quoted_price != null ? Number(req.quoted_price) : (req.quotedPrice != null ? Number(req.quotedPrice) : null),
    quotedAt: req.quoted_at || req.quotedAt || null,
    designedAt: req.designed_at || req.designedAt || null,
    rejectReason: req.reject_reason || req.rejectReason || null,
    staffNote: req.staff_note || req.staffNote || null,
    assignedTo: req.assigned_to || req.assignedTo || null,
    assigneeName: req.assignee?.full_name || req.assigneeName || null,
    approvedAt: req.approved_at || req.approvedAt || null,
    contractId: req.contract?.contract_id || req.contractId || null,
    contractCode: req.contract?.contract_code || req.contractCode || null,
    contractStatus: req.contract?.status || req.contractStatus || null,
    createdAt: req.createdate || req.createdAt || null,
    updatedAt: req.modifiedate || req.updatedAt || null,
    items: (req.items || []).map((it) => {
      const itRawImages = (it.images && Array.isArray(it.images) && it.images.length > 0)
        ? it.images
        : (req.images || []).filter((img) => {
          const rId = img.request_item_id || img.requestItemId;
          const itId = it.request_item_id || it.requestItemId;
          return rId && itId && Number(rId) === Number(itId);
        });

      return {
        requestItemId: it.request_item_id || it.requestItemId,
        productId: it.product_id || it.productId || null,
        itemName: it.item_name || it.itemName || null,
        categoryId: it.category_id || it.categoryId || null,
        roomId: it.room_id || it.roomId || null,
        materialId: it.material_id || it.materialId || null,
        colorId: it.color_id || it.colorId || null,
        lengthCm: it.length_cm ?? it.lengthCm ?? null,
        widthCm: it.width_cm ?? it.widthCm ?? null,
        heightCm: it.height_cm ?? it.heightCm ?? null,
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unit_price ?? it.unitPrice) || 0,
        totalPrice: (Number(it.quantity) || 1) * (Number(it.unit_price ?? it.unitPrice) || 0),
        description: it.description || null,
        technicalNotes: it.description || it.technicalNotes || it.technical_notes || null,
        images: (itRawImages || []).map((img) => {
          const url = typeof img === 'string' ? img : (img.image_url || img.imageUrl);
          const createdBy = typeof img === 'object' ? (img.createby || img.createBy || img.createdBy || null) : null;
          const isOwner = Boolean(
            (createdBy && String(createdBy).toUpperCase().includes('OWNER')) ||
            (typeof url === 'string' && url.includes('design_files')) ||
            (typeof img === 'object' && (
              img.imageType === 'OWNER_DESIGN' ||
              img.isOwnerDesign ||
              String(img.image_type || img.imageType || '').toUpperCase() === 'DESIGN'
            ))
          );

          return {
            imageId: img.request_image_id || img.requestImageId || img.imageId,
            requestImageId: img.request_image_id || img.requestImageId || img.imageId,
            imageUrl: url,
            requestItemId: img.request_item_id || img.requestItemId || it.request_item_id || it.requestItemId,
            sortOrder: img.sort_order ?? img.sortOrder ?? 0,
            createdBy,
            imageType: isOwner ? 'OWNER_DESIGN' : 'CUSTOMER_REF',
            isOwnerDesign: isOwner,
          };
        }),
      };
    }),
    images: (req.images || []).map((img) => {
      const url = typeof img === 'string' ? img : (img.image_url || img.imageUrl);
      const createdBy = typeof img === 'object' ? (img.createby || img.createBy || img.createdBy || null) : null;
      const isOwner = Boolean(
        (createdBy && String(createdBy).toUpperCase().includes('OWNER')) ||
        (typeof url === 'string' && url.includes('design_files')) ||
        (typeof img === 'object' && (img.imageType === 'OWNER_DESIGN' || img.isOwnerDesign))
      );

      return {
        imageId: img.request_image_id || img.requestImageId || img.imageId,
        requestImageId: img.request_image_id || img.requestImageId || img.imageId,
        requestItemId: img.request_item_id || img.requestItemId || null,
        imageUrl: url,
        sortOrder: img.sort_order ?? img.sortOrder ?? 0,
        createdBy,
        imageType: isOwner ? 'OWNER_DESIGN' : 'CUSTOMER_REF',
        isOwnerDesign: isOwner,
      };
    }),
  };
}

module.exports = {
  DIRECT_ORDER_MAX_AMOUNT,
  OWNER_CANCELLABLE_REQUEST_STATUSES,
  evaluateCancelRequestEligibility,
  validateCreateOfflineContractInput,
  validateCreateDirectOrderInput,
  validateConvertRequestToOrderInput,
  validateSignContractInput,
  validateCreateOrderFromContractInput,
  validateCancelRequestInput,
  validateFinalizeQuoteInput,
  validateSubmitDesignAndQuoteInput,
  validateOwnerUpdateRequestInput,
  calculateQuotedPrice,
  validateCreateSalesRequestInput,
  buildOrderSettlementUpdate,
  classifyRequestImage,
  findMatchingRequestItem,
  extractOrderDesignContext,
  mapOrderItemDesignFields,
  stripInspectionImageTagsFromNote,
  extractInspectionImagesFromOrder,
  toContractDTO,
  toOrderDTO,
  toRequestDTO,
};
