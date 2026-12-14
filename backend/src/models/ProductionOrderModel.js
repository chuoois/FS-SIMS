const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/sequelize');
const { UserAccount } = require('./userAccount.model');
const {
  normalizeProductionStatusFilter,
  resolveEffectiveProductionStatus,
  validatePlannedEndBeforeExpectedDate,
  rankWorkersByWorkload,
} = require('../utils/productionOrderValidator');

// Lazy-load CustomerOrder để tránh circular dependency
let _CustomerOrder = null;
function getCustomerOrder() {
  if (!_CustomerOrder) {
    _CustomerOrder = require('./CustomerOrderModel').CustomerOrder;
  }
  return _CustomerOrder;
}

let _CustomerOrderItem = null;
function getCustomerOrderItem() {
  if (!_CustomerOrderItem) {
    try {
      _CustomerOrderItem = require('./CustomerOrderItemModel').CustomerOrderItem;
    } catch (_e) {}
  }
  return _CustomerOrderItem;
}

let _ProductionOrderItem = null;
function getProductionOrderItem() {
  if (!_ProductionOrderItem) {
    try {
      _ProductionOrderItem = require('./ProductionOrderItemModel').ProductionOrderItem;
    } catch (_e) {}
  }
  return _ProductionOrderItem;
}

let _Product = null;
function getProduct() {
  if (!_Product) {
    try {
      _Product = require('./ProductModel').Product;
    } catch (_e) {}
  }
  return _Product;
}

const ProductionOrder = sequelize.define(
  'ProductionOrder',
  {
    production_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
    },
    production_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    production_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    order_id: {
      type: DataTypes.BIGINT,
      allowNull: true,
      references: { model: 'customer_order', key: 'order_id' },
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ASSIGNED',
    },
    planned_start: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    planned_end: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    completed_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    assigned_to: {
      type: DataTypes.BIGINT,
      allowNull: true,
      references: { model: 'user_account', key: 'user_account_id' },
    },
    note: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    createby: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    modifieby: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
  },
  {
    tableName: 'production_order',
    timestamps: true,
    createdAt: 'createdate',
    updatedAt: 'modifiedate',
    indexes: [
      { name: 'uk_production_order_code', unique: true, fields: ['production_code'] },
      { name: 'idx_production_order_order', unique: false, fields: ['order_id'] },
      { name: 'idx_production_order_status', unique: false, fields: ['status'] },
      { name: 'idx_production_order_assigned', unique: false, fields: ['assigned_to'] },
    ],
  }
);

// Setup safe associations
const isModel = (m) => typeof m === 'function' && typeof m.belongsTo === 'function';

if (isModel(ProductionOrder) && isModel(UserAccount)) {
  if (!ProductionOrder.associations || !ProductionOrder.associations.supervisor) {
    ProductionOrder.belongsTo(UserAccount, { foreignKey: 'assigned_to', as: 'supervisor' });
  }
}

// Setup CustomerOrder & ProductionOrderItem associations lazily to avoid circular deps
function setupAssociations() {
  try {
    const CustomerOrder = getCustomerOrder();
    const CustomerOrderItem = getCustomerOrderItem();
    const ProductionOrderItem = getProductionOrderItem();
    const Product = getProduct();

    if (isModel(ProductionOrder) && isModel(CustomerOrder)) {
      if (!ProductionOrder.associations || !ProductionOrder.associations.customerOrder) {
        ProductionOrder.belongsTo(CustomerOrder, { foreignKey: 'order_id', as: 'customerOrder' });
      }
    }

    if (isModel(ProductionOrder) && isModel(ProductionOrderItem)) {
      if (!ProductionOrder.associations || !ProductionOrder.associations.items) {
        ProductionOrder.hasMany(ProductionOrderItem, { foreignKey: 'production_id', as: 'items' });
      }
      if (isModel(CustomerOrderItem) && (!ProductionOrderItem.associations || !ProductionOrderItem.associations.orderItem)) {
        ProductionOrderItem.belongsTo(CustomerOrderItem, { foreignKey: 'order_item_id', as: 'orderItem' });
      }
      if (isModel(Product) && (!ProductionOrderItem.associations || !ProductionOrderItem.associations.product)) {
        ProductionOrderItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
      }
    }

    if (isModel(CustomerOrderItem) && isModel(Product) && (!CustomerOrderItem.associations || !CustomerOrderItem.associations.product)) {
      CustomerOrderItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
    }

    if (isModel(CustomerOrder) && isModel(CustomerOrderItem)) {
      if (!CustomerOrder.associations || !CustomerOrder.associations.items) {
        CustomerOrder.hasMany(CustomerOrderItem, { foreignKey: 'order_id', as: 'items' });
      }
    }
  } catch (_e) {
    // Ignore if not available (e.g. during test mocking)
  }
}

