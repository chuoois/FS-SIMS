const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/sequelize');
const { CustomerOrderItem } = require('./CustomerOrderItemModel');
const { Contract } = require('./ContractModel');
const { ContractItem } = require('./ContractItemModel');
const { Product } = require('./ProductModel');
const { ProductSetItem } = require('./ProductSetItemModel');
const { ProductCategory } = require('./ProductCategoryModel');
const { ProductRoom } = require('./ProductRoomModel');
const { ProductMaterial } = require('./ProductMaterialModel');
const { ProductColor } = require('./ProductColorModel');
const { UserAccount } = require('./userAccount.model');
const { OrderRequest } = require('./OrderRequestModel');
const { OrderRequestItem } = require('./OrderRequestItemModel');
const { OrderRequestImage } = require('./OrderRequestImageModel');
const { CustomerOrderImage } = require('./CustomerOrderImageModel');
const {
  DIRECT_ORDER_MAX_AMOUNT,
  buildOrderSettlementUpdate,
  stripInspectionImageTagsFromNote,
} = require('../utils/saleOrderValidator');

const CustomerOrder = sequelize.define('CustomerOrder', {
  order_id: { type: DataTypes.BIGINT, allowNull: false, primaryKey: true, autoIncrement: true },
  order_code: { type: DataTypes.STRING(30), allowNull: false },
  order_type: { type: DataTypes.STRING(20), allowNull: false },
  contract_id: { type: DataTypes.BIGINT, allowNull: true, references: { model: 'contract', key: 'contract_id' } },
  customer_account_id: { type: DataTypes.BIGINT, allowNull: true, references: { model: 'user_account', key: 'user_account_id' } },
  contact_name: { type: DataTypes.STRING(150), allowNull: false },
  contact_phone: { type: DataTypes.STRING(20), allowNull: false },
  delivery_address: { type: DataTypes.STRING(255), allowNull: true },
  total_amount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
  deposit_amount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
  paid_amount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
  status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'NEW' },
  expected_date: { type: DataTypes.DATEONLY, allowNull: true },
  delivered_date: { type: DataTypes.DATEONLY, allowNull: true },
  assigned_to: { type: DataTypes.BIGINT, allowNull: true, references: { model: 'user_account', key: 'user_account_id' } },
  note: { type: DataTypes.STRING(500), allowNull: true },
  createby: { type: DataTypes.STRING(100), allowNull: true },
  modifieby: { type: DataTypes.STRING(100), allowNull: true },
}, {
  tableName: 'customer_order',
  timestamps: true,
  createdAt: 'createdate',
  updatedAt: 'modifiedate',
  indexes: [
    { name: 'uk_customer_order_code', unique: true, fields: ['order_code'] },
    { name: 'uk_customer_order_contract', unique: true, fields: ['contract_id'] },
    { name: 'idx_customer_order_type', unique: false, fields: ['order_type'] },
    { name: 'idx_customer_order_status', unique: false, fields: ['status'] },
    { name: 'idx_customer_order_customer', unique: false, fields: ['customer_account_id'] },
    { name: 'idx_customer_order_assigned', unique: false, fields: ['assigned_to'] }
  ],
});

// Setup associations
if (!CustomerOrder.associations || !CustomerOrder.associations.items) {
  CustomerOrder.hasMany(CustomerOrderItem, { foreignKey: 'order_id', as: 'items' });
  CustomerOrderItem.belongsTo(CustomerOrder, { foreignKey: 'order_id', as: 'order' });
}
if (!CustomerOrder.associations || !CustomerOrder.associations.contract) {
  if (typeof Contract === 'function' && typeof Contract.belongsTo === 'function') CustomerOrder.belongsTo(Contract, { foreignKey: 'contract_id', as: 'contract' });
}
if (!CustomerOrder.associations || !CustomerOrder.associations.staff) {
  if (typeof UserAccount === 'function' && typeof UserAccount.belongsTo === 'function') CustomerOrder.belongsTo(UserAccount, { foreignKey: 'assigned_to', as: 'staff' });
}
if (!CustomerOrderItem.associations || !CustomerOrderItem.associations.product) {
  if (typeof Product === 'function' && typeof Product.belongsTo === 'function') {
    CustomerOrderItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
  }
}
if (!CustomerOrderItem.associations || !CustomerOrderItem.associations.category) {
  if (typeof ProductCategory === 'function' && typeof ProductCategory.belongsTo === 'function') {
    CustomerOrderItem.belongsTo(ProductCategory, { foreignKey: 'category_id', as: 'category' });
  }
}
if (!CustomerOrderItem.associations || !CustomerOrderItem.associations.room) {
  if (typeof ProductRoom === 'function' && typeof ProductRoom.belongsTo === 'function') {
    CustomerOrderItem.belongsTo(ProductRoom, { foreignKey: 'room_id', as: 'room' });
  }
}
if (!CustomerOrderItem.associations || !CustomerOrderItem.associations.material) {
  if (typeof ProductMaterial === 'function' && typeof ProductMaterial.belongsTo === 'function') {
    CustomerOrderItem.belongsTo(ProductMaterial, { foreignKey: 'material_id', as: 'material' });
  }
}
if (!CustomerOrderItem.associations || !CustomerOrderItem.associations.color) {
  if (typeof ProductColor === 'function' && typeof ProductColor.belongsTo === 'function') {
    CustomerOrderItem.belongsTo(ProductColor, { foreignKey: 'color_id', as: 'color' });
  }
}
if (!CustomerOrder.associations || !CustomerOrder.associations.leader) {
  if (typeof UserAccount === 'function' && typeof UserAccount.belongsTo === 'function') {
    CustomerOrder.belongsTo(UserAccount, { foreignKey: 'assigned_to', as: 'leader' });
  }
}
if (!CustomerOrderItem.associations || !CustomerOrderItem.associations.contractItem) {
  if (typeof ContractItem === 'function' && typeof CustomerOrderItem.belongsTo === 'function') {
    CustomerOrderItem.belongsTo(ContractItem, { foreignKey: 'contract_item_id', as: 'contractItem' });
  }
}
if (!OrderRequest.associations || !OrderRequest.associations.items) {
  if (typeof OrderRequest === 'function' && typeof OrderRequest.hasMany === 'function' && typeof OrderRequestItem === 'function') {
    OrderRequest.hasMany(OrderRequestItem, { foreignKey: 'request_id', as: 'items' });
  }
}
if (!OrderRequestItem.associations || !OrderRequestItem.associations.images) {
  if (typeof OrderRequestItem === 'function' && typeof OrderRequestItem.hasMany === 'function' && typeof OrderRequestImage === 'function') {
    OrderRequestItem.hasMany(OrderRequestImage, { foreignKey: 'request_item_id', as: 'images' });
  }
}
if (!OrderRequest.associations || !OrderRequest.associations.images) {
  if (typeof OrderRequest === 'function' && typeof OrderRequest.hasMany === 'function' && typeof OrderRequestImage === 'function') {
    OrderRequest.hasMany(OrderRequestImage, { foreignKey: 'request_id', as: 'images' });
  }
}
if (!CustomerOrder.associations || !CustomerOrder.associations.inspectionImages) {
  if (typeof CustomerOrder === 'function' && typeof CustomerOrder.hasMany === 'function' && typeof CustomerOrderImage === 'function') {
    CustomerOrder.hasMany(CustomerOrderImage, { foreignKey: 'order_id', as: 'inspectionImages' });
    CustomerOrderImage.belongsTo(CustomerOrder, { foreignKey: 'order_id', as: 'order' });
  }
}

