import { Suspense } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useRoutes,
} from 'react-router-dom';
import { ROLES, getStaffBasePath, getStaffRedirectPath } from '../constants/roles';
import { StaffLoginPage } from '../pages/staff-pages/StaffLoginPage';
import { OwnerRouter } from '../apps/dasboard-router/OwnerRouter';
import * as staffAuthService from '../services/staffAuthService';
import * as AuthContext from '../context/AuthContext';

vi.mock('../services/staffAuthService', () => ({
  staffLogin: vi.fn(),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../pages/owner-pages/ManageFinancialReportsPage', () => ({
  ManageFinancialReportsPage: () => (
    <div data-testid="financial-reports-page">Báo Cáo Tài Chính Mock</div>
  ),
}));

function LocationEcho() {
  const location = useLocation();
  return (
    <div data-testid="current-location">
      {`${location.pathname}${location.search}`}
    </div>
  );
}

function OwnerRouterHarness() {
  const routesElement = useRoutes([OwnerRouter]);
  return (
    <>
      {routesElement}
      <LocationEcho />
    </>
  );
}

describe('Owner redirect to Financial Reports', () => {
  const mockSaveSession = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      isAuthenticated: false,
      isInitializing: false,
      user: null,
      saveSession: mockSaveSession,
      logout: vi.fn(),
    });
  });

  it('returns /owner/financial-reports as default redirect for OWNER role', () => {
    expect(getStaffRedirectPath(ROLES.OWNER)).toBe('/owner/financial-reports');
    expect(getStaffRedirectPath(999)).toBe('/owner/financial-reports');
    expect(getStaffRedirectPath(ROLES.SALES)).toBe('/sale');
    expect(getStaffRedirectPath(ROLES.LEADERSTAFF)).toBe('/staff-leader');
    expect(getStaffBasePath(ROLES.OWNER)).toBe('/owner');
  });

  it('redirects directly to /owner/financial-reports when OWNER logs in', async () => {
    const user = userEvent.setup();
    staffAuthService.staffLogin.mockResolvedValue({
      accessToken: 'owner-token',
      user: {
        userId: 1,
        roleId: ROLES.OWNER,
        fullName: 'Chủ xưởng',
      },
    });

    render(
      <MemoryRouter initialEntries={['/staff/login']}>
        <Routes>
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route path="/owner/financial-reports" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('Email nhân viên'), 'owner@fssims.local');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Secret123!');
    await user.click(screen.getByRole('button', { name: /đăng nhập hệ thống/i }));

    await waitFor(() => {
      expect(mockSaveSession).toHaveBeenCalledWith('owner-token', expect.objectContaining({ roleId: ROLES.OWNER }));
      expect(screen.getByTestId('current-location')).toHaveTextContent('/owner/financial-reports');
    });
  });

  it('preserves deep-link under /owner/ when redirected to staff login', async () => {
    const user = userEvent.setup();
    staffAuthService.staffLogin.mockResolvedValue({
      accessToken: 'owner-token',
      user: {
        userId: 1,
        roleId: ROLES.OWNER,
        fullName: 'Chủ xưởng',
      },
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/staff/login',
            state: { from: { pathname: '/owner/orders', search: '?page=2' } },
          },
        ]}
      >
        <Routes>
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route path="/owner/orders" element={<LocationEcho />} />
          <Route path="/owner/financial-reports" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('Email nhân viên'), 'owner@fssims.local');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Secret123!');
    await user.click(screen.getByRole('button', { name: /đăng nhập hệ thống/i }));

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent('/owner/orders?page=2');
    });
  });

  it('ignores non-owner from path and falls back to /owner/financial-reports', async () => {
    const user = userEvent.setup();
    staffAuthService.staffLogin.mockResolvedValue({
      accessToken: 'owner-token',
      user: {
        userId: 1,
        roleId: ROLES.OWNER,
        fullName: 'Chủ xưởng',
      },
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/staff/login',
            state: { from: { pathname: '/sale/orders' } },
          },
        ]}
      >
        <Routes>
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route path="/sale/orders" element={<LocationEcho />} />
          <Route path="/owner/financial-reports" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('Email nhân viên'), 'owner@fssims.local');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Secret123!');
    await user.click(screen.getByRole('button', { name: /đăng nhập hệ thống/i }));

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent('/owner/financial-reports');
    });
  });

  it('redirects /owner index route straight to /owner/financial-reports', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      isInitializing: false,
      user: {
        userId: 1,
        roleId: ROLES.OWNER,
        name: 'Chủ xưởng',
        fullName: 'Chủ xưởng',
      },
      saveSession: mockSaveSession,
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/owner']}>
        <Suspense fallback={<div>Loading...</div>}>
          <OwnerRouterHarness />
        </Suspense>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent('/owner/financial-reports');
      expect(screen.getByTestId('financial-reports-page')).toBeInTheDocument();
    });
  });
});
