import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import ManageCustomerRequestsPage from '../pages/owner-pages/ManageCustomerRequestsPage';
import * as saleOrderService from '../services/saleOrderService';

vi.mock('../services/saleOrderService');
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('ManageCustomerRequestsPage Component', () => {
  const mockRequests = [
    {
      requestId: 501,
      requestCode: 'REQ-WOOD-202611-001',
      customerName: 'Trần Văn Long',
      customerPhone: '0912345678',
      orderType: 'CUSTOM',
      status: 'DESIGNING',
      createdAt: '2026-11-24T08:00:00Z',
      items: [
        {
          requestItemId: 101,
          itemName: 'Bàn họp gỗ sồi tự nhiên 3m2',
          quantity: 1,
          lengthCm: 320,
          widthCm: 120,
          heightCm: 76,
          notes: 'Gỗ sồi Bắc Mỹ, sơn bóng PU mờ',
        },
      ],
      designs: [],
    },
    {
      requestId: 502,
      requestCode: 'REQ-WOOD-202611-002',
      customerName: 'Hoàng Minh Tuấn',
      customerPhone: '0987654321',
      orderType: 'CUSTOM',
      status: 'DESIGNED',
      createdAt: '2026-11-24T09:15:00Z',
      items: [
        {
          requestItemId: 102,
          itemName: 'Tủ rượu gỗ gõ đỏ 4 cánh',
          quantity: 1,
          lengthCm: 220,
          widthCm: 45,
          heightCm: 210,
          notes: 'Chạm hoa văn tân cổ điển nhẹ',
        },
      ],
      designs: [
        {
          imageId: 1,
          imageUrl: 'https://example.com/banve1.jpg',
          imageType: 'TECHNICAL_DRAWING',
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    saleOrderService.getRequests.mockResolvedValue({
      data: mockRequests,
      pagination: {
        currentPage: 1,
        totalPages: 1,
        totalItems: 2,
        itemsPerPage: 10,
      },
    });
    saleOrderService.getRequestById.mockImplementation((id) => {
      const found = mockRequests.find((r) => r.requestId === id);
      return Promise.resolve({ data: found });
    });
    saleOrderService.cancelRequest.mockResolvedValue({
      status: 200,
      message: 'Hủy yêu cầu khách hàng thành công.',
      data: { ...mockRequests[0], status: 'CANCELLED' },
    });
  });

  it('renders header, status tabs, and request table correctly', async () => {
    render(<ManageCustomerRequestsPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Quản lý yêu cầu khách hàng' })
    ).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Làm mới/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
      expect(screen.getByText('Trần Văn Long')).toBeInTheDocument();
      expect(screen.getByText('REQ-WOOD-202611-002')).toBeInTheDocument();
      expect(screen.getByText('Hoàng Minh Tuấn')).toBeInTheDocument();
    });
  });

  it('filters requests when clicking status tabs', async () => {
    render(<ManageCustomerRequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
    });

    // Check only allowed owner status tabs exist
    expect(screen.getByRole('button', { name: /Tất cả yêu cầu/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ thiết kế/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã có bản vẽ/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ ký hợp đồng/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã chuyển đơn hàng/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã từ chối/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã hủy/i })).toBeInTheDocument();

    // Verify removed tabs do not exist
    expect(screen.queryByRole('button', { name: /Chờ xử lý/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đã chốt duyệt/i })).not.toBeInTheDocument();

    const designingTab = screen.getByRole('button', { name: /Chờ thiết kế/i });
    await user.click(designingTab);

    // Filter should trigger API call with status=DESIGNING
    await waitFor(() => {
      expect(saleOrderService.getRequests).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'DESIGNING' })
      );
    });
  });

  it('searches with custom keywords', async () => {
    render(<ManageCustomerRequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo mã yêu cầu/i);
    await user.type(searchInput, 'Hoàng Minh');

    await waitFor(() => {
      expect(saleOrderService.getRequests).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Hoàng Minh' })
      );
    });
  });

  it('opens detail modal when clicking action button', async () => {
    render(<ManageCustomerRequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
    });

    const actionButtons = screen.getAllByRole('button', { name: /Xem & Gửi thiết kế/i });
    await user.click(actionButtons[0]);

    await waitFor(() => {
      expect(saleOrderService.getRequestById).toHaveBeenCalledWith(501);
      expect(screen.getByText('Chi tiết yêu cầu đặt đóng')).toBeInTheDocument();
    });
  });

  it('filters by CANCELLED status tab and hides cancel button for terminal statuses', async () => {
    const requestsWithTerminal = [
      ...mockRequests,
      {
        requestId: 503,
        requestCode: 'REQ-WOOD-202611-003',
        customerName: 'Lê Hoàng Nam',
        customerPhone: '0909112233',
        orderType: 'CUSTOM',
        status: 'CANCELLED',
        rejectReason: 'Khách thay đổi ý định',
        createdAt: '2026-11-24T10:00:00Z',
        items: [],
      },
      {
        requestId: 504,
        requestCode: 'REQ-WOOD-202611-004',
        customerName: 'Phạm Thị Mai',
        customerPhone: '0909445566',
        orderType: 'CUSTOM',
        status: 'CONVERTED',
        createdAt: '2026-11-24T11:00:00Z',
        items: [],
      },
    ];
    saleOrderService.getRequests.mockResolvedValue({
      data: requestsWithTerminal,
      pagination: {
        currentPage: 1,
        totalPages: 1,
        totalItems: 4,
        itemsPerPage: 10,
      },
    });

    const user = userEvent.setup();
    render(<ManageCustomerRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-003')).toBeInTheDocument();
      expect(screen.getByText('REQ-WOOD-202611-004')).toBeInTheDocument();
    });

    // Only 501 (DESIGNING) and 502 (DESIGNED) have "Hủy" button; 503 (CANCELLED) and 504 (CONVERTED) do not
    const cancelButtons = screen.getAllByRole('button', { name: 'Hủy' });
    expect(cancelButtons).toHaveLength(2);

    const cancelledRow = screen.getByText('REQ-WOOD-202611-003').closest('tr');
    expect(within(cancelledRow).queryByRole('button', { name: 'Hủy' })).not.toBeInTheDocument();

    const cancelledTab = screen.getByRole('button', { name: /Đã hủy/i });
    await user.click(cancelledTab);

    await waitFor(() => {
      expect(saleOrderService.getRequests).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'CANCELLED' })
      );
    });
  });

  it('opens cancel dialog from table row and cancels request with optional reason', async () => {
    const user = userEvent.setup();
    render(<ManageCustomerRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole('button', { name: 'Hủy' });
    await user.click(cancelButtons[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Xác nhận hủy yêu cầu khách hàng')).toBeInTheDocument();

    const reasonInput = within(dialog).getByLabelText(/Lý do hủy yêu cầu/i);
    await user.type(reasonInput, 'Khách hủy đơn đặt đóng');

    const confirmBtn = within(dialog).getByRole('button', { name: /Xác nhận hủy/i });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(saleOrderService.cancelRequest).toHaveBeenCalledWith(501, {
        reason: 'Khách hủy đơn đặt đóng',
      });
      expect(toast.success).toHaveBeenCalledWith(
        'Đã hủy yêu cầu REQ-WOOD-202611-001 thành công.'
      );
    });
  });

  it('shows error toast when cancel request fails', async () => {
    saleOrderService.cancelRequest.mockRejectedValueOnce({
      response: {
        data: {
          detail: 'Không thể hủy yêu cầu đã chuyển thành hợp đồng đã ký hoặc đơn hàng.',
        },
      },
    });

    const user = userEvent.setup();
    render(<ManageCustomerRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Hủy' })[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Xác nhận hủy/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Không thể hủy yêu cầu đã chuyển thành hợp đồng đã ký hoặc đơn hàng.'
      );
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('allows cancelling from detail modal and hides design upload form when CANCELLED', async () => {
    const cancelledRequestDetail = {
      ...mockRequests[0],
      status: 'CANCELLED',
      rejectReason: 'Khách yêu cầu hủy',
    };
    saleOrderService.getRequestById
      .mockResolvedValueOnce({ data: mockRequests[0] })
      .mockResolvedValueOnce({ data: cancelledRequestDetail });

    const user = userEvent.setup();
    render(<ManageCustomerRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /Xem & Gửi thiết kế/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Hủy yêu cầu/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Gửi bản thiết kế sang Sales/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Hủy yêu cầu/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Xác nhận hủy/i }));

    await waitFor(() => {
      expect(saleOrderService.cancelRequest).toHaveBeenCalledWith(501, {});
      expect(screen.getByText('Yêu cầu khách hàng này đã bị hủy.')).toBeInTheDocument();
      expect(screen.getByText('Khách yêu cầu hủy')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Gửi bản thiết kế sang Sales/i })).not.toBeInTheDocument();
    });
  });
});
