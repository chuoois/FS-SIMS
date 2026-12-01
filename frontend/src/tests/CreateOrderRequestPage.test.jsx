import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateOrderRequestPage } from '../pages/sale-pages/CreateOrderRequestPage';
import * as saleOrderService from '../services/saleOrderService';
import toast from 'react-hot-toast';

const mockNavigate = vi.fn();
let mockSearchParams = new URLSearchParams();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [mockSearchParams],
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

describe('CreateOrderRequestPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    saleOrderService.getProductMetadata.mockResolvedValue({
      data: {
        categories: [{ categoryId: 1, categoryName: 'Tủ áo' }],
        rooms: [{ roomId: 1, roomName: 'Phòng ngủ' }],
        materials: [{ materialId: 1, materialName: 'Gỗ Sồi' }],
        colors: [{ colorId: 1, colorName: 'Tự nhiên', hexValue: '#D2B48C' }],
      },
    });
  });

  it('renders header and form sections properly', async () => {
    render(<CreateOrderRequestPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tạo yêu cầu đặt đóng nội thất' })
    ).toBeInTheDocument();
    expect(screen.getByText('1. Thông tin khách hàng & địa điểm lắp đặt')).toBeInTheDocument();
    expect(screen.getByText(/2. Danh mục sản phẩm đặt đóng theo yêu cầu/i)).toBeInTheDocument();
  });

  it('adds and removes item in custom product list', async () => {
    render(<CreateOrderRequestPage />);
    const user = userEvent.setup();

    expect(screen.getByText('Sản phẩm #1: Chưa đặt tên')).toBeInTheDocument();

    const addButtons = screen.getAllByRole('button', { name: /Thêm sản phẩm/i });
    await user.click(addButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Sản phẩm #2: Chưa đặt tên')).toBeInTheDocument();
    });

    const removeButtons = screen.getAllByRole('button', { name: /Xóa món/i });
    await user.click(removeButtons[0]);

    await waitFor(() => {
      expect(screen.queryByText('Sản phẩm #2: Chưa đặt tên')).not.toBeInTheDocument();
    });
  });

  it('does not allow submitting when required fields are empty', async () => {
    render(<CreateOrderRequestPage />);
    const user = userEvent.setup();

    expect(screen.getByLabelText(/Tên đơn hàng \/ Tên dự án nội thất/i)).toBeRequired();
    expect(screen.getByLabelText(/Họ và tên khách hàng/i)).toBeRequired();
    expect(screen.getByLabelText(/Số điện thoại liên hệ/i)).toBeRequired();
    expect(screen.getByLabelText(/Địa chỉ Email/i)).toBeRequired();
    expect(screen.getByLabelText(/Địa chỉ giao hàng & lắp đặt/i)).toBeRequired();
    expect(screen.getByLabelText(/Ngày hẹn hoàn thiện/i)).toBeRequired();
    expect(screen.getByLabelText(/Chiều dài \(cm\)/i)).toBeRequired();
    expect(screen.getByLabelText(/Chiều rộng \/ sâu \(cm\)/i)).toBeRequired();
    expect(screen.getByLabelText(/Chiều cao \(cm\)/i)).toBeRequired();
    expect(screen.getByLabelText(/Đơn giá tạm tính/i)).toBeRequired();
    expect(screen.getByLabelText(/Mô tả chi tiết & yêu cầu phụ kiện xưởng/i)).toBeRequired();

    const submitBtn = screen.getByRole('button', { name: /Kiểm tra & Gửi yêu cầu thiết kế/i });
    await user.click(submitBtn);

    expect(screen.queryByText('Kiểm tra hồ sơ yêu cầu đặt đóng nội thất')).not.toBeInTheDocument();
  });

  it('shows validation error when deliveryAddress is whitespace only', async () => {
    render(<CreateOrderRequestPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Tủ áo' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Tên đơn hàng \/ Tên dự án nội thất/i), {
      target: { value: 'Đơn đặt đóng tủ áo' },
    });
    fireEvent.change(screen.getByLabelText(/Họ và tên khách hàng/i), {
      target: { value: 'Nguyễn Văn An' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại liên hệ/i), {
      target: { value: '0912345678' },
    });
    fireEvent.change(screen.getByLabelText(/Địa chỉ Email/i), {
      target: { value: 'an@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Địa chỉ giao hàng & lắp đặt/i), {
      target: { value: '   ' },
    });

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 14);
    const futureStr = `${futureDate.getFullYear()}-${String(futureDate.getMonth() + 1).padStart(2, '0')}-${String(futureDate.getDate()).padStart(2, '0')}`;
    fireEvent.change(screen.getByLabelText(/Ngày hẹn hoàn thiện/i), {
      target: { value: futureStr },
    });

    fireEvent.change(screen.getByPlaceholderText('VD: Tủ quần áo 4 cánh lùa kịch trần'), {
      target: { value: 'Tủ áo 4 cánh' },
    });
    await user.selectOptions(screen.getByLabelText(/Danh mục/i), '1');
    await user.selectOptions(screen.getByLabelText(/Không gian phòng/i), '1');
    fireEvent.change(screen.getByLabelText(/Chiều dài \(cm\)/i), { target: { value: '200' } });
    fireEvent.change(screen.getByLabelText(/Chiều rộng \/ sâu \(cm\)/i), { target: { value: '60' } });
    fireEvent.change(screen.getByLabelText(/Chiều cao \(cm\)/i), { target: { value: '240' } });
    fireEvent.change(screen.getByLabelText(/Đơn giá tạm tính/i), { target: { value: '12000000' } });
    fireEvent.change(screen.getByLabelText(/Mô tả chi tiết & yêu cầu phụ kiện xưởng/i), {
      target: { value: 'Cánh lùa' },
    });

    await user.click(screen.getByRole('button', { name: /Kiểm tra & Gửi yêu cầu thiết kế/i }));

    expect(toast.error).toHaveBeenCalledWith('Vui lòng nhập địa chỉ giao hàng & lắp đặt.');
    expect(screen.queryByText('Kiểm tra hồ sơ yêu cầu đặt đóng nội thất')).not.toBeInTheDocument();
  });

  it('loads existing CUSTOM request in edit mode and submits update', async () => {
    mockSearchParams = new URLSearchParams('editId=203');
    saleOrderService.getRequestById.mockResolvedValueOnce({
      data: {
        requestId: 203,
        requestCode: 'REQ-20261124-0003',
        orderType: 'CUSTOM',
        status: 'DESIGNING',
        title: 'Tủ quần áo phòng master',
        contactName: 'Phạm Minh Khoa',
        contactPhone: '0911223344',
        contactEmail: 'khoa@example.com',
        deliveryAddress: '123 Lê Lợi, Hà Nội',
        expectedDate: '2026-12-20',
        items: [
          {
            requestItemId: 3,
            itemName: 'Tủ quần áo kịch trần',
            categoryId: 1,
            roomId: 1,
            materialId: 1,
            colorId: 1,
            lengthCm: 220,
            widthCm: 60,
            heightCm: 260,
            quantity: 1,
            unitPrice: 14000000,
            technicalNotes: 'Cánh lùa',
            images: [],
          },
        ],
        images: [],
      },
    });
    saleOrderService.updateSalesOrderRequest.mockResolvedValueOnce({
      message: 'Cập nhật yêu cầu thiết kế thành công',
    });

    render(<CreateOrderRequestPage />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Chỉnh sửa yêu cầu đặt đóng nội thất/i })).toBeInTheDocument();
      expect(screen.getByDisplayValue('Phạm Minh Khoa')).toBeInTheDocument();
    });

    const titleInput = screen.getByDisplayValue('Tủ quần áo phòng master');
    await user.clear(titleInput);
    await user.type(titleInput, 'Tủ quần áo phòng master (Đã sửa)');

    await user.click(screen.getByRole('button', { name: /Kiểm tra & Cập nhật yêu cầu/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xác nhận cập nhật yêu cầu/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Xác nhận cập nhật yêu cầu/i }));

    await waitFor(() => {
      expect(saleOrderService.updateSalesOrderRequest).toHaveBeenCalledWith(
        '203',
        expect.objectContaining({
          title: 'Tủ quần áo phòng master (Đã sửa)',
          contactName: 'Phạm Minh Khoa',
          contactPhone: '0911223344',
        })
      );
      expect(toast.success).toHaveBeenCalledWith('Cập nhật yêu cầu thiết kế thành công');
      expect(mockNavigate).toHaveBeenCalledWith('/sale/requests');
    });
  });

  it('redirects back to requests list if request was already approved by owner', async () => {
    mockSearchParams = new URLSearchParams('editId=201');
    saleOrderService.getRequestById.mockResolvedValueOnce({
      data: {
        requestId: 201,
        requestCode: 'REQ-20261124-0001',
        orderType: 'CUSTOM',
        status: 'DESIGNED',
      },
    });

    render(<CreateOrderRequestPage />);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Chỉ có thể chỉnh sửa yêu cầu đặt đóng khi Chủ xưởng chưa duyệt.'
      );
      expect(mockNavigate).toHaveBeenCalledWith('/sale/requests');
    });
  });

  it('autocompletes and autofills customer fields when selecting an existing customer', async () => {
    saleOrderService.getSaleCustomers.mockResolvedValueOnce({
      data: [
        {
          customerAccountId: 88,
          fullName: 'Trần Thị Bích',
          phoneNumber: '0988777666',
          email: 'bich@example.com',
          address: '45 Nguyễn Huệ, Q.1, TP.HCM',
        },
      ],
    });

    render(<CreateOrderRequestPage />);
    const user = userEvent.setup();

    const nameInput = screen.getByLabelText(/Họ và tên khách hàng/i);
    await user.type(nameInput, 'Bích');

    await waitFor(() => {
      expect(saleOrderService.getSaleCustomers).toHaveBeenCalledWith({
        search: 'Bích',
        mode: 'dropdown',
      });
      expect(screen.getByText('Trần Thị Bích')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Trần Thị Bích'));

    expect(screen.getByLabelText(/Họ và tên khách hàng/i)).toHaveValue('Trần Thị Bích');
    expect(screen.getByLabelText(/Số điện thoại liên hệ/i)).toHaveValue('0988777666');
    expect(screen.getByLabelText(/Địa chỉ Email/i)).toHaveValue('bich@example.com');
    expect(screen.getByLabelText(/Địa chỉ giao hàng & lắp đặt/i)).toHaveValue('45 Nguyễn Huệ, Q.1, TP.HCM');
    expect(screen.getByText(/Đã chọn khách hàng: Trần Thị Bích/i)).toBeInTheDocument();
  });

  it('navigates to customers page when no matching customer is found', async () => {
    saleOrderService.getSaleCustomers.mockResolvedValueOnce({ data: [] });

    render(<CreateOrderRequestPage />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/Họ và tên khách hàng/i), 'Khách Mới');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sang trang khách để tạo mới/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Sang trang khách để tạo mới/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      '/sale/customers?action=create&returnUrl=%2Fsale%2Frequests%2Fcreate&name=Kh%C3%A1ch+M%E1%BB%9Bi'
    );
  });

  it('prefills customer details from query params after returning from customers page', async () => {
    mockSearchParams = new URLSearchParams(
      'customerAccountId=99&customerName=L%C3%AA+Ho%C3%A0ng&customerPhone=0909111222&customerEmail=hoang%40example.com&customerAddress=88+L%C3%AA+L%E1%BB%A3i'
    );

    render(<CreateOrderRequestPage />);

    await waitFor(() => {
      expect(screen.getByLabelText(/Họ và tên khách hàng/i)).toHaveValue('Lê Hoàng');
      expect(screen.getByLabelText(/Số điện thoại liên hệ/i)).toHaveValue('0909111222');
      expect(screen.getByLabelText(/Địa chỉ Email/i)).toHaveValue('hoang@example.com');
      expect(screen.getByLabelText(/Địa chỉ giao hàng & lắp đặt/i)).toHaveValue('88 Lê Lợi');
    });
  });
});
