// =========================================================
// productionOrderService.js
// Frontend API Client cho Quản lý Lệnh Gia Công (Manage Production Orders)
// Sử dụng axios instance chung theo convention của dự án
// Response format chuẩn theo AGENTS.md / CONVENTIONS.md:
// { status: number, message: string, data: any, meta?: object }
// =========================================================

import api from './api';

/**
 * Lấy danh sách lệnh gia công (tìm kiếm, lọc trạng thái, lọc loại gia công, phân trang)
 * @param {{ search?: string, status?: string, production_type?: string, page?: number, limit?: number }} params
 * @returns {Promise<{ status: number, message: string, data: Array, meta: object }>}
 */
export async function getProductionOrders(params = {}) {
  const response = await api.get('/production-orders', { params });
  return response.data;
}

/**
 * Lấy chi tiết 1 lệnh gia công kèm ảnh thiết kế và ảnh nghiệm thu
 * @param {number|string} id - production_id
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function getProductionOrderDetail(id) {
  const response = await api.get(`/production-orders/${id}`);
  return response.data;
}

/**
 * Lấy danh sách đơn hàng CONFIRMED + CUSTOM chưa có lệnh gia công (cho dropdown tạo mới)
 * @returns {Promise<{ status: number, message: string, data: Array }>}
 */
export async function getEligibleOrders() {
  const response = await api.get('/production-orders/eligible-orders');
  return response.data;
}

/**
 * Lấy thông tin thợ xưởng (LEADERSTAFF) đang ACTIVE (hiển thị thợ phụ trách mặc định)
 * @returns {Promise<{ status: number, message: string, data: Array }>}
 */
export async function getStaffLeaders() {
  const response = await api.get('/production-orders/staff-leaders');
  return response.data;
}

/**
 * Tạo mới lệnh gia công từ đơn hàng khách hàng (mặc định giao cho thợ duy nhất)
 * @param {{ order_id: number, planned_start: string, planned_end: string }} data
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function createProductionOrder(data) {
  const response = await api.post('/production-orders', data);
  return response.data;
}

/**
 * Cập nhật trạng thái thực hiện lệnh gia công (IN_PROGRESS / SUBMITTED)
 * @param {number|string} id - production_id
 * @param {{ status: string }} data
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function updateProductionOrderStatus(id, data) {
  const response = await api.patch(`/production-orders/${id}/status`, data);
  return response.data;
}

/**
 * Hủy lệnh gia công
 * @param {number|string} id - production_id
 * @returns {Promise<{ status: number, message: string, data: null }>}
 */
export async function cancelProductionOrder(id) {
  const response = await api.post(`/production-orders/${id}/cancel`);
  return response.data;
}

/**
 * Chủ xưởng upload ảnh thiết kế / bản vẽ mẫu lên lệnh gia công
 * @param {number|string} id - production_id
 * @param {File[]|FileList} files
 * @param {string[]} urlList - danh sách URL thủ công (nếu có)
 * @param {number|null} orderItemId - gắn vào món cụ thể
 * @returns {Promise<{ status: number, message: string, data: { urls: string[], count: number } }>}
 */
export async function uploadProductionDesignImages(id, files = [], urlList = [], orderItemId = null) {
  const formData = new FormData();
  if (Array.isArray(files)) {
    files.forEach((file) => formData.append('images', file));
  } else if (files instanceof FileList) {
    Array.from(files).forEach((file) => formData.append('images', file));
  }
  if (urlList && urlList.length > 0) {
    urlList.forEach((url) => formData.append('urls', url));
  }
  if (orderItemId) {
    formData.append('order_item_id', String(orderItemId));
  }
  const response = await api.post(`/production-orders/${id}/upload-design-images`, formData);
  return response.data;
}

/**
 * Chủ xưởng nghiệm thu lệnh gia công (Duyệt hoặc Từ chối)
 * @param {number|string} id - production_id
 * @param {{ passed: boolean, rejectReason?: string }} data
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function inspectProductionOrder(id, data) {
  const response = await api.post(`/production-orders/${id}/inspect`, data);
  return response.data;
}
