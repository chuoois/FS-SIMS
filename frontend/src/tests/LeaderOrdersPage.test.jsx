import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeaderOrdersPage } from '../pages/staff-pages/LeaderOrdersPage';
import * as leaderStaffService from '../services/leaderStaffService';
import toast from 'react-hot-toast';

vi.mock('../services/leaderStaffService');
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('LeaderOrdersPage Component', () => {
  const mockOrders = [
    {
      orderId: 1,
      orderCode: 'ORD-20261114-0001',
      orderType: 'CUSTOM',
      orderTypeLabel: 'Đặt theo yêu cầu',
      contactName: 'Nguyễn Văn Khách',
      contactPhone: '0901234567',
      deliveryAddress: '123 Đường Xưởng Mộc',
      contractCode: 'CON-20261114-0001',
      status: 'CONFIRMED',
      statusLabel: 'Đã xác nhận',
      expectedDate: '2026-12-01',
      rejectReason: null,
      items: [
        {
          orderItemId: 101,
          productName: 'Bàn ăn gỗ sồi 6 ghế',
          lengthCm: 180,
          widthCm: 90,
          heightCm: 75,
          quantity: 1,
          materialName: 'Gỗ Sồi Nga',
          colorName: 'Tự nhiên',
          colorHex: '#D2B48C',
          description: 'Sơn PU 3 lớp mờ 50%',
        },
      ],
    },
    {
      orderId: 2,
      orderCode: 'ORD-20261114-0002',
      orderType: 'CUSTOM',
      orderTypeLabel: 'Đặt theo yêu cầu',
      contactName: 'Trần Gia Công',
      contactPhone: '0908888888',
      deliveryAddress: '456 Phố Nội Thất',
      contractCode: 'CON-20261114-0002',
      status: 'IN_PRODUCTION',
      statusLabel: 'Đang gia công',
      expectedDate: '2026-12-10',
      rejectReason: null,
      items: [],
    },
    {
      orderId: 3,
      orderCode: 'ORD-20261114-0003',
      orderType: 'CUSTOM',
      orderTypeLabel: 'Đặt theo yêu cầu',
      contactName: 'Lê Cần Làm Lại',
      contactPhone: '0907777777',
      deliveryAddress: '789 Xưởng Khắc Phục',
      contractCode: 'CON-20261114-0003',
      status: 'IN_PRODUCTION',
      statusLabel: 'Đang gia công',
      expectedDate: '2026-12-15',
      rejectReason: 'Mối ghép chân bàn bị hở, sơn chưa đều góc khuất',
      items: [],
    },
  ];

  const mockMeta = {
    page: 1,
    limit: 10,
    total: 3,
    totalPages: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    leaderStaffService.getLeaderOrders.mockResolvedValue({
      status: 200,
      message: 'Lấy danh sách đơn hàng sản xuất thành công',
      data: mockOrders,
      meta: mockMeta,
    });
    leaderStaffService.getLeaderOrderDetail.mockResolvedValue({
      status: 200,
      message: 'Lấy chi tiết đơn hàng sản xuất thành công',
      data: mockOrders[0],
    });
    leaderStaffService.leaderAcceptOrder.mockResolvedValue({
      status: 200,
      message: 'Tiếp nhận đơn hàng vào sản xuất thành công',
      data: { ...mockOrders[0], status: 'IN_PRODUCTION' },
    });
    leaderStaffService.leaderSubmitInspection.mockResolvedValue({
      status: 200,
      message: 'Đã gửi yêu cầu nghiệm thu lên Chủ xưởng thành công',
      data: { ...mockOrders[1], status: 'UNDER_INSPECTION' },
    });
  });

  // ─── 1. Render cơ bản & tiêu đề ──────────────────────────────────
  it('hiển thị tiêu đề trang, badge Tổ Trưởng Xưởng và bỏ hoàn toàn bước Chờ tiếp nhận', async () => {
    render(<LeaderOrdersPage />);
    await waitFor(() => {
      expect(screen.getByText(/quản lý sản xuất đơn hàng/i)).toBeInTheDocument();
      expect(screen.getByText('Tổ Trưởng Xưởng')).toBeInTheDocument();
    });

    expect(screen.queryByText('Chờ tiếp nhận')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tiếp nhận/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('Chờ nghiệm thu').length).toBeGreaterThanOrEqual(2);
  });

  // ─── 2. Danh sách đơn hàng & Cảnh báo nghiệm thu thất bại ─────────
  it('hiển thị danh sách đơn hàng được phân công cho Tổ trưởng', async () => {
    render(<LeaderOrdersPage />);
    await waitFor(() => {
      expect(screen.getByText('ORD-20261114-0001')).toBeInTheDocument();
      expect(screen.getByText('ORD-20261114-0002')).toBeInTheDocument();
      expect(screen.getByText('ORD-20261114-0003')).toBeInTheDocument();
      expect(screen.getByText('Nguyễn Văn Khách')).toBeInTheDocument();
      expect(screen.getByText('Trần Gia Công')).toBeInTheDocument();
    });
  });

  it('hiển thị banner cảnh báo khi có đơn nghiệm thu CHƯA ĐẠT cần khắc phục', async () => {
    render(<LeaderOrdersPage />);
    await waitFor(() => {
      expect(screen.getByText(/nghiệm thu CHƯA ĐẠT — cần khắc phục và gửi lại/i)).toBeInTheDocument();
      expect(screen.getByText('Làm lại (Nghiệm thu chưa đạt)')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /tiến độ/i })).not.toBeInTheDocument();
  });

  // ─── 3. Không cần tiếp nhận — đơn hiển thị Đang gia công & sẵn sàng Nghiệm thu ngay ─
  it('hiển thị trực tiếp trạng thái Đang gia công và nút Nghiệm thu kể cả với đơn CONFIRMED cũ', async () => {
    render(<LeaderOrdersPage />);
    await waitFor(() => {
      expect(screen.getByText('ORD-20261114-0001')).toBeInTheDocument();
    });

    expect(screen.queryByText('Tiếp nhận')).not.toBeInTheDocument();
    expect(leaderStaffService.leaderAcceptOrder).not.toHaveBeenCalled();
    // 2 đơn IN_PRODUCTION + CONFIRMED cũ (mockOrders[0], mockOrders[1]) đều có nút Nghiệm thu ngay
    expect(screen.getAllByRole('button', { name: 'Nghiệm thu' })).toHaveLength(2);
  });

  // ─── 4. Xem chi tiết bản vẽ & thông số kỹ thuật ──────────────────
  it('mở modal chi tiết khi nhấn Xem chi tiết và hiển thị thông số D x R x C cm', async () => {
    const user = userEvent.setup();
    render(<LeaderOrdersPage />);

    await waitFor(() => {
      const viewButtons = screen.getAllByText('Xem chi tiết');
      expect(viewButtons.length).toBeGreaterThan(0);
    });

    const firstViewBtn = screen.getAllByText('Xem chi tiết')[0];
    await user.click(firstViewBtn);

    await waitFor(() => {
      expect(screen.getByText(/bản vẽ kỹ thuật & thông số gia công/i)).toBeInTheDocument();
      expect(screen.getByText(/bản vẽ đã khóa/i)).toBeInTheDocument();
      expect(screen.getByText('180 × 90 × 75 cm')).toBeInTheDocument();
      expect(screen.getByText('Gỗ Sồi Nga')).toBeInTheDocument();
      expect(screen.getByText('Tự nhiên')).toBeInTheDocument();
    });
  });

  // ─── 5. Gửi nghiệm thu lên Chủ xưởng ─────────────────────────────
  it('mở modal nghiệm thu và gửi yêu cầu nghiệm thu lên Chủ xưởng', async () => {
    const user = userEvent.setup();
    render(<LeaderOrdersPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Nghiệm thu').length).toBeGreaterThanOrEqual(2);
    });

    const inspectBtn = screen.getAllByText('Nghiệm thu')[1];
    await user.click(inspectBtn);

    await waitFor(() => {
      expect(screen.getByText(/nộp nghiệm thu sản phẩm/i)).toBeInTheDocument();
    });

    const submitBtn = screen.getByText('Xác nhận nộp nghiệm thu');
    await user.click(submitBtn);

    expect(leaderStaffService.leaderSubmitInspection).toHaveBeenCalledWith(2, expect.objectContaining({
      images: [],
    }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/nghiệm thu/i));
    });
  });

  it('hiển thị lỗi rõ ràng khi upload ảnh nghiệm thu thất bại thay vì lưu base64 cục bộ', async () => {
    const user = userEvent.setup();
    leaderStaffService.uploadInspectionImages.mockRejectedValueOnce({
      response: { data: { detail: 'Chỉ hỗ trợ ảnh JPG, PNG, WEBP tối đa 5MB.' } },
    });

    render(<LeaderOrdersPage />);
    await waitFor(() => {
      expect(screen.getAllByText('Nghiệm thu').length).toBeGreaterThanOrEqual(2);
    });

    await user.click(screen.getAllByText('Nghiệm thu')[1]);

    const fileInput = document.querySelector('input[type="file"]');
    const badFile = new File(['bad'], 'test.heic', { type: 'image/heic' });
    await user.upload(fileInput, badFile);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Chỉ hỗ trợ ảnh JPG, PNG, WEBP tối đa 5MB.');
    });

    await user.click(screen.getByText('Xác nhận nộp nghiệm thu'));
    expect(leaderStaffService.leaderSubmitInspection).toHaveBeenCalledWith(2, expect.objectContaining({
      images: [],
    }));
  });
});