/**
 * Tự động sinh mã đơn hàng tiếp theo (vd ORD-20261028-0001)
 */
async function generateNextOrderCode() {
  const today = new Date();
  const dateStr =
    today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');
  const prefix = `ORD-${dateStr}-`;

  const latest = await CustomerOrder.findOne({
    where: { order_code: { [Op.like]: `${prefix}%` } },
    order: [['order_id', 'DESC']],
    attributes: ['order_code'],
    raw: true,
  });

  if (!latest || !latest.order_code) {
    return `${prefix}0001`;
  }

  const parts = latest.order_code.split('-');
  const seq = parseInt(parts[parts.length - 1], 10);
  const nextSeq = isNaN(seq) ? 1 : seq + 1;
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Tạo đơn hàng từ hợp đồng đã ký
 */
async function createOrderFromContract(contractId, { assignedTo, createBy } = {}) {
  const transaction = await sequelize.transaction();
  try {
    const contract = await Contract.findByPk(contractId, {
      include: [
        {
          model: ContractItem,
          as: 'items',
        },
      ],
      transaction,
    });

    if (!contract) {
      throw new Error('Không tìm thấy hợp đồng yêu cầu.');
    }

    if (contract.status !== 'SIGNED') {
      throw new Error(`Hợp đồng chưa được ký (trạng thái hiện tại: ${contract.status}). Vui lòng chốt và ký hợp đồng trước.`);
    }

    // Kiểm tra hợp đồng đã có đơn hàng chưa
    const existingOrder = await CustomerOrder.findOne({
      where: { contract_id: contractId },
      transaction,
    });

    if (existingOrder) {
      throw new Error(`Hợp đồng này đã được tạo đơn hàng (${existingOrder.order_code}).`);
    }

    // Kiểm tra & trừ tồn kho với sản phẩm hàng sẵn (READY)
    for (const item of contract.items) {
      if (item.product_id) {
        const prod = await Product.findByPk(item.product_id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!prod) {
          throw new Error(`Sản phẩm "${item.item_name}" không tìm thấy trong cơ sở dữ liệu.`);
        }

        const currentStock = Number(prod.stock_quantity) || 0;
        const currentHold = Number(prod.hold_quantity) || 0;

        // Nếu sản phẩm đã được giữ chỗ trong hợp đồng/yêu cầu thì số lượng khả dụng kiểm tra là currentStock.
        // Nếu chưa được giữ chỗ thì số lượng khả dụng = currentStock - currentHold.
        const isAlreadyHeld = Boolean(contract.request_id || currentHold >= item.quantity);
        const availableStock = isAlreadyHeld ? currentStock : Math.max(0, currentStock - currentHold);

        if (availableStock < item.quantity) {
          throw new Error(
            `Sản phẩm "${item.item_name}" trong kho hiện chỉ còn ${availableStock}, không đủ để xuất ${item.quantity}.`
          );
        }

        // Cập nhật đồng thời tồn kho thực tế và số lượng giữ chỗ trong 1 câu lệnh để không vi phạm chk_product_hold (hold_quantity <= stock_quantity)
        const holdToDeduct = Math.min(currentHold, item.quantity);
        const newStock = Math.max(0, currentStock - item.quantity);
        const newHold = Math.max(0, currentHold - holdToDeduct);

        await prod.update(
          {
            stock_quantity: newStock,
            hold_quantity: newHold,
          },
          { transaction }
        );
      }
    }

    const orderCode = await generateNextOrderCode();

    const order = await CustomerOrder.create(
      {
        order_code: orderCode,
        order_type: contract.contract_type || 'READY',
        contract_id: contract.contract_id,
        customer_account_id: contract.customer_account_id || null,
        contact_name: contract.customer_name,
        contact_phone: contract.customer_phone,
        delivery_address: contract.customer_address || null,
        total_amount: contract.total_amount,
        deposit_amount: contract.deposit_amount,
        paid_amount: contract.deposit_amount, // Ban đầu đã thu cọc
        status: 'CONFIRMED', // Hàng sẵn tại quầy chuyển ngay sang CONFIRMED
        expected_date: contract.delivery_date || null,
        assigned_to: assignedTo || null,
        note: contract.note || null,
        createby: createBy || null,
      },
      { transaction }
    );

    const orderItemsData = contract.items.map((it) => {
      const prod = it.product ? (it.product.get ? it.product.get({ plain: true }) : it.product) : null;
      const len = it.length_cm ?? prod?.length_cm ?? null;
      const wid = it.width_cm ?? prod?.width_cm ?? null;
      const hei = it.height_cm ?? prod?.height_cm ?? null;
      return {
        order_id: order.order_id,
        contract_item_id: it.contract_item_id,
        product_id: it.product_id,
        item_name: it.item_name,
        description: it.description,
        category_id: it.category_id,
        room_id: it.room_id,
        material_id: it.material_id,
        color_id: it.color_id,
        length_cm: len != null ? Number(len) : null,
        width_cm: wid != null ? Number(wid) : null,
        height_cm: hei != null ? Number(hei) : null,
        quantity: it.quantity,
        unit_price: it.unit_price,
        createby: createBy || null,
      };
    });

    await CustomerOrderItem.bulkCreate(orderItemsData, { transaction });

    await transaction.commit();

    return findOrderById(order.order_id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

/**
 * Tạo đơn hàng bán lẻ trực tiếp tại quầy (KHÔNG qua hợp đồng)
 * Chỉ áp dụng cho hàng có sẵn (READY) có tổng giá trị <= DIRECT_ORDER_MAX_AMOUNT (10.000.000 VNĐ)
 */
async function createDirectOrder({
  customerAccountId = null,
  customerName,
  customerPhone,
  customerAddress = null,
  depositAmount = 0,
  deliveryDate = null,
  note = null,
  items = [],
  assignedTo = null,
  createBy = null,
} = {}) {
  const transaction = await sequelize.transaction();
  try {
    if (!Array.isArray(items) || items.length === 0) {
      const err = new Error('Đơn hàng phải có ít nhất một sản phẩm được chọn.');
      err.statusCode = 400;
      throw err;
    }

    if (customerAccountId) {
      const customerExists = await UserAccount.findByPk(customerAccountId, { transaction });
      if (!customerExists) {
        const err = new Error(`Tài khoản khách hàng (ID ${customerAccountId}) không tồn tại trong hệ thống.`);
        err.statusCode = 404;
        throw err;
      }
    }

    const qtyByProductId = new Map();
    for (const item of items) {
      const pid = Number(item.product_id || item.productId);
      const qty = Number(item.quantity);
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) {
        const err = new Error('Thông tin sản phẩm hoặc số lượng không hợp lệ.');
        err.statusCode = 400;
        throw err;
      }
      qtyByProductId.set(pid, (qtyByProductId.get(pid) || 0) + qty);
    }

    // Lock từng sản phẩm theo thứ tự ID tăng dần để tránh deadlock
    const sortedProductIds = Array.from(qtyByProductId.keys()).sort((a, b) => a - b);
    const productMap = new Map();
    for (const pid of sortedProductIds) {
      const prod = await Product.findByPk(pid, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!prod) {
        const err = new Error(`Sản phẩm ID ${pid} không tồn tại.`);
        err.statusCode = 404;
        throw err;
      }
      if (prod.status !== 'ACTIVE') {
        const err = new Error(`Sản phẩm "${prod.product_name}" hiện không còn kinh doanh.`);
        err.statusCode = 400;
        throw err;
      }

      const neededQty = qtyByProductId.get(pid) || 0;
      const currentStock = Number(prod.stock_quantity) || 0;
      const currentHold = Number(prod.hold_quantity) || 0;
      const availableStock = Math.max(0, currentStock - currentHold);

      if (availableStock < neededQty) {
        const err = new Error(
          `Sản phẩm "${prod.product_name}" trong kho hiện chỉ còn ${availableStock}, không đủ để xuất ${neededQty}.`
        );
        err.statusCode = 409;
        throw err;
      }

      productMap.set(pid, prod);
    }

    let calculatedTotal = 0;
    const orderItemsDraft = items.map((item) => {
      const pid = Number(item.product_id || item.productId);
      const qty = Number(item.quantity);
      const prod = productMap.get(pid);
      const unitPrice =
        item.unit_price !== undefined && item.unit_price !== null
          ? Math.round(Number(item.unit_price))
          : Math.round(Number(prod.price) || 0);

      if (isNaN(unitPrice) || unitPrice <= 0) {
        const err = new Error(`Đơn giá sản phẩm "${prod.product_name}" không hợp lệ.`);
        err.statusCode = 400;
        throw err;
      }

      calculatedTotal += qty * unitPrice;
      return {
        contract_item_id: null,
        product_id: prod.product_id,
        item_name: prod.product_name,
        description: item.description || prod.description || null,
        category_id: prod.category_id || null,
        room_id: prod.room_id || null,
        material_id: prod.material_id || null,
        color_id: prod.color_id || null,
        length_cm: prod.length_cm != null ? Number(prod.length_cm) : null,
        width_cm: prod.width_cm != null ? Number(prod.width_cm) : null,
        height_cm: prod.height_cm != null ? Number(prod.height_cm) : null,
        quantity: qty,
        unit_price: unitPrice,
        createby: createBy || null,
      };
    });

    if (calculatedTotal <= 0) {
      const err = new Error('Tổng giá trị đơn hàng phải lớn hơn 0.');
      err.statusCode = 400;
      throw err;
    }

    if (calculatedTotal > DIRECT_ORDER_MAX_AMOUNT) {
      const err = new Error(
        `Đơn hàng trên ${DIRECT_ORDER_MAX_AMOUNT.toLocaleString('vi-VN')} VNĐ bắt buộc phải lập và ký hợp đồng trước khi tạo đơn.`
      );
      err.statusCode = 400;
      throw err;
    }

    const finalDeposit = depositAmount !== undefined && depositAmount !== null
      ? Math.round(Number(depositAmount))
      : 0;
    if (isNaN(finalDeposit) || finalDeposit < 0 || finalDeposit > calculatedTotal) {
      const err = new Error('Số tiền thanh toán trước không hợp lệ hoặc vượt quá tổng đơn hàng.');
      err.statusCode = 400;
      throw err;
    }

    // Trừ stock_quantity trực tiếp (không động vào hold_quantity của các hợp đồng/yêu cầu khác)
    for (const pid of sortedProductIds) {
      const prod = productMap.get(pid);
      const neededQty = qtyByProductId.get(pid) || 0;
      const currentStock = Number(prod.stock_quantity) || 0;
      await prod.update(
        { stock_quantity: Math.max(0, currentStock - neededQty) },
        { transaction }
      );
    }

    const orderCode = await generateNextOrderCode();

    const order = await CustomerOrder.create(
      {
        order_code: orderCode,
        order_type: 'READY',
        contract_id: null,
        customer_account_id: customerAccountId || null,
        contact_name: customerName,
        contact_phone: customerPhone,
        delivery_address: customerAddress || null,
        total_amount: calculatedTotal,
        deposit_amount: finalDeposit,
        paid_amount: finalDeposit,
        status: 'CONFIRMED',
        expected_date: deliveryDate || null,
        assigned_to: assignedTo || null,
        note: note || null,
        createby: createBy || null,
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

    await transaction.commit();
    return findOrderById(order.order_id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

function buildOrderItemProductInclude({ extraAttributes = [], required = undefined } = {}) {
  const attributes = ['product_id', 'product_code', 'product_name', 'product_type', ...extraAttributes];
  const nestedIncludes = [];

  if (Product.associations?.setItems && typeof ProductSetItem === 'function') {
    const itemProdIncludes = [];
    if (Product.associations?.material) {
      itemProdIncludes.push({
        model: ProductMaterial,
        as: 'material',
        attributes: ['material_name'],
        required: false,
      });
    }
    if (Product.associations?.color) {
      itemProdIncludes.push({
        model: ProductColor,
        as: 'color',
        attributes: ['color_name', 'hex_value'],
        required: false,
      });
    }

    nestedIncludes.push({
      model: ProductSetItem,
      as: 'setItems',
      required: false,
      include: [
        {
          model: Product,
          as: 'itemProduct',
          attributes: [
            'product_id',
            'product_code',
            'product_name',
            'description',
            'length_cm',
            'width_cm',
            'height_cm',
            'image_url',
          ],
          ...(itemProdIncludes.length > 0 ? { include: itemProdIncludes } : {}),
        },
      ],
    });
  }

  return {
    model: Product,
    as: 'product',
    attributes,
    ...(required !== undefined ? { required } : {}),
    ...(nestedIncludes.length > 0 ? { include: nestedIncludes } : {}),
  };
}

/**
 * Tìm đơn hàng theo ID
 */
async function findOrderById(orderId) {
  const itemInclude = [];
  if (CustomerOrderItem.associations?.product) {
    itemInclude.push(buildOrderItemProductInclude({ extraAttributes: ['price', 'image_url'] }));
  }
  if (CustomerOrderItem.associations?.category) {
    itemInclude.push({ model: ProductCategory, as: 'category', attributes: ['category_id', 'category_name'] });
  }
  if (CustomerOrderItem.associations?.room) {
    itemInclude.push({ model: ProductRoom, as: 'room', attributes: ['room_id', 'room_name'] });
  }
  if (CustomerOrderItem.associations?.material) {
    itemInclude.push({ model: ProductMaterial, as: 'material', attributes: ['material_id', 'material_name'] });
  }
  if (CustomerOrderItem.associations?.color) {
    itemInclude.push({ model: ProductColor, as: 'color', attributes: ['color_id', 'color_name', 'hex_value'] });
  }
  if (CustomerOrderItem.associations?.contractItem) {
    itemInclude.push({ model: ContractItem, as: 'contractItem', attributes: ['contract_item_id', 'request_item_id'] });
  }

  let order;
  try {
    order = await CustomerOrder.findByPk(orderId, {
      include: [
        {
          model: Contract,
          as: 'contract',
        },
        {
          model: CustomerOrderItem,
          as: 'items',
          include: itemInclude,
        },
        {
          model: UserAccount,
          as: 'staff',
          attributes: ['user_account_id', 'full_name', 'email', 'phone_number'],
        },
        ...(CustomerOrder.associations?.inspectionImages
          ? [
            {
              model: CustomerOrderImage,
              as: 'inspectionImages',
              required: false,
            },
          ]
          : []),
      ],
    });
  } catch (_err) {
    // Fallback nếu bảng customer_order_image chưa được tạo trong MySQL
    order = await CustomerOrder.findByPk(orderId, {
      include: [
        {
          model: Contract,
          as: 'contract',
        },
        {
          model: CustomerOrderItem,
          as: 'items',
          include: itemInclude,
        },
        {
          model: UserAccount,
          as: 'staff',
          attributes: ['user_account_id', 'full_name', 'email', 'phone_number'],
        },
      ],
    });
  }

  if (
    order &&
    order.contract &&
    order.contract.request_id &&
    typeof OrderRequest === 'function' &&
    typeof OrderRequest.findByPk === 'function'
  ) {
    try {
      const reqInclude = [];
      if (OrderRequest.associations?.items) {
        const reqItemInclude = OrderRequestItem.associations?.images
          ? [{ model: OrderRequestImage, as: 'images', required: false }]
          : [];
        reqInclude.push({
          model: OrderRequestItem,
          as: 'items',
          required: false,
          include: reqItemInclude,
        });
      }
      if (OrderRequest.associations?.images) {
        reqInclude.push({
          model: OrderRequestImage,
          as: 'images',
          where: { request_item_id: null },
          required: false,
        });
      }

      const requestDetail = await OrderRequest.findByPk(order.contract.request_id, {
        include: reqInclude,
      });
      if (requestDetail) {
        if (typeof order.setDataValue === 'function') {
          order.setDataValue('requestDetail', requestDetail);
        } else {
          order.requestDetail = requestDetail;
        }
      }
    } catch (err) {
      console.warn('[CustomerOrderModel.findOrderById] Không thể tải kèm hồ sơ thiết kế gốc:', err.message);
    }
  }

  if (order) await markOrdersWithProductionOrder([order]);
  return order;
}

/**
 * Đánh dấu đơn đã có lệnh gia công chưa hủy (đơn CONFIRMED đang chờ thợ tiếp nhận)
 */
async function markOrdersWithProductionOrder(orders = []) {
  if (orders.length === 0 || typeof sequelize?.query !== 'function') return;
  try {
    const [rows] = await sequelize.query(
      "SELECT DISTINCT order_id FROM production_order WHERE order_id IN (:orderIds) AND status <> 'CANCELLED'",
      { replacements: { orderIds: orders.map((o) => o.order_id) } }
    );
    const orderIds = new Set(rows.map((r) => String(r.order_id)));
    orders.forEach((order) => {
      const hasProductionOrder = orderIds.has(String(order.order_id));
      if (typeof order.setDataValue === 'function') {
        order.setDataValue('hasProductionOrder', hasProductionOrder);
      } else {
        order.hasProductionOrder = hasProductionOrder;
      }
    });
  } catch (err) {
    console.warn('[markOrdersWithProductionOrder] Không thể truy vấn production_order:', err.message);
  }
}

/**
 * Tìm đơn hàng theo mã đơn
 */
async function findOrderByCode(orderCode) {
  if (!orderCode) return null;
  return CustomerOrder.findOne({
    where: { order_code: orderCode.trim() },
    include: [
      {
        model: CustomerOrderItem,
        as: 'items',
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['product_id', 'product_code', 'product_name', 'price', 'image_url'],
          },
        ],
      },
    ],
  });
}

/**
 * Tìm đơn hàng theo ID hợp đồng
 */
async function findOrderByContractId(contractId) {
  if (!contractId) return null;
  return CustomerOrder.findOne({
    where: { contract_id: contractId },
    include: [
      {
        model: CustomerOrderItem,
        as: 'items',
      },
    ],
  });
}

/**
 * Lấy danh sách đơn hàng có phân trang, lọc và tìm kiếm
 */
async function getOrdersWithPagination({
  page = 1,
  limit = 10,
  status,
  order_type,
  search,
  search_by,
  order_code,
  customer_name,
  sort = 'NEWEST',
  excludeCancelled = false,
} = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;

  if (excludeCancelled && status === 'CANCELLED') {
    return {
      orders: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: pageNum,
      itemsPerPage: limitNum,
    };
  }

  const whereClause = {};
  if (status && status !== 'ALL') {
    whereClause.status = status;
  } else if (excludeCancelled) {
    whereClause.status = { [Op.ne]: 'CANCELLED' };
  }
  if (order_type && order_type !== 'ALL') {
    whereClause.order_type = order_type;
  }

  // 1. Tìm kiếm cụ thể theo trường
  if (order_code && order_code.trim()) {
    whereClause.order_code = { [Op.like]: `%${order_code.trim()}%` };
  }
  if (customer_name && customer_name.trim()) {
    whereClause.contact_name = { [Op.like]: `%${customer_name.trim()}%` };
  }

  // 2. Tìm kiếm từ ô search chung
  if (search && search.trim() && !order_code && !customer_name) {
    const trimmed = search.trim();
    if (search_by === 'ORDER_CODE') {
      whereClause.order_code = { [Op.like]: `%${trimmed}%` };
    } else if (search_by === 'CUSTOMER_NAME') {
      whereClause.contact_name = { [Op.like]: `%${trimmed}%` };
    } else if (search_by === 'PHONE') {
      whereClause.contact_phone = { [Op.like]: `%${trimmed}%` };
    } else {
      whereClause[Op.or] = [
        { order_code: { [Op.like]: `%${trimmed}%` } },
        { contact_name: { [Op.like]: `%${trimmed}%` } },
        { contact_phone: { [Op.like]: `%${trimmed}%` } },
      ];
    }
  }

  let orderOptions = [['order_id', 'DESC']];
  if (sort === 'OLDEST') orderOptions = [['order_id', 'ASC']];
  else if (sort === 'AMOUNT_DESC') orderOptions = [['total_amount', 'DESC']];
  else if (sort === 'AMOUNT_ASC') orderOptions = [['total_amount', 'ASC']];

  const { rows, count } = await CustomerOrder.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: Contract,
        as: 'contract',
        attributes: ['contract_id', 'contract_code'],
      },
      {
        model: CustomerOrderItem,
        as: 'items',
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['product_id', 'product_code', 'product_name', 'image_url'],
          },
        ],
      },
      {
        model: UserAccount,
        as: 'staff',
        attributes: ['user_account_id', 'full_name'],
      },
      ...(CustomerOrder.associations?.inspectionImages
        ? [
          {
            model: CustomerOrderImage,
            as: 'inspectionImages',
            required: false,
          },
        ]
        : []),
    ],
    order: orderOptions,
    limit: limitNum,
    offset,
    distinct: true,
  });

  await markOrdersWithProductionOrder(rows);

  const normalizedRows = (rows || []).map((row) => {
    if (row && ['CONFIRMED', 'ASSIGNED'].includes(row.status)) {
      if (typeof row.setDataValue === 'function') {
        row.setDataValue('status', 'IN_PRODUCTION');
      }
      row.status = 'IN_PRODUCTION';
    }
    return row;
  });

  return {
    orders: normalizedRows,
    totalItems: count,
    totalPages: Math.ceil(count / limitNum) || 1,
    currentPage: pageNum,
    itemsPerPage: limitNum,
  };
}

