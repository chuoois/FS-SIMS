import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CustomerOrdersPage } from '../pages/public-pages/CustomerOrdersPage';
import { getMyOrders } from '../services/customerOrderService';

vi.mock('../services/customerOrderService', () => ({
  getMyOrders: vi.fn(),
}));

describe('CustomerOrdersPage status labels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMyOrders.mockResolvedValue({
      data: [
        {
          requestId: 11,
          requestCode: 'REQ-11',
          title: 'Yêu cầu mua bàn',
          status: 'PENDING',
          createdAt: '2026-11-30',
          items: [],
        },
        {
          orderId: 22,
          orderCode: 'ORD-22',
          status: 'IN_PROGRESS',
          createdAt: '2026-11-30',
          items: [],
        },
      ],
      meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
    });
  });

  it('uses the shared Vietnamese badges for requests and orders', async () => {
    render(
      <MemoryRouter>
        <CustomerOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('REQ-11')).toBeInTheDocument();
    expect(screen.getAllByText('Chờ xử lý')).toHaveLength(2);
    expect(screen.getByText('Đang sản xuất')).toBeInTheDocument();
    expect(screen.queryByText('PENDING')).not.toBeInTheDocument();
    expect(screen.queryByText('IN_PROGRESS')).not.toBeInTheDocument();
  });
});
