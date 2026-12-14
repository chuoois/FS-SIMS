import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import { ManageProductionOrdersPage } from '../pages/owner-pages/ManageProductionOrdersPage';
import * as productionOrderService from '../services/productionOrderService';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ search: '', state: null }),
}));

vi.mock('../services/productionOrderService');
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('ManageProductionOrdersPage Component', () => {
  const mockProductionOrders = [
    {
      production_id: 201,
      production_code: 'PO-20261124-0001',
      production_type: 'CUSTOM',
      order_id: 101,
      order_code: 'ORD-20261124-0001',
      customer_name: 'Phạm Minh Tuấn',
      assigned_to: 10,
      leader_name: 'Trần Văn Hưng (Tổ trưởng)',
      leader_phone: '0988776655',
      planned_start: '2026-11-24',
      planned_end: '2026-12-08',
      status: 'IN_PROGRESS',
      order_status: 'IN_PRODUCTION',
      items: [
        {
          order_item_id: 1,
          item_name: 'Tủ quần áo gỗ sồi Nga 4 cánh',
          product_code: 'TQA-01',
          quantity_planned: 1,
          quantity_done: 0,
          dimensions: '200 × 60 × 220 cm',
          materialName: 'Gỗ sồi Nga',
          colorName: 'Màu tự nhiên',
          designImages: ['https://example.com/blueprint1.jpg'],
          inspectionImages: [],
        },
      ],
    },
    {
      production_id: 202,
      production_code: 'PO-20261124-0002',
      production_type: 'CUSTOM',
      order_id: 102,
      order_code: 'ORD-20261124-0002',
      customer_name: 'Nguyễn Thị Hoa',
      assigned_to: null,
      leader_name: null,
      leader_phone: null,
      planned_start: '2026-11-25',
      planned_end: '2026-12-10',
      status: 'DRAFT',
      order_status: 'CONFIRMED',
      items: [
        {
          order_item_id: 2,
          item_name: 'Bàn ăn gỗ óc chó 6 ghế',
          product_code: 'BA-02',
          quantity_planned: 1,
          quantity_done: 0,
          dimensions: '180 × 90 × 75 cm',
          materialName: 'Gỗ óc chó',
          colorName: 'Màu hạt dẻ',
          designImages: [],
          inspectionImages: [],
        },
      ],
    },
    {
      production_id: 203,
      production_code: 'PO-20261124-0003',
      production_type: 'CUSTOM',
      order_id: 103,
      order_code: 'ORD-20261124-0003',
      customer_name: 'Lê Hoàng Nam',
      assigned_to: 11,
      leader_name: 'Nguyễn Văn Đạt (Tổ trưởng)',
      leader_phone: '0911223344',
      planned_start: '2026-11-20',
      planned_end: '2026-11-30',
      status: 'COMPLETED',
      order_status: 'COMPLETED',
      items: [],
    },
  ];

  const mockEligibleOrders = [
    {
      order_id: 105,
      order_code: 'ORD-20261124-0005',
      contact_name: 'Vũ Thị Mai',
      total_amount: 15000000,
      expected_date: '2026-12-20',
    },
  ];

  const mockStaffLeaders = [
    {
      user_account_id: 10,
      full_name: 'Lê Văn Hùng',
      phone_number: '0901000003',
      email: 'staff@fssims.com',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    productionOrderService.getProductionOrders.mockResolvedValue({
      productionOrders: mockProductionOrders,
      pagination: {
        totalItems: 3,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
      },
    });
    productionOrderService.getProductionOrderDetail.mockImplementation((id) => {
      const found = mockProductionOrders.find((po) => po.production_id === Number(id));
      return Promise.resolve({ productionOrder: found || mockProductionOrders[0] });
    });
    productionOrderService.getEligibleOrders.mockResolvedValue({
      data: mockEligibleOrders,
    });
    productionOrderService.getStaffLeaders.mockResolvedValue({
      data: mockStaffLeaders,
    });
    productionOrderService.createProductionOrder.mockResolvedValue({
      message: 'Tạo lệnh gia công và giao việc cho thợ thành công',
    });
    productionOrderService.updateProductionOrderStatus.mockResolvedValue({
      message: 'Cập nhật trạng thái lệnh gia công thành công',
      data: {
        ...mockProductionOrders[0],
        status: 'SUBMITTED',
        order_status: 'UNDER_INSPECTION',
      },
    });
    productionOrderService.cancelProductionOrder.mockResolvedValue({
      message: 'Hủy lệnh gia công thành công',
    });
    productionOrderService.inspectProductionOrder.mockResolvedValue({
      message: 'Đã duyệt nghiệm thu đạt chuẩn',
    });
  });

  it('renders header, title, and action buttons', async () => {
    render(<ManageProductionOrdersPage />);

    expect(screen.getByRole('heading', { level: 1, name: /Quản Lý Lệnh Gia Công/i })).toBeInTheDocument();
    expect(screen.getByText(/Theo dõi tiến độ, cập nhật trạng thái thực hiện/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Làm mới/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạo lệnh gia công/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Phân công/i })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(productionOrderService.getProductionOrders).toHaveBeenCalled();
      expect(productionOrderService.getEligibleOrders).toHaveBeenCalled();
      expect(productionOrderService.getStaffLeaders).toHaveBeenCalled();
    });
  });

  it('renders 4 stats cards with correct numbers', async () => {
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('Tổng lệnh gia công')).toBeInTheDocument();
      expect(screen.getAllByText('Chờ sản xuất').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Đang gia công').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Đã hoàn thành').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1); // tổng 3 lệnh
  });

  it('renders production orders table with codes, customer details, and sole worker default', async () => {
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
      expect(screen.getByText('ORD-20261124-0001')).toBeInTheDocument();
      expect(screen.getByText('Phạm Minh Tuấn')).toBeInTheDocument();
      expect(screen.getByText('Trần Văn Hưng (Tổ trưởng)')).toBeInTheDocument();

      expect(screen.getByText('PO-20261124-0002')).toBeInTheDocument();
      expect(screen.getByText('ORD-20261124-0002')).toBeInTheDocument();
      expect(screen.getByText('Nguyễn Thị Hoa')).toBeInTheDocument();
      expect(screen.getByText('Lê Văn Hùng')).toBeInTheDocument();
      expect(screen.queryByText('Chưa phân công')).not.toBeInTheDocument();
    });
  });

  it('filters by status when clicking status tabs', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    const inProgressTab = screen.getByRole('button', { name: /Đang gia công/i });
    await user.click(inProgressTab);

    await waitFor(() => {
      expect(productionOrderService.getProductionOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'IN_PROGRESS',
        })
      );
    });
  });

  it('filters by search keyword when typed in search box', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo mã lệnh gia công/i);
    await user.type(searchInput, 'PO-20261124-0001');

    await waitFor(() => {
      expect(productionOrderService.getProductionOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'PO-20261124-0001',
        })
      );
    });
  });

  it('filters by SUBMITTED inspection tab, production_type dropdown, and resets all filters', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    const inspectionTab = screen.getByRole('button', { name: /Chờ nghiệm thu/i });
    await user.click(inspectionTab);

    await waitFor(() => {
      expect(productionOrderService.getProductionOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'SUBMITTED',
        })
      );
    });

    const typeSelect = screen.getByLabelText('Lọc theo loại gia công');
    await user.selectOptions(typeSelect, 'CUSTOM');

    await waitFor(() => {
      expect(productionOrderService.getProductionOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'SUBMITTED',
          production_type: 'CUSTOM',
        })
      );
    });

    const resetBtn = screen.getByRole('button', { name: 'Xóa bộ lọc' });
    await user.click(resetBtn);

    await waitFor(() => {
      expect(typeSelect).toHaveValue('ALL');
      expect(productionOrderService.getProductionOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({
          status: undefined,
          production_type: undefined,
          search: undefined,
        })
      );
    });
  });

  it('opens create modal without staff selection dropdown and shows sole default worker', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    const createBtn = screen.getByRole('button', { name: /Tạo lệnh gia công/i });
    await user.click(createBtn);

    await waitFor(() => {
      expect(screen.getByText('Tạo Lệnh Gia Công')).toBeInTheDocument();
      expect(screen.getByLabelText(/Đơn hàng cần gia công/i)).toBeInTheDocument();
      expect(screen.queryByLabelText(/Trưởng nhóm sản xuất/i)).not.toBeInTheDocument();
      expect(screen.getByText('Thợ thực hiện mặc định')).toBeInTheDocument();
      expect(screen.getByText('Tự động giao việc')).toBeInTheDocument();
      expect(screen.getByLabelText(/Ngày bắt đầu dự kiến/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Ngày kết thúc dự kiến/i)).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/Đơn hàng cần gia công/i), '105');
    const submitCreateButtons = screen.getAllByRole('button', { name: /Tạo lệnh gia công/i });
    await user.click(submitCreateButtons[submitCreateButtons.length - 1]);

    await waitFor(() => {
      expect(productionOrderService.createProductionOrder).toHaveBeenCalledWith({
        order_id: 105,
        planned_start: expect.any(String),
        planned_end: expect.any(String),
      });
    });
  });

  it('preselects the least busy worker and lets the owner choose another when there are several', async () => {
    const user = userEvent.setup();
    productionOrderService.getStaffLeaders.mockResolvedValue({
      data: [
        { user_account_id: 12, full_name: 'Phạm Văn Bình', active_order_count: 0 },
        { user_account_id: 10, full_name: 'Lê Văn Hùng', active_order_count: 2 },
      ],
    });
    render(<ManageProductionOrdersPage />);

    // Lệnh chưa có thợ không được gán nhầm tên người đầu danh sách
    expect(await screen.findByText('Chưa giao thợ')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tạo lệnh gia công/i }));
    const workerSelect = await screen.findByLabelText(/Thợ thực hiện/i);
    expect(workerSelect).toHaveValue('12');
    expect(screen.getByRole('option', { name: 'Phạm Văn Bình (chưa có lệnh nào)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Lê Văn Hùng (đang có 2 lệnh)' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Đơn hàng cần gia công/i), '105');
    const submit = screen.getAllByRole('button', { name: /Tạo lệnh gia công/i }).at(-1);

    // Server từ chối: hiện lỗi từ detail, form vẫn mở
    productionOrderService.createProductionOrder.mockRejectedValueOnce({
      response: { data: { detail: 'Thợ được chọn không tồn tại hoặc đã ngừng hoạt động.' } },
    });
    await user.click(submit);
    await waitFor(() => {
      expect(productionOrderService.createProductionOrder).toHaveBeenLastCalledWith(
        expect.objectContaining({ assigned_to: 12 })
      );
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Thợ được chọn'));
    });

    await user.selectOptions(workerSelect, '10');
    await user.click(submit);
    await waitFor(() => {
      expect(productionOrderService.createProductionOrder).toHaveBeenLastCalledWith(
        expect.objectContaining({ order_id: 105, assigned_to: 10 })
      );
    });
  });

  it('validates planned_end must be at least 1 day earlier than committed expected_date', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await user.click(screen.getByRole('button', { name: /Tạo lệnh gia công/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Đơn hàng cần gia công/i)).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/Đơn hàng cần gia công/i), '105');

    expect(screen.getByText(/Ngày giao\/hoàn thành đã cam kết:/i)).toBeInTheDocument();
    expect(screen.getByText('20/12/2026')).toBeInTheDocument();
    expect(screen.getByText('19/12/2026')).toBeInTheDocument();

    const startInput = screen.getByLabelText(/Ngày bắt đầu dự kiến/i);
    const endInput = screen.getByLabelText(/Ngày kết thúc dự kiến/i);

    await user.clear(startInput);
    await user.type(startInput, '2026-12-01');

    // 1. Trùng ngày cam kết -> báo lỗi, không gọi API
    await user.clear(endInput);
    await user.type(endInput, '2026-12-20');

    expect(screen.getByRole('alert')).toHaveTextContent(/sớm hơn ngày giao\/hoàn thành đã cam kết/i);

    const submitButtons = screen.getAllByRole('button', { name: /Tạo lệnh gia công/i });
    await user.click(submitButtons[submitButtons.length - 1]);

    expect(productionOrderService.createProductionOrder).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('20/12/2026'));

    // 2. Vượt quá ngày cam kết -> báo lỗi, không gọi API
    await user.clear(endInput);
    await user.type(endInput, '2026-12-21');
    await user.click(submitButtons[submitButtons.length - 1]);
    expect(productionOrderService.createProductionOrder).not.toHaveBeenCalled();

    // 3. Sớm hơn ít nhất 1 ngày (19/12/2026) -> hợp lệ và gửi API
    await user.clear(endInput);
    await user.type(endInput, '2026-12-19');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(productionOrderService.createProductionOrder).toHaveBeenCalledWith({
        order_id: 105,
        planned_start: '2026-12-01',
        planned_end: '2026-12-19',
      });
    });
  });

  it('auto-adjusts default planned_end to committed expected_date minus 1 day when 14-day default exceeds commitment', async () => {
    const user = userEvent.setup();
    const shortLeadOrder = {
      order_id: 106,
      order_code: 'ORD-20261130-0004',
      contact_name: 'Phạm Minh Tuấn',
      total_amount: 600000,
      expected_date: '2026-12-11',
    };
    productionOrderService.getEligibleOrders.mockResolvedValue({
      data: [shortLeadOrder],
    });

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T03:56:00+07:00'));

    try {
      render(<ManageProductionOrdersPage />);

      await user.click(screen.getByRole('button', { name: /Tạo lệnh gia công/i }));

      await waitFor(() => {
        expect(screen.getByLabelText(/Đơn hàng cần gia công/i)).toBeInTheDocument();
      });

      await user.selectOptions(screen.getByLabelText(/Đơn hàng cần gia công/i), '106');

      await waitFor(() => {
        expect(screen.getByLabelText(/Ngày kết thúc dự kiến/i)).toHaveValue('2026-12-10');
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens detail modal when clicking "Chi tiết" button', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    const detailButtons = screen.getAllByRole('button', { name: /Chi tiết/i });
    await user.click(detailButtons[0]);

    await waitFor(() => {
      expect(productionOrderService.getProductionOrderDetail).toHaveBeenCalledWith(201);
      expect(screen.getByText(/Chi tiết lệnh gia công —/i)).toBeInTheDocument();
      expect(screen.getByText('Tủ quần áo gỗ sồi Nga 4 cánh')).toBeInTheDocument();
    });
  });

  it('opens status update modal and submits execution status update', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Phân công/i })).not.toBeInTheDocument();

    const statusButtons = screen.getAllByRole('button', { name: /Cập nhật trạng thái/i });
    await user.click(statusButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Cập Nhật Trạng Thái Thực Hiện')).toBeInTheDocument();
      expect(screen.getByLabelText(/Trạng thái thực hiện mới/i)).toBeInTheDocument();
    });

    const statusSelect = screen.getByLabelText(/Trạng thái thực hiện mới/i);
    await user.selectOptions(statusSelect, 'SUBMITTED');

    const submitStatusBtn = screen.getByRole('button', { name: /Lưu trạng thái/i });
    await user.click(submitStatusBtn);

    await waitFor(() => {
      expect(productionOrderService.updateProductionOrderStatus).toHaveBeenCalledWith(201, {
        status: 'SUBMITTED',
      });
    });
  });

  it('opens cancel modal and cancels order successfully', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole('button', { name: 'Hủy' });
    await user.click(cancelButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Xác nhận hủy lệnh gia công')).toBeInTheDocument();
    });

    const confirmCancelBtn = screen.getByRole('button', { name: /Xác nhận hủy lệnh/i });
    await user.click(confirmCancelBtn);

    await waitFor(() => {
      expect(productionOrderService.cancelProductionOrder).toHaveBeenCalledWith(201);
    });
  });

  it('opens image inspection modal when clicking "Ảnh" button', async () => {
    const user = userEvent.setup();
    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-20261124-0001')).toBeInTheDocument();
    });

    const imageButtons = screen.getAllByRole('button', { name: 'Ảnh' });
    await user.click(imageButtons[0]);

    await waitFor(() => {
      expect(productionOrderService.getProductionOrderDetail).toHaveBeenCalledWith(201);
      expect(screen.getByText(/Hồ sơ ảnh & Nghiệm thu —/i)).toBeInTheDocument();
      expect(screen.getByText(/Tất cả sản phẩm/i)).toBeInTheDocument();
    });
  });

  it('displays order-level worker inspection images and note in both image modal and detail modal', async () => {
    const user = userEvent.setup();
    const orderUnderInspection = {
      ...mockProductionOrders[0],
      order_status: 'UNDER_INSPECTION',
    };
    const detailWithWorkerImages = {
      ...orderUnderInspection,
      generalInspectionImages: [
        'https://res.cloudinary.com/demo/worker-finished-1.jpg',
        'https://res.cloudinary.com/demo/worker-finished-2.jpg',
      ],
      inspectionImages: [
        'https://res.cloudinary.com/demo/worker-finished-1.jpg',
        'https://res.cloudinary.com/demo/worker-finished-2.jpg',
      ],
      inspectionNote: 'Đã sơn PU 3 lớp, mời Chủ xưởng kiểm tra',
    };

    productionOrderService.getProductionOrders.mockResolvedValueOnce({
      data: [orderUnderInspection],
      meta: { total: 1, totalPages: 1, page: 1, limit: 10 },
    });
    productionOrderService.getProductionOrderDetail.mockResolvedValue({
      data: detailWithWorkerImages,
    });

    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Duyệt ảnh/i })).toBeInTheDocument();
      // Badge ở dòng lệnh phải đồng bộ sang "Chờ nghiệm thu" giống Quản lý đơn hàng
      expect(screen.getAllByText('Chờ nghiệm thu').length).toBeGreaterThanOrEqual(2);
    });

    // 1. Mở Modal Hồ sơ ảnh & Nghiệm thu (mặc định tab Tất cả sản phẩm)
    // Đã bỏ khối Hồ sơ ảnh chung toàn lệnh, ảnh thợ gửi nằm thẳng dưới Ảnh thành phẩm thực tế
    await user.click(screen.getByRole('button', { name: /Duyệt ảnh/i }));

    await waitFor(() => {
      expect(screen.queryByText('Hồ sơ ảnh chung toàn lệnh')).not.toBeInTheDocument();
      expect(screen.getByText('Ảnh thành phẩm thực tế (2):')).toBeInTheDocument();
      expect(screen.getByText('Theo hồ sơ chung')).toBeInTheDocument();
      expect(screen.getByText(/Đã sơn PU 3 lớp, mời Chủ xưởng kiểm tra/i)).toBeInTheDocument();
      const imgs = screen.getAllByAltText(/Thành phẩm/i);
      expect(imgs).toHaveLength(2);
      expect(imgs[0]).toHaveAttribute('src', 'https://res.cloudinary.com/demo/worker-finished-1.jpg');
    });

    // 2. Chuyển sang tab từng món — vẫn đọc được ảnh toàn lệnh thợ gửi
    await user.click(screen.getByRole('button', { name: /#1\. Tủ quần áo gỗ sồi Nga 4 cánh/i }));

    await waitFor(() => {
      expect(screen.getByText('Ảnh thành phẩm thực tế (2)')).toBeInTheDocument();
      expect(screen.getByText('Ảnh thành phẩm toàn lệnh từ thợ (2)')).toBeInTheDocument();
      expect(screen.queryByText(/Thợ đang gia công, chưa nộp ảnh nghiệm thu/i)).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Đóng hồ sơ ảnh' }));

    // 3. Mở Modal Chi tiết lệnh gia công — bỏ khối đối chiếu toàn lệnh thừa, giữ ảnh thợ nộp ở thẻ sản phẩm
    await user.click(screen.getByRole('button', { name: /Chi tiết/i }));

    await waitFor(() => {
      expect(screen.queryByText('Ảnh đối chiếu toàn lệnh và phản hồi từ thợ')).not.toBeInTheDocument();
      expect(screen.getByText('Ảnh thành phẩm thợ nộp (2)')).toBeInTheDocument();
      expect(screen.getByText('Theo hồ sơ chung')).toBeInTheDocument();
    });
  });

  it('uses meta.counts for status tab badges when backend provides counts across all tabs', async () => {
    productionOrderService.getProductionOrders.mockResolvedValueOnce({
      data: [mockProductionOrders[0]],
      meta: {
        total: 12,
        totalPages: 2,
        page: 1,
        limit: 10,
        counts: { ALL: 12, ASSIGNED: 2, IN_PROGRESS: 4, SUBMITTED: 3, COMPLETED: 2, CANCELLED: 1 },
      },
    });

    render(<ManageProductionOrdersPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tất cả lệnh 12/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Chờ nghiệm thu 3/i })).toBeInTheDocument();
    });
  });
});