/**
 * Lấy danh sách đơn hàng thuộc về một tài khoản khách hàng.
 */
async function getCustomerOrdersWithPagination(customerAccountId, { page = 1, limit = 10 } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;
  const rowsNeeded = offset + limitNum;

  const [ordersResult, requestsResult] = await Promise.all([
    CustomerOrder.findAndCountAll({
      where: { customer_account_id: customerAccountId },
      include: [
        {
          model: Contract,
          as: 'contract',
          attributes: ['contract_id', 'contract_code'],
        },
        {
          model: CustomerOrderItem,
          as: 'items',
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['product_id', 'product_code', 'product_name', 'image_url'],
            },
          ],
        },
      ],
      order: [['createdate', 'DESC'], ['order_id', 'DESC']],
      limit: rowsNeeded,
      offset: 0,
      distinct: true,
    }),
    OrderRequest.findAndCountAll({
      where: {
        customer_account_id: customerAccountId,
        status: { [Op.ne]: 'CONVERTED' },
      },
      include: [{ model: OrderRequestItem, as: 'items' }],
      order: [['createdate', 'DESC'], ['request_id', 'DESC']],
      limit: rowsNeeded,
      offset: 0,
      distinct: true,
    }),
  ]);

  const records = [
    ...ordersResult.rows.map((record) => ({ recordType: 'ORDER', record })),
    ...requestsResult.rows.map((record) => ({ recordType: 'REQUEST', record })),
  ].sort((a, b) => {
    const dateDifference =
      new Date(b.record.createdate).getTime() - new Date(a.record.createdate).getTime();
    if (dateDifference !== 0) return dateDifference;
    return String(b.recordType).localeCompare(String(a.recordType));
  });
  const count = ordersResult.count + requestsResult.count;

  return {
    orders: records.slice(offset, offset + limitNum),
    totalItems: count,
    totalPages: Math.ceil(count / limitNum) || 1,
    currentPage: pageNum,
    itemsPerPage: limitNum,
  };
}

