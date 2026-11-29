// =========================================================
// materialExportService.js
// Frontend API Client cho Quản lý Phiếu Xuất Kho Nguyên Vật Liệu (Manage Material Export Slips)
// Sử dụng axios instance chung theo convention của dự án (AGENTS.md & CONVENTIONS.md)
// Response format: { status, message, data, meta, instance, traceId, timestamp }
// =========================================================

import api from './api';

/**
 * Lấy danh sách phiếu xuất kho (có tìm kiếm, lọc trạng thái, ngày, phân trang)
 * @param {{ search?: string, status?: string, from_date?: string, to_date?: string, page?: number, limit?: number }} params
 * @returns {Promise<{ status: number, message: string, data: Array, meta: object }>}
 */
export async function getMaterialExports(params = {}) {
  const response = await api.get('/material-exports', { params });
  return response.data;
}

/**
 * Lấy thống kê tổng quan phiếu xuất kho (tổng phiếu, nháp, đã xác nhận, đã hủy, tổng số lượng đã xuất)
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function getMaterialExportSummary() {
  const response = await api.get('/material-exports/summary');
  return response.data;
}

/**
 * Lấy mã phiếu xuất tiếp theo tự sinh cho một ngày nhất định
 * @param {string} [date] định dạng YYYY-MM-DD
 * @returns {Promise<{ status: number, message: string, data: { nextCode: string } }>}
 */
export async function getNextMaterialExportCode(date) {
  const response = await api.get('/material-exports/next-code', {
    params: date ? { date } : {},
  });
  return response.data;
}

/**
 * Lấy thông tin chi tiết 1 phiếu xuất kho kèm danh sách các mặt hàng xuất
 * @param {number|string} id
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function getMaterialExportDetail(id) {
  const response = await api.get(`/material-exports/${id}`);
  return response.data;
}

/**
 * Tạo mới phiếu xuất kho (DRAFT hoặc CONFIRMED)
 * @param {{ issue_code?: string, issue_date: string, status?: string, note?: string, items: Array<{ raw_material_id: number, quantity: number, note?: string }> }} data
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function createMaterialExport(data) {
  const response = await api.post('/material-exports', data);
  return response.data;
}

/**
 * Cập nhật phiếu xuất kho khi còn ở trạng thái DRAFT
 * @param {number|string} id
 * @param {{ production_id?: number, issue_date?: string, status?: string, note?: string, items?: Array<{ raw_material_id: number, quantity: number, note?: string }> }} data
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function updateMaterialExport(id, data) {
  const response = await api.put(`/material-exports/${id}`, data);
  return response.data;
}

/**
 * Xác nhận xuất kho phiếu nháp (DRAFT -> CONFIRMED, trừ tồn kho nguyên vật liệu)
 * @param {number|string} id
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function confirmMaterialExport(id) {
  const response = await api.post(`/material-exports/${id}/confirm`);
  return response.data;
}

/**
 * Hủy phiếu xuất kho nháp
 * @param {number|string} id
 * @param {{ note?: string }} [data]
 * @returns {Promise<{ status: number, message: string, data: object }>}
 */
export async function cancelMaterialExport(id, data = {}) {
  const response = await api.post(`/material-exports/${id}/cancel`, data);
  return response.data;
}

/**
 * Xóa phiếu xuất kho (chỉ được xóa khi ở trạng thái DRAFT hoặc CANCELLED)
 * @param {number|string} id
 * @returns {Promise<{ status: number, message: string, data: null }>}
 */
export async function deleteMaterialExport(id) {
  const response = await api.delete(`/material-exports/${id}`);
  return response.data;
}
