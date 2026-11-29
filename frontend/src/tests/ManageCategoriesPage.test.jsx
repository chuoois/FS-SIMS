import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManageCategoriesPage } from '../pages/owner-pages/ManageCategoriesPage';
import * as categoryService from '../services/categoryService';
import toast from 'react-hot-toast';

vi.mock('../services/categoryService');
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('ManageCategoriesPage Component', () => {
  const mockCategories = [
    {
      category_id: 1,
      category_code: 'TABLE',
      category_name: 'Bàn',
      description: 'Các loại bàn nội thất',
      product_count: 5,
      createdate: '2026-01-10T08:00:00.000Z',
    },
    {
      category_id: 2,
      category_code: 'CHAIR',
      category_name: 'Ghế',
      description: 'Các loại ghế nội thất',
      product_count: 3,
      createdate: '2026-01-15T09:30:00.000Z',
    },
    {
      category_id: 3,
      category_code: 'BED',
      category_name: 'Giường',
      description: 'Giường ngủ các loại',
      product_count: 0,
      createdate: '2026-02-01T10:00:00.000Z',
    },
  ];

  const mockSummary = {
    totalCategories: 3,
    categoriesWithProducts: 2,
    emptyCategories: 1,
    totalProductsLinked: 8,
  };

  const mockDetail = {
    category_id: 1,
    category_code: 'TABLE',
    category_name: 'Bàn',
    description: 'Các loại bàn nội thất',
    product_count: 1,
    createdate: '2026-01-10T08:00:00.000Z',
    products: [
      {
        product_id: 101,
        product_code: 'TB001',
        product_name: 'Bàn ăn 6 người gỗ sồi',
        regular_price: 8500000,
        stock_quantity: 12,
        status: 'ACTIVE',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();

    categoryService.getCategories.mockResolvedValue({
      status: 200,
      data: mockCategories,
      meta: { total: 3, totalPages: 1, page: 1, limit: 10 },
    });

    categoryService.getCategorySummary.mockResolvedValue({
      status: 200,
      data: mockSummary,
    });

    categoryService.getNextCategoryCode.mockResolvedValue({
      status: 200,
      data: { next_code: 'CAT-004' },
    });

    categoryService.getCategoryDetail.mockResolvedValue({
      status: 200,
      data: mockDetail,
    });

    categoryService.createCategory.mockResolvedValue({
      status: 201,
      message: 'Tạo mới danh mục thành công',
      data: {
        category_id: 4,
        category_code: 'SOFA',
        category_name: 'Ghế Sofa',
        description: 'Sofa cao cấp',
      },
    });

    categoryService.updateCategory.mockResolvedValue({
      status: 200,
      message: 'Cập nhật danh mục thành công',
      data: {
        category_id: 1,
        category_code: 'TABLE',
        category_name: 'Bàn gỗ tự nhiên',
        description: 'Các loại bàn ăn và bàn làm việc',
      },
    });

    categoryService.deleteCategory.mockResolvedValue({
      status: 200,
      message: 'Xóa danh mục thành công',
      data: { category_id: 3 },
    });
  });

  it('renders header, title and 4 KPI summary cards', async () => {
    render(<ManageCategoriesPage />);

    expect(screen.getByText('Quản lý danh mục sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Góc Nhà • Quản lý danh mục')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Tổng danh mục')).toBeInTheDocument();
      expect(screen.getAllByText('Có sản phẩm').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Chưa có món')).toBeInTheDocument();
      expect(screen.getAllByText('Sản phẩm liên kết').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1); // totalCategories
      expect(screen.getByText('8')).toBeInTheDocument(); // totalProductsLinked
    });
  });

  it('renders category table with mock data', async () => {
    render(<ManageCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('TABLE')).toBeInTheDocument();
      expect(screen.getByText('Bàn')).toBeInTheDocument();
      expect(screen.getByText('CHAIR')).toBeInTheDocument();
      expect(screen.getByText('Ghế')).toBeInTheDocument();
      expect(screen.getByText('BED')).toBeInTheDocument();
      expect(screen.getByText('Giường')).toBeInTheDocument();
      expect(screen.getByText('5 sản phẩm')).toBeInTheDocument();
      expect(screen.getByText('3 sản phẩm')).toBeInTheDocument();
      expect(screen.getByText('Chưa có SP')).toBeInTheDocument();
    });
  });

  it('filters by search keyword when typed in search box', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    const searchInput = screen.getByPlaceholderText('Tìm theo mã, tên danh mục, mô tả...');
    await user.type(searchInput, 'TABLE');

    await waitFor(() => {
      expect(categoryService.getCategories).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'TABLE' })
      );
    });
  });

  it('filters by tab (Có sản phẩm / Chưa có sản phẩm)', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    const hasProductsTab = screen.getByRole('button', { name: 'Có sản phẩm' });
    await user.click(hasProductsTab);

    await waitFor(() => {
      expect(categoryService.getCategories).toHaveBeenCalledWith(
        expect.objectContaining({ hasProducts: true })
      );
    });

    const emptyTab = screen.getByRole('button', { name: 'Chưa có sản phẩm' });
    await user.click(emptyTab);

    await waitFor(() => {
      expect(categoryService.getCategories).toHaveBeenCalledWith(
        expect.objectContaining({ hasProducts: false })
      );
    });
  });

  it('opens create modal with auto next code and submits successfully', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    const createBtn = screen.getByRole('button', { name: /Thêm danh mục/i });
    await user.click(createBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Thêm danh mục sản phẩm mới' })).toBeInTheDocument();
      expect(screen.getByDisplayValue('CAT-004')).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/Tên danh mục/i);
    await user.type(nameInput, 'Ghế Sofa');

    const descInput = screen.getByLabelText(/Mô tả danh mục/i);
    await user.type(descInput, 'Sofa phòng khách');

    const submitBtn = screen.getByRole('button', { name: 'Tạo danh mục' });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(categoryService.createCategory).toHaveBeenCalledWith({
        category_code: 'CAT-004',
        category_name: 'Ghế Sofa',
        description: 'Sofa phòng khách',
      });
      expect(toast.success).toHaveBeenCalledWith('Tạo danh mục sản phẩm thành công');
    });
  });

  it('opens edit modal and updates category name and description', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Bàn')).toBeInTheDocument();
    });

    const editBtn = screen.getByLabelText('Chỉnh sửa danh mục Bàn');
    await user.click(editBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chỉnh sửa danh mục' })).toBeInTheDocument();
      expect(screen.getByDisplayValue('Bàn')).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/Tên danh mục/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Bàn gỗ tự nhiên');

    const submitBtn = screen.getByRole('button', { name: 'Lưu thay đổi' });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(categoryService.updateCategory).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          category_name: 'Bàn gỗ tự nhiên',
        })
      );
      expect(toast.success).toHaveBeenCalledWith('Cập nhật danh mục sản phẩm thành công');
    });
  });

  it('opens detail modal and displays category info and product list', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Bàn')).toBeInTheDocument();
    });

    const detailBtn = screen.getByLabelText('Xem chi tiết danh mục Bàn');
    await user.click(detailBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chi tiết danh mục: Bàn' })).toBeInTheDocument();
      expect(screen.getByText('TB001')).toBeInTheDocument();
      expect(screen.getByText('Bàn ăn 6 người gỗ sồi')).toBeInTheDocument();
      expect(screen.getByText('8.500.000 ₫')).toBeInTheDocument();
    });
  });

  it('shows warning when attempting to delete category with products', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Bàn')).toBeInTheDocument();
    });

    const deleteBtn = screen.getByLabelText('Xóa danh mục Bàn');
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(screen.getByText('Cảnh báo: Danh mục đang có sản phẩm')).toBeInTheDocument();
      expect(screen.getAllByText(/5 sản phẩm/).length).toBeGreaterThanOrEqual(2);
      // Nút xác nhận xóa không được hiện khi có sản phẩm
      expect(screen.queryByRole('button', { name: 'Xác nhận xóa' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Xem sản phẩm liên kết' })).toBeInTheDocument();
    });
  });

  it('allows confirming deletion when category has 0 products', async () => {
    const user = userEvent.setup();
    render(<ManageCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Giường')).toBeInTheDocument();
    });

    const deleteBtn = screen.getByLabelText('Xóa danh mục Giường');
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Xác nhận xóa danh mục' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Xác nhận xóa' })).toBeInTheDocument();
    });

    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận xóa' });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(categoryService.deleteCategory).toHaveBeenCalledWith(3);
      expect(toast.success).toHaveBeenCalledWith('Đã xóa danh mục "Giường"');
    });
  });

  it('handles 409 conflict when backend rejects deletion', async () => {
    const user = userEvent.setup();
    categoryService.deleteCategory.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          detail: 'Không thể xóa danh mục "Giường" vì đang có sản phẩm liên kết.',
          productCount: 2,
        },
      },
    });

    render(<ManageCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Giường')).toBeInTheDocument();
    });

    const deleteBtn = screen.getByLabelText('Xóa danh mục Giường');
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Xác nhận xóa' })).toBeInTheDocument();
    });

    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận xóa' });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('Không thể xóa danh mục')).toBeInTheDocument();
      expect(screen.getByText('Ràng buộc toàn vẹn dữ liệu xưởng')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Đã hiểu' })).toBeInTheDocument();
    });
  });
});