/**
 * Chỉ tìm đơn hàng nếu đơn đó thuộc về tài khoản khách hàng đang đăng nhập.
 */
async function findCustomerOrderById(orderId, customerAccountId) {
  return CustomerOrder.findOne({
    where: { order_id: orderId, customer_account_id: customerAccountId },
    include: [
      {
        model: Contract,
        as: 'contract',
      },
      {
        model: CustomerOrderItem,
        as: 'items',
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['product_id', 'product_code', 'product_name', 'price', 'image_url'],
          },
        ],
      },
      {
        model: UserAccount,
        as: 'staff',
        attributes: ['user_account_id', 'full_name'],
      },
      ...(CustomerOrder.associations?.inspectionImages
        ? [
          {
            model: CustomerOrderImage,
            as: 'inspectionImages',
            required: false,
          },
        ]
        : []),
    ],
  });
}

async function findCustomerOrderRequestById(requestId, customerAccountId) {
  return OrderRequest.findOne({
    where: {
      request_id: requestId,
      customer_account_id: customerAccountId,
      status: { [Op.ne]: 'CONVERTED' },
    },
    include: [{ model: OrderRequestItem, as: 'items' }],
  });
}

// ============================================================
// Các hàm bổ sung cho Manage Order (Owner / Sales)
// ============================================================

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

