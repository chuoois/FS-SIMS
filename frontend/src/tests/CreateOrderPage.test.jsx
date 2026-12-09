import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateOrderPage } from '../pages/sale-pages/CreateOrderPage';
import * as saleOrderService from '../services/saleOrderService';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams()],
}));

vi.mock('../services/saleOrderService');
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('../components/common/PrintContractModal', () => ({
  PrintContractModal: ({ isOpen }) => (isOpen ? <div data-testid="print-modal">Print Modal</div> : null),
}));

describe('CreateOrderPage Component', () => {
  const mockProducts = [
    {
      productId: 1,
      productCode: 'PRD-001',
      productName: 'Bàn ăn Concorde mặt đá',
      price: 12000000,
      stockQuantity: 5,
      imageUrl: 'https://example.com/table.jpg',
      categoryName: 'Bàn ăn',
      roomName: 'Phòng ăn',
    },
    {
      productId: 2,
      productCode: 'PRD-002',
      productName: 'Ghế ăn Grace bọc da',
      price: 2500000,
      stockQuantity: 10,
      imageUrl: 'https://example.com/chair.jpg',
      categoryName: 'Ghế',
      roomName: 'Phòng ăn',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    saleOrderService.getProductMetadata.mockResolvedValue({
      data: { categories: [], rooms: [], materials: [], colors: [] },
    });
    saleOrderService.getWarehouseProducts.mockResolvedValue({
      data: mockProducts,
      pagination: { totalItems: 2, totalPages: 1, currentPage: 1, itemsPerPage: 6 },
    });
  });

  it('renders header and product list from warehouse', async () => {
    render(<CreateOrderPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Tạo hợp đồng bán hàng tại quầy' })).toBeInTheDocument();
    expect(screen.getByText('Giỏ hàng tại quầy')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Bàn ăn Concorde mặt đá')).toBeInTheDocument();
      expect(screen.getByText('Ghế ăn Grace bọc da')).toBeInTheDocument();
    });
  });

  it('adds product to cart when clicking Thêm giỏ', async () => {
    render(<CreateOrderPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('Bàn ăn Concorde mặt đá')).toBeInTheDocument();
    });

    const addButtons = screen.getAllByRole('button', { name: /Thêm giỏ/i });
    await user.click(addButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('1 món')).toBeInTheDocument();
      expect(screen.getAllByText('12.000.000 ₫').length).toBeGreaterThan(0);
    });
  });

  it('validates minimum delivery date and required fields on submitting form', async () => {
    render(<CreateOrderPage />);

    await waitFor(() => {
      expect(screen.getByText('Bàn ăn Concorde mặt đá')).toBeInTheDocument();
    });

    const submitBtn = screen.getByRole('button', { name: 'Tạo hợp đồng bán hàng tại quầy' });
    expect(submitBtn).toBeDisabled();
  });

  it('defaults to direct order (no contract) for cart <= 10,000,000 VND and submits via createDirectOrder', async () => {
    saleOrderService.createDirectOrder.mockResolvedValue({
      status: 201,
      data: {
        orderId: 501,
        orderCode: 'ORD-20261208-0501',
        contractId: null,
        totalAmount: 2500000,
      },
    });

    render(<CreateOrderPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('Ghế ăn Grace bọc da')).toBeInTheDocument();
    });

    const addButtons = screen.getAllByRole('button', { name: /Thêm giỏ/i });
    await user.click(addButtons[1]); // 2,500,000 <= 10,000,000

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tạo đơn hàng trực tiếp' })).toBeInTheDocument();
      expect(screen.getByText('Đơn lẻ ≤ 10 triệu')).toBeInTheDocument();
    });

    const directBtn = screen.getByRole('button', { name: /Đơn trực tiếp \(Không HĐ\)/i });
    const contractBtn = screen.getByRole('button', { name: /Lập hợp đồng mua bán/i });
    expect(directBtn).toHaveAttribute('aria-pressed', 'true');
    expect(directBtn).not.toBeDisabled();

    // Có thể chuyển sang Lập hợp đồng nếu khách vẫn muốn ký hợp đồng
    await user.click(contractBtn);
    expect(screen.getByRole('button', { name: 'Tạo hợp đồng bán hàng tại quầy' })).toBeInTheDocument();

    // Chuyển lại Đơn trực tiếp và tạo đơn ngay không cần hợp đồng
    await user.click(directBtn);
    await user.click(screen.getByRole('button', { name: /Thu đủ 100%/i }));

    await user.type(screen.getByPlaceholderText('Nhập hoặc tìm theo họ tên...'), 'Trần Minh Tâm');
    await user.type(screen.getByPlaceholderText('0912345678...'), '0909888777');

    await user.click(screen.getByRole('button', { name: 'Tạo đơn hàng trực tiếp' }));

    await waitFor(() => {
      expect(saleOrderService.createDirectOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          customer_name: 'Trần Minh Tâm',
          customer_phone: '0909888777',
          deposit_amount: 2500000,
          items: [
            expect.objectContaining({
              productId: 2,
              quantity: 1,
              unitPrice: 2500000,
            }),
          ],
        })
      );
      expect(saleOrderService.createOfflineContract).not.toHaveBeenCalled();
    });
  });

  it('locks to mandatory contract when cart total exceeds 10,000,000 VND', async () => {
    render(<CreateOrderPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText('Bàn ăn Concorde mặt đá')).toBeInTheDocument();
    });

    const addButtons = screen.getAllByRole('button', { name: /Thêm giỏ/i });
    await user.click(addButtons[0]); // 12,000,000 > 10,000,000

    await waitFor(() => {
      expect(screen.getByText('Đơn > 10 triệu: Bắt buộc HĐ')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đơn trực tiếp \(Không HĐ\)/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Tạo hợp đồng bán hàng tại quầy' })).toBeInTheDocument();
    });
  });
});
