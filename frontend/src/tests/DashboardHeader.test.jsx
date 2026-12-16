import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardHeader } from '../components/layouts/dashboard-layout/DashboardHeader';

describe('DashboardHeader Component', () => {
  it('renders page title, user profile info, and no notification bell button', async () => {
    const user = userEvent.setup();
    const onMenuClick = vi.fn();

    render(
      <DashboardHeader
        title="Quản Lý Lệnh Gia Công"
        roleLabel="Chủ xưởng"
        user={{ name: 'Nguyễn Văn An' }}
        menuOpen={false}
        onMenuClick={onMenuClick}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Quản Lý Lệnh Gia Công' })).toBeInTheDocument();
    expect(screen.getByText('VA')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Chủ xưởng')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thông báo/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    expect(onMenuClick).toHaveBeenCalledTimes(1);
  });
});
