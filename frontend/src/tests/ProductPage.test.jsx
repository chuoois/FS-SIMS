import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProductPage } from '../pages/public-pages/ProductPage';
import { getProducts, getProductMetadata } from '../services/productService';

vi.mock('../services/productService', () => ({
  getProducts: vi.fn(),
  getProductMetadata: vi.fn(),
}));

describe('ProductPage stock availability', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getProductMetadata.mockResolvedValue({
      data: {
        categories: [],
        rooms: [],
      },
    });
  });

  it('shows an out-of-stock label directly on the product card', async () => {
    getProducts.mockResolvedValue({
      data: [
        {
          productId: 12,
          productName: 'Ghế ăn Oslo',
          price: 2400000,
          imageUrl: 'https://example.com/chair.jpg',
          stockQuantity: 0,
        },
      ],
      meta: { page: 1, totalPages: 1, total: 1 },
    });

    render(
      <MemoryRouter>
        <ProductPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Ghế ăn Oslo' })).toBeInTheDocument();
    expect(screen.getByText('Tạm hết hàng')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ghế ăn Oslo (hết hàng)' }))
      .toHaveAttribute('href', '/products/12');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