// Chạy khởi tạo ban đầu và trì hoãn 1 tick để phòng trường hợp model load tuần tự
setupAssociations();
setImmediate(setupAssociations);

/**
 * Tìm lệnh gia công theo ID
 */
async function findProductionOrderById(productionId) {
  setupAssociations();
  const include = [];
  if (isModel(UserAccount)) {
    include.push({
      model: UserAccount,
      as: 'supervisor',
      attributes: ['user_account_id', 'full_name', 'email', 'phone_number'],
    });
  }

  try {
    const CustomerOrder = getCustomerOrder();
    const CustomerOrderItem = getCustomerOrderItem();
    if (isModel(CustomerOrder)) {
      const orderInclude = [];
      if (isModel(CustomerOrderItem)) {
        orderInclude.push({
          model: CustomerOrderItem,
          as: 'items',
          attributes: ['order_item_id', 'item_name', 'description', 'length_cm', 'width_cm', 'height_cm', 'quantity', 'unit_price'],
          required: false,
        });
      }
      include.push({
        model: CustomerOrder,
        as: 'customerOrder',
        attributes: ['order_id', 'order_code', 'order_type', 'status', 'contact_name', 'expected_date'],
        include: orderInclude,
        required: false,
      });
    }

    const ProductionOrderItem = getProductionOrderItem();
    const Product = getProduct();
    if (isModel(ProductionOrderItem)) {
      const itemInclude = [];
      if (isModel(CustomerOrderItem)) {
        const orderItemInclude = [];
        if (isModel(Product)) {
          orderItemInclude.push({
            model: Product,
            as: 'product',
            attributes: ['product_id', 'product_name', 'product_code', 'image_url', 'length_cm', 'width_cm', 'height_cm'],
            required: false,
          });
        }
        itemInclude.push({
          model: CustomerOrderItem,
          as: 'orderItem',
          attributes: ['order_item_id', 'item_name', 'description', 'length_cm', 'width_cm', 'height_cm', 'quantity', 'unit_price', 'product_id'],
          include: orderItemInclude,
          required: false,
        });
      }
      if (isModel(Product)) {
        itemInclude.push({
          model: Product,
          as: 'product',
          attributes: ['product_id', 'product_name', 'product_code', 'image_url', 'length_cm', 'width_cm', 'height_cm'],
          required: false,
        });
      }
      include.push({
        model: ProductionOrderItem,
        as: 'items',
        include: itemInclude,
        required: false,
      });
    }
  } catch (_e) {}

  return ProductionOrder.findByPk(productionId, { include });
}

/**
 * Tìm lệnh gia công theo mã lệnh
 */
async function findProductionOrderByCode(code) {
  return ProductionOrder.findOne({
    where: { production_code: code },
  });
}

/**
 * Lấy danh sách lệnh gia công khả dụng để xuất nguyên vật liệu
 * (chỉ lấy các lệnh chưa bị hủy)
 */
