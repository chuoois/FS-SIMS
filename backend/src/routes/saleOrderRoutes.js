// =========================================================
// saleOrderRoutes.js
// Định tuyến API Riêng biệt cho Bán hàng & Tạo đơn hàng (Sale Role)
// Tách biệt hoàn toàn, không gộp vào các route có sẵn
// =========================================================

const express = require('express');

// Controllers tách biệt theo từng nghiệp vụ (Customer, Contract, Order)
const {
  getSaleCustomers,
  getSaleCustomerById,
  createSaleCustomer,
  updateSaleCustomer,
  deleteSaleCustomer,
} = require('../controllers/saleCustomerController');

const {
  createOfflineContract,
  signContract,
  getContracts,
  getContractById,
  getRequests,
  getRequestById,
  convertRequestToContract,
  convertRequestToOrder,
  createSalesRequest,
  updateSalesRequest,
  ownerUpdateRequest,
  updateDesignFile,
  deleteDesignImage,
  finalizeRequestQuote,
  submitDesignAndQuote,
  cancelRequest,
} = require('../controllers/saleContractController');

const {
  getWarehouseProducts,
  getProductDetail,
  getProductMetadata,
  createOrderFromContract,
  createDirectOrder,
  getOrders,
  getOrderById,
  deliverOrder,
  completeOrder,
} = require('../controllers/saleOrderController');
const { createProductMaterial, createProductColor } = require('../controllers/productManagerController');
const { authenticate, requireRole } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');
const uploadDesign = require('../middlewares/uploadDesignMiddleware');
const { ApiError } = require('../utils/ApiError');

const router = express.Router();

// Bắt buộc đăng nhập và chỉ cho phép role SALES hoặc OWNER
router.use(authenticate, requireRole('SALES', 'OWNER'));

// ── Upload hình ảnh thiết kế / may đo (Cloudinary) ────────
router.post('/upload-images', (req, res) => {
  upload.array('images', 10)(req, res, (err) => {
    if (err) {
      console.error('[saleOrderRoutes.upload-images]', err);
      return res.status(400).json({ message: err.message || 'Lỗi khi tải ảnh lên máy chủ' });
    }
    const urls = (req.files || []).map((f) => f.path || f.url || f.secure_url).filter(Boolean);
    return res.status(200).json({
      message: 'Tải lên hình ảnh thiết kế thành công',
      urls,
      images: urls,
    });
  });
});

// ── Kho sản phẩm dành cho bán hàng tại quầy ─────────────────────
router.get('/products', getWarehouseProducts);
router.get('/products/:id', getProductDetail);
router.get('/metadata', getProductMetadata);
router.post('/materials', createProductMaterial);
router.post('/colors', createProductColor);

// ── Quản lý & tra cứu Khách hàng (Customers) ──────────────
router.get('/customers', getSaleCustomers);
router.post('/customers', createSaleCustomer);
router.get('/customers/:id', getSaleCustomerById);
router.put('/customers/:id', updateSaleCustomer);
router.delete('/customers/:id', deleteSaleCustomer);

// ── Luồng Hợp đồng (Contract) ──────────────────────────────
router.post('/contracts', createOfflineContract);
router.post(
  '/contracts/:id/sign',
  (req, res, next) => {
    upload.single('contract_file')(req, res, (err) => {
      if (err) {
        console.error('[saleOrderRoutes.signContract upload]', err);
        return res.status(400).json({ message: err.message || 'Lỗi khi tải ảnh hợp đồng lên máy chủ.' });
      }
      return next();
    });
  },
  signContract
);
router.get('/contracts', getContracts);
router.get('/contracts/:id', getContractById);

// ── Luồng Đơn hàng (Order) ────────────────────────────────
router.post('/orders/direct', createDirectOrder);
router.post('/orders/from-contract/:contractId', createOrderFromContract);
router.get('/orders', getOrders);
router.get('/orders/:id', getOrderById);
router.post('/orders/:id/deliver', deliverOrder);
router.post('/orders/:id/complete', completeOrder);

// ── Luồng Yêu cầu của khách hàng (Customer Requests) ──────
router.get('/requests', getRequests);
router.get('/requests/:id', getRequestById);
router.post('/requests', createSalesRequest);
router.put('/requests/:id', updateSalesRequest);
router.post('/requests/:id/convert-to-contract', convertRequestToContract);
router.post('/requests/:id/convert-to-order', convertRequestToOrder);
router.patch(
  '/requests/:id/design',
  requireRole('OWNER'),
  (req, res, next) => {
    uploadDesign.single('design_file')(req, res, (err) => {
      if (err) {
        console.error('[saleOrderRoutes.design]', err);
        return res.status(400).json({ message: err.message || 'Lỗi khi tải file thiết kế lên máy chủ.' });
      }
      return next();
    });
  },
  updateDesignFile
);
router.delete(
  '/requests/:id/design/:imageId',
  requireRole('OWNER'),
  deleteDesignImage
);
router.patch(
  '/requests/:id/quote',
  requireRole('OWNER'),
  finalizeRequestQuote
);
router.patch(
  '/requests/:id/submit-design-quote',
  requireRole('OWNER'),
  (req, res, next) => {
    const uploader =
      typeof uploadDesign.array === 'function'
        ? uploadDesign.array('design_files', 30)
        : (_req, _res, cb) => cb();
    uploader(req, res, (err) => {
      if (err) {
        console.error('[saleOrderRoutes.submitDesignAndQuote]', err);
        return next(new ApiError(400, err.message || 'Lỗi khi tải file thiết kế lên máy chủ.'));
      }
      return next();
    });
  },
  submitDesignAndQuote
);
router.put(
  '/requests/:id/owner-update',
  requireRole('OWNER'),
  ownerUpdateRequest
);
router.post(
  '/requests/:id/cancel',
  requireRole('OWNER'),
  cancelRequest
);

module.exports = router;
