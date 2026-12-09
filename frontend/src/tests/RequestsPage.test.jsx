import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RequestsPage } from '../pages/sale-pages/RequestsPage';
import * as saleOrderService from '../services/saleOrderService';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('../services/saleOrderService');
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('RequestsPage Component', () => {
  const mockRequests = [
    {
      requestId: 201,
      requestCode: 'REQ-20261124-0001',
      customerName: 'Đặng Quốc Anh',
      customerPhone: '0933221100',
      orderType: 'CUSTOM',
      status: 'DESIGNED',
      quotedPrice: null,
      quotedAt: null,
      createdAt: '2026-11-24T08:00:00Z',
      items: [
        {
          requestItemId: 1,
          itemName: 'Bộ bàn ghế ăn gỗ sồi 6 ghế',
          quantity: 1,
          unitPrice: 16500000,
          lengthCm: 160,
          widthCm: 80,
          heightCm: 75,
        },
      ],
    },
    {
      requestId: 202,
      requestCode: 'REQ-20261124-0002',
      customerName: 'Lê Thu Hương',
      customerPhone: '0977665544',
      orderType: 'READY',
      status: 'CONFIRMED',
      createdAt: '2026-11-24T09:30:00Z',
      items: [
        {
          requestItemId: 2,
          itemName: 'Kệ tivi gỗ óc chó cao cấp',
          quantity: 1,
          unitPrice: 9200000,
        },
      ],
    },
    {
      requestId: 203,
      requestCode: 'REQ-20261124-0003',
      customerName: 'Phạm Minh Khoa',
      customerPhone: '0911223344',
      orderType: 'CUSTOM',
      status: 'DESIGNING',
      createdAt: '2026-11-24T10:00:00Z',
      items: [
        {
          requestItemId: 3,
          itemName: 'Tủ quần áo kịch trần',
          quantity: 1,
          unitPrice: 14000000,
        },
      ],
    },
    {
      requestId: 204,
      requestCode: 'REQ-20261124-0004',
      customerName: 'Nguyễn Gia Bảo',
      customerPhone: '0988112233',
      orderType: 'CUSTOM',
      status: 'CONFIRMED',
      quotedPrice: 18500000,
      quotedAt: '2026-11-24T11:15:00Z',
      staffNote: 'Đã chốt giá hoàn thiện gỗ sồi với anh Bảo',
      createdAt: '2026-11-24T11:00:00Z',
      items: [
        {
          requestItemId: 4,
          itemName: 'Bộ sofa gỗ sồi chữ L',
          quantity: 1,
          unitPrice: 18500000,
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
        totalItems: 4,
        itemsPerPage: 10,
      },
    });
    saleOrderService.getRequestById.mockImplementation((id) => {
      const found = mockRequests.find((r) => r.requestId === id);
      return Promise.resolve({ data: found });
    });
  });

  it('renders header, status tabs, finalized price column, and request table correctly', async () => {
    render(<RequestsPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Quản lý yêu cầu đặt hàng' })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0001')).toBeInTheDocument();
      expect(screen.getByText('Đặng Quốc Anh')).toBeInTheDocument();
      expect(screen.getByText('REQ-20261124-0002')).toBeInTheDocument();
      expect(screen.getByText('Lê Thu Hương')).toBeInTheDocument();
      expect(screen.getByText('REQ-20261124-0004')).toBeInTheDocument();
      expect(screen.getByText(/18\.500\.000\s*₫/)).toBeInTheDocument();
    });
  });

  it('filters requests when clicking status tabs including CONFIRMED', async () => {
    render(<RequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0001')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Tất cả yêu cầu/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ xử lý/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ thiết kế/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã có bản vẽ/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã chốt giá/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ ký hợp đồng/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã chuyển đơn hàng/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã từ chối/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Đã có bản vẽ/i }));
    await waitFor(() => {
      expect(saleOrderService.getRequests).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'DESIGNED' })
      );
    });

    await user.click(screen.getByRole('button', { name: /Đã chốt giá/i }));
    await waitFor(() => {
      expect(saleOrderService.getRequests).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'CONFIRMED' })
      );
    });
  });

  it('opens detail modal and distinguishes DESIGNED waiting quote vs CONFIRMED finalized quote', async () => {
    render(<RequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0001')).toBeInTheDocument();
    });

    const detailButtons = screen.getAllByRole('button', { name: /Chi tiết/i });
    await user.click(detailButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chi tiết yêu cầu' })).toBeInTheDocument();
      expect(screen.getByText('#REQ-20261124-0001')).toBeInTheDocument();
      expect(
        screen.getByText(/đang làm việc với khách để chốt giá cuối cùng/i)
      ).toBeInTheDocument();
    }, { timeout: 4000 });

    await user.click(screen.getByRole('button', { name: 'Đóng cửa sổ' }));

    await user.click(screen.getAllByRole('button', { name: /Chi tiết/i })[3]);
    await waitFor(() => {
      expect(screen.getByText('#REQ-20261124-0004')).toBeInTheDocument();
      expect(screen.getByText('Chủ xưởng đã chốt giá cuối cùng')).toBeInTheDocument();
      expect(screen.getByText('Đã chốt giá hoàn thiện gỗ sồi với anh Bảo')).toBeInTheDocument();
    }, { timeout: 4000 });
  });

  it('blocks Tạo HĐ for CUSTOM DESIGNED until finalized to CONFIRMED, then opens contract modal', async () => {
    render(<RequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0001')).toBeInTheDocument();
      expect(screen.getByText('REQ-20261124-0004')).toBeInTheDocument();
    });

    // CUSTOM đang ở DESIGNED chưa có Tạo HĐ, chỉ hiện Chờ chốt giá
    const designedRow = screen.getByText('REQ-20261124-0001').closest('tr');
    expect(within(designedRow).queryByRole('button', { name: /Tạo HĐ/i })).not.toBeInTheDocument();
    expect(within(designedRow).getByText('Chờ chốt giá')).toBeInTheDocument();

    // CUSTOM đã CONFIRMED mở nút Tạo HĐ
    const confirmedCustomRow = screen.getByText('REQ-20261124-0004').closest('tr');
    const createContractBtn = within(confirmedCustomRow).getByRole('button', { name: /Tạo HĐ/i });
    await user.click(createContractBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chuyển yêu cầu thành Hợp đồng' })).toBeInTheDocument();
      expect(screen.getByDisplayValue('Nguyễn Gia Bảo')).toBeInTheDocument();
    });
  });

  it('shows Sửa button only for CUSTOM requests before owner approval and navigates to edit page', async () => {
    render(<RequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0003')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: 'Sửa yêu cầu REQ-20261124-0001' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sửa yêu cầu REQ-20261124-0002' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sửa yêu cầu REQ-20261124-0004' })).not.toBeInTheDocument();

    const editBtn = screen.getByRole('button', { name: 'Sửa yêu cầu REQ-20261124-0003' });
    await user.click(editBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/sale/requests/create?editId=203');
  });

  it('defaults READY request <= 10,000,000 VND to direct order without contract and locks if > 10M', async () => {
    saleOrderService.convertRequestToOrder.mockResolvedValue({
      status: 201,
      data: {
        orderId: 601,
        orderCode: 'ORD-20261208-0601',
        contractId: null,
        totalAmount: 9200000,
      },
    });

    render(<RequestsPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0002')).toBeInTheDocument();
    });

    const readyRow = screen.getByText('REQ-20261124-0002').closest('tr');
    const convertBtn = within(readyRow).getByRole('button', { name: /Tạo HĐ \/ Đơn/i });
    await user.click(convertBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chuyển yêu cầu thành Đơn hàng' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đơn trực tiếp \(Không hợp đồng\)/i })).toHaveAttribute('aria-pressed', 'true');
    });

    // Submit directly as order without contract
    await user.click(screen.getByRole('button', { name: 'Tạo đơn hàng trực tiếp' }));

    await waitFor(() => {
      expect(saleOrderService.convertRequestToOrder).toHaveBeenCalledWith(
        202,
        expect.objectContaining({
          customerName: 'Lê Thu Hương',
          customerPhone: '0977665544',
        })
      );
      expect(saleOrderService.convertRequestToContract).not.toHaveBeenCalled();
    });

    // Re-open modal and increase quantity from 1 -> 2 (18,400,000 > 10,000,000) => auto-locks to contract
    await waitFor(() => {
      expect(screen.getByText('REQ-20261124-0002')).toBeInTheDocument();
    });
    const refreshedReadyRow = screen.getByText('REQ-20261124-0002').closest('tr');
    await user.click(within(refreshedReadyRow).getByRole('button', { name: /Tạo HĐ \/ Đơn/i }));
    await screen.findByRole('heading', { name: 'Chuyển yêu cầu thành Đơn hàng' });
    const itemTitle = screen.getByText('Kệ tivi gỗ óc chó cao cấp');
    const itemRow = itemTitle.closest('div').parentElement;
    const rowButtons = within(itemRow).getAllByRole('button');
    // rowButtons: [minus, plus, delete]
    await user.click(rowButtons[1]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chuyển yêu cầu thành Hợp đồng' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đơn trực tiếp \(Không hợp đồng\)/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Tạo hợp đồng' })).toBeInTheDocument();
    });
  });
});
