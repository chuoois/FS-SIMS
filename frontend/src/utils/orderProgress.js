export const statusHints = {
  PENDING: 'Đang chờ sale tiếp nhận. Bạn không cần làm gì thêm.',
  DESIGNING: 'Chủ cửa hàng đang thực hiện bản vẽ cho bạn.',
  DESIGNED: 'Bản vẽ đã hoàn thành. Sale sẽ liên hệ để xác nhận với bạn.',
  CONFIRMED: 'Đơn hàng hoặc yêu cầu đã được xác nhận và chuyển tiếp để thực hiện.',
  CONTRACT_CREATED: 'Hợp đồng đã được lập. Vui lòng liên hệ sale để ký.',
  CONVERTED: 'Yêu cầu đã được chuyển thành đơn hàng.',
  REJECTED: 'Yêu cầu này đã bị từ chối.',
  NEW: 'Đơn đã được tạo và chuyển đến cửa hàng để thực hiện.',
  ASSIGNED: 'Đơn đã được giao cho thợ, đang chờ bắt đầu gia công.',
  IN_PRODUCTION: 'Sản phẩm đang được gia công tại xưởng.',
  IN_PROGRESS: 'Sản phẩm đang được gia công.',
  UNDER_INSPECTION: 'Sản phẩm đã gia công xong, đang chờ nghiệm thu chất lượng.',
  PENDING_APPROVAL: 'Sản phẩm đã gia công xong, đang chờ cửa hàng kiểm tra.',
  READY_TO_DELIVER: 'Sản phẩm đã sẵn sàng, sale sẽ liên hệ để giao đến bạn.',
  DELIVERING: 'Đơn hàng đang trên đường giao đến bạn.',
  COMPLETED: 'Đơn hàng đã hoàn thành. Cảm ơn bạn đã tin tưởng Góc Nhà!',
  CANCELLED: 'Đơn hàng hoặc yêu cầu này đã bị hủy.',
};

const ORDER_STEPS = ['Tạo đơn', 'Chuẩn bị', 'Gia công', 'Sẵn sàng giao', 'Hoàn thành'];
const REQUEST_STEPS = ['Gửi yêu cầu', 'Sale xác nhận', 'Lập hợp đồng', 'Tạo đơn hàng'];

const ORDER_STEP_INDEX = {
  NEW: 0,
  CONFIRMED: 1,
  ASSIGNED: 1,
  IN_PROGRESS: 2,
  IN_PRODUCTION: 2,
  PROCESSING: 2,
  PENDING_APPROVAL: 2,
  UNDER_INSPECTION: 2,
  READY_TO_DELIVER: 3,
  DELIVERING: 3,
  COMPLETED: 4,
};

const REQUEST_STEP_INDEX = {
  PENDING: 0,
  DESIGNING: 0,
  DESIGNED: 0,
  CONFIRMED: 1,
  CONTRACT_CREATED: 2,
  CONVERTED: 3,
};

export function getProgress(status, isRequest) {
  if (status === 'CANCELLED' || status === 'REJECTED') return null;
  const steps = isRequest ? REQUEST_STEPS : ORDER_STEPS;
  const statusIndex = isRequest ? REQUEST_STEP_INDEX : ORDER_STEP_INDEX;
  const fallback = steps.length - 1;
  const current = statusIndex[status] ?? (isRequest ? fallback : 0);
  const allDone = isRequest ? status === 'CONVERTED' : status === 'COMPLETED';
  return { steps, current, allDone };
}