async function getProductionOrdersForExport(statusFilter = null) {
  const where = {};
  if (statusFilter) {
    if (statusFilter === 'DRAFT' || statusFilter === 'ASSIGNED') {
      where.status = { [Op.in]: ['DRAFT', 'ASSIGNED'] };
    } else {
      where.status = statusFilter;
    }
  } else {
    // Mặc định lấy các lệnh đang hoạt động hoặc chưa hủy
    where.status = { [Op.ne]: 'CANCELLED' };
  }

  const include = [];
  if (isModel(UserAccount)) {
    include.push({
      model: UserAccount,
      as: 'supervisor',
      attributes: ['user_account_id', 'full_name'],
    });
  }

  return ProductionOrder.findAll({
    where,
    include,
    order: [['createdate', 'DESC']],
  });
}

/**
 * Lấy danh sách lệnh gia công có phân trang, tìm kiếm, lọc trạng thái và loại gia công
 */
async function getAllProductionOrders({
  page = 1,
  limit = 10,
  status,
  production_type,
  order_type,
  search,
} = {}) {
  setupAssociations();

  const CustomerOrder = getCustomerOrder();
  const normalizedStatus = normalizeProductionStatusFilter(status);
  const typeFilter = String(production_type || order_type || '').trim().toUpperCase();
  const baseConditions = [];

  if (typeFilter && typeFilter !== 'ALL') {
    baseConditions.push({ production_type: typeFilter });
  }

  if (search && search.trim()) {
    const trimmed = search.trim();
    const pattern = `%${trimmed}%`;
    const searchOrConditions = [{ production_code: { [Op.like]: pattern } }];

    if (isModel(CustomerOrder) && typeof CustomerOrder.findAll === 'function') {
      try {
        const matchedOrders = await CustomerOrder.findAll({
          attributes: ['order_id'],
          where: {
            [Op.or]: [
              { order_code: { [Op.like]: pattern } },
              { contact_name: { [Op.like]: pattern } },
              { contact_phone: { [Op.like]: pattern } },
            ],
          },
          raw: true,
        });
        const matchedOrderIds = (matchedOrders || []).map((o) => o.order_id).filter(Boolean);
        if (matchedOrderIds.length > 0) {
          searchOrConditions.push({ order_id: { [Op.in]: matchedOrderIds } });
        }
      } catch (_err) {}
    }

    if (isModel(UserAccount) && typeof UserAccount.findAll === 'function') {
      try {
        const matchedLeaders = await UserAccount.findAll({
          attributes: ['user_account_id'],
          where: { full_name: { [Op.like]: pattern } },
          raw: true,
        });
        const matchedLeaderIds = (matchedLeaders || [])
          .map((u) => u.user_account_id)
          .filter(Boolean);
        if (matchedLeaderIds.length > 0) {
          searchOrConditions.push({ assigned_to: { [Op.in]: matchedLeaderIds } });
        }
      } catch (_err) {}
    }

    baseConditions.push({ [Op.or]: searchOrConditions });
  }

  const baseWhere = baseConditions.length > 0 ? { [Op.and]: baseConditions } : {};
  let where = baseWhere;
  let counts = null;

  if (typeof ProductionOrder.findAll === 'function') {
    const baseRows = await ProductionOrder.findAll({
      attributes: ['production_id', 'status', 'order_id', 'assigned_to'],
      where: baseWhere,
      raw: true,
    });

    if (Array.isArray(baseRows)) {
      const linkedOrderIds = [
        ...new Set(baseRows.map((row) => row.order_id).filter(Boolean)),
      ];
      const orderStatusMap = new Map();

      if (
        linkedOrderIds.length > 0 &&
        isModel(CustomerOrder) &&
        typeof CustomerOrder.findAll === 'function'
      ) {
        try {
          const linkedOrders = await CustomerOrder.findAll({
            attributes: ['order_id', 'status'],
            where: { order_id: { [Op.in]: linkedOrderIds } },
            raw: true,
          });
          (linkedOrders || []).forEach((ord) => {
            orderStatusMap.set(Number(ord.order_id), ord.status);
          });
        } catch (_err) {}
      }

      counts = {
        ALL: baseRows.length,
        ASSIGNED: 0,
        IN_PROGRESS: 0,
        SUBMITTED: 0,
        COMPLETED: 0,
        CANCELLED: 0,
      };

      const matchedIds = [];
      baseRows.forEach((row) => {
        const linkedOrderStatus = row.order_id
          ? orderStatusMap.get(Number(row.order_id)) || null
          : null;
        const effective = resolveEffectiveProductionStatus(
          row.status,
          linkedOrderStatus,
          row.assigned_to
        );
        const bucket = effective === 'DRAFT' ? 'ASSIGNED' : effective;
        if (Object.prototype.hasOwnProperty.call(counts, bucket)) {
          counts[bucket] += 1;
        }
        if (normalizedStatus === 'ALL' || bucket === normalizedStatus) {
          matchedIds.push(row.production_id);
        }
      });

      if (normalizedStatus !== 'ALL') {
        if (matchedIds.length === 0) {
          return {
            totalItems: 0,
            totalPages: 1,
            currentPage: Number(page),
            itemsPerPage: Number(limit),
            productionOrders: [],
            counts,
          };
        }
        where = { production_id: { [Op.in]: matchedIds } };
      }
    }
  } else if (normalizedStatus && normalizedStatus !== 'ALL') {
    const fallbackWhere = [...baseConditions];
    if (normalizedStatus === 'ASSIGNED') {
      fallbackWhere.push({ status: { [Op.in]: ['DRAFT', 'ASSIGNED'] } });
    } else {
      fallbackWhere.push({ status: normalizedStatus });
    }
    where = { [Op.and]: fallbackWhere };
  }

  const offset = (Number(page) - 1) * Number(limit);

  const include = [];

  // Include supervisor (UserAccount)
  if (isModel(UserAccount)) {
    include.push({
      model: UserAccount,
      as: 'supervisor',
      attributes: ['user_account_id', 'full_name', 'email', 'phone_number'],
    });
  }

  // Include customer order (lazy-loaded to avoid circular deps)
  try {
    const CustomerOrderItem = getCustomerOrderItem();
    if (isModel(CustomerOrder)) {
      const orderInclude = [];
      if (isModel(CustomerOrderItem)) {
        orderInclude.push({
          model: CustomerOrderItem,
          as: 'items',
          attributes: ['order_item_id', 'item_name', 'description', 'length_cm', 'width_cm', 'height_cm', 'quantity', 'unit_price'],
          required: false,
        });
      }
      include.push({
        model: CustomerOrder,
        as: 'customerOrder',
        attributes: ['order_id', 'order_code', 'order_type', 'status', 'contact_name', 'expected_date'],
        include: orderInclude,
        required: false,
      });
    }

    const ProductionOrderItem = getProductionOrderItem();
    const Product = getProduct();
    if (isModel(ProductionOrderItem)) {
      const itemInclude = [];
      if (isModel(CustomerOrderItem)) {
        const orderItemInclude = [];
        if (isModel(Product)) {
          orderItemInclude.push({
            model: Product,
            as: 'product',
            attributes: ['product_id', 'product_name', 'product_code', 'image_url', 'length_cm', 'width_cm', 'height_cm'],
            required: false,
          });
        }
        itemInclude.push({
          model: CustomerOrderItem,
          as: 'orderItem',
          attributes: ['order_item_id', 'item_name', 'description', 'length_cm', 'width_cm', 'height_cm', 'quantity', 'unit_price', 'product_id'],
          include: orderItemInclude,
          required: false,
        });
      }
      if (isModel(Product)) {
        itemInclude.push({
          model: Product,
          as: 'product',
          attributes: ['product_id', 'product_name', 'product_code', 'image_url', 'length_cm', 'width_cm', 'height_cm'],
          required: false,
        });
      }
      include.push({
        model: ProductionOrderItem,
        as: 'items',
        include: itemInclude,
        required: false,
      });
    }
  } catch (_e) {
    // Models not available (e.g. test mock), skip
  }

  const { count, rows } = await ProductionOrder.findAndCountAll({
    where,
    include,
    order: [['createdate', 'DESC']],
    limit: Number(limit),
    offset: Number(offset),
    distinct: true,
  });

  return {
    totalItems: count,
    totalPages: Math.ceil(count / Number(limit)) || 1,
    currentPage: Number(page),
    itemsPerPage: Number(limit),
    productionOrders: rows,
    ...(counts ? { counts } : {}),
  };
}