const ALLOWED_NEXT_STATUSES = {
  NEW: ['CONFIRMED', 'ASSIGNED'],
  CONFIRMED: ['IN_PRODUCTION', 'IN_PROGRESS'],
  ASSIGNED: ['IN_PRODUCTION', 'IN_PROGRESS'],
  IN_PRODUCTION: ['UNDER_INSPECTION', 'PENDING_APPROVAL'],
  IN_PROGRESS: ['UNDER_INSPECTION', 'PENDING_APPROVAL'],
  PROCESSING: ['UNDER_INSPECTION'],
  UNDER_INSPECTION: ['READY_TO_DELIVER', 'IN_PRODUCTION', 'IN_PROGRESS'],
  PENDING_APPROVAL: ['READY_TO_DELIVER', 'IN_PRODUCTION', 'IN_PROGRESS'],
  READY_TO_DELIVER: ['COMPLETED', 'DELIVERING'],
  DELIVERING: ['COMPLETED', 'READY_TO_DELIVER'],
};

const NEXT_ORDER_STATUS = {
  NEW: 'CONFIRMED',
  CONFIRMED: 'IN_PRODUCTION',
  IN_PRODUCTION: 'UNDER_INSPECTION',
  PROCESSING: 'UNDER_INSPECTION',
  UNDER_INSPECTION: 'READY_TO_DELIVER',
  READY_TO_DELIVER: 'COMPLETED',
  DELIVERING: 'COMPLETED',
};

/**
 * Đơn hàng được tạo sau khi ký hợp đồng nên không hỗ trợ hủy
 */
async function cancelOrder() {
  throw new Error('Đơn hàng đã ký hợp đồng không thể hủy.');
}

/**
 * Cập nhật trạng thái đơn hàng (Owner)
 * Các trạng thái hợp lệ: NEW, CONFIRMED, IN_PRODUCTION, COMPLETED
 */
async function updateOrderStatus(orderId, newStatus, { updatedBy } = {}) {
  const normalizedStatus = newStatus === 'PROCESSING' ? 'IN_PRODUCTION' : newStatus;
  if (normalizedStatus === 'CANCELLED') {
    throw new Error('Đơn hàng đã ký hợp đồng không thể hủy.');
  }
  if (!VALID_STATUSES.includes(normalizedStatus)) {
    throw new Error(`Trạng thái "${newStatus}" không hợp lệ. Các trạng thái hợp lệ: ${VALID_STATUSES.join(', ')}.`);
  }

  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  if (order.status === 'CANCELLED') {
    throw new Error('Không thể cập nhật trạng thái đơn hàng đã bị hủy.');
  }
  if (order.status === 'COMPLETED') {
    throw new Error('Không thể cập nhật trạng thái đơn hàng đã hoàn thành.');
  }
  if (order.status === normalizedStatus) {
    throw new Error(`Đơn hàng đã ở trạng thái "${normalizedStatus}".`);
  }

  const allowed = ALLOWED_NEXT_STATUSES[order.status];
  if (allowed && !allowed.includes(normalizedStatus)) {
    throw new Error(`Không thể chuyển từ trạng thái "${order.status}" sang "${normalizedStatus}". Trạng thái kế tiếp hợp lệ: ${allowed.join(', ')}.`);
  }

  const updateData = { status: normalizedStatus, modifieby: updatedBy || null };
  if (normalizedStatus === 'COMPLETED') {
    updateData.delivered_date = new Date();
  }

  await order.update(updateData);

  if (normalizedStatus === 'COMPLETED') {
    await syncProductionOrderStatusByOrderId(orderId, 'COMPLETED', {
      updatedBy,
      setCompletedDate: true,
    });
  } else if (normalizedStatus === 'IN_PRODUCTION') {
    await syncProductionOrderStatusByOrderId(orderId, 'IN_PROGRESS', {
      updatedBy,
      allowedCurrentStatuses: ['ASSIGNED', 'SUBMITTED'],
    });
  }

  return findOrderById(orderId);
}


