jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.mock('../src/models/userAccount.model', () => ({
  createUserAccount: jest.fn(),
  findUserAccountByEmail: jest.fn(),
  updateUserAccountStatus: jest.fn(),
  getStaffAccounts: jest.fn(),
  getStaffAccountById: jest.fn(),
  updateStaffAccount: jest.fn(),
  deleteStaffAccount: jest.fn(),
}));

jest.mock('../src/models/userRole.model', () => ({
  findUserRoleByCode: jest.fn(),
  findUserRoleById: jest.fn(),
  getStaffRoles: jest.fn(),
}));

const bcrypt = require('bcryptjs');
const {
  createUserAccount,
  findUserAccountByEmail,
  updateUserAccountStatus,
  getStaffAccounts,
  getStaffAccountById,
  updateStaffAccount: updateStaffAccountModel,
  deleteStaffAccount: deleteStaffAccountModel,
} = require('../src/models/userAccount.model');

const {
  findUserRoleByCode,
  findUserRoleById,
  getStaffRoles,
} = require('../src/models/userRole.model');

const { ApiError } = require('../src/utils/ApiError');

const {
  listStaffAccounts,
  listStaffRoles,
  getStaffAccountDetail,
  createStaffAccount,
  updateStaffAccount,
  changeStaffAccountStatus,
  removeStaffAccount,
  _resetCacheForTesting,
} = require('../src/controllers/staffAccountController');

