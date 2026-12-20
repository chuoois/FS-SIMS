// =========================================================
// SaleRequestModel.js
// Model / Repository dành cho Sale quản lý Order Requests từ khách hàng
// MVC: Logic truy vấn DB nằm ở Model, không đưa vào Controller
// =========================================================

const { Op } = require('sequelize');
const { sequelize } = require('../config/sequelize');
const { OrderRequest } = require('./OrderRequestModel');
const { OrderRequestItem } = require('./OrderRequestItemModel');
const { OrderRequestImage } = require('./OrderRequestImageModel');
const { UserAccount } = require('./userAccount.model');
const { Contract } = require('./ContractModel');
const { ContractItem } = require('./ContractItemModel');
const { Product } = require('./ProductModel');

// Setup associations (guard to avoid re-define)
if (!OrderRequest.associations || !OrderRequest.associations.items) {
  if (typeof OrderRequest === 'function' && typeof OrderRequest.hasMany === 'function') {
    OrderRequest.hasMany(OrderRequestItem, { foreignKey: 'request_id', as: 'items' });
    OrderRequestItem.belongsTo(OrderRequest, { foreignKey: 'request_id', as: 'request' });
  }
}
if (!OrderRequestItem.associations || !OrderRequestItem.associations.images) {
  if (typeof OrderRequestItem === 'function' && typeof OrderRequestItem.hasMany === 'function') {
    OrderRequestItem.hasMany(OrderRequestImage, { foreignKey: 'request_item_id', as: 'images' });
  }
  if (typeof OrderRequestImage === 'function' && typeof OrderRequestImage.belongsTo === 'function') {
    OrderRequestImage.belongsTo(OrderRequestItem, { foreignKey: 'request_item_id', as: 'item' });
  }
}
if (!OrderRequest.associations || !OrderRequest.associations.images) {
  if (typeof OrderRequest === 'function' && typeof OrderRequest.hasMany === 'function') {
    OrderRequest.hasMany(OrderRequestImage, { foreignKey: 'request_id', as: 'images' });
  }
}
if (!OrderRequest.associations || !OrderRequest.associations.customer) {
  if (typeof UserAccount === 'function' && typeof UserAccount.belongsTo === 'function') OrderRequest.belongsTo(UserAccount, { foreignKey: 'customer_account_id', as: 'customer' });
}
if (!OrderRequest.associations || !OrderRequest.associations.assignee) {
  if (typeof UserAccount === 'function' && typeof UserAccount.belongsTo === 'function') OrderRequest.belongsTo(UserAccount, { foreignKey: 'assigned_to', as: 'assignee' });
}
if (!OrderRequest.associations || !OrderRequest.associations.contract) {
  if (typeof Contract === 'function' && typeof Contract.belongsTo === 'function') OrderRequest.hasOne(Contract, { foreignKey: 'request_id', as: 'contract' });
}

/**
 * Lấy danh sách request của khách hàng có tìm kiếm, lọc và phân trang
 */
async function getRequestsWithPagination({
  page = 1,
  limit = 10,
  status,
  search,
  search_by,
  order_type,
} = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;

  const whereClause = {};

  if (status && status !== 'ALL') {
    whereClause.status = status;
  }
  if (order_type && order_type !== 'ALL') {
    whereClause.order_type = order_type;
  }
  if (search && search.trim()) {
    const trimmed = search.trim();
    const by = (search_by || 'ALL').toUpperCase();
    if (by === 'CUSTOMER_NAME') {
      whereClause.contact_name = { [Op.like]: `%${trimmed}%` };
    } else if (by === 'REQUEST_CODE') {
      whereClause.request_code = { [Op.like]: `%${trimmed}%` };
    } else if (by === 'PHONE') {
      whereClause.contact_phone = { [Op.like]: `%${trimmed}%` };
    } else {
      whereClause[Op.or] = [
        { request_code: { [Op.like]: `%${trimmed}%` } },
        { contact_name: { [Op.like]: `%${trimmed}%` } },
        { contact_phone: { [Op.like]: `%${trimmed}%` } },
      ];
    }
  }

  const { rows, count } = await OrderRequest.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: UserAccount,
        as: 'customer',
        attributes: ['user_account_id', 'full_name', 'email', 'phone_number'],
      },
      {
        model: UserAccount,
        as: 'assignee',
        attributes: ['user_account_id', 'full_name'],
      },
      {
        model: OrderRequestItem,
        as: 'items',
        required: false,
        include: [
          {
            model: OrderRequestImage,
            as: 'images',
            required: false,
          },
        ],
      },
      {
        model: OrderRequestImage,
        as: 'images',
        where: { request_item_id: null },
        required: false,
      },
      {
        model: Contract,
        as: 'contract',
        attributes: ['contract_id', 'contract_code', 'status'],
        required: false,
      },
    ],
    order: [['request_id', 'DESC']],
    limit: limitNum,
    offset,
    distinct: true,
  });

  return {
    requests: rows,
    totalItems: count,
    totalPages: Math.ceil(count / limitNum) || 1,
    currentPage: pageNum,
    itemsPerPage: limitNum,
  };
}

/**
 * Tìm request theo ID (đầy đủ thông tin cho Detail Modal)
 */
async function findRequestById(requestId) {
  return OrderRequest.findByPk(requestId, {
    include: [
      {
        model: UserAccount,
        as: 'customer',
        attributes: ['user_account_id', 'full_name', 'email', 'phone_number'],
      },
      {
        model: UserAccount,
        as: 'assignee',
        attributes: ['user_account_id', 'full_name'],
      },
      {
        model: OrderRequestItem,
        as: 'items',
        required: false,
        include: [
          {
            model: OrderRequestImage,
            as: 'images',
            required: false,
          },
        ],
      },
      {
        model: OrderRequestImage,
        as: 'images',
        where: { request_item_id: null },
        required: false,
      },
      {
        model: Contract,
        as: 'contract',
        attributes: ['contract_id', 'contract_code', 'status'],
        required: false,
      },
    ],
  });
}

/**
 * Chuyển đổi request thành hợp đồng (DRAFT).
 * - Cho phép sale điền/sửa thông tin khách hàng (tên, SĐT, địa chỉ giao hàng)
 * - Cho phép sale chỉnh sửa giỏ hàng (số lượng, đơn giá)
 * - Tạo contract mới với contract_type = order_type của request
 * - Tạo ContractItem từ các OrderRequestItem / items cập nhật
 * - Cập nhật request: bổ sung địa chỉ, tên, SĐT và status → 'CONVERTED'
 * - Gắn request_id vào contract
 */