/**
 * Owner phân công Leader phụ trách đơn hàng
 */
async function assignLeaderToCustomerOrder(orderId, leaderId, { assignedBy, staffId, note } = {}) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  if (order.status !== 'CONFIRMED' && order.status !== 'IN_PRODUCTION' && order.status !== 'NEW') {
    throw new Error('Chỉ có thể phân công Tổ trưởng khi đơn hàng ở trạng thái MỚI, ĐÃ XÁC NHẬN hoặc ĐANG SẢN XUẤT.');
  }

  // Kiểm tra tài khoản leader
  const leader = await UserAccount.findByPk(leaderId);
  if (!leader) {
    throw new Error('Không tìm thấy tài khoản Tổ trưởng.');
  }

  let staff = null;
  if (staffId && String(staffId) !== String(leaderId)) {
    staff = await UserAccount.findByPk(staffId);
  }

  const assignmentNoteParts = [];
  if (order.note) assignmentNoteParts.push(order.note);

  const assignDetails = [`Tổ trưởng: ${leader.full_name}`];
  if (staff) {
    assignDetails.push(`Thợ/Kỹ thuật: ${staff.full_name}`);
  }
  if (note && String(note).trim()) {
    assignDetails.push(`Chỉ đạo: ${String(note).trim()}`);
  }
  assignmentNoteParts.push(`[Phân công SX]: ${assignDetails.join(' | ')}`);

  let updatedNote = assignmentNoteParts.join('\n');
  if (updatedNote.length > 490) {
    updatedNote = updatedNote.slice(-490);
  }

  const updatePayload = {
    assigned_to: leaderId,
    note: updatedNote,
    modifieby: assignedBy || null,
  };
  // Khi phân công từ CONFIRMED, tự động chuyển sang IN_PRODUCTION
  if (order.status === 'CONFIRMED') {
    updatePayload.status = 'IN_PRODUCTION';
  }

  await order.update(updatePayload);

  await syncProductionOrderStatusByOrderId(orderId, 'IN_PROGRESS', {
    updatedBy: assignedBy,
    allowedCurrentStatuses: ['ASSIGNED'],
  });

  return findOrderById(orderId);
}

/**
 * Đồng bộ trạng thái lệnh gia công (production_order) theo tiến độ đơn hàng liên kết
 */
async function syncProductionOrderStatusByOrderId(
  orderId,
  newPoStatus,
  { updatedBy, allowedCurrentStatuses, setCompletedDate = false } = {}
) {
  if (!orderId || !newPoStatus || typeof sequelize?.query !== 'function') return;
  try {
    const sets = ['status = :newStatus', 'modifiedate = NOW()'];
    const replacements = { orderId, newStatus: newPoStatus };
    if (updatedBy) {
      sets.push('modifieby = :updatedBy');
      replacements.updatedBy = String(updatedBy);
    }
    if (setCompletedDate) {
      sets.push('completed_date = COALESCE(completed_date, CURDATE())');
    } else if (newPoStatus === 'IN_PROGRESS' || newPoStatus === 'SUBMITTED') {
      sets.push('completed_date = NULL');
    }

    let whereClause = 'order_id = :orderId';
    if (Array.isArray(allowedCurrentStatuses) && allowedCurrentStatuses.length > 0) {
      whereClause += ' AND status IN (:allowedCurrentStatuses)';
      replacements.allowedCurrentStatuses = allowedCurrentStatuses;
    } else {
      whereClause += " AND status <> 'CANCELLED'";
    }

    await sequelize.query(`UPDATE production_order SET ${sets.join(', ')} WHERE ${whereClause}`, {
      replacements,
    });
  } catch (err) {
    console.warn('[syncProductionOrderStatusByOrderId] Không thể đồng bộ production_order:', err.message);
  }
}

/**
 * Helper kiểm tra quyền của Tổ trưởng đối với đơn hàng:
 * Hợp lệ nếu order.assigned_to === leaderId HOẶC order đó có lệnh gia công chưa hủy phân công cho leaderId
 */
async function verifyLeaderOrderPermission(order, leaderId) {
  if (!order) return false;
  if (order.assigned_to && String(order.assigned_to) === String(leaderId)) {
    return true;
  }
  try {
    const [poRows] = await sequelize.query(
      "SELECT production_id FROM production_order WHERE order_id = :orderId AND assigned_to = :leaderId AND status <> 'CANCELLED' LIMIT 1",
      { replacements: { orderId: order.order_id, leaderId } }
    );
    if (Array.isArray(poRows) && poRows.length > 0) {
      await order.update({ assigned_to: leaderId });
      return true;
    }
  } catch {
    // fallback
  }
  return false;
}

/**
 * Leader tiếp nhận đơn hàng vào sản xuất
 */
async function leaderAcceptOrder(orderId, leaderId) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  const isAllowed = await verifyLeaderOrderPermission(order, leaderId);
  if (!isAllowed) {
    throw new Error('Bạn không được phân công phụ trách đơn hàng này.');
  }
  if (order.status !== 'CONFIRMED') {
    throw new Error('Chỉ có thể tiếp nhận đơn hàng đang ở trạng thái Chờ tiếp nhận (CONFIRMED).');
  }

  await order.update({
    status: 'IN_PRODUCTION',
    assigned_to: leaderId,
    modifieby: String(leaderId),
  });

  await syncProductionOrderStatusByOrderId(orderId, 'IN_PROGRESS', {
    updatedBy: leaderId,
    allowedCurrentStatuses: ['ASSIGNED'],
  });

  return findOrderById(orderId);
}

/**
 * Leader cập nhật tiến độ / ghi chú xưởng
 */
async function leaderUpdateProgress(orderId, leaderId, { note, isCompleted } = {}) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  const isAllowed = await verifyLeaderOrderPermission(order, leaderId);
  if (!isAllowed) {
    throw new Error('Bạn không có quyền cập nhật tiến độ cho đơn hàng này.');
  }
  if (order.status !== 'IN_PRODUCTION') {
    throw new Error('Chỉ có thể cập nhật tiến độ khi đơn đang ở trạng thái Đang gia công (IN_PRODUCTION).');
  }

  const dateStr = new Date().toLocaleDateString('vi-VN');
  let newLine;
  if (isCompleted === true) {
    newLine = `[PRODUCTION_DONE - ${dateStr}]: Tổ trưởng đánh dấu hoàn thành sản xuất${note ? '. ' + String(note).trim() : ''}`;
  } else {
    newLine = `[PRODUCTION_PENDING - ${dateStr}]: Chưa hoàn thành${note ? '. Ghi chú: ' + String(note).trim() : ''}`;
  }

  // Giữ tối đa 490 ký tự để không tràn DB
  const updatedNote = order.note
    ? `${order.note}\n${newLine}`.slice(-490)
    : newLine;

  await order.update({
    note: updatedNote,
    modifieby: String(leaderId),
  });

  await syncProductionOrderStatusByOrderId(orderId, 'IN_PROGRESS', {
    updatedBy: leaderId,
    allowedCurrentStatuses: ['ASSIGNED'],
  });

  return findOrderById(orderId);
}

/**
 * Leader hoàn thành sản xuất và gửi yêu cầu nghiệm thu lên Owner
 */