/**
 * Sinh mã lệnh gia công tiếp theo: PO-YYYYMMDD-XXXX
 */
async function generateNextProductionOrderCode() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}${mm}${dd}`;
  const prefix = `PO-${dateStr}-`;

  const latest = await ProductionOrder.findOne({
    where: { production_code: { [Op.like]: `${prefix}%` } },
    order: [['production_code', 'DESC']],
    attributes: ['production_code'],
  });

  let nextSeq = 1;
  if (latest && latest.production_code) {
    const parts = latest.production_code.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      nextSeq = lastNum + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Lấy danh sách thợ xưởng (LEADERSTAFF) đang ACTIVE kèm khối lượng việc,
 * người ít việc nhất đứng đầu (là người được gợi ý giao việc)
 */
async function getWorkshopWorkers() {
  const { getStaffLeaders } = require('./userAccount.model');
  const leaders = ((await getStaffLeaders()) || []).map((leader) =>
    typeof leader.get === 'function' ? leader.get({ plain: true }) : leader
  );
  if (leaders.length === 0) return [];

  const openOrders = await ProductionOrder.findAll({
    attributes: ['assigned_to', 'status', 'order_id', 'planned_end'],
    where: {
      assigned_to: { [Op.in]: leaders.map((leader) => leader.user_account_id) },
      status: { [Op.in]: ['ASSIGNED', 'IN_PROGRESS'] },
    },
    raw: true,
  });

  // Lấy thêm trạng thái đơn hàng để bỏ qua lệnh chưa kịp đồng bộ khi đơn đã xong
  const orderIds = [...new Set(openOrders.map((po) => po.order_id).filter(Boolean))];
  const linkedOrders = orderIds.length > 0
    ? await getCustomerOrder().findAll({
      attributes: ['order_id', 'status'],
      where: { order_id: { [Op.in]: orderIds } },
      raw: true,
    })
    : [];
  const orderStatusById = new Map(linkedOrders.map((ord) => [String(ord.order_id), ord.status]));

  return rankWorkersByWorkload(
    leaders,
    openOrders.map((po) => ({ ...po, order_status: orderStatusById.get(String(po.order_id)) || null }))
  );
}

/**
 * Xác định thợ nhận việc: dùng thợ được chọn nếu hợp lệ, không chọn thì lấy người ít việc nhất
 */
async function resolveAssignedWorkerId(requestedWorkerId = null) {
  const workers = await getWorkshopWorkers();
  if (workers.length === 0) {
    throw new Error('Chưa có tài khoản thợ xưởng đang hoạt động để mặc định giao việc.');
  }
  if (!requestedWorkerId) return workers[0].user_account_id;

  const selected = workers.find((w) => String(w.user_account_id) === String(requestedWorkerId));
  if (!selected) {
    throw new Error('Thợ được chọn không tồn tại hoặc đã ngừng hoạt động. Vui lòng chọn thợ khác.');
  }
  return selected.user_account_id;
}

/**
 * Tạo mới lệnh gia công từ đơn hàng khách hàng đã CONFIRMED/IN_PRODUCTION
 * Không chọn thợ thì mặc định giao cho thợ (LEADERSTAFF) đang ít việc nhất.
 * Đơn CONFIRMED: lệnh ở ASSIGNED, chờ thợ tiếp nhận rồi mới sang sản xuất.
 */
async function createProductionOrder({ orderId, plannedStart, plannedEnd, assignedTo, createBy }) {
  const targetAssignedTo = await resolveAssignedWorkerId(assignedTo);

  return sequelize.transaction(async (t) => {
    const CustomerOrder = getCustomerOrder();

    // Lấy đơn hàng
    const order = await CustomerOrder.findByPk(orderId, { transaction: t });
    if (!order) {
      throw new Error('Đơn hàng không tồn tại.');
    }
    if (order.status !== 'IN_PRODUCTION' && order.status !== 'CONFIRMED') {
      throw new Error(`Đơn hàng phải ở trạng thái Đã xác nhận (CONFIRMED) hoặc Đang xử lý (IN_PRODUCTION) để tạo lệnh gia công (trạng thái hiện tại: ${order.status}).`);
    }

    const commitmentCheck = validatePlannedEndBeforeExpectedDate(plannedEnd, order.expected_date);
    if (!commitmentCheck.isValid) {
      throw new Error(commitmentCheck.error);
    }

    // Kiểm tra đã có lệnh gia công đang hoạt động chưa
    const existing = await ProductionOrder.findOne({
      where: {
        order_id: orderId,
        status: { [Op.ne]: 'CANCELLED' },
      },
      transaction: t,
    });
    if (existing) {
      throw new Error(`Đơn hàng này đã có lệnh gia công (${existing.production_code}).`);
    }

    const code = await generateNextProductionOrderCode();

    const po = await ProductionOrder.create(
      {
        production_code: code,
        production_type: order.order_type || 'CUSTOM',
        order_id: orderId,
        // Đơn đã sang sản xuất thì không còn bước tiếp nhận, lệnh chạy luôn
        status: order.status === 'IN_PRODUCTION' ? 'IN_PROGRESS' : 'ASSIGNED',
        planned_start: plannedStart || null,
        planned_end: plannedEnd || null,
        assigned_to: targetAssignedTo,
        createby: createBy || 'system',
      },
      { transaction: t }
    );

    // Tự động sao chép các món từ đơn hàng (customer_order_item) vào lệnh gia công (production_order_item)
    try {
      const CustomerOrderItem = getCustomerOrderItem();
      const ProductionOrderItem = getProductionOrderItem();
      if (isModel(CustomerOrderItem) && isModel(ProductionOrderItem)) {
        const orderItems = await CustomerOrderItem.findAll({
          where: { order_id: orderId },
          transaction: t,
        });
        if (orderItems && orderItems.length > 0) {
          const poItems = orderItems.map((it) => ({
            production_id: po.production_id,
            order_item_id: it.order_item_id,
            product_id: null,
            quantity_planned: it.quantity,
            quantity_done: 0,
            createby: createBy || 'system',
          }));
          await ProductionOrderItem.bulkCreate(poItems, { transaction: t });
        }
      }
    } catch (errItem) {
      console.warn('Không thể sao chép item sang production_order_item:', errItem.message);
    }

    // Đồng bộ thợ phụ trách sang đơn hàng; trạng thái đơn giữ nguyên cho tới khi thợ tiếp nhận
    await CustomerOrder.update(
      { modifieby: createBy || 'system', assigned_to: targetAssignedTo },
      { where: { order_id: orderId }, transaction: t }
    );

    return po;
  });
}

/**
 * Cập nhật trạng thái thực hiện lệnh gia công (IN_PROGRESS / SUBMITTED) và đồng bộ đơn hàng liên kết
 */
async function updateProductionOrderStatus(productionId, nextStatus, modifieBy) {
  await sequelize.transaction(async (t) => {
    const po = await ProductionOrder.findByPk(productionId, { transaction: t });
    if (!po) {
      throw new Error('Không tìm thấy lệnh gia công.');
    }
    if (po.status === 'CANCELLED') {
      throw new Error('Không thể cập nhật trạng thái lệnh gia công đã hủy.');
    }
    if (po.status === 'COMPLETED') {
      throw new Error('Lệnh gia công đã hoàn thành, không thể thay đổi trạng thái.');
    }

    const CustomerOrder = getCustomerOrder();
    if (po.order_id && CustomerOrder && typeof CustomerOrder.findByPk === 'function') {
      const linkedOrder = await CustomerOrder.findByPk(po.order_id, { transaction: t });
      if (linkedOrder?.status === 'CANCELLED') {
        throw new Error('Đơn hàng liên kết đã bị hủy.');
      }
      if (['READY_TO_DELIVER', 'DELIVERING', 'COMPLETED'].includes(linkedOrder?.status)) {
        throw new Error('Đơn hàng liên kết đã hoàn tất gia công.');
      }
    }

    const resolvedAssignedTo = po.assigned_to || (await resolveAssignedWorkerId());
    await po.update(
      {
        status: nextStatus,
        ...(resolvedAssignedTo ? { assigned_to: resolvedAssignedTo } : {}),
        modifieby: modifieBy || 'system',
      },
      { transaction: t }
    );

    if (po.order_id && CustomerOrder && typeof CustomerOrder.update === 'function') {
      const linkedOrderStatus = nextStatus === 'SUBMITTED' ? 'UNDER_INSPECTION' : 'IN_PRODUCTION';
      await CustomerOrder.update(
        {
          status: linkedOrderStatus,
          ...(resolvedAssignedTo ? { assigned_to: resolvedAssignedTo } : {}),
          modifieby: modifieBy || 'system',
        },
        { where: { order_id: po.order_id }, transaction: t }
      );
    }
  });

  return findProductionOrderById(productionId);
}

/**
 * Hủy lệnh gia công (ASSIGNED, DRAFT hoặc IN_PROGRESS), hoàn trả đơn hàng về CONFIRMED
 */
async function cancelProductionOrder(productionId, modifieBy) {
  return sequelize.transaction(async (t) => {
    const po = await ProductionOrder.findByPk(productionId, { transaction: t });
    if (!po) {
      throw new Error('Không tìm thấy lệnh gia công.');
    }
    if (po.status === 'COMPLETED') {
      throw new Error('Không thể hủy lệnh gia công đã hoàn thành.');
    }
    if (po.status === 'CANCELLED') {
      throw new Error('Lệnh gia công đã ở trạng thái hủy.');
    }

    await po.update({ status: 'CANCELLED', modifieby: modifieBy || 'system' }, { transaction: t });

    // Hoàn trả đơn hàng về CONFIRMED nếu có
    if (po.order_id) {
      const CustomerOrder = getCustomerOrder();
      await CustomerOrder.update(
        { status: 'CONFIRMED', modifieby: modifieBy || 'system' },
        { where: { order_id: po.order_id }, transaction: t }
      );
      // Gỡ thợ của lệnh vừa hủy khỏi đơn để người đó không còn quyền thao tác
      if (po.assigned_to) {
        await CustomerOrder.update(
          { assigned_to: null },
          { where: { order_id: po.order_id, assigned_to: po.assigned_to }, transaction: t }
        );
      }
    }

    return po;
  });
}

/**
 * Lấy danh sách đơn hàng đủ điều kiện để tạo lệnh gia công:
 * - Loại CUSTOM
 * - Trạng thái IN_PRODUCTION (Đang xử lý)
 * - Chưa có lệnh gia công đang hoạt động (không tính CANCELLED)
 */
async function getEligibleCustomerOrders() {
  const CustomerOrder = getCustomerOrder();

  // Lấy danh sách order_id đã có lệnh gia công chưa bị hủy
  const existingPOs = await ProductionOrder.findAll({
    attributes: ['order_id'],
    where: {
      order_id: { [Op.ne]: null },
      status: { [Op.ne]: 'CANCELLED' },
    },
  });
  const usedOrderIds = existingPOs.map((po) => po.order_id).filter(Boolean);

  const where = {
    status: { [Op.in]: ['CONFIRMED', 'IN_PRODUCTION'] },
  };

  if (usedOrderIds.length > 0) {
    where.order_id = { [Op.notIn]: usedOrderIds };
  }

  return CustomerOrder.findAll({
    where,
    attributes: [
      'order_id',
      'order_code',
      'order_type',
      'status',
      'contact_name',
      'total_amount',
      'expected_date',
    ],
    order: [['order_id', 'DESC']],
  });
}

module.exports = {
  ProductionOrder,
  findProductionOrderById,
  findProductionOrderByCode,
  getProductionOrdersForExport,
  getAllProductionOrders,
  generateNextProductionOrderCode,
  getWorkshopWorkers,
  createProductionOrder,
  updateProductionOrderStatus,
  cancelProductionOrder,
  getEligibleCustomerOrders,
};

