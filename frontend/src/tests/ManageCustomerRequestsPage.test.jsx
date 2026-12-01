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
    expect(screen.getByRole('button', { name: /Đã chốt giá/i })).toBeInTheDocument();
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

    await user.click(screen.getByRole('button', { name: /Đã chốt giá/i }));
    await waitFor(() => {
      expect(saleOrderService.getRequests).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'CONFIRMED' })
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

  it('filters by CANCELLED status tab and only shows cancel button for newly sent DESIGNING requests', async () => {
    const requestsWithOtherStatuses = [
      ...mockRequests,
      {
        requestId: 505,
        requestCode: 'REQ-WOOD-202611-005',
        customerName: 'Nguyễn Minh Đức',
        customerPhone: '0909333444',
        orderType: 'CUSTOM',
        status: 'CONFIRMED',
        createdAt: '2026-11-24T09:30:00Z',
        items: [],
      },
      {
        requestId: 506,
        requestCode: 'REQ-WOOD-202611-006',
        customerName: 'Vũ Thu Hà',
        customerPhone: '0909555666',
        orderType: 'CUSTOM',
        status: 'DRAFT',
        createdAt: '2026-11-24T09:45:00Z',
        items: [],
      },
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
      data: requestsWithOtherStatuses,
      pagination: {
        currentPage: 1,
        totalPages: 1,
        totalItems: 6,
        itemsPerPage: 10,
      },
    });

    const user = userEvent.setup();
    render(<ManageCustomerRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-003')).toBeInTheDocument();
      expect(screen.getByText('REQ-WOOD-202611-004')).toBeInTheDocument();
      expect(screen.getByText('REQ-WOOD-202611-005')).toBeInTheDocument();
      expect(screen.getByText('REQ-WOOD-202611-006')).toBeInTheDocument();
    });

    // Only 501 (DESIGNING) has "Hủy" button; DESIGNED (502), CONFIRMED (505), DRAFT (506), CANCELLED (503), CONVERTED (504) do not
    const cancelButtons = screen.getAllByRole('button', { name: 'Hủy' });
    expect(cancelButtons).toHaveLength(1);

    ['REQ-WOOD-202611-002', 'REQ-WOOD-202611-003', 'REQ-WOOD-202611-004', 'REQ-WOOD-202611-005', 'REQ-WOOD-202611-006'].forEach(
      (code) => {
        const row = screen.getByText(code).closest('tr');
        expect(within(row).queryByRole('button', { name: 'Hủy' })).not.toBeInTheDocument();
      }
    );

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

  it('allows cancelling from detail modal and hides unified send button when CANCELLED', async () => {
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
      // Không có nút gửi lẻ từng món; chỉ có 1 nút gửi duy nhất ở cuối
      expect(screen.queryByRole('button', { name: /Gửi bản thiết kế sang Sales/i })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Gửi thiết kế & Chốt giá sang Sales/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Hủy yêu cầu/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Xác nhận hủy/i }));

    await waitFor(() => {
      expect(saleOrderService.cancelRequest).toHaveBeenCalledWith(501, {});
      expect(screen.getByText('Yêu cầu khách hàng này đã bị hủy.')).toBeInTheDocument();
      expect(screen.getByText('Khách yêu cầu hủy')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Gửi thiết kế & Chốt giá sang Sales/i })
      ).not.toBeInTheDocument();
    });
  });

  it('keeps existing form layout with only 1 submit button, requires all fields across all items, and updates open modal live', async () => {
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-design-preview');
    URL.revokeObjectURL = vi.fn();

    const multiItemRequestWithRefOnly = {
      requestId: 501,
      requestCode: 'REQ-WOOD-202611-001',
      customerName: 'Trần Văn Long',
      customerPhone: '0912345678',
      orderType: 'CUSTOM',
      status: 'DESIGNING',
      budgetMin: 20000000,
      budgetMax: 30000000,
      createdAt: '2026-11-24T08:00:00Z',
      items: [
        {
          requestItemId: 101,
          itemName: 'Bàn họp gỗ sồi tự nhiên 3m2',
          quantity: 1,
          unitPrice: null,
          description: '',
          images: [
            // Ảnh mẫu khách gửi KHÔNG được đếm thành bản vẽ xưởng
            {
              imageId: 11,
              requestItemId: 101,
              imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/app_uploads/ref.jpg',
              imageType: 'CUSTOMER_REF',
              isOwnerDesign: false,
            },
          ],
        },
        {
          requestItemId: 105,
          itemName: 'Ghế chủ tọa gỗ sồi',
          quantity: 2,
          unitPrice: null,
          description: '',
          images: [],
        },
      ],
      images: [],
    };

    const updatedDtoAfterOneShot = {
      ...multiItemRequestWithRefOnly,
      status: 'CONFIRMED',
      quotedPrice: 24000000,
      quotedAt: '2026-11-30T16:35:00Z',
      staffNote: 'Đã chốt trọn bộ với anh Long',
      items: [
        {
          ...multiItemRequestWithRefOnly.items[0],
          description: 'Gỗ sồi sơn PU mờ',
          unitPrice: 18000000,
          images: [
            ...multiItemRequestWithRefOnly.items[0].images,
            {
              imageId: 888,
              requestImageId: 888,
              requestItemId: 101,
              imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve-101.jpg',
              imageType: 'OWNER_DESIGN',
              isOwnerDesign: true,
            },
          ],
        },
        {
          ...multiItemRequestWithRefOnly.items[1],
          description: 'Đệm bọc da bò Ý',
          unitPrice: 3000000,
          images: [
            {
              imageId: 889,
              requestImageId: 889,
              requestItemId: 105,
              imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve-105.jpg',
              imageType: 'OWNER_DESIGN',
              isOwnerDesign: true,
            },
          ],
        },
      ],
    };

    const updatedDtoAfterDelete = {
      ...updatedDtoAfterOneShot,
      status: 'DESIGNING',
      items: [
        {
          ...updatedDtoAfterOneShot.items[0],
          images: multiItemRequestWithRefOnly.items[0].images,
        },
        updatedDtoAfterOneShot.items[1],
      ],
    };

    saleOrderService.getRequestById.mockResolvedValueOnce({ data: multiItemRequestWithRefOnly });
    saleOrderService.submitRequestDesignAndQuote.mockResolvedValueOnce({
      status: 200,
      message: 'Đã gửi bản thiết kế và chốt giá cuối cùng sang Sales thành công.',
      data: updatedDtoAfterOneShot,
    });
    saleOrderService.deleteRequestDesignImage.mockResolvedValueOnce({
      message: 'Xóa ảnh thiết kế thành công',
      data: updatedDtoAfterDelete,
    });

    try {
      const user = userEvent.setup();
      render(<ManageCustomerRequestsPage />);

      await waitFor(() => {
        expect(screen.getByText('REQ-WOOD-202611-001')).toBeInTheDocument();
      });

      await user.click(screen.getAllByRole('button', { name: /Xem & Gửi thiết kế/i })[0]);
      await waitFor(() => {
        expect(screen.getByText('Chi tiết yêu cầu đặt đóng')).toBeInTheDocument();
        expect(screen.getAllByText('Chưa có bản vẽ').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Chưa gửi sang Sales \(0\/2 món đủ\)/i)).toBeInTheDocument();
      });

      // Không tồn tại nút gửi theo từng món
      expect(screen.queryByRole('button', { name: /Gửi bản thiết kế sang Sales/i })).not.toBeInTheDocument();
      const submitBtn = screen.getByRole('button', { name: /Gửi thiết kế & Chốt giá sang Sales/i });
      expect(submitBtn).toBeDisabled();

      // Điền đủ cho sản phẩm 1 (vẫn thiếu sản phẩm 2 -> nút vẫn disabled)
      const fileInputs = screen.getAllByLabelText(/Chọn ảnh bản vẽ kỹ thuật/i);
      await user.upload(fileInputs[0], new File(['img-101'], 'banve-101.jpg', { type: 'image/jpeg' }));
      await user.type(screen.getByLabelText(/Mô tả quy cách kỹ thuật cho món này/i, { selector: '#item-description-101' }), 'Gỗ sồi sơn PU mờ');
      await user.type(screen.getByLabelText('Đơn giá chốt cho Bàn họp gỗ sồi tự nhiên 3m2'), '18000000');

      expect(screen.getByText(/Chưa gửi sang Sales \(1\/2 món đủ\)/i)).toBeInTheDocument();
      expect(submitBtn).toBeDisabled();

      // Điền đủ cho sản phẩm 2 -> mở khóa nút gửi duy nhất
      await user.upload(fileInputs[1], new File(['img-105'], 'banve-105.jpg', { type: 'image/jpeg' }));
      await user.type(screen.getByLabelText(/Mô tả quy cách kỹ thuật cho món này/i, { selector: '#item-description-105' }), 'Đệm bọc da bò Ý');
      await user.type(screen.getByLabelText('Đơn giá chốt cho Ghế chủ tọa gỗ sồi'), '3000000');
      await user.type(screen.getByLabelText(/Ghi chú chốt giá với khách hàng/i), 'Đã chốt trọn bộ với anh Long');

      expect(screen.getByText(/24\.000\.000\s*₫/)).toBeInTheDocument();
      expect(submitBtn).toBeEnabled();

      await user.click(submitBtn);

      await waitFor(() => {
        expect(saleOrderService.submitRequestDesignAndQuote).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/Đã gửi sang Sales lúc/i)).toBeInTheDocument();
        expect(screen.getByText('Đã có 2 bản vẽ')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Cập nhật thiết kế & Giá chốt/i })).toBeInTheDocument();
        const savedImgs = screen.getAllByAltText(/Bản vẽ xưởng 1/i);
        expect(savedImgs[0]).toHaveAttribute(
          'src',
          'https://res.cloudinary.com/demo/image/upload/v1/design_files/banve-101.jpg'
        );
      });

      const sentFormData = saleOrderService.submitRequestDesignAndQuote.mock.calls[0][1];
      expect(JSON.parse(sentFormData.get('items'))).toEqual([
        { requestItemId: 101, description: 'Gỗ sồi sơn PU mờ', unitPrice: 18000000 },
        { requestItemId: 105, description: 'Đệm bọc da bò Ý', unitPrice: 3000000 },
      ]);
      expect(JSON.parse(sentFormData.get('file_item_ids'))).toEqual([101, 105]);
      expect(sentFormData.get('note')).toBe('Đã chốt trọn bộ với anh Long');

      // Xóa ảnh đã lưu trong modal vẫn cập nhật trực tiếp
      await user.click(screen.getAllByRole('button', { name: /Xóa bản vẽ/i })[0]);

      await waitFor(() => {
        expect(saleOrderService.deleteRequestDesignImage).toHaveBeenCalledWith(501, 888);
        expect(screen.queryByText('Đã có 2 bản vẽ')).not.toBeInTheDocument();
        expect(screen.getAllByText('Đã có 1 bản vẽ').length).toBeGreaterThanOrEqual(2);
      });
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('shows inline error and error toast when submitRequestDesignAndQuote fails', async () => {
    const completeRequest = {
      ...mockRequests[1],
      items: [
        {
          requestItemId: 102,
          itemName: 'Tủ rượu gỗ gõ đỏ 4 cánh',
          quantity: 1,
          unitPrice: 15000000,
          description: 'Gỗ gõ đỏ hoàn thiện PU mờ',
          images: [
            {
              imageId: 901,
              requestItemId: 102,
              imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/design_files/tu-ruou.jpg',
              imageType: 'OWNER_DESIGN',
              isOwnerDesign: true,
            },
          ],
        },
      ],
      images: [],
    };
    saleOrderService.getRequestById.mockResolvedValueOnce({ data: completeRequest });
    saleOrderService.submitRequestDesignAndQuote.mockRejectedValueOnce({
      response: {
        data: {
          detail: 'Yêu cầu này đã được lập hợp đồng, không thể thay đổi thiết kế hoặc giá chốt.',
        },
      },
    });

    const user = userEvent.setup();
    render(<ManageCustomerRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('REQ-WOOD-202611-002')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /Xem & Gửi thiết kế/i })[1]);
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Gửi thiết kế & Chốt giá sang Sales/i })
      ).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: /Gửi thiết kế & Chốt giá sang Sales/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Yêu cầu này đã được lập hợp đồng, không thể thay đổi thiết kế hoặc giá chốt.')
      ).toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith(
        'Yêu cầu này đã được lập hợp đồng, không thể thay đổi thiết kế hoặc giá chốt.'
      );
    });
  });
});
