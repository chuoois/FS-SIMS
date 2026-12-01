import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { CartPage } from '../pages/public-pages/Cartpage';

vi.mock('react-router-dom', () => ({
  Link: ({ children, ...props }) => <a {...props}>{children}</a>,
}));

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../context/CartContext', () => ({ useCart: vi.fn() }));

describe('CartPage', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { fullName: 'Nguyễn An', phoneNumber: '0901234567', address: '' },
    });
    useCart.mockReturnValue({
      items: [{
        product: {
          productId: 1,
          productName: 'Sofa',
          stockQuantity: 5,
          price: 1000000,
        },
        quantity: 1,
        lineTotal: 1000000,
      }],
      itemCount: 1,
      loading: false,
      error: '',
      refreshCart: vi.fn(),
      updateItem: vi.fn(),
      removeItem: vi.fn(),
      submitRequest: vi.fn(),
    });
  });

  it('requires a delivery address before submitting a request', async () => {
    const user = userEvent.setup();
    render(<CartPage />);

    await user.click(screen.getByRole('checkbox', { name: 'Chọn Sofa' }));
    await user.click(screen.getByRole('button', { name: 'Gửi yêu cầu cho cửa hàng' }));

    const addressInput = screen.getByRole('textbox', { name: 'Địa chỉ giao hàng (Bắt buộc)' });
    const form = addressInput.closest('form');

    expect(addressInput).toBeRequired();
    expect(form.checkValidity()).toBe(false);

    await user.type(addressInput, '123 Lê Lợi, Hà Nội');

    expect(form.checkValidity()).toBe(true);
  });
});