async function leaderSubmitInspection(orderId, leaderId, { note, images } = {}) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  const isAllowed = await verifyLeaderOrderPermission(order, leaderId);
  if (!isAllowed) {
    throw new Error('Bạn không có quyền gửi nghiệm thu đơn hàng này.');
  }
  if (!['IN_PRODUCTION', 'IN_PROGRESS', 'CONFIRMED', 'ASSIGNED'].includes(order.status)) {
    throw new Error('Chỉ có thể gửi nghiệm thu khi đơn hàng đang trong tiến trình sản xuất (IN_PRODUCTION).');
  }

  const noteParts = [];
  const cleanedExistingNote = stripInspectionImageTagsFromNote(order.note);
  if (cleanedExistingNote) noteParts.push(cleanedExistingNote);
  if (note && String(note).trim()) {
    noteParts.push(`[Gửi nghiệm thu]: ${String(note).trim()}`);
  }
  const rawImages = Array.isArray(images) ? images : (images ? [images] : []);
  const normalizedImgEntries = rawImages
    .map((img) => {
      if (typeof img === 'string') {
        return { imageUrl: img.trim(), orderItemId: null };
      }
      const rawUrl = img?.imageUrl || img?.image_url || img?.url || '';
      const rawItemId = img?.orderItemId ?? img?.order_item_id ?? null;
      const parsedItemId =
        rawItemId !== null && rawItemId !== undefined && rawItemId !== ''
          ? Number(rawItemId)
          : null;
      return {
        imageUrl: String(rawUrl).trim(),
        orderItemId: Number.isInteger(parsedItemId) && parsedItemId > 0 ? parsedItemId : null,
      };
    })
    .filter((entry) => entry.imageUrl);

  if (normalizedImgEntries.length > 0) {
    if (
      normalizedImgEntries.some(
        (entry) => entry.imageUrl.startsWith('data:') || entry.imageUrl.length > 500
      )
    ) {
      const err = new Error('Ảnh nghiệm thu phải là đường dẫn URL hợp lệ (tối đa 500 ký tự).');
      err.statusCode = 400;
      throw err;
    }

    let validOrderItemIds = null;
    if (
      normalizedImgEntries.some((entry) => entry.orderItemId !== null) &&
      typeof CustomerOrderItem === 'function' &&
      typeof CustomerOrderItem.findAll === 'function'
    ) {
      try {
        const orderItems = await CustomerOrderItem.findAll({
          where: { order_id: orderId },
          attributes: ['order_item_id'],
        });
        validOrderItemIds = new Set(orderItems.map((oi) => Number(oi.order_item_id)));
      } catch {
        validOrderItemIds = null;
      }
    }

    let savedToImageTable = false;
    // 1. Lưu vào bảng CustomerOrderImage (gắn theo từng order_item_id nếu có)
    try {
      if (typeof CustomerOrderImage === 'function') {
        // Xóa ảnh nghiệm thu cũ của lần nộp trước (nếu là nộp lại) để tránh trùng lặp
        await CustomerOrderImage.destroy({
          where: {
            order_id: orderId,
            image_type: 'INSPECTION',
          },
        });
        const imageRecords = normalizedImgEntries.map((entry, idx) => {
          const safeOrderItemId =
            entry.orderItemId && (!validOrderItemIds || validOrderItemIds.has(entry.orderItemId))
              ? entry.orderItemId
              : null;
          return {
            order_id: orderId,
            order_item_id: safeOrderItemId,
            image_url: entry.imageUrl,
            image_type: 'INSPECTION',
            sort_order: idx,
            createby: String(leaderId),
          };
        });
        await CustomerOrderImage.bulkCreate(imageRecords);
        savedToImageTable = true;
      }
    } catch (imgErr) {
      console.warn('[CustomerOrderModel.leaderSubmitInspection] Không thể lưu CustomerOrderImage:', imgErr.message);
    }

    // 2. Chỉ fallback vào note nếu không lưu được vào bảng CustomerOrderImage
    if (!savedToImageTable) {
      noteParts.push(`[Ảnh nghiệm thu]: ${normalizedImgEntries.map((e) => e.imageUrl).join(', ')}`);
    }
  }

  let updatedNote = noteParts.join('\n');
  if (updatedNote.length > 490) {
    updatedNote = updatedNote.slice(-490);
  }

  await order.update({
    status: 'UNDER_INSPECTION',
    note: updatedNote,
    modifieby: String(leaderId),
  });

  await syncProductionOrderStatusByOrderId(orderId, 'SUBMITTED', {
    updatedBy: leaderId,
    allowedCurrentStatuses: ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED'],
  });

  return findOrderById(orderId);
}

/**
 * Owner nghiệm thu sản phẩm
 * - passed = true: chuyển sang READY_TO_DELIVER (đã nghiệm thu đạt, chuyển về Sales để giao)
 * - passed = false: chuyển lại IN_PRODUCTION cho Leader làm lại kèm lý do
 */
async function ownerInspectOrder(orderId, { passed, rejectReason, inspectedBy } = {}) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  if (order.status !== 'UNDER_INSPECTION') {
    throw new Error('Đơn hàng hiện không ở trạng thái Chờ nghiệm thu (UNDER_INSPECTION).');
  }

  if (passed) {
    await order.update({
      status: 'READY_TO_DELIVER',
      modifieby: inspectedBy || null,
    });
    await syncProductionOrderStatusByOrderId(orderId, 'COMPLETED', {
      updatedBy: inspectedBy,
      setCompletedDate: true,
    });
  } else {
    if (!rejectReason || !String(rejectReason).trim()) {
      throw new Error('Vui lòng nhập lý do từ chối nghiệm thu để Tổ trưởng xử lý lại.');
    }
    const cleanedBaseNote = stripInspectionImageTagsFromNote(order.note);
    const rejectLine = `[Nghiệm thu KHÔNG ĐẠT - ${new Date().toLocaleDateString('vi-VN')}]: ${rejectReason}`;
    let updatedNote = cleanedBaseNote
      ? `${cleanedBaseNote}\n${rejectLine}`
      : rejectLine;
    if (updatedNote.length > 490) {
      updatedNote = updatedNote.slice(-490);
    }

    await order.update({
      status: 'IN_PRODUCTION',
      note: updatedNote,
      modifieby: inspectedBy || null,
    });
    await syncProductionOrderStatusByOrderId(orderId, 'IN_PROGRESS', {
      updatedBy: inspectedBy,
      allowedCurrentStatuses: ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED'],
    });
  }

  return findOrderById(orderId);
}

/**
 * Sales xác nhận bắt đầu giao hàng
 */
async function confirmDelivery(orderId, { deliveryAddress, deliveryDate, note, updatedBy } = {}) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  if (order.status !== 'READY_TO_DELIVER') {
    throw new Error('Chỉ có thể kích hoạt giao hàng khi sản phẩm đã được Owner nghiệm thu đạt (READY_TO_DELIVER).');
  }

  await order.update({
    status: 'DELIVERING',
    delivery_address: deliveryAddress || order.delivery_address,
    expected_date: deliveryDate || order.expected_date,
    note: note ? (order.note ? `${order.note}\n[Giao hàng]: ${note}` : note) : order.note,
    modifieby: updatedBy || null,
  });

  return findOrderById(orderId);
}

