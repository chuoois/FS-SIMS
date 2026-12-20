// =========================================================
// saleOrderService.js
// Service gọi API Riêng biệt cho Bán hàng & Tạo đơn hàng tại quầy (Sale)
// =========================================================

import api from './api';

/**
 * 1. Lấy danh sách sản phẩm có trong kho dành cho bán hàng tại quầy
 */
export async function getWarehouseProducts(params = {}) {
  const response = await api.get('/sale-orders/products', { params });
  return response.data;
}

/**
 * 2. Lấy thông tin chi tiết một sản phẩm trong kho (kích thước, combo...)
 */
export async function getProductDetail(productId) {
  const response = await api.get(`/sale-orders/products/${productId}`);
  return response.data;
}

/**
 * 3. Lấy metadata (danh mục, phòng...) phục vụ lọc sản phẩm
 */
export async function getProductMetadata() {
  const response = await api.get('/sale-orders/metadata');
  return response.data;
}

/**
 * 4. Tạo biên bản hợp đồng bán hàng trực tiếp tại quầy (OFFLINE DRAFT)
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: contract }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function createOfflineContract(payload) {
  const response = await api.post('/sale-orders/contracts', payload);
  return response.data;
}

/**
 * 5. Ký và chốt hợp đồng tại quầy (Chuyển sang SIGNED)
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: contract }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function signContract(contractId, payload = {}) {
  const isFormData = payload instanceof FormData;
  const response = await api.post(
    `/sale-orders/contracts/${contractId}/sign`,
    payload,
    isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : {}
  );
  return response.data;
}

/**
 * 5b. Tải ảnh bằng chứng hợp đồng đã ký lên Cloudinary
 */
export async function uploadContractProof(file) {
  const formData = new FormData();
  formData.append('images', file);
  const response = await api.post('/sale-orders/upload-images', formData);
  return response.data;
}

/**
 * 6. Lấy danh sách hợp đồng
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: contracts, meta: pagination }
 * @returns {Promise<{ status: number, message: string, data: Array, meta?: Object }>}
 */
export async function getContracts(params = {}) {
  const response = await api.get('/sale-orders/contracts', { params });
  return response.data;
}

/**
 * 7. Lấy chi tiết hợp đồng theo ID
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: contract }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function getContractById(contractId) {
  const response = await api.get(`/sale-orders/contracts/${contractId}`);
  return response.data;
}

/**
 * 8. Tạo đơn hàng từ hợp đồng đã ký kết
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: order }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function createOrderFromContract(contractId) {
  const response = await api.post(`/sale-orders/orders/from-contract/${contractId}`);
  return response.data;
}

/**
 * 8b. Tạo đơn hàng bán lẻ trực tiếp tại quầy (<= 10.000.000 VND, không qua hợp đồng)
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: order }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function createDirectOrder(payload) {
  const response = await api.post('/sale-orders/orders/direct', payload);
  return response.data;
}

/**
 * 9. Lấy danh sách đơn hàng
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: orders, meta: pagination }
 * @returns {Promise<{ status: number, message: string, data: Array, meta?: Object }>}
 */
export async function getOrders(params = {}) {
  const response = await api.get('/sale-orders/orders', { params });
  return response.data;
}

/**
 * 10. Lấy chi tiết đơn hàng theo ID
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: order }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function getOrderById(orderId) {
  const response = await api.get(`/sale-orders/orders/${orderId}`);
  return response.data;
}

/**
 * 11. Lấy danh sách yêu cầu của khách hàng (dành cho Sale)
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: requests, meta: pagination }
 * @returns {Promise<{ status: number, message: string, data: Array, meta?: Object }>}
 */
export async function getRequests(params = {}) {
  const response = await api.get('/sale-orders/requests', { params });
  return response.data;
}

/**
 * 12. Lấy chi tiết 1 yêu cầu
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: request }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function getRequestById(requestId) {
  const response = await api.get(`/sale-orders/requests/${requestId}`);
  return response.data;
}

/**
 * 13. Chuyển yêu cầu thành hợp đồng DRAFT
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: contract }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function convertRequestToContract(requestId, payload = {}) {
  const response = await api.post(`/sale-orders/requests/${requestId}/convert-to-contract`, payload);
  return response.data;
}

/**
 * 13b. Chuyển trực tiếp yêu cầu READY (<= 10.000.000 VND) thành đơn hàng không cần hợp đồng
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: order }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function convertRequestToOrder(requestId, payload = {}) {
  const response = await api.post(`/sale-orders/requests/${requestId}/convert-to-order`, payload);
  return response.data;
}

/**
 * 14. Lấy danh sách khách hàng phục vụ dropdown/autocomplete và trang quản lý cho Sales
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: customers, meta: pagination }
 * @param {Object} params - { page, limit, search, search_by, status, mode }
 * @returns {Promise<{ status: number, message: string, data: Array, meta?: Object }>}
 */
export async function getSaleCustomers(params = {}) {
  const response = await api.get('/sale-orders/customers', { params });
  return response.data;
}
export const getCustomers = getSaleCustomers;

