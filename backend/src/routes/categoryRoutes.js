// =========================================================
// categoryRoutes.js
// Định tuyến API Quản lý Danh mục Sản phẩm (Manage Categories)
// Phân quyền: Yêu cầu đăng nhập và chỉ role OWNER được phép thao tác
// =========================================================

const express = require('express');
const {
  getCategories,
  getCategorySummary,
  getNextCategoryCode,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { authenticate, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Bắt buộc xác thực và kiểm tra vai trò OWNER
router.use(authenticate, requireRole('OWNER'));

// 1. GET /api/categories/summary - Thống kê KPI danh mục
router.get('/summary', getCategorySummary);

// 2. GET /api/categories/next-code - Lấy mã danh mục tự động gợi ý tiếp theo
router.get('/next-code', getNextCategoryCode);

// 3. GET /api/categories - Danh sách danh mục (tìm kiếm, lọc, phân trang)
router.get('/', getCategories);

// 4. GET /api/categories/:id - Chi tiết 1 danh mục kèm danh sách sản phẩm liên kết
router.get('/:id', getCategoryById);

// 5. POST /api/categories - Tạo mới danh mục
router.post('/', createCategory);

// 6. PUT /api/categories/:id - Cập nhật tên và mô tả danh mục
router.put('/:id', updateCategory);

// 7. DELETE /api/categories/:id - Xóa danh mục (chỉ khi không có sản phẩm liên kết)
router.delete('/:id', deleteCategory);

module.exports = router;
