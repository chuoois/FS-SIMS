import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrdersPage } from '../pages/sale-pages/OrdersPage';
import * as saleOrderService from '../services/saleOrderService';
import toast from 'react-hot-toast';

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

describe('OrdersPage Component', () => {
  const mockOrders = [
    {
      orderId: 101,
      orderCode: 'ORD-20261124-0001',
      contractCode: 'HD-20261120-0001',
      contactName: 'Phạm Minh Tuấn',
      contactPhone: '0912345678',
      orderType: 'CUSTOM',
      totalAmount: 18500000,
      depositAmount: 5000000,
      paidAmount: 5000000,
      remainingAmount: 13500000,
      status: 'CONFIRMED',
      items: [
        {
          orderItemId: 1,
          productName: 'Tủ quần áo gỗ sồi Nga 4 cánh',
          productCode: 'TQA-01',
          quantity: 1,
          unitPrice: 18500000,
          totalPrice: 18500000,
          lengthCm: 200,
          widthCm: 60,
          heightCm: 220,
          materialName: 'Gỗ sồi Nga',
          colorName: 'Màu tự nhiên',
        },
      ],
    },
    {
      orderId: 102,
      orderCode: 'ORD-20261124-0002',
      contractCode: null,
      contactName: 'Hoàng Lan Anh',
      contactPhone: '0987654321',
      orderType: 'READY',
      totalAmount: 4200000,
      depositAmount: 4200000,
      paidAmount: 4200000,
      remainingAmount: 0,
      status: 'READY_TO_DELIVER',
      items: [
        {
          orderItemId: 2,
          productName: 'Bàn trà sofa gỗ hương',
          productCode: 'BT-02',
          quantity: 1,
          unitPrice: 4200000,
          totalPrice: 4200000,
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    saleOrderService.getOrders.mockResolvedValue({
      data: mockOrders,
      pagination: {
        currentPage: 1,
        totalPages: 1,
        totalItems: 2,
        itemsPerPage: 10,
      },
    });
    saleOrderService.getOrderById.mockImplementation((id) => {
      const found = mockOrders.find((o) => o.orderId === id);
      return Promise.resolve({ data: found });
    });
  });

  it('renders page header, status tabs, and order table correctly', async () => {
    render(<OrdersPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Quản lý đơn hàng' })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('ORD-20261124-0001')).toBeInTheDocument();
      expect(screen.getByText('Phạm Minh Tuấn')).toBeInTheDocument();
      expect(screen.getByText('ORD-20261124-0002')).toBeInTheDocument();
      expect(screen.getByText('Hoàng Lan Anh')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Đang giao/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đã hủy/i })).not.toBeInTheDocument();
  });

  it('does not display CANCELLED orders even if present in API response', async () => {
    saleOrderService.getOrders.mockResolvedValueOnce({
      data: [
        ...mockOrders,
        {
          orderId: 109,
          orderCode: 'ORD-20261124-0009',
          contactName: 'Đơn Hủy Cũ',
          contactPhone: '0900111999',
          orderType: 'CUSTOM',
          totalAmount: 10000000,
          depositAmount: 3000000,
          paidAmount: 3000000,
          remainingAmount: 7000000,
          status: 'CANCELLED',
          items: [],
        },
      ],
      pagination: { currentPage: 1, totalPages: 1, totalItems: 2, itemsPerPage: 10 },
    });

    render(<OrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('ORD-20261124-0001')).toBeInTheDocument();
    });

    expect(screen.queryByText('ORD-20261124-0009')).not.toBeInTheDocument();
    expect(screen.queryByText('Đơn Hủy Cũ')).not.toBeInTheDocument();
  });

  it('filters orders when clicking a status tab', async () => {
    render(<OrdersPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('ORD-20261124-0001')).toBeInTheDocument();
    });

    const confirmedTab = screen.getByRole('button', { name: /Đã xác nhận/i });
    await user.click(confirmedTab);

    await waitFor(() => {
      expect(saleOrderService.getOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'CONFIRMED',
        })
      );
    });
  });

  it('opens detail modal on clicking Chi tiết', async () => {
    render(<OrdersPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('ORD-20261124-0001')).toBeInTheDocument();
    });

    const detailButtons = screen.getAllByRole('button', { name: /Chi tiết/i });
    await user.click(detailButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Chi tiết đơn hàng ORD-20261124-0001/i)).toBeInTheDocument();
      expect(screen.getAllByText('Tủ quần áo gỗ sồi Nga 4 cánh').length).toBeGreaterThan(0);
      expect(screen.getByText('Tình trạng thanh toán')).toBeInTheDocument();
    });
  });

    it('navigates to create order page on clicking Tạo đơn tại quầy', async () => {
    render(<OrdersPage />);
    const user = userEvent.setup();

    const createBtn = screen.getByRole('button', { name: /Tạo đơn tại quầy/i });
    await user.click(createBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/sale/create-order');
  });

  it('opens settlement modal for order with remaining deposit balance and completes order after confirmation', async () => {
    const unpaidDeliveringOrder = {
      ...mockOrders[0],
      orderId: 103,
      orderCode: 'ORD-20261124-0003',
      status: 'DELIVERING',
      totalAmount: 18500000,
      depositAmount: 5000000,
      paidAmount: 5000000,
      remainingAmount: 13500000,
    };
    saleOrderService.getOrders.mockResolvedValueOnce({
      data: [unpaidDeliveringOrder],
      pagination: { currentPage: 1, totalPages: 1, totalItems: 1, itemsPerPage: 10 },
    });
    saleOrderService.completeOrderDelivery.mockResolvedValueOnce({
      status: 200,
      data: {
        ...unpaidDeliveringOrder,
        status: 'COMPLETED',
        paidAmount: 18500000,
        remainingAmount: 0,
      },
    });

    render(<OrdersPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('ORD-20261124-0003')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Hoàn tất/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Hoàn tất đơn hàng ORD-20261124-0003/i })
      ).toBeInTheDocument();
    });

    const submitBtn = screen.getByRole('button', { name: /Xác nhận tất toán & Hoàn tất/i });
    expect(submitBtn).toBeDisabled();

    await user.type(
      screen.getByLabelText(/Ghi chú tất toán/i),
      'Khách thanh toán đủ khi nhận hàng'
    );
    await user.click(screen.getByRole('checkbox'));
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);

    await waitFor(() => {
      expect(saleOrderService.completeOrderDelivery).toHaveBeenCalledWith(103, {
        settleRemaining: true,
        paymentNote: 'Khách thanh toán đủ khi nhận hàng',
      });
      expect(toast.success).toHaveBeenCalledWith(
        'Đã tất toán phần còn lại và hoàn tất đơn hàng!'
      );
    });
  });

  it('completes fully paid order directly from settlement modal and handles error', async () => {
    saleOrderService.completeOrderDelivery.mockRejectedValueOnce({
      response: { data: { message: 'Không thể hoàn tất đơn hàng lúc này.' } },
    });

    render(<OrdersPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('ORD-20261124-0002')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Hoàn tất/i }));

    await waitFor(() => {
      expect(screen.getByText(/Đơn hàng đã thanh toán đủ 100%/i)).toBeInTheDocument();
    });

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận hoàn tất đơn/i });
    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(saleOrderService.completeOrderDelivery).toHaveBeenCalledWith(102, {
        settleRemaining: true,
        paymentNote: undefined,
      });
      expect(toast.error).toHaveBeenCalledWith('Không thể hoàn tất đơn hàng lúc này.');
    });
  });
});