/**
 * 14b. Lấy chi tiết 1 khách hàng kèm lịch sử cho Sales
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: customer }
 * @param {number|string} customerId
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function getSaleCustomerById(customerId) {
  const response = await api.get(`/sale-orders/customers/${customerId}`);
  return response.data;
}
export const getCustomerById = getSaleCustomerById;

/**
 * 14c. Tạo mới khách hàng cho Sales
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: customer }
 * @param {Object} payload - { fullName, phoneNumber, email, address, note }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function createSaleCustomer(payload) {
  const response = await api.post('/sale-orders/customers', payload);
  return response.data;
}
export const createCustomer = createSaleCustomer;

/**
 * 14d. Cập nhật thông tin khách hàng cho Sales
 * Chuẩn AGENTS.md / CONVENTIONS.md: Trả về { status, message, data: customer }
 * @param {number|string} customerId
 * @param {Object} payload - { fullName, phoneNumber, email, address, note, gender, dob, status }
 * @returns {Promise<{ status: number, message: string, data: Object }>}
 */
export async function updateSaleCustomer(customerId, payload) {
  const response = await api.put(`/sale-orders/customers/${customerId}`, payload);
  return response.data;
}
export const updateCustomer = updateSaleCustomer;

/**
 * 14e. Xóa khách hàng cho Sales
 * @param {number|string} customerId
 * @returns {Promise<{ status: number, message: string, data: null }>}
 */
export async function deleteSaleCustomer(customerId) {
  const response = await api.delete(`/sale-orders/customers/${customerId}`);
  return response.data;
}
export const deleteCustomer = deleteSaleCustomer;

/**
 * 15. Sales tạo đơn yêu cầu thiết kế / may đo riêng biệt (Order Request)
 */
export async function createSalesOrderRequest(payload) {
  const response = await api.post('/sale-orders/requests', payload);
  return response.data;
}

/**
 * 16. Sales cập nhật lại đơn yêu cầu (khi Owner yêu cầu sửa thiết kế)
 */
export async function updateSalesOrderRequest(requestId, payload) {
  const response = await api.put(`/sale-orders/requests/${requestId}`, payload);
  return response.data;
}

/**
 * 17. Sales kích hoạt giao hàng (khi Owner nghiệm thu đạt READY_TO_DELIVER)
 */
export async function confirmOrderDelivery(orderId, payload = {}) {
  const response = await api.post(`/sale-orders/orders/${orderId}/deliver`, payload);
  return response.data;
}

/**
 * 18. Sales xác nhận đã giao hàng thành công -> Hoàn tất đơn COMPLETED
 */
export async function completeOrderDelivery(orderId, payload = {}) {
  const response = await api.post(`/sale-orders/orders/${orderId}/complete`, payload);
  return response.data;
}

/**
 * 19. Tải lên danh sách hình ảnh thiết kế / may đo (Cloudinary)
 */
export async function uploadRequestImages(files) {
  const formData = new FormData();
  if (Array.isArray(files)) {
    files.forEach((file) => formData.append('images', file));
  } else if (files instanceof FileList) {
    Array.from(files).forEach((file) => formData.append('images', file));
  } else if (files) {
    formData.append('images', files);
  }
  const response = await api.post('/sale-orders/upload-images', formData);
  return response.data;
}

/**
 * 20. Chủ xưởng gửi bản thiết kế (file + ghi chú) sang cho Sales
 */
export async function updateRequestDesign(requestId, formData) {
  const response = await api.patch(
    `/sale-orders/requests/${requestId}/design`,
    formData
  );
  return response.data;
}

/**
 * 20b. Chủ xưởng xóa 1 ảnh bản vẽ thiết kế đã gửi nhầm/trùng
 */
export async function deleteRequestDesignImage(requestId, imageId) {
  const response = await api.delete(
    `/sale-orders/requests/${requestId}/design/${imageId}`
  );
  return response.data;
}

/**
 * 20c. Chủ xưởng chốt giá cuối cùng sau khi làm việc với khách hàng
 */
export async function finalizeRequestQuote(requestId, payload) {
  const response = await api.patch(`/sale-orders/requests/${requestId}/quote`, payload);
  return response.data;
}

/**
 * 20d. Chủ xưởng gửi 1 lần toàn bộ bản thiết kế + quy cách + giá chốt sang Sales
 */
export async function submitRequestDesignAndQuote(requestId, formData) {
  const response = await api.patch(
    `/sale-orders/requests/${requestId}/submit-design-quote`,
    formData
  );
  return response.data;
}

/**
 * 20e. Chủ xưởng chỉnh sửa toàn bộ thông tin chi tiết của yêu cầu trước khi gửi lại cho Sales
 */
export async function updateRequestByOwner(requestId, payload) {
  const response = await api.put(
    `/sale-orders/requests/${requestId}/owner-update`,
    payload
  );
  return response.data;
}

/**
 * 20d. Chủ xưởng hủy yêu cầu khách hàng (chuyển sang CANCELLED)
 */
export async function cancelRequest(requestId, payload = {}) {
  const response = await api.post(`/sale-orders/requests/${requestId}/cancel`, payload);
  return response.data;
}

/**
 * 21. Thêm mới chất liệu (loại gỗ) trực tiếp từ form tạo/sửa yêu cầu
 */
export async function createRequestMaterial(data) {
  const response = await api.post('/sale-orders/materials', data);
  return response.data;
}

/**
 * 22. Thêm mới màu sắc (màu sơn) trực tiếp từ form tạo/sửa yêu cầu
 */
export async function createRequestColor(data) {
  const response = await api.post('/sale-orders/colors', data);
  return response.data;
}