function createResponse() {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

function createRequest(overrides = {}) {
  return {
    user: { sub: 1, email: 'owner@gocnha.vn', role: 'OWNER' },
    params: {},
    query: {},
    body: {},
    originalUrl: '/api/staff-accounts',
    traceId: 'trace-test-staff-123',
    ...overrides,
  };
}

function expectApiError(next, statusCode, detail) {
  expect(next).toHaveBeenCalledTimes(1);
  const error = next.mock.calls[0][0];
  expect(error).toBeInstanceOf(ApiError);
  expect(error.statusCode).toBe(statusCode);
  if (typeof detail === 'string') {
    expect(error.detail).toBe(detail);
  } else if (detail instanceof RegExp) {
    expect(error.detail).toMatch(detail);
  } else if (typeof detail === 'object' && detail !== null) {
    expect(error.detail).toEqual(expect.stringContaining(detail.toString()));
  }
}

describe('staffAccountController', () => {
  const mockStaffRoles = [
    { role_id: 2, role_code: 'SALES', role_name: 'Kinh doanh' },
    { role_id: 3, role_code: 'LEADERSTAFF', role_name: 'Tổ trưởng xưởng' },
  ];

  beforeEach(() => {
    jest.resetAllMocks();
    _resetCacheForTesting();

    findUserRoleByCode.mockImplementation(async (code) => {
      return mockStaffRoles.find((r) => r.role_code === code) || null;
    });
    findUserRoleById.mockImplementation(async (id) => {
      return mockStaffRoles.find((r) => Number(r.role_id) === Number(id)) || null;
    });
    getStaffRoles.mockResolvedValue(mockStaffRoles);
    bcrypt.hash.mockResolvedValue('hashed_password_123');
  });

  // ── 1. listStaffAccounts ──────────────────────────────────
  describe('listStaffAccounts', () => {
    it('returns staff accounts list with pagination and stats', async () => {
      const mockResult = {
        accounts: [
          {
            user_account_id: 10,
            email: 'sales@gocnha.vn',
            full_name: 'Nhân viên Sales',
            role_id: 2,
            status: 'ACTIVE',
          },
        ],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        itemsPerPage: 10,
        stats: { total: 1, active: 1, inactive: 0 },
      };
      getStaffAccounts.mockResolvedValue(mockResult);

      const req = createRequest({ query: { page: 1, limit: 10 } });
      const res = createResponse();
      const next = jest.fn();

      await listStaffAccounts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách tài khoản nhân viên thành công',
          data: expect.any(Array),
          meta: expect.objectContaining({
            total: 1,
            totalPages: 1,
            page: 1,
            limit: 10,
            stats: expect.any(Object),
          }),
        })
      );
    });

    it('handles array result fallback gracefully', async () => {
      const mockArray = [
        { user_account_id: 11, email: 'leader@gocnha.vn', full_name: 'Tổ trưởng A' },
      ];
      getStaffAccounts.mockResolvedValue(mockArray);

      const req = createRequest({ query: {} });
      const res = createResponse();
      const next = jest.fn();

      await listStaffAccounts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          data: mockArray,
          meta: expect.objectContaining({ total: 1 }),
        })
      );
    });

    it('uses cached staff role ids on subsequent requests', async () => {
      getStaffAccounts.mockResolvedValue([]);

      const req1 = createRequest();
      const res1 = createResponse();
      const next1 = jest.fn();
      await listStaffAccounts(req1, res1, next1);

      const req2 = createRequest();
      const res2 = createResponse();
      const next2 = jest.fn();
      await listStaffAccounts(req2, res2, next2);

      // findUserRoleByCode should only be called during the first request
      expect(findUserRoleByCode).toHaveBeenCalledTimes(2); // once for SALES, once for LEADERSTAFF
    });

    it('maps error with custom 4xx statusCode via getErrorForNext', async () => {
      const custom4xxError = new Error('Custom validation error');
      custom4xxError.statusCode = 422;
      custom4xxError.detail = 'Dữ liệu không xử lý được';
      getStaffAccounts.mockRejectedValue(custom4xxError);

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await listStaffAccounts(req, res, next);

      expectApiError(next, 422, 'Dữ liệu không xử lý được');
    });

    it('calls next with ApiError(500) when getStaffAccounts throws', async () => {
      getStaffAccounts.mockRejectedValue(new Error('Database query failed'));

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await listStaffAccounts(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy danh sách nhân viên');
    });
  });

  // ── 2. listStaffRoles ─────────────────────────────────────
  describe('listStaffRoles', () => {
    it('returns available staff roles successfully', async () => {
      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await listStaffRoles(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy danh sách vai trò nhân viên thành công',
          data: mockStaffRoles,
        })
      );
    });

    it('calls next with ApiError(500) when model fails', async () => {
      getStaffRoles.mockRejectedValue(new Error('Role query failed'));

      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      await listStaffRoles(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy danh sách vai trò');
    });
  });

  // ── 3. getStaffAccountDetail ──────────────────────────────
  describe('getStaffAccountDetail', () => {
    it('calls next with ApiError(400) when id is invalid', async () => {
      const req = createRequest({ params: { id: 'abc' } });
      const res = createResponse();
      const next = jest.fn();

      await getStaffAccountDetail(req, res, next);

      expectApiError(next, 400, 'ID tài khoản không hợp lệ');
    });

    it('calls next with ApiError(404) when account is not found or not staff', async () => {
      getStaffAccountById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '999' } });
      const res = createResponse();
      const next = jest.fn();

      await getStaffAccountDetail(req, res, next);

      expectApiError(next, 404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    });

    it('returns staff account detail on valid id', async () => {
      const mockAccount = {
        user_account_id: 10,
        email: 'sales@gocnha.vn',
        full_name: 'Nguyễn Văn A',
        role_id: 2,
        role: { role_code: 'SALES', role_name: 'Kinh doanh' },
      };
      getStaffAccountById.mockResolvedValue(mockAccount);

      const req = createRequest({ params: { id: '10' } });
      const res = createResponse();
      const next = jest.fn();

      await getStaffAccountDetail(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Lấy chi tiết tài khoản thành công',
          data: expect.objectContaining({ user_account_id: 10 }),
        })
      );
    });

    it('calls next with ApiError(500) when model throws', async () => {
      getStaffAccountById.mockRejectedValue(new Error('DB Error'));

      const req = createRequest({ params: { id: '10' } });
      const res = createResponse();
      const next = jest.fn();

      await getStaffAccountDetail(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi lấy chi tiết tài khoản');
    });
  });

  // ── 4. createStaffAccount ─────────────────────────────────
  describe('createStaffAccount', () => {
    const validBody = {
      email: 'newstaff@gocnha.vn',
      password: 'password123',
      fullName: 'Trần Văn Mới',
      phoneNumber: '0987654321',
      roleId: 2,
      gender: 'MALE',
      address: 'Hà Nội',
    };

    it('calls next with 400 when email is missing or empty', async () => {
      const req = createRequest({ body: { ...validBody, email: '   ' } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Email là bắt buộc');
    });

    it('calls next with 400 when email is invalid format', async () => {
      const req = createRequest({ body: { ...validBody, email: 'notanemail' } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Email không đúng định dạng');
    });

    it('calls next with 400 when password is shorter than 6 characters', async () => {
      const req = createRequest({ body: { ...validBody, password: '123' } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Mật khẩu phải có ít nhất 6 ký tự');
    });

    it('calls next with 400 when fullName is missing', async () => {
      const req = createRequest({ body: { ...validBody, fullName: '' } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Họ và tên là bắt buộc');
    });

    it('calls next with 400 when phoneNumber is missing', async () => {
      const req = createRequest({ body: { ...validBody, phoneNumber: '' } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Số điện thoại là bắt buộc');
    });

    it('calls next with 400 when roleId is missing', async () => {
      const req = createRequest({ body: { ...validBody, roleId: null } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Vui lòng chọn vai trò cho nhân viên');
    });

    it('calls next with 400 when roleId is not a managed staff role', async () => {
      const req = createRequest({ body: { ...validBody, roleId: 99 } });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 400, 'Vai trò được chọn không hợp lệ cho nhân sự nội bộ');
    });

    it('calls next with 409 when email already exists', async () => {
      findUserAccountByEmail.mockResolvedValue({ user_account_id: 1, email: 'newstaff@gocnha.vn' });

      const req = createRequest({ body: validBody });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 409, 'Email đã được sử dụng trong hệ thống');
      expect(createUserAccount).not.toHaveBeenCalled();
    });

    it('creates staff account successfully with status 201', async () => {
      findUserAccountByEmail.mockResolvedValue(null);
      createUserAccount.mockResolvedValue({
        user_account_id: 20,
        email: 'newstaff@gocnha.vn',
        full_name: 'Trần Văn Mới',
        role_id: 2,
        status: 'ACTIVE',
      });

      const req = createRequest({ body: validBody });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expect(bcrypt.hash).toHaveBeenCalledWith('password123', 10);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 201,
          message: 'Tạo tài khoản nhân viên thành công',
          data: expect.objectContaining({
            user_account_id: 20,
            role: expect.objectContaining({ role_code: 'SALES' }),
          }),
        })
      );
    });

    it('calls next with ApiError(500) when creation throws', async () => {
      findUserAccountByEmail.mockResolvedValue(null);
      createUserAccount.mockRejectedValue(new Error('Insert failed'));

      const req = createRequest({ body: validBody });
      const res = createResponse();
      const next = jest.fn();

      await createStaffAccount(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi tạo tài khoản nhân viên');
    });
  });

  // ── 5. updateStaffAccount ─────────────────────────────────
  describe('updateStaffAccount', () => {
    const existingStaff = {
      user_account_id: 10,
      email: 'sales1@gocnha.vn',
      full_name: 'Nguyễn Văn Minh',
      role_id: 2,
    };

    it('calls next with ApiError(400) when id is invalid', async () => {
      const req = createRequest({ params: { id: 'invalid' }, body: {} });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 400, 'ID tài khoản không hợp lệ');
    });

    it('calls next with ApiError(404) when staff account is not found', async () => {
      getStaffAccountById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '99' }, body: {} });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    });

    it('calls next with ApiError(400) when email is empty string', async () => {
      getStaffAccountById.mockResolvedValue(existingStaff);

      const req = createRequest({ params: { id: '10' }, body: { email: '   ' } });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 400, 'Email không được để trống');
    });

    it('calls next with ApiError(400) when email is invalid format', async () => {
      getStaffAccountById.mockResolvedValue(existingStaff);

      const req = createRequest({ params: { id: '10' }, body: { email: 'bad-email' } });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 400, 'Email không đúng định dạng');
    });

    it('calls next with ApiError(409) when email belongs to another account', async () => {
      getStaffAccountById.mockResolvedValue(existingStaff);
      findUserAccountByEmail.mockResolvedValue({ user_account_id: 99, email: 'duplicate@gocnha.vn' });

      const req = createRequest({ params: { id: '10' }, body: { email: 'duplicate@gocnha.vn' } });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 409, 'Email đã được sử dụng bởi một tài khoản khác');
      expect(updateStaffAccountModel).not.toHaveBeenCalled();
    });

    it('calls next with ApiError(400) when client attempts to change roleId', async () => {
      getStaffAccountById.mockResolvedValue(existingStaff);

      const req = createRequest({ params: { id: '10' }, body: { roleId: 3 } });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(400);
      expect(err.detail).toContain('Không được phép thay đổi vai trò của nhân viên');
      expect(updateStaffAccountModel).not.toHaveBeenCalled();
    });

    it('calls next with ApiError(400) when new password is shorter than 6 characters', async () => {
      getStaffAccountById.mockResolvedValue(existingStaff);

      const req = createRequest({ params: { id: '10' }, body: { password: '123' } });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 400, 'Mật khẩu mới phải có ít nhất 6 ký tự');
    });

    it('updates staff account successfully with 200', async () => {
      getStaffAccountById
        .mockResolvedValueOnce(existingStaff)
        .mockResolvedValueOnce({ ...existingStaff, full_name: 'Nguyễn Văn Minh Đã Đổi Tên' });
      updateStaffAccountModel.mockResolvedValue(true);

      const req = createRequest({
        params: { id: '10' },
        body: { fullName: 'Nguyễn Văn Minh Đã Đổi Tên', password: 'newpassword123' },
      });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expect(bcrypt.hash).toHaveBeenCalledWith('newpassword123', 10);
      expect(updateStaffAccountModel).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Cập nhật thông tin nhân viên thành công',
          data: expect.objectContaining({ full_name: 'Nguyễn Văn Minh Đã Đổi Tên' }),
        })
      );
    });

    it('calls next with ApiError(500) when update model throws', async () => {
      getStaffAccountById.mockResolvedValue(existingStaff);
      updateStaffAccountModel.mockRejectedValue(new Error('Update failed'));

      const req = createRequest({ params: { id: '10' }, body: { fullName: 'Test' } });
      const res = createResponse();
      const next = jest.fn();

      await updateStaffAccount(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi cập nhật tài khoản');
    });
  });

  // ── 6. changeStaffAccountStatus ───────────────────────────
  describe('changeStaffAccountStatus', () => {
    it('calls next with ApiError(400) when id is invalid', async () => {
      const req = createRequest({ params: { id: 'abc' }, body: { status: 'INACTIVE' } });
      const res = createResponse();
      const next = jest.fn();

      await changeStaffAccountStatus(req, res, next);

      expectApiError(next, 400, 'ID tài khoản không hợp lệ');
    });

    it('calls next with ApiError(400) when status is not ACTIVE or INACTIVE', async () => {
      const req = createRequest({ params: { id: '10' }, body: { status: 'PENDING' } });
      const res = createResponse();
      const next = jest.fn();

      await changeStaffAccountStatus(req, res, next);

      expectApiError(next, 400, 'Trạng thái không hợp lệ (phải là ACTIVE hoặc INACTIVE)');
    });

    it('calls next with ApiError(404) when account is not found', async () => {
      getStaffAccountById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '99' }, body: { status: 'INACTIVE' } });
      const res = createResponse();
      const next = jest.fn();

      await changeStaffAccountStatus(req, res, next);

      expectApiError(next, 404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    });

    it('locks staff account (status INACTIVE) successfully', async () => {
      getStaffAccountById.mockResolvedValue({ user_account_id: 10, status: 'ACTIVE' });
      updateUserAccountStatus.mockResolvedValue(true);

      const req = createRequest({ params: { id: '10' }, body: { status: 'INACTIVE' } });
      const res = createResponse();
      const next = jest.fn();

      await changeStaffAccountStatus(req, res, next);

      expect(updateUserAccountStatus).toHaveBeenCalledWith(10, 'INACTIVE', expect.any(String));
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Đã khóa tài khoản thành công',
          data: { status: 'INACTIVE' },
        })
      );
    });

    it('unlocks staff account (status ACTIVE) successfully', async () => {
      getStaffAccountById.mockResolvedValue({ user_account_id: 10, status: 'INACTIVE' });
      updateUserAccountStatus.mockResolvedValue(true);

      const req = createRequest({ params: { id: '10' }, body: { status: 'ACTIVE' } });
      const res = createResponse();
      const next = jest.fn();

      await changeStaffAccountStatus(req, res, next);

      expect(updateUserAccountStatus).toHaveBeenCalledWith(10, 'ACTIVE', expect.any(String));
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Đã kích hoạt tài khoản thành công',
          data: { status: 'ACTIVE' },
        })
      );
    });

    it('calls next with ApiError(500) when updateUserAccountStatus throws', async () => {
      getStaffAccountById.mockResolvedValue({ user_account_id: 10, status: 'ACTIVE' });
      updateUserAccountStatus.mockRejectedValue(new Error('Status update failed'));

      const req = createRequest({ params: { id: '10' }, body: { status: 'INACTIVE' } });
      const res = createResponse();
      const next = jest.fn();

      await changeStaffAccountStatus(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi cập nhật trạng thái tài khoản');
    });
  });

  // ── 7. removeStaffAccount ─────────────────────────────────
  describe('removeStaffAccount', () => {
    it('calls next with ApiError(400) when id is invalid', async () => {
      const req = createRequest({ params: { id: 'abc' } });
      const res = createResponse();
      const next = jest.fn();

      await removeStaffAccount(req, res, next);

      expectApiError(next, 400, 'ID tài khoản không hợp lệ');
    });

    it('calls next with ApiError(404) when account is not found', async () => {
      getStaffAccountById.mockResolvedValue(null);

      const req = createRequest({ params: { id: '99' } });
      const res = createResponse();
      const next = jest.fn();

      await removeStaffAccount(req, res, next);

      expectApiError(next, 404, 'Tài khoản không tồn tại hoặc không phải là nhân sự nội bộ');
    });

    it('deletes staff account successfully with 200', async () => {
      getStaffAccountById.mockResolvedValue({ user_account_id: 10, email: 'sales@gocnha.vn' });
      deleteStaffAccountModel.mockResolvedValue(true);

      const req = createRequest({ params: { id: '10' } });
      const res = createResponse();
      const next = jest.fn();

      await removeStaffAccount(req, res, next);

      expect(deleteStaffAccountModel).toHaveBeenCalledWith(10);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
          message: 'Đã xóa tài khoản nhân viên thành công',
          data: null,
        })
      );
    });

    it('calls next with ApiError(500) when delete model throws', async () => {
      getStaffAccountById.mockResolvedValue({ user_account_id: 10 });
      deleteStaffAccountModel.mockRejectedValue(new Error('Delete error'));

      const req = createRequest({ params: { id: '10' } });
      const res = createResponse();
      const next = jest.fn();

      await removeStaffAccount(req, res, next);

      expectApiError(next, 500, 'Lỗi máy chủ khi xóa tài khoản');
    });
  });
});