async function convertRequestToContract({
  requestId,
  customerName,
  customerPhone,
  customerAddress,
  items,
  depositAmount,
  deliveryDate,
  signedPlace,
  terms,
  note,
  signedBy,
  createBy,
}) {
  const transaction = await sequelize.transaction();
  try {
    const request = await OrderRequest.findByPk(requestId, {
      include: [{ model: OrderRequestItem, as: 'items' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!request) {
      const err = new Error('Không tìm thấy yêu cầu.');
      err.statusCode = 404;
      throw err;
    }
    if (request.status === 'CONVERTED') {
      const err = new Error('Yêu cầu này đã được chuyển thành hợp đồng trước đó.');
      err.statusCode = 409;
      throw err;
    }
    if (request.status === 'REJECTED') {
      const err = new Error('Yêu cầu đã bị từ chối, không thể chuyển thành hợp đồng.');
      err.statusCode = 409;
      throw err;
    }
    if (request.status === 'CANCELLED') {
      const err = new Error('Yêu cầu đã bị hủy, không thể chuyển thành hợp đồng.');
      err.statusCode = 409;
      throw err;
    }
    if (request.order_type === 'CUSTOM' && request.status !== 'CONFIRMED') {
      const err = new Error('Yêu cầu thiết kế riêng cần được Chủ xưởng chốt giá cuối cùng trước khi lập hợp đồng.');
      err.statusCode = 409;
      throw err;
    }

    const itemsToProcess = (Array.isArray(items) && items.length > 0)
      ? items
      : (request.items || []);

    if (itemsToProcess.length === 0) {
      const err = new Error('Yêu cầu không có sản phẩm nào, không thể tạo hợp đồng.');
      err.statusCode = 400;
      throw err;
    }

    // Kiểm tra contract đã tồn tại chưa (unique constraint request_id)
    const existingContract = await Contract.findOne({
      where: { request_id: requestId },
      transaction,
    });
    if (existingContract) {
      const err = new Error('Yêu cầu này đã được chuyển thành hợp đồng trước đó.');
      err.statusCode = 409;
      throw err;
    }

    // Chuẩn hóa danh sách items & đơn giá (với CUSTOM: ưu tiên đơn giá đã được Chủ xưởng chốt cuối)
    const normalizedContractItems = itemsToProcess.map((item) => {
      const productId = item.product_id || item.productId || null;
      const hasProductId = Boolean(productId);
      const reqItemId = item.request_item_id || item.requestItemId || null;

      const orig = (request.items || []).find((ri) => {
        const riId = ri.request_item_id || ri.requestItemId;
        const riPid = ri.product_id || ri.productId;
        return (reqItemId && String(riId) === String(reqItemId)) ||
          (productId && String(riPid) === String(productId));
      });

      const resolvedUnitPrice =
        request.order_type === 'CUSTOM' && orig && Number(orig.unit_price) > 0
          ? Number(orig.unit_price)
          : (Number(item.unit_price ?? item.unitPrice) || 0);

      if (request.order_type === 'CUSTOM' && resolvedUnitPrice <= 0) {
        const err = new Error('Mọi sản phẩm trong yêu cầu thiết kế riêng phải có đơn giá chốt (> 0) trước khi lập hợp đồng.');
        err.statusCode = 400;
        throw err;
      }

      return { item, orig, productId, hasProductId, reqItemId, resolvedUnitPrice };
    });

    // Tính tổng tiền từ các item đã chuẩn hóa
    const totalAmount = normalizedContractItems.reduce((sum, entry) => {
      const qty = Number(entry.item.quantity) || 1;
      return sum + entry.resolvedUnitPrice * qty;
    }, 0);

    // Quy tắc đặt cọc
    const minDeposit = totalAmount > 10000000 ? Math.round(totalAmount * 0.3) : 0;
    const finalDeposit = depositAmount !== null && depositAmount !== undefined
      ? Number(depositAmount)
      : minDeposit;

    // Thông tin khách hàng (ưu tiên thông tin sale vừa điền/sửa)
    const finalCustomerName = (customerName && String(customerName).trim()) || request.contact_name;
    const finalCustomerPhone = (customerPhone && String(customerPhone).trim()) || request.contact_phone;
    const finalCustomerAddress = (customerAddress && String(customerAddress).trim()) || request.delivery_address || null;

    // Sinh mã hợp đồng
    const { generateNextContractCode } = require('./ContractModel');
    const contractCode = await generateNextContractCode();

    // Tạo contract
    const contract = await Contract.create({
      contract_code: contractCode,
      contract_type: request.order_type || 'READY',
      request_id: requestId,
      customer_account_id: request.customer_account_id || null,
      customer_name: finalCustomerName,
      customer_phone: finalCustomerPhone,
      customer_address: finalCustomerAddress,
      total_amount: totalAmount,
      deposit_amount: finalDeposit,
      status: 'DRAFT',
      signed_place: signedPlace || 'Cửa hàng Góc Nhà',
      delivery_date: deliveryDate || request.expected_date || null,
      terms: terms || null,
      signed_by: signedBy || null,
      note: note || null,
      createby: createBy,
    }, { transaction });

    // Tạo contract items
    const contractItemsData = normalizedContractItems.map(({ item, orig, productId, hasProductId, reqItemId, resolvedUnitPrice }) => {
      const len = item.length_cm ?? item.lengthCm ?? orig?.length_cm ?? orig?.lengthCm ?? null;
      const wid = item.width_cm ?? item.widthCm ?? orig?.width_cm ?? orig?.widthCm ?? null;
      const hei = item.height_cm ?? item.heightCm ?? orig?.height_cm ?? orig?.heightCm ?? null;

      return {
        contract_id: contract.contract_id,
        product_id: hasProductId ? productId : null,
        request_item_id: hasProductId ? null : reqItemId,
        item_name: item.item_name || item.itemName || orig?.item_name || orig?.itemName || 'Sản phẩm',
        category_id: item.category_id || item.categoryId || orig?.category_id || orig?.categoryId || null,
        room_id: item.room_id || item.roomId || orig?.room_id || orig?.roomId || null,
        material_id: item.material_id || item.materialId || orig?.material_id || orig?.materialId || null,
        color_id: item.color_id || item.colorId || orig?.color_id || orig?.colorId || null,
        length_cm: len != null ? Number(len) : null,
        width_cm: wid != null ? Number(wid) : null,
        height_cm: hei != null ? Number(hei) : null,
        quantity: Number(item.quantity) || 1,
        unit_price: resolvedUnitPrice,
        description: item.description || orig?.description || null,
        createby: createBy,
      };
    });

    await ContractItem.bulkCreate(contractItemsData, { transaction });

    // Điều chỉnh hold_quantity nếu danh sách sản phẩm hoặc số lượng thay đổi so với yêu cầu ban đầu
    const origQtyMap = new Map();
    for (const ri of (request.items || [])) {
      if (ri.product_id) {
        origQtyMap.set(Number(ri.product_id), (origQtyMap.get(Number(ri.product_id)) || 0) + Number(ri.quantity || 0));
      }
    }

    const newQtyMap = new Map();
    for (const ci of itemsToProcess) {
      const pid = ci.product_id || ci.productId;
      if (pid) {
        newQtyMap.set(Number(pid), (newQtyMap.get(Number(pid)) || 0) + Number(ci.quantity || 0));
      }
    }

    const allPids = new Set([...origQtyMap.keys(), ...newQtyMap.keys()]);
    for (const pid of allPids) {
      const oldQty = origQtyMap.get(pid) || 0;
      const newQty = newQtyMap.get(pid) || 0;
      const diff = newQty - oldQty;

      if (diff > 0) {
        const prod = await Product.findByPk(pid, { transaction, lock: transaction.LOCK.UPDATE });
        if (prod) {
          const avail = Math.max(0, Number(prod.stock_quantity) - Number(prod.hold_quantity || 0));
          if (avail < diff) {
            throw new Error(`Sản phẩm "${prod.product_name}" không đủ tồn kho khả dụng để tăng thêm ${diff} (khả dụng còn ${avail}).`);
          }
          await prod.increment('hold_quantity', { by: diff, transaction });
        }
      } else if (diff < 0) {
        const prod = await Product.findByPk(pid, { transaction, lock: transaction.LOCK.UPDATE });
        if (prod && prod.hold_quantity > 0) {
          const releaseQty = Math.min(Number(prod.hold_quantity), Math.abs(diff));
          await prod.decrement('hold_quantity', { by: releaseQty, transaction });
        }
      }
    }

    // Cập nhật trạng thái và thông tin bổ sung cho request
    request.status = 'DRAFT';
    request.approved_at = new Date();
    request.modifieby = createBy;
    if (finalCustomerAddress) request.delivery_address = finalCustomerAddress;
    if (finalCustomerName) request.contact_name = finalCustomerName;
    if (finalCustomerPhone) request.contact_phone = finalCustomerPhone;
    await request.save({ transaction });

    await transaction.commit();

    // Trả về contract đã tạo (không eager load ở đây, sẽ load lại ở controller)
    return {
      contractId: contract.contract_id,
      contractCode: contract.contract_code,
      requestCode: request.request_code,
      totalAmount,
      depositAmount: finalDeposit,
    };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

/**
 * Chuyển trực tiếp yêu cầu hàng có sẵn (READY) có tổng giá trị <= 10.000.000 VNĐ
 * thành Đơn hàng (CustomerOrder) KHÔNG qua bước lập/ký hợp đồng.
 */
async function convertRequestToOrder({
  requestId,
  customerName,
  customerPhone,
  customerAddress,
  items,
  depositAmount = 0,
  deliveryDate = null,
  note = null,
  assignedTo = null,
  createBy = 'STAFF',
} = {}) {
  const transaction = await sequelize.transaction();
  try {
    const request = await OrderRequest.findByPk(requestId, {
      include: [{ model: OrderRequestItem, as: 'items' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!request) {
      const err = new Error('Không tìm thấy yêu cầu.');
      err.statusCode = 404;
      throw err;
    }

    if (request.order_type !== 'READY') {
      const err = new Error(
        'Chỉ áp dụng tạo đơn không hợp đồng cho yêu cầu hàng có sẵn (READY). Yêu cầu thiết kế riêng (CUSTOM) bắt buộc phải lập hợp đồng.'
      );
      err.statusCode = 409;
      throw err;
    }

    if (request.status === 'CONVERTED' || request.status === 'DRAFT' || request.status === 'CONTRACT_CREATED') {
      const err = new Error('Yêu cầu này đã được chuyển thành đơn hàng hoặc hợp đồng trước đó.');
      err.statusCode = 409;
      throw err;
    }
    if (request.status === 'REJECTED') {
      const err = new Error('Yêu cầu đã bị từ chối, không thể tạo đơn hàng.');
      err.statusCode = 409;
      throw err;
    }
    if (request.status === 'CANCELLED') {
      const err = new Error('Yêu cầu đã bị hủy, không thể tạo đơn hàng.');
      err.statusCode = 409;
      throw err;
    }

    const existingContract = await Contract.findOne({
      where: { request_id: requestId },
      transaction,
    });
    if (existingContract) {
      const err = new Error('Yêu cầu này đã được lập hợp đồng trước đó.');
      err.statusCode = 409;
      throw err;
    }

    const itemsToProcess = (Array.isArray(items) && items.length > 0)
      ? items
      : (request.items || []);

    if (itemsToProcess.length === 0) {
      const err = new Error('Yêu cầu không có sản phẩm nào, không thể tạo đơn hàng.');
      err.statusCode = 400;
      throw err;
    }

    const { DIRECT_ORDER_MAX_AMOUNT } = require('../utils/saleOrderValidator');
    const { CustomerOrderItem } = require('./CustomerOrderItemModel');
    const {
      CustomerOrder,
      generateNextOrderCode,
      findOrderById,
    } = require('./CustomerOrderModel');

    const origQtyMap = new Map();
    for (const ri of (request.items || [])) {
      if (ri.product_id) {
        const pid = Number(ri.product_id);
        origQtyMap.set(pid, (origQtyMap.get(pid) || 0) + (Number(ri.quantity) || 0));
      }
    }

    const newQtyMap = new Map();
    for (const item of itemsToProcess) {
      const pid = item.product_id || item.productId || null;
      if (pid) {
        const numPid = Number(pid);
        newQtyMap.set(numPid, (newQtyMap.get(numPid) || 0) + (Number(item.quantity) || 1));
      }
    }

    const sortedPids = Array.from(new Set([...origQtyMap.keys(), ...newQtyMap.keys()])).sort((a, b) => a - b);
    const productMap = new Map();
    for (const pid of sortedPids) {
      const prod = await Product.findByPk(pid, { transaction, lock: transaction.LOCK.UPDATE });
      if (prod) {
        productMap.set(pid, prod);
      }
    }

    let totalAmount = 0;
    const orderItemsDraft = itemsToProcess.map((item) => {
      const productId = item.product_id || item.productId || null;
      const reqItemId = item.request_item_id || item.requestItemId || null;
      const orig = (request.items || []).find((ri) => {
        const riId = ri.request_item_id || ri.requestItemId;
        const riPid = ri.product_id || ri.productId;
        return (reqItemId && String(riId) === String(reqItemId)) ||
          (productId && String(riPid) === String(productId));
      });
      const prod = productId ? productMap.get(Number(productId)) : null;

      if (productId && !prod) {
        const err = new Error(`Sản phẩm ID ${productId} không tồn tại trong cơ sở dữ liệu.`);
        err.statusCode = 404;
        throw err;
      }

      const rawPrice =
        item.unit_price ??
        item.unitPrice ??
        orig?.unit_price ??
        orig?.unitPrice ??
        prod?.price ??
        0;
      const resolvedUnitPrice = Math.round(Number(rawPrice) || 0);
      const qty = Number(item.quantity) || 1;

      if (resolvedUnitPrice <= 0) {
        const err = new Error('Mọi sản phẩm trong đơn hàng phải có đơn giá hợp lệ (> 0).');
        err.statusCode = 400;
        throw err;
      }

      totalAmount += resolvedUnitPrice * qty;

      const len = item.length_cm ?? item.lengthCm ?? orig?.length_cm ?? prod?.length_cm ?? null;
      const wid = item.width_cm ?? item.widthCm ?? orig?.width_cm ?? prod?.width_cm ?? null;
      const hei = item.height_cm ?? item.heightCm ?? orig?.height_cm ?? prod?.height_cm ?? null;

      return {
        contract_item_id: null,
        product_id: productId || null,
        item_name: item.item_name || item.itemName || orig?.item_name || prod?.product_name || 'Sản phẩm',
        description: item.description || orig?.description || prod?.description || null,
        category_id: item.category_id || item.categoryId || orig?.category_id || prod?.category_id || null,
        room_id: item.room_id || item.roomId || orig?.room_id || prod?.room_id || null,
        material_id: item.material_id || item.materialId || orig?.material_id || prod?.material_id || null,
        color_id: item.color_id || item.colorId || orig?.color_id || prod?.color_id || null,
        length_cm: len != null ? Number(len) : null,
        width_cm: wid != null ? Number(wid) : null,
        height_cm: hei != null ? Number(hei) : null,
        quantity: qty,
        unit_price: resolvedUnitPrice,
        createby: createBy,
      };
    });

    if (totalAmount <= 0) {
      const err = new Error('Tổng giá trị đơn hàng phải lớn hơn 0.');
      err.statusCode = 400;
      throw err;
    }

    if (totalAmount > DIRECT_ORDER_MAX_AMOUNT) {
      const err = new Error(
        `Đơn hàng trên ${DIRECT_ORDER_MAX_AMOUNT.toLocaleString('vi-VN')} VNĐ bắt buộc phải lập và ký hợp đồng trước khi tạo đơn.`
      );
      err.statusCode = 400;
      throw err;
    }

    const finalDeposit = depositAmount !== null && depositAmount !== undefined
      ? Math.round(Number(depositAmount))
      : 0;
    if (isNaN(finalDeposit) || finalDeposit < 0 || finalDeposit > totalAmount) {
      const err = new Error('Số tiền thanh toán trước không hợp lệ hoặc vượt quá tổng đơn hàng.');
      err.statusCode = 400;
      throw err;
    }

    const finalCustomerName = (customerName && String(customerName).trim()) || request.contact_name;
    const finalCustomerPhone = (customerPhone && String(customerPhone).trim()) || request.contact_phone;
    const finalCustomerAddress = (customerAddress && String(customerAddress).trim()) || request.delivery_address || null;
    if (!finalCustomerName || !finalCustomerPhone) {
      const err = new Error('Họ tên và số điện thoại khách hàng là bắt buộc.');
      err.statusCode = 400;
      throw err;
    }

    // Kiểm tra khả dụng và cập nhật đồng thời tồn kho + giải phóng hold_quantity của yêu cầu này
    for (const pid of sortedPids) {
      const prod = productMap.get(pid);
      if (!prod) continue;

      const oldHoldQty = origQtyMap.get(pid) || 0;
      const newOrderQty = newQtyMap.get(pid) || 0;

      if (newOrderQty > 0 && prod.status !== 'ACTIVE') {
        const err = new Error(`Sản phẩm "${prod.product_name}" hiện không còn kinh doanh.`);
        err.statusCode = 400;
        throw err;
      }

      const currentStock = Number(prod.stock_quantity) || 0;
      const currentHold = Number(prod.hold_quantity) || 0;
      const heldByThisRequest = Math.min(currentHold, oldHoldQty);
      const otherHold = Math.max(0, currentHold - heldByThisRequest);
      const availableForThisOrder = Math.max(0, currentStock - otherHold);

      if (newOrderQty > 0 && availableForThisOrder < newOrderQty) {
        const err = new Error(
          `Sản phẩm "${prod.product_name}" trong kho chỉ còn ${availableForThisOrder}, không đủ để xuất ${newOrderQty}.`
        );
        err.statusCode = 409;
        throw err;
      }

      const newStock = Math.max(0, currentStock - newOrderQty);
      const newHold = Math.max(0, currentHold - heldByThisRequest);

      await prod.update(
        {
          stock_quantity: newStock,
          hold_quantity: newHold,
        },
        { transaction }
      );
    }

    const orderCode = await generateNextOrderCode();
    const requestRefTag = request.request_code ? `[Từ yêu cầu ${request.request_code}]` : '';
    const rawNote = note && String(note).trim() ? String(note).trim() : (request.description ? String(request.description).trim() : '');
    const mergedNote = [rawNote, requestRefTag].filter(Boolean).join(' ').slice(0, 500) || null;

    const order = await CustomerOrder.create(
      {
        order_code: orderCode,
        order_type: 'READY',
        contract_id: null,
        customer_account_id: request.customer_account_id || null,
        contact_name: finalCustomerName,
        contact_phone: finalCustomerPhone,
        delivery_address: finalCustomerAddress,
        total_amount: totalAmount,
        deposit_amount: finalDeposit,
        paid_amount: finalDeposit,
        status: 'CONFIRMED',
        expected_date: deliveryDate || request.expected_date || null,
        assigned_to: assignedTo || request.assigned_to || null,
        note: mergedNote,
        createby: createBy,
      },
      { transaction }
    );

    await CustomerOrderItem.bulkCreate(
      orderItemsDraft.map((itemData) => ({
        ...itemData,
        order_id: order.order_id,
      })),
      { transaction }
    );

    request.status = 'CONVERTED';
    request.approved_at = new Date();
    request.modifieby = createBy;
    if (finalCustomerAddress) request.delivery_address = finalCustomerAddress;
    if (finalCustomerName) request.contact_name = finalCustomerName;
    if (finalCustomerPhone) request.contact_phone = finalCustomerPhone;
    await request.save({ transaction });

    await transaction.commit();
    return findOrderById(order.order_id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}


/**
 * Tự động sinh mã Order Request tiếp theo (RQ-YYYYMMDD-0001)
 */
async function generateNextRequestCode() {
  const today = new Date();
  const dateStr =
    today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');
  const prefix = `RQ-${dateStr}-`;

  const latest = await OrderRequest.findOne({
    where: { request_code: { [Op.like]: `${prefix}%` } },
    order: [['request_id', 'DESC']],
    attributes: ['request_code'],
    raw: true,
  });

  if (!latest || !latest.request_code) {
    return `${prefix}0001`;
  }

  const parts = latest.request_code.split('-');
  const seq = parseInt(parts[parts.length - 1], 10);
  const nextSeq = isNaN(seq) ? 1 : seq + 1;
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Lấy danh sách khách hàng (Role CUSTOMER) phục vụ dropdown/autocomplete cho Sales
 */
async function getCustomersForSales({ search } = {}) {
  const { UserRole } = require('./userRole.model');
  const customerRole = await UserRole.findOne({ where: { role_code: 'CUSTOMER' } });
  const roleId = customerRole ? customerRole.role_id : 4;

  const whereClause = {
    role_id: roleId,
    status: 'ACTIVE',
  };

  if (search && search.trim()) {
    const trimmed = search.trim();
    whereClause[Op.or] = [
      { full_name: { [Op.like]: `%${trimmed}%` } },
      { phone_number: { [Op.like]: `%${trimmed}%` } },
      { email: { [Op.like]: `%${trimmed}%` } },
    ];
  }

  return UserAccount.findAll({
    where: whereClause,
    attributes: ['user_account_id', 'full_name', 'phone_number', 'email', 'address'],
    order: [['full_name', 'ASC']],
    limit: 50,
  });
}

/**
 * Sales tạo đơn đặt hàng may đo & thiết kế (Order Request)
 */
async function createSalesOrderRequest({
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
  createdBy,
}) {
  const transaction = await sequelize.transaction();

  try {
    const requestCode = await generateNextRequestCode();
    const finalTitle = title || (items.length > 0 ? (items[0].itemName || items[0].item_name || 'Yêu cầu may đo nội thất') : 'Yêu cầu thiết kế may đo');

    // Tạo OrderRequest
    const orderRequest = await OrderRequest.create({
      request_code: requestCode,
      order_type: orderType || 'CUSTOM',
      request_type: 'SINGLE',
      customer_account_id: customerAccountId || 4,
      contact_name: contactName,
      contact_phone: contactPhone,
      contact_email: contactEmail || null,
      delivery_address: deliveryAddress || null,
      title: finalTitle,
      description: description || null,
      budget_min: budgetMin || null,
      budget_max: budgetMax || null,
      expected_date: expectedDate || null,
      status: 'DESIGNING',
      createby: createdBy || 'Sales',
    }, { transaction });

    // Tạo OrderRequestItems
    const createdItems = [];
    if (items && items.length > 0) {
      for (const it of items) {
        const itemRecord = await OrderRequestItem.create({
          request_id: orderRequest.request_id,
          product_id: it.productId || it.product_id || null,
          item_name: it.itemName || it.item_name || 'Món đồ nội thất',
          category_id: it.categoryId || it.category_id || null,
          room_id: it.roomId || it.room_id || null,
          material_id: it.materialId || it.material_id || null,
          color_id: it.colorId || it.color_id || null,
          length_cm: it.lengthCm || it.length_cm || null,
          width_cm: it.widthCm || it.width_cm || null,
          height_cm: it.heightCm || it.height_cm || null,
          quantity: Number(it.quantity) || 1,
          unit_price: Number(it.unitPrice ?? it.unit_price) || 0,
          description: it.description || it.technicalNotes || it.technical_notes || null,
          createby: createdBy || 'Sales',
        }, { transaction });
        createdItems.push(itemRecord);
      }
    }

    // Tạo OrderRequestImages (từ images riêng của từng item hoặc mảng images tổng)
    const allImagesToCreate = [];

    // 1. Lấy ảnh từ từng item (nếu có it.images)
    if (items && items.length > 0) {
      items.forEach((it, idx) => {
        const targetItemId = createdItems[idx] ? createdItems[idx].request_item_id : null;
        if (it.images && Array.isArray(it.images)) {
          it.images.forEach((img, imgIdx) => {
            const url = typeof img === 'string' ? img : (img.imageUrl || img.image_url);
            if (url && typeof url === 'string' && url.trim()) {
              allImagesToCreate.push({
                request_id: orderRequest.request_id,
                request_item_id: targetItemId,
                image_url: url.trim().length > 255 ? url.trim().substring(0, 255) : url.trim(),
                sort_order: (typeof img === 'object' && img.sortOrder !== undefined) ? img.sortOrder : imgIdx,
                createby: createdBy || 'Sales',
              });
            }
          });
        }
      });
    }

    // 2. Lấy ảnh từ mảng images cấp cao nhất (nếu có)
    if (images && images.length > 0) {
      images.forEach((img, idx) => {
        const url = typeof img === 'string' ? img : (img.imageUrl || img.image_url);
        if (!url || typeof url !== 'string' || !url.trim()) return;

        let targetItemId = null;
        if (typeof img === 'object') {
          if (img.itemIndex !== undefined && createdItems[img.itemIndex]) {
            targetItemId = createdItems[img.itemIndex].request_item_id;
          } else if (img.requestItemId || img.request_item_id) {
            targetItemId = img.requestItemId || img.request_item_id;
          }
        }

        const cleanUrl = url.trim().length > 255 ? url.trim().substring(0, 255) : url.trim();
        const alreadyAdded = allImagesToCreate.some(
          (ex) => ex.image_url === cleanUrl && ex.request_item_id === targetItemId
        );
        if (!alreadyAdded) {
          allImagesToCreate.push({
            request_id: orderRequest.request_id,
            request_item_id: targetItemId,
            image_url: cleanUrl,
            sort_order: (typeof img === 'object' && img.sortOrder !== undefined) ? img.sortOrder : idx,
            createby: createdBy || 'Sales',
          });
        }
      });
    }

    if (allImagesToCreate.length > 0) {
      await OrderRequestImage.bulkCreate(allImagesToCreate, { transaction });
    }

    await transaction.commit();
    return findRequestById(orderRequest.request_id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

/**
 * Sales cập nhật đơn đặt hàng thiết kế (chỉ áp dụng cho CUSTOM trước khi Chủ xưởng duyệt/chốt thiết kế: PENDING, DESIGNING, REQUEST_CHANGE)
 */
async function updateSalesOrderRequest(requestId, {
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
  items,
  images,
  updatedBy,
}) {
  const transaction = await sequelize.transaction();

  try {
    const request = await OrderRequest.findByPk(requestId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!request) {
      const err = new Error('Không tìm thấy yêu cầu thiết kế.');
      err.statusCode = 404;
      throw err;
    }

    if (request.order_type !== 'CUSTOM') {
      const err = new Error('Chỉ cho phép chỉnh sửa yêu cầu đặt đóng theo yêu cầu (CUSTOM).');
      err.statusCode = 400;
      throw err;
    }

    const EDITABLE_STATUSES = ['PENDING', 'DESIGNING', 'REQUEST_CHANGE'];
    if (!EDITABLE_STATUSES.includes(request.status)) {
      const err = new Error(
        `Không thể chỉnh sửa yêu cầu ở trạng thái "${request.status}". Chỉ cho phép sửa trước khi Chủ xưởng duyệt hoặc gửi bản vẽ.`
      );
      err.statusCode = 409;
      throw err;
    }

    // Giữ trạng thái DESIGNING cho luồng Chủ xưởng duyệt thiết kế (trừ khi đang PENDING từ nguồn ngoài)
    const nextStatus = request.status === 'PENDING' ? 'PENDING' : 'DESIGNING';

    await request.update({
      customer_account_id: customerAccountId !== undefined ? customerAccountId : request.customer_account_id,
      contact_name: contactName || request.contact_name,
      contact_phone: contactPhone || request.contact_phone,
      contact_email: contactEmail !== undefined ? contactEmail : request.contact_email,
      delivery_address: deliveryAddress !== undefined ? deliveryAddress : request.delivery_address,
      title: title || request.title,
      description: description !== undefined ? description : request.description,
      budget_min: budgetMin !== undefined ? budgetMin : request.budget_min,
      budget_max: budgetMax !== undefined ? budgetMax : request.budget_max,
      expected_date: expectedDate !== undefined ? expectedDate : request.expected_date,
      status: nextStatus,
      reject_reason: null,
      modifieby: updatedBy || null,
    }, { transaction });

    // Cập nhật items nếu truyền lên
    const createdItems = [];
    if (items && Array.isArray(items)) {
      await OrderRequestItem.destroy({ where: { request_id: requestId }, transaction });
      for (const it of items) {
        const itemRecord = await OrderRequestItem.create({
          request_id: requestId,
          product_id: it.productId || it.product_id || null,
          item_name: it.itemName || it.item_name || 'Món đồ nội thất',
          category_id: it.categoryId || it.category_id || null,
          room_id: it.roomId || it.room_id || null,
          material_id: it.materialId || it.material_id || null,
          color_id: it.colorId || it.color_id || null,
          length_cm: it.lengthCm || it.length_cm || null,
          width_cm: it.widthCm || it.width_cm || null,
          height_cm: it.heightCm || it.height_cm || null,
          quantity: Number(it.quantity) || 1,
          unit_price: Number(it.unitPrice ?? it.unit_price) || 0,
          description: it.description || it.technicalNotes || it.technical_notes || null,
          createby: updatedBy || 'Sales',
        }, { transaction });
        createdItems.push(itemRecord);
      }
    }

    // Cập nhật ảnh tham khảo (chỉ thay thế ảnh REFERENCE, bảo toàn ảnh DESIGN nếu có)
    if ((images && Array.isArray(images)) || (items && Array.isArray(items))) {
      await OrderRequestImage.destroy({
        where: { request_id: requestId, image_type: 'REFERENCE' },
        transaction,
      });

      const allImagesToCreate = [];

      // 1. Lấy ảnh từ từng item (nếu có it.images)
      if (items && Array.isArray(items)) {
        items.forEach((it, idx) => {
          const targetItemId = createdItems[idx] ? createdItems[idx].request_item_id : null;
          if (it.images && Array.isArray(it.images)) {
            it.images.forEach((img, imgIdx) => {
              const url = typeof img === 'string' ? img : (img.imageUrl || img.image_url);
              if (url && typeof url === 'string' && url.trim()) {
                allImagesToCreate.push({
                  request_id: requestId,
                  request_item_id: targetItemId,
                  image_url: url.trim().length > 255 ? url.trim().substring(0, 255) : url.trim(),
                  image_type: 'REFERENCE',
                  sort_order: (typeof img === 'object' && img.sortOrder !== undefined) ? img.sortOrder : imgIdx,
                  createby: updatedBy || 'Sales',
                });
              }
            });
          }
        });
      }

      // 2. Lấy ảnh từ mảng images cấp cao nhất (nếu có)
      if (images && Array.isArray(images)) {
        images.forEach((img, idx) => {
          const url = typeof img === 'string' ? img : (img.imageUrl || img.image_url);
          if (!url || typeof url !== 'string' || !url.trim()) return;

          let targetItemId = null;
          if (typeof img === 'object') {
            if (img.itemIndex !== undefined && createdItems[img.itemIndex]) {
              targetItemId = createdItems[img.itemIndex].request_item_id;
            } else if (img.requestItemId || img.request_item_id) {
              targetItemId = img.requestItemId || img.request_item_id;
            }
          }

          const cleanUrl = url.trim().length > 255 ? url.trim().substring(0, 255) : url.trim();
          const alreadyAdded = allImagesToCreate.some(
            (ex) => ex.image_url === cleanUrl && ex.request_item_id === targetItemId
          );
          if (!alreadyAdded) {
            allImagesToCreate.push({
              request_id: requestId,
              request_item_id: targetItemId,
              image_url: cleanUrl,
              image_type: 'REFERENCE',
              sort_order: (typeof img === 'object' && img.sortOrder !== undefined) ? img.sortOrder : idx,
              createby: updatedBy || 'Sales',
            });
          }
        });
      }

      if (allImagesToCreate.length > 0) {
        await OrderRequestImage.bulkCreate(allImagesToCreate, { transaction });
      }
    }

    await transaction.commit();
    return findRequestById(requestId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function cancelOrderRequest(requestId, { reason, cancelledBy } = {}) {
  const { evaluateCancelRequestEligibility } = require('../utils/saleOrderValidator');
  const transaction = await sequelize.transaction();
  try {
    const request = await OrderRequest.findByPk(requestId, {
      include: [{ model: OrderRequestItem, as: 'items' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!request) {
      const err = new Error('Không tìm thấy yêu cầu khách hàng.');
      err.statusCode = 404;
      throw err;
    }

    const linkedContract = await Contract.findOne({
      where: { request_id: requestId },
      include: [{ model: ContractItem, as: 'items' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    let hasLinkedOrder = false;
    if (linkedContract) {
      const CustomerOrderModel = sequelize.models?.CustomerOrder;
      if (CustomerOrderModel && typeof CustomerOrderModel.findOne === 'function') {
        const linkedOrder = await CustomerOrderModel.findOne({
          where: { contract_id: linkedContract.contract_id },
          transaction,
        });
        hasLinkedOrder = Boolean(linkedOrder);
      }
    }

    const eligibility = evaluateCancelRequestEligibility(request, linkedContract, { hasLinkedOrder });
    if (!eligibility.canCancel) {
      const err = new Error(eligibility.error);
      err.statusCode = eligibility.statusCode || 409;
      throw err;
    }

    // Nhả lại số lượng giữ chỗ (hold_quantity) từ các món của yêu cầu (nếu có)
    const itemsToRelease = request.items || [];

    const releaseQtyByProduct = new Map();
    for (const item of itemsToRelease) {
      const pid = item.product_id;
      const qty = Number(item.quantity) || 0;
      if (pid && qty > 0) {
        releaseQtyByProduct.set(Number(pid), (releaseQtyByProduct.get(Number(pid)) || 0) + qty);
      }
    }

    for (const [productId, qty] of releaseQtyByProduct.entries()) {
      const prod = await Product.findByPk(productId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (prod && Number(prod.hold_quantity) > 0) {
        const releaseQty = Math.min(Number(prod.hold_quantity), qty);
        await prod.decrement('hold_quantity', { by: releaseQty, transaction });
      }
    }

    const updateData = {
      status: 'CANCELLED',
      modifieby: cancelledBy || null,
    };
    if (reason && String(reason).trim()) {
      updateData.reject_reason = String(reason).trim().slice(0, 500);
    }

    await request.update(updateData, { transaction });
    await transaction.commit();

    return findRequestById(requestId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

/**
 * Owner đánh giá / duyệt / chốt thiết kế
 * - action = 'REQUEST_CHANGE': yêu cầu Sales chỉnh sửa lại bản vẽ/thông số
 * - action = 'REJECT': từ chối yêu cầu
 * - action = 'CANCEL': hủy yêu cầu
 * - action = 'APPROVE': duyệt sơ bộ
 * - action = 'FINALIZE_DESIGN': CHỐT THIẾT KẾ CUỐI CÙNG (Khóa bản vẽ, đủ điều kiện lập hợp đồng)
 */
async function reviewOrderRequest(requestId, action, { reason, note, reviewedBy } = {}) {
  if (action === 'CANCEL' || action === 'CANCELLED') {
    return cancelOrderRequest(requestId, {
      reason: reason || note,
      cancelledBy: reviewedBy,
    });
  }

  const request = await OrderRequest.findByPk(requestId);
  if (!request) {
    throw new Error('Không tìm thấy yêu cầu thiết kế.');
  }

  const validActions = ['REQUEST_CHANGE', 'REJECT', 'CANCEL', 'APPROVE', 'CONFIRM', 'FINALIZE_DESIGN'];
  if (!validActions.includes(action)) {
    throw new Error(`Hành động "${action}" không hợp lệ. Các hành động hợp lệ: ${validActions.join(', ')}.`);
  }

  const updateData = { modifieby: reviewedBy || null };

  if (action === 'REQUEST_CHANGE') {
    if (!reason || !String(reason).trim()) {
      throw new Error('Vui lòng cung cấp lý do yêu cầu chỉnh sửa để Sales nắm thông tin.');
    }
    updateData.status = 'REQUEST_CHANGE';
    updateData.reject_reason = String(reason).trim();
    if (note) updateData.staff_note = note;
  } else if (action === 'REJECT') {
    if (!reason || !String(reason).trim()) {
      throw new Error('Vui lòng cung cấp lý do từ chối yêu cầu.');
    }
    updateData.status = 'REJECTED';
    updateData.reject_reason = String(reason).trim();

    // Nhả lại số lượng giữ chỗ (hold_quantity) cho các sản phẩm khi yêu cầu bị từ chối
    if (request.status !== 'REJECTED' && request.status !== 'CONVERTED') {
      const reqWithItems = await OrderRequest.findByPk(requestId, {
        include: [{ model: OrderRequestItem, as: 'items' }],
      });
      for (const item of (reqWithItems?.items || [])) {
        if (item.product_id && item.quantity > 0) {
          const prod = await Product.findByPk(item.product_id);
          if (prod && prod.hold_quantity > 0) {
            const releaseQty = Math.min(Number(prod.hold_quantity), Number(item.quantity));
            await prod.decrement('hold_quantity', { by: releaseQty });
          }
        }
      }
    }
  } else if (action === 'APPROVE' || action === 'CONFIRM') {
    updateData.status = 'CONFIRMED';
    updateData.approved_at = new Date();
    if (note) updateData.staff_note = note;
  } else if (action === 'FINALIZE_DESIGN') {
    updateData.status = 'DESIGNED';
    updateData.approved_at = new Date();
    if (note) updateData.staff_note = note;
  }

  await request.update(updateData);
  return findRequestById(requestId);
}

module.exports = {
  getRequestsWithPagination,
  findRequestById,
  convertRequestToContract,
  convertRequestToOrder,
  generateNextRequestCode,
  getCustomersForSales,
  createSalesOrderRequest,
  updateSalesOrderRequest,
  cancelOrderRequest,
  reviewOrderRequest,
  updateDesignFile,
  deleteDesignImage,
  finalizeOrderRequestQuote,
  submitOrderRequestDesignAndQuote,
  updateOrderRequestByOwner,
};

/**
 * Cập nhật bản thiết kế & mô tả kỹ thuật cho 1 yêu cầu CUSTOM:
 * - Hỗ trợ cập nhật cho từng sản phẩm (order_request_item) qua requestItemId:
 *   + Ảnh lưu vào bảng order_request_image (với request_item_id = requestItemId)
 *   + Ghi chú/mô tả lưu vào trường description của order_request_item
 * - Hoặc cập nhật cấp yêu cầu (toàn bộ đơn) khi không có requestItemId:
 *   + Ảnh lưu vào bảng order_request_image (với request_item_id = NULL)
 *   + Ghi chú/mô tả lưu vào trường description của order_request
 * Chỉ OWNER mới được gọi hàm này
 */
async function updateDesignFile(requestId, { requestItemId, description, imageUrl, fileUrl, updatedBy, designedBy }) {
  const finalImageUrl = imageUrl || fileUrl;
  const request = await OrderRequest.findByPk(requestId);
  if (!request) {
    const err = new Error('Không tìm thấy yêu cầu.');
    err.statusCode = 404;
    throw err;
  }
  if (request.order_type !== 'CUSTOM') {
    const err = new Error('Chỉ có thể gửi bản thiết kế cho đơn đặt theo yêu cầu (CUSTOM).');
    err.statusCode = 400;
    throw err;
  }
  if (['CONVERTED', 'REJECTED', 'CANCELLED'].includes(request.status)) {
    const err = new Error('Không thể cập nhật bản thiết kế cho yêu cầu đã hoàn tất, bị từ chối hoặc đã hủy.');
    err.statusCode = 409;
    throw err;
  }

  let targetItem = null;
  if (requestItemId) {
    targetItem = await OrderRequestItem.findOne({
      where: {
        request_item_id: requestItemId,
        request_id: requestId,
      },
    });
    if (!targetItem) {
      const err = new Error('Không tìm thấy sản phẩm trong yêu cầu này.');
      err.statusCode = 404;
      throw err;
    }

    // 1. Cập nhật mô tả kỹ thuật cho từng sản phẩm
    if (description !== undefined && description !== null && description.trim() !== '') {
      targetItem.description = description.trim();
    }
    targetItem.modifieby = updatedBy || null;
    await targetItem.save();

    // 2. Lưu ảnh thiết kế gắn trực tiếp với sản phẩm này
    if (finalImageUrl) {
      const maxSort = (await OrderRequestImage.max('sort_order', {
        where: {
          request_id: requestId,
          request_item_id: requestItemId,
        },
      })) || 0;
      await OrderRequestImage.create({
        request_id: requestId,
        request_item_id: requestItemId,
        image_url: finalImageUrl,
        image_type: 'DESIGN',
        sort_order: (maxSort || 0) + 1,
        createby: updatedBy || null,
      });
    }
  } else {
    // Cập nhật chung ở cấp yêu cầu
    if (description !== undefined && description !== null && description.trim() !== '') {
      request.description = description.trim();
    }

    if (finalImageUrl) {
      const maxSort = (await OrderRequestImage.max('sort_order', {
        where: {
          request_id: requestId,
          request_item_id: null,
        },
      })) || 0;
      await OrderRequestImage.create({
        request_id: requestId,
        request_item_id: null,
        image_url: finalImageUrl,
        image_type: 'DESIGN',
        sort_order: (maxSort || 0) + 1,
        createby: updatedBy || null,
      });
    }
  }

  // Tự động chuyển trạng thái yêu cầu sang DESIGNED (Chủ đã hoàn tất bản vẽ gửi sang Sale)
  // Giữ nguyên CONFIRMED / DRAFT / CONTRACT_CREATED nếu đã chốt giá hoặc lập hợp đồng
  if (!['CONFIRMED', 'DRAFT', 'CONTRACT_CREATED', 'CONVERTED', 'REJECTED', 'CANCELLED'].includes(request.status)) {
    request.status = 'DESIGNED';
  }
  if (designedBy) {
    request.designed_by = designedBy;
  }
  request.designed_at = new Date();
  request.modifieby = updatedBy || null;
  await request.save();

  // Trả về request đầy đủ chi tiết sau khi cập nhật
  return findRequestById(requestId);
}

/**
 * Xóa 1 ảnh bản vẽ thiết kế khỏi yêu cầu CUSTOM (chỉ OWNER được phép xóa)
 * - Chỉ cho phép xóa ảnh thuộc loại OWNER_DESIGN để tránh xóa nhầm ảnh mẫu của khách
 */
async function deleteDesignImage(requestId, imageId, deletedBy) {
  const { classifyRequestImage } = require('../utils/saleOrderValidator');
  const request = await OrderRequest.findByPk(requestId);
  if (!request) {
    const err = new Error('Không tìm thấy yêu cầu.');
    err.statusCode = 404;
    throw err;
  }
  if (request.order_type !== 'CUSTOM') {
    const err = new Error('Chỉ có thể chỉnh sửa bản thiết kế cho đơn đặt theo yêu cầu (CUSTOM).');
    err.statusCode = 400;
    throw err;
  }
  if (['CONVERTED', 'REJECTED', 'CANCELLED'].includes(request.status)) {
    const err = new Error('Không thể xóa bản thiết kế của yêu cầu đã hoàn tất, bị từ chối hoặc đã hủy.');
    err.statusCode = 409;
    throw err;
  }

  const targetImage = await OrderRequestImage.findOne({
    where: {
      request_image_id: imageId,
      request_id: requestId,
    },
  });
  if (!targetImage) {
    const err = new Error('Không tìm thấy ảnh bản thiết kế cần xóa.');
    err.statusCode = 404;
    throw err;
  }

  const classified = classifyRequestImage(targetImage);
  if (!classified || !classified.isOwnerDesign) {
    const err = new Error('Không thể xóa ảnh mẫu tham khảo của khách hàng.');
    err.statusCode = 403;
    throw err;
  }

  await targetImage.destroy();
  if (
    ['DESIGNED', 'CONFIRMED'].includes(request.status) &&
    typeof OrderRequestImage.findAll === 'function'
  ) {
    const remainingImages = await OrderRequestImage.findAll({
      where: { request_id: requestId },
    });
    const stillHasOwnerDesign = (remainingImages || []).some(
      (img) => classifyRequestImage(img)?.isOwnerDesign
    );
    if (!stillHasOwnerDesign) {
      request.status = 'DESIGNING';
    }
  }
  request.modifieby = deletedBy || null;
  await request.save();

  return findRequestById(requestId);
}

/**
 * Helper kiểm tra điều kiện yêu cầu CUSTOM trước khi chốt giá hoặc gửi 1 lần toàn bộ hồ sơ thiết kế + giá
 */
async function loadEditableCustomRequestForQuote(requestId, transaction) {
  const request = await OrderRequest.findByPk(requestId, {
    include: [{ model: OrderRequestItem, as: 'items' }],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!request) {
    const err = new Error('Không tìm thấy yêu cầu khách hàng.');
    err.statusCode = 404;
    throw err;
  }

  if (request.order_type !== 'CUSTOM') {
    const err = new Error('Chỉ hỗ trợ thao tác này cho yêu cầu đặt đóng theo thiết kế (CUSTOM).');
    err.statusCode = 400;
    throw err;
  }

  if (['DRAFT', 'CONTRACT_CREATED', 'CONVERTED', 'REJECTED', 'CANCELLED'].includes(request.status)) {
    const err = new Error(
      'Không thể cập nhật thiết kế hoặc giá chốt cho yêu cầu đã lập hợp đồng, đã hoàn tất, bị từ chối hoặc đã hủy.'
    );
    err.statusCode = 409;
    throw err;
  }

  const existingContract = await Contract.findOne({
    where: { request_id: requestId },
    transaction,
  });
  if (existingContract) {
    const err = new Error('Yêu cầu này đã được lập hợp đồng, không thể thay đổi thiết kế hoặc giá chốt.');
    err.statusCode = 409;
    throw err;
  }

  const requestItems = Array.isArray(request.items) ? request.items : [];
  if (requestItems.length === 0) {
    const err = new Error('Yêu cầu chưa có sản phẩm nào để cập nhật.');
    err.statusCode = 400;
    throw err;
  }

  return { request, requestItems };
}

/**
 * Chủ xưởng điền đủ và gửi 1 lần toàn bộ: bản vẽ thiết kế từng món + mô tả quy cách + đơn giá chốt + ghi chú
 * - Đảm bảo MỌI sản phẩm đều có ít nhất 1 bản vẽ xưởng, mô tả quy cách và đơn giá chốt (> 0)
 * - Tự động cộng quoted_price, lưu quoted_at, designed_by/designed_at và chuyển thẳng sang CONFIRMED
 */
async function submitOrderRequestDesignAndQuote(
  requestId,
  { items = [], uploadedFiles = [], note, designedBy, updatedBy } = {}
) {
  const { classifyRequestImage, calculateQuotedPrice } = require('../utils/saleOrderValidator');
  const transaction = await sequelize.transaction();
  try {
    const { request, requestItems } = await loadEditableCustomRequestForQuote(requestId, transaction);

    const payloadByItemId = new Map(
      (items || []).map((it) => [Number(it.requestItemId ?? it.request_item_id), it])
    );
    const existingItemIds = new Set(requestItems.map((ri) => Number(ri.request_item_id)));

    for (const submittedId of payloadByItemId.keys()) {
      if (!existingItemIds.has(submittedId)) {
        const err = new Error(`Không tìm thấy sản phẩm #${submittedId} trong yêu cầu này.`);
        err.statusCode = 400;
        throw err;
      }
    }

    for (const ri of requestItems) {
      const entry = payloadByItemId.get(Number(ri.request_item_id));
      if (!entry) {
        const err = new Error(
          `Vui lòng điền đầy đủ quy cách và đơn giá cho sản phẩm "${ri.item_name || `#${ri.request_item_id}`}".`
        );
        err.statusCode = 400;
        throw err;
      }
      if (!entry.description || !String(entry.description).trim()) {
        const err = new Error(
          `Vui lòng nhập mô tả quy cách kỹ thuật cho sản phẩm "${ri.item_name || `#${ri.request_item_id}`}".`
        );
        err.statusCode = 400;
        throw err;
      }
      const price = Number(entry.unitPrice ?? entry.unit_price);
      if (!Number.isFinite(price) || price <= 0) {
        const err = new Error(
          `Vui lòng nhập đơn giá chốt (> 0) cho sản phẩm "${ri.item_name || `#${ri.request_item_id}`}".`
        );
        err.statusCode = 400;
        throw err;
      }
    }

    const existingImages = await OrderRequestImage.findAll({
      where: { request_id: requestId },
      transaction,
    });

    const ownerDesignCountByItem = new Map();
    const maxSortByItem = new Map();

    for (const img of existingImages || []) {
      const itemId = Number(img.request_item_id);
      if (!itemId) continue;
      const sortVal = Number(img.sort_order) || 0;
      maxSortByItem.set(itemId, Math.max(maxSortByItem.get(itemId) || 0, sortVal));
      if (classifyRequestImage(img)?.isOwnerDesign) {
        ownerDesignCountByItem.set(itemId, (ownerDesignCountByItem.get(itemId) || 0) + 1);
      }
    }

    const newImageRows = [];
    for (const fileEntry of uploadedFiles || []) {
      const targetItemId = Number(fileEntry.requestItemId);
      if (!existingItemIds.has(targetItemId)) {
        const err = new Error(`File bản vẽ gắn với sản phẩm #${targetItemId} không hợp lệ.`);
        err.statusCode = 400;
        throw err;
      }
      const url = fileEntry.imageUrl ? String(fileEntry.imageUrl).trim() : '';
      if (!url) continue;

      const nextSort = (maxSortByItem.get(targetItemId) || 0) + 1;
      maxSortByItem.set(targetItemId, nextSort);
      ownerDesignCountByItem.set(targetItemId, (ownerDesignCountByItem.get(targetItemId) || 0) + 1);

      newImageRows.push({
        request_id: requestId,
        request_item_id: targetItemId,
        image_url: url.length > 255 ? url.substring(0, 255) : url,
        image_type: 'DESIGN',
        sort_order: nextSort,
        createby: updatedBy || null,
      });
    }

    const missingDrawingItem = requestItems.find(
      (ri) => (ownerDesignCountByItem.get(Number(ri.request_item_id)) || 0) < 1
    );
    if (missingDrawingItem) {
      const err = new Error(
        `Vui lòng đính kèm ít nhất 1 bản vẽ thiết kế cho sản phẩm "${missingDrawingItem.item_name || `#${missingDrawingItem.request_item_id}`}" trước khi gửi sang Sales.`
      );
      err.statusCode = 400;
      throw err;
    }

    if (newImageRows.length > 0) {
      if (typeof OrderRequestImage.bulkCreate === 'function') {
        await OrderRequestImage.bulkCreate(newImageRows, { transaction });
      } else {
        for (const row of newImageRows) {
          await OrderRequestImage.create(row, { transaction });
        }
      }
    }

    const totalQuotedPrice = calculateQuotedPrice(
      requestItems.map((ri) => ({
        quantity: ri.quantity,
        unitPrice: payloadByItemId.get(Number(ri.request_item_id)).unitPrice,
      }))
    );
    if (totalQuotedPrice <= 0 || totalQuotedPrice > 2000000000) {
      const err = new Error('Tổng giá chốt vượt quá giới hạn cho phép của hệ thống (2.000.000.000 VNĐ).');
      err.statusCode = 400;
      throw err;
    }

    for (const ri of requestItems) {
      const entry = payloadByItemId.get(Number(ri.request_item_id));
      const itemUpdate = {
        description: String(entry.description).trim().slice(0, 500),
        unit_price: Math.round(Number(entry.unitPrice)),
        modifieby: updatedBy || null,
      };
      if (typeof ri.update === 'function') {
        await ri.update(itemUpdate, { transaction });
      } else {
        await OrderRequestItem.update(itemUpdate, {
          where: { request_item_id: ri.request_item_id, request_id: requestId },
          transaction,
        });
      }
    }

    const now = new Date();
    const requestUpdate = {
      quoted_price: totalQuotedPrice,
      quoted_at: now,
      designed_at: now,
      status: 'CONFIRMED',
      modifieby: updatedBy || null,
    };
    if (designedBy) {
      requestUpdate.designed_by = designedBy;
    }
    if (note !== undefined) {
      requestUpdate.staff_note = note;
    }

    if (typeof request.update === 'function') {
      await request.update(requestUpdate, { transaction });
    } else {
      Object.assign(request, requestUpdate);
      await request.save({ transaction });
    }

    await transaction.commit();
    return findRequestById(requestId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

/**
 * Chủ xưởng (Owner) chỉnh sửa toàn bộ thông tin chi tiết yêu cầu CUSTOM trước khi gửi lại cho Sales
 * - Cập nhật in-place các sản phẩm cũ để bảo toàn ảnh bản vẽ thiết kế (OWNER_DESIGN) và ảnh mẫu (CUSTOMER_REF)
 * - Cho phép thêm sản phẩm mới hoặc xóa sản phẩm không còn cần thiết
 * - Tự động tính lại quoted_price nếu yêu cầu đã từng chốt giá hoặc đang ở trạng thái CONFIRMED
 */
async function updateOrderRequestByOwner(
  requestId,
  {
    contactName,
    contactPhone,
    contactEmail,
    deliveryAddress,
    title,
    description,
    staffNote,
    budgetMin,
    budgetMax,
    expectedDate,
    items = [],
    updatedBy,
  } = {}
) {
  const { calculateQuotedPrice } = require('../utils/saleOrderValidator');
  const transaction = await sequelize.transaction();
  try {
    const { request, requestItems } = await loadEditableCustomRequestForQuote(requestId, transaction);

    const existingById = new Map(
      requestItems.map((ri) => [Number(ri.request_item_id), ri])
    );

    const keptIds = new Set();
    const resultingItems = [];

    for (const it of items || []) {
      const targetId = it.requestItemId ? Number(it.requestItemId) : null;
      const itemData = {
        item_name: it.itemName,
        category_id: it.categoryId ?? null,
        room_id: it.roomId ?? null,
        material_id: it.materialId ?? null,
        color_id: it.colorId ?? null,
        length_cm: it.lengthCm ?? null,
        width_cm: it.widthCm ?? null,
        height_cm: it.heightCm ?? null,
        quantity: Number(it.quantity) || 1,
        unit_price: it.unitPrice ?? null,
        description: it.description ?? null,
        modifieby: updatedBy || null,
      };

      if (targetId) {
        const existingItem = existingById.get(targetId);
        if (!existingItem) {
          const err = new Error(`Không tìm thấy sản phẩm #${targetId} trong yêu cầu này.`);
          err.statusCode = 400;
          throw err;
        }
        keptIds.add(targetId);
        if (typeof existingItem.update === 'function') {
          await existingItem.update(itemData, { transaction });
        } else {
          await OrderRequestItem.update(itemData, {
            where: { request_item_id: targetId, request_id: requestId },
            transaction,
          });
        }
        resultingItems.push({
          quantity: itemData.quantity,
          unitPrice: itemData.unit_price,
        });
      } else {
        await OrderRequestItem.create(
          {
            request_id: requestId,
            product_id: null,
            ...itemData,
            createby: updatedBy || 'OWNER',
          },
          { transaction }
        );
        resultingItems.push({
          quantity: itemData.quantity,
          unitPrice: itemData.unit_price,
        });
      }
    }

    // Xóa các sản phẩm đã bị Owner gỡ bỏ (kèm ảnh gắn với sản phẩm đó)
    const removedIds = requestItems
      .map((ri) => Number(ri.request_item_id))
      .filter((id) => !keptIds.has(id));

    if (removedIds.length > 0) {
      await OrderRequestImage.destroy({
        where: {
          request_id: requestId,
          request_item_id: removedIds,
        },
        transaction,
      });
      await OrderRequestItem.destroy({
        where: {
          request_id: requestId,
          request_item_id: removedIds,
        },
        transaction,
      });
    }

    const requestUpdate = {
      contact_name: contactName,
      contact_phone: contactPhone,
      contact_email: contactEmail ?? null,
      delivery_address: deliveryAddress ?? null,
      title,
      description: description ?? null,
      budget_min: budgetMin ?? null,
      budget_max: budgetMax ?? null,
      expected_date: expectedDate ?? null,
      modifieby: updatedBy || null,
    };

    if (staffNote !== undefined) {
      requestUpdate.staff_note = staffNote;
    }

    // Tự động tính lại tổng giá chốt nếu yêu cầu đã từng chốt giá hoặc đang ở CONFIRMED
    if (request.quoted_at || request.status === 'CONFIRMED') {
      const recalculatedTotal = calculateQuotedPrice(resultingItems);
      if (recalculatedTotal > 2000000000) {
        const err = new Error('Tổng giá chốt vượt quá giới hạn cho phép của hệ thống (2.000.000.000 VNĐ).');
        err.statusCode = 400;
        throw err;
      }
      requestUpdate.quoted_price = recalculatedTotal > 0 ? recalculatedTotal : null;
    }

    if (typeof request.update === 'function') {
      await request.update(requestUpdate, { transaction });
    } else {
      Object.assign(request, requestUpdate);
      await request.save({ transaction });
    }

    await transaction.commit();
    return findRequestById(requestId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

/**
 * Chủ xưởng chốt giá cuối cùng sau khi làm việc với khách hàng (chỉ áp dụng cho CUSTOM)
 * - Yêu cầu phải có ít nhất 1 bản vẽ thiết kế của xưởng
 * - Cập nhật unit_price cho từng order_request_item và tổng quoted_price + quoted_at
 * - Chuyển trạng thái sang CONFIRMED (sẵn sàng để Sales chuyển hợp đồng)
 */
async function finalizeOrderRequestQuote(requestId, { items = [], note, quotedBy } = {}) {
  const { classifyRequestImage, calculateQuotedPrice } = require('../utils/saleOrderValidator');
  const transaction = await sequelize.transaction();
  try {
    const { request, requestItems } = await loadEditableCustomRequestForQuote(requestId, transaction);

    const requestImages = await OrderRequestImage.findAll({
      where: { request_id: requestId },
      transaction,
    });
    const hasOwnerDesign = (requestImages || []).some(
      (img) => classifyRequestImage(img)?.isOwnerDesign
    );
    if (!hasOwnerDesign) {
      const err = new Error('Vui lòng tải lên ít nhất 1 bản vẽ thiết kế của xưởng trước khi chốt giá cuối cùng.');
      err.statusCode = 400;
      throw err;
    }

    const priceMap = new Map(
      (items || []).map((it) => [
        Number(it.requestItemId ?? it.request_item_id),
        Number(it.unitPrice ?? it.unit_price),
      ])
    );
    const existingItemIds = new Set(requestItems.map((ri) => Number(ri.request_item_id)));

    for (const submittedId of priceMap.keys()) {
      if (!existingItemIds.has(submittedId)) {
        const err = new Error(`Không tìm thấy sản phẩm #${submittedId} trong yêu cầu này.`);
        err.statusCode = 400;
        throw err;
      }
    }

    const missingOrInvalid = requestItems.find((ri) => {
      const price = priceMap.get(Number(ri.request_item_id));
      return !Number.isFinite(price) || price <= 0;
    });
    if (missingOrInvalid) {
      const err = new Error(
        `Vui lòng nhập đơn giá chốt (> 0) cho sản phẩm "${missingOrInvalid.item_name || `#${missingOrInvalid.request_item_id}`}".`
      );
      err.statusCode = 400;
      throw err;
    }

    const totalQuotedPrice = calculateQuotedPrice(
      requestItems.map((ri) => ({
        quantity: ri.quantity,
        unitPrice: priceMap.get(Number(ri.request_item_id)),
      }))
    );

    if (totalQuotedPrice <= 0 || totalQuotedPrice > 2000000000) {
      const err = new Error('Tổng giá chốt vượt quá giới hạn cho phép của hệ thống (2.000.000.000 VNĐ).');
      err.statusCode = 400;
      throw err;
    }

    for (const ri of requestItems) {
      const finalizedPrice = Math.round(priceMap.get(Number(ri.request_item_id)));
      if (typeof ri.update === 'function') {
        await ri.update(
          { unit_price: finalizedPrice, modifieby: quotedBy || null },
          { transaction }
        );
      } else {
        await OrderRequestItem.update(
          { unit_price: finalizedPrice, modifieby: quotedBy || null },
          {
            where: { request_item_id: ri.request_item_id, request_id: requestId },
            transaction,
          }
        );
      }
    }

    const requestUpdate = {
      quoted_price: totalQuotedPrice,
      quoted_at: new Date(),
      status: 'CONFIRMED',
      modifieby: quotedBy || null,
    };
    if (note !== undefined) {
      requestUpdate.staff_note = note;
    }

    if (typeof request.update === 'function') {
      await request.update(requestUpdate, { transaction });
    } else {
      Object.assign(request, requestUpdate);
      await request.save({ transaction });
    }

    await transaction.commit();
    return findRequestById(requestId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}