/**
 * Sales xác nhận giao hàng thành công & tất toán phần còn lại -> Chuyển sang COMPLETED
 */
async function completeDelivery(
  orderId,
  { updatedBy, settleRemaining = true, paymentNote } = {}
) {
  const order = await CustomerOrder.findByPk(orderId);
  if (!order) {
    throw new Error('Không tìm thấy đơn hàng.');
  }
  if (order.status !== 'DELIVERING' && order.status !== 'READY_TO_DELIVER') {
    throw new Error('Chỉ có thể hoàn tất khi đơn hàng đã sẵn sàng giao (READY_TO_DELIVER) hoặc đang giao hàng.');
  }

  const settlement = buildOrderSettlementUpdate(order, {
    settleRemaining,
    paymentNote,
  });

  if (!settlement.isValid) {
    throw new Error(settlement.error);
  }

  await order.update({
    status: 'COMPLETED',
    paid_amount: settlement.value.nextPaidAmount,
    delivered_date: new Date(),
    note: settlement.value.nextNote,
    modifieby: updatedBy || null,
  });

  await syncProductionOrderStatusByOrderId(orderId, 'COMPLETED', {
    updatedBy,
    setCompletedDate: true,
  });

  return findOrderById(orderId);
}

/**
 * Lấy danh sách đơn hàng được phân công cho Leader
 */
async function getOrdersForLeader(leaderId, { search, search_by, order_code, customer_name, status, page = 1, limit = 10 } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;

  // 1. Tìm thêm các đơn hàng được gán cho Leader thông qua bảng production_order
  let leaderOrderIds = [];
  try {
    const [poRows] = await sequelize.query(
      "SELECT DISTINCT order_id FROM production_order WHERE assigned_to = :leaderId AND order_id IS NOT NULL AND status <> 'CANCELLED'",
      { replacements: { leaderId } }
    );
    leaderOrderIds = (poRows || []).map((r) => r.order_id).filter(Boolean);

    // Tự động chuyển các đơn đã giao gia công từ trạng thái chờ tiếp nhận (CONFIRMED/ASSIGNED) sang IN_PRODUCTION
    if (leaderOrderIds.length > 0 && typeof CustomerOrder.update === 'function') {
      await CustomerOrder.update(
        { status: 'IN_PRODUCTION' },
        {
          where: {
            order_id: { [Op.in]: leaderOrderIds },
            status: { [Op.in]: ['CONFIRMED', 'ASSIGNED'] },
          },
        }
      );
      await sequelize.query(
        "UPDATE production_order SET status = 'IN_PROGRESS', modifiedate = NOW() WHERE order_id IN (:orderIds) AND status IN ('DRAFT', 'ASSIGNED')",
        { replacements: { orderIds: leaderOrderIds } }
      );
    }
  } catch (poErr) {
    console.warn('[getOrdersForLeader] Không thể truy vấn production_order:', poErr.message);
  }

  // 2. Điều kiện: hoặc customer_order.assigned_to = leaderId hoặc order_id được gán trong production_order
  const assignedCondition = leaderOrderIds.length > 0
    ? {
      [Op.or]: [
        { assigned_to: leaderId },
        { order_id: { [Op.in]: leaderOrderIds } },
      ],
    }
    : { assigned_to: leaderId };

  const whereClause = {
    ...assignedCondition,
  };

  const normalizedStatus = typeof status === 'string' ? status.trim().toUpperCase() : '';
  if (normalizedStatus && normalizedStatus !== 'ALL') {
    if (['IN_PRODUCTION', 'IN_PROGRESS', 'CONFIRMED', 'ASSIGNED'].includes(normalizedStatus)) {
      whereClause.status = { [Op.in]: ['IN_PRODUCTION', 'IN_PROGRESS', 'CONFIRMED', 'ASSIGNED'] };
    } else {
      whereClause.status = normalizedStatus;
    }
  }

  const andConditions = [];
  if (order_code && String(order_code).trim()) {
    andConditions.push({ order_code: { [Op.like]: `%${String(order_code).trim()}%` } });
  }
  if (customer_name && String(customer_name).trim()) {
    andConditions.push({ contact_name: { [Op.like]: `%${String(customer_name).trim()}%` } });
  }
  if (search && String(search).trim()) {
    const trimmed = String(search).trim();
    const by = typeof search_by === 'string' ? search_by.trim().toUpperCase() : 'ALL';
    if (by === 'PHONE') {
      andConditions.push({ contact_phone: { [Op.like]: `%${trimmed}%` } });
    } else if (by === 'ORDER_CODE') {
      andConditions.push({ order_code: { [Op.like]: `%${trimmed}%` } });
    } else if (by === 'CUSTOMER_NAME') {
      andConditions.push({ contact_name: { [Op.like]: `%${trimmed}%` } });
    } else {
      andConditions.push({
        [Op.or]: [
          { order_code: { [Op.like]: `%${trimmed}%` } },
          { contact_name: { [Op.like]: `%${trimmed}%` } },
          { contact_phone: { [Op.like]: `%${trimmed}%` } },
        ],
      });
    }
  }
  if (andConditions.length > 0) {
    whereClause[Op.and] = andConditions;
  }

  const { rows, count } = await CustomerOrder.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: Contract,
        as: 'contract',
        attributes: ['contract_id', 'contract_code', 'status', 'request_id'],
      },
      {
        model: CustomerOrderItem,
        as: 'items',
        include: [
          buildOrderItemProductInclude({ extraAttributes: ['image_url'], required: false }),
          { model: ProductCategory, as: 'category', attributes: ['category_id', 'category_name'], required: false },
          { model: ProductRoom, as: 'room', attributes: ['room_id', 'room_name'], required: false },
          { model: ProductMaterial, as: 'material', attributes: ['material_id', 'material_name'], required: false },
          { model: ProductColor, as: 'color', attributes: ['color_id', 'color_name'], required: false },
        ],
      },
    ],
    order: [['order_id', 'DESC']],
    limit: limitNum,
    offset,
    distinct: true,
  });

  const normalizedRows = (rows || []).map((row) => {
    if (row && ['CONFIRMED', 'ASSIGNED'].includes(row.status)) {
      if (typeof row.setDataValue === 'function') {
        row.setDataValue('status', 'IN_PRODUCTION');
      }
      row.status = 'IN_PRODUCTION';
    }
    return row;
  });

  return {
    orders: normalizedRows,
    totalItems: count,
    totalPages: Math.ceil(count / limitNum) || 1,
    currentPage: pageNum,
    itemsPerPage: limitNum,
  };
}

module.exports = {
  CustomerOrder,
  CustomerOrderImage,
  generateNextOrderCode,
  createOrderFromContract,
  createDirectOrder,
  findOrderById,
  findOrderByCode,
  findOrderByContractId,
  getOrdersWithPagination,
  getCustomerOrdersWithPagination,
  findCustomerOrderById,
  findCustomerOrderRequestById,
  cancelOrder,
  updateOrderStatus,
  VALID_STATUSES,
  NEXT_ORDER_STATUS,
  assignLeaderToCustomerOrder,
  verifyLeaderOrderPermission,
  leaderAcceptOrder,
  leaderSubmitInspection,
  ownerInspectOrder,
  confirmDelivery,
  completeDelivery,
  getOrdersForLeader,
};
