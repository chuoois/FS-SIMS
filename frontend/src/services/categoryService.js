// =========================================================
// categoryService.js
// Dịch vụ API Quản lý Danh mục Sản phẩm dành cho Chủ xưởng (Owner)
// Mọi lời gọi HTTP tập trung tại đây và qua api instance (AGENTS.md & CONVENTIONS.md)
// =========================================================

import api from './api';

/**
 * Lấy danh sách danh mục sản phẩm có tìm kiếm, lọc và phân trang
 * @param {Object} params - { search, hasProducts, page, limit }
 */
export async function getCategories(params = {}) {
  const response = await api.get('/categories', { params });
  return response.data;
}

/**
 * Lấy số liệu thống kê tổng quan danh mục cho KPI cards
 */
export async function getCategorySummary() {
  const response = await api.get('/categories/summary');
  return response.data;
}

/**
 * Lấy mã danh mục tiếp theo tự sinh (CAT-xxx)
 */
export async function getNextCategoryCode() {
  const response = await api.get('/categories/next-code');
  return response.data;
}

/**
 * Lấy thông tin chi tiết một danh mục kèm danh sách sản phẩm liên kết
 * @param {number|string} id - ID danh mục
 */
export async function getCategoryDetail(id) {
  const response = await api.get(`/categories/${id}`);
  return response.data;
}

/**
 * Tạo mới danh mục sản phẩm
 * @param {Object} data - { category_code, category_name, description }
 */
export async function createCategory(data) {
  const response = await api.post('/categories', data);
  return response.data;
}

/**
 * Cập nhật tên và mô tả danh mục
 * @param {number|string} id - ID danh mục
 * @param {Object} data - { category_name, description }
 */
export async function updateCategory(id, data) {
  const response = await api.put(`/categories/${id}`, data);
  return response.data;
}

/**
 * Xóa danh mục sản phẩm (sẽ trả lỗi 409 nếu có sản phẩm đang liên kết)
 * @param {number|string} id - ID danh mục
 */
export async function deleteCategory(id) {
  const response = await api.delete(`/categories/${id}`);
  return response.data;
}
