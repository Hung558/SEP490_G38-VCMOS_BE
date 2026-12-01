const {
  validateUpdateMyProfile,
  validateVerifyMyEmail,
  validateForgotPassword,
  validateResetPassword,
  validateChangeMyPassword,
  validateListStaff,
  validateStaffIdParam,
} = require('../../src/validators/user.validator');

// The sibling auth.validator and mongoose.isValidObjectId are used for real.
// (24-char hex strings are valid ObjectIds; 'abc' is not.)
const ID = '507f1f77bcf86cd799439011';

const MSG = {
  fullNameRequired: 'Họ tên là bắt buộc',
  fullNameTooLong: 'Họ tên không được vượt quá 100 ký tự',
  phoneRequired: 'Số điện thoại là bắt buộc',
  phoneInvalid: 'Số điện thoại phải gồm 10 số, bắt đầu bằng 0',
  emailRequired: 'Email là bắt buộc',
  emailInvalid: 'Email không hợp lệ',
  otpRequired: 'Vui lòng nhập mã xác thực',
  otpInvalid: 'Mã xác thực phải gồm 6 chữ số',
  passwordMin: 'Mật khẩu phải có ít nhất 8 ký tự',
  passwordMax: 'Mật khẩu không được vượt quá 72 ký tự',
  currentRequired: 'Vui lòng nhập mật khẩu hiện tại',
  newSameAsCurrent: 'Mật khẩu mới phải khác mật khẩu hiện tại',
};

const ok = { isValid: true, errors: {} };
const bad = (errors) => ({ isValid: false, errors });

// ---------------------------------------------------------------------------
// validateUpdateMyProfile
// ---------------------------------------------------------------------------
describe('validateUpdateMyProfile', () => {
  const profile = (extra = {}) => ({
    fullName: 'Nguyễn Văn A',
    phone: '0912345678',
    email: 'a@example.com',
    ...extra,
  });

  it('accepts a valid profile', () => {
    expect(validateUpdateMyProfile(profile())).toEqual(ok);
  });

  it('accepts a profile without email', () => {
    expect(validateUpdateMyProfile({ fullName: 'A', phone: '0912345678' })).toEqual(ok);
  });

  it('requires fullName and phone when called with no arguments', () => {
    expect(validateUpdateMyProfile()).toEqual(
      bad({ fullName: MSG.fullNameRequired, phone: MSG.phoneRequired }),
    );
  });

  it('throws on null input (the default parameter only covers undefined)', () => {
    expect(() => validateUpdateMyProfile(null)).toThrow(TypeError);
  });

  describe('fullName', () => {
    it.each([undefined, null, '', '   ', 123, {}, ['x']])('is required (%p)', (fullName) => {
      expect(validateUpdateMyProfile(profile({ fullName }))).toEqual(bad({ fullName: MSG.fullNameRequired }));
    });

    it('accepts 100 characters and rejects 101', () => {
      expect(validateUpdateMyProfile(profile({ fullName: 'a'.repeat(100) }))).toEqual(ok);
      expect(validateUpdateMyProfile(profile({ fullName: 'a'.repeat(101) }))).toEqual(
        bad({ fullName: MSG.fullNameTooLong }),
      );
    });

    it('measures length after trimming', () => {
      expect(validateUpdateMyProfile(profile({ fullName: `  ${'a'.repeat(100)}  ` }))).toEqual(ok);
    });
  });

  describe('phone', () => {
    it.each([undefined, null, '', '   ', 912345678, {}])('is required (%p)', (phone) => {
      expect(validateUpdateMyProfile(profile({ phone }))).toEqual(bad({ phone: MSG.phoneRequired }));
    });

    it.each(['091234567', '09123456789', '1912345678', '+84912345678', '0912 345 678', '09123abc78'])(
      'rejects %p',
      (phone) => {
        expect(validateUpdateMyProfile(profile({ phone }))).toEqual(bad({ phone: MSG.phoneInvalid }));
      },
    );

    it('trims surrounding whitespace', () => {
      expect(validateUpdateMyProfile(profile({ phone: '  0912345678  ' }))).toEqual(ok);
    });
  });

  describe('email', () => {
    it.each([undefined, null, ''])('is optional (%p)', (email) => {
      expect(validateUpdateMyProfile(profile({ email }))).toEqual(ok);
    });

    it.each(['abc', 'a@b', '@b.com', 'a b@c.com', '   ', 123, true, {}])('rejects %p', (email) => {
      expect(validateUpdateMyProfile(profile({ email }))).toEqual(bad({ email: MSG.emailInvalid }));
    });

    it.each(['a@b.co', 'user+tag@example.com', '  a@example.com  '])('accepts %p', (email) => {
      expect(validateUpdateMyProfile(profile({ email }))).toEqual(ok);
    });
  });

  it('collects all errors at once', () => {
    expect(validateUpdateMyProfile({ fullName: '', phone: '1', email: 'x' })).toEqual(
      bad({ fullName: MSG.fullNameRequired, phone: MSG.phoneInvalid, email: MSG.emailInvalid }),
    );
  });
});

// ---------------------------------------------------------------------------
// validateVerifyMyEmail
// ---------------------------------------------------------------------------
describe('validateVerifyMyEmail', () => {
  it.each(['123456', '000000', '  123456  '])('accepts %p', (otp) => {
    expect(validateVerifyMyEmail({ otp })).toEqual(ok);
  });

  it.each([undefined, null, '', '   ', 123456, {}, ['123456']])('requires the code (%p)', (otp) => {
    expect(validateVerifyMyEmail({ otp })).toEqual(bad({ otp: MSG.otpRequired }));
  });

  it.each(['12345', '1234567', '12a456', '123 456', '12-456', 'abcdef'])('rejects %p', (otp) => {
    expect(validateVerifyMyEmail({ otp })).toEqual(bad({ otp: MSG.otpInvalid }));
  });

  it('requires the code when called with no arguments', () => {
    expect(validateVerifyMyEmail()).toEqual(bad({ otp: MSG.otpRequired }));
  });
});

// ---------------------------------------------------------------------------
// validateForgotPassword
// ---------------------------------------------------------------------------
describe('validateForgotPassword', () => {
  it.each(['a@b.co', 'user+tag@example.com', '  a@example.com  '])('accepts %p', (email) => {
    expect(validateForgotPassword({ email })).toEqual(ok);
  });

  it.each([undefined, null, '', '   ', 123, {}])('requires email (%p)', (email) => {
    expect(validateForgotPassword({ email })).toEqual(bad({ email: MSG.emailRequired }));
  });

  it.each(['abc', 'a@b', '@b.com', 'a b@c.com', 'a@@b.com'])('rejects %p', (email) => {
    expect(validateForgotPassword({ email })).toEqual(bad({ email: MSG.emailInvalid }));
  });

  it('requires email when called with no arguments', () => {
    expect(validateForgotPassword()).toEqual(bad({ email: MSG.emailRequired }));
  });
});

// ---------------------------------------------------------------------------
// validateResetPassword
// ---------------------------------------------------------------------------
describe('validateResetPassword', () => {
  const reset = (extra = {}) => ({
    email: 'a@example.com',
    otp: '123456',
    password: 'newpassword1',
    ...extra,
  });

  it('accepts a valid payload using "otp"', () => {
    expect(validateResetPassword(reset())).toEqual(ok);
  });

  it('accepts "token" as an alias for "otp"', () => {
    const { otp, ...rest } = reset();
    expect(validateResetPassword({ ...rest, token: '654321' })).toEqual(ok);
  });

  it('reports a bad token under the "otp" error key', () => {
    const { otp, ...rest } = reset();
    expect(validateResetPassword({ ...rest, token: 'abc' })).toEqual(bad({ otp: MSG.otpInvalid }));
  });

  it('prefers "otp" over "token" when both are present', () => {
    expect(validateResetPassword(reset({ otp: '123456', token: 'bad' }))).toEqual(ok);
    expect(validateResetPassword(reset({ otp: 'bad', token: '123456' }))).toEqual(bad({ otp: MSG.otpInvalid }));
  });

  it.each(['', null])('does not fall back to "token" when otp is defined but blank (%p)', (otp) => {
    expect(validateResetPassword(reset({ otp, token: '123456' }))).toEqual(bad({ otp: MSG.otpRequired }));
  });

  it('reports all three fields when called with no arguments', () => {
    expect(validateResetPassword()).toEqual(
      bad({ email: MSG.emailRequired, otp: MSG.otpRequired, password: MSG.passwordMin }),
    );
  });

  describe('email', () => {
    it.each([undefined, null, '', '   ', 123])('is required (%p)', (email) => {
      expect(validateResetPassword(reset({ email }))).toEqual(bad({ email: MSG.emailRequired }));
    });

    it.each(['abc', 'a@b', '@b.com'])('rejects %p', (email) => {
      expect(validateResetPassword(reset({ email }))).toEqual(bad({ email: MSG.emailInvalid }));
    });

    it('trims whitespace', () => {
      expect(validateResetPassword(reset({ email: '  a@example.com ' }))).toEqual(ok);
    });
  });

  describe('otp', () => {
    it.each([undefined, null, '', '   ', 123456])('is required (%p)', (otp) => {
      expect(validateResetPassword(reset({ otp }))).toEqual(bad({ otp: MSG.otpRequired }));
    });

    it.each(['12345', '1234567', '12a456'])('rejects %p', (otp) => {
      expect(validateResetPassword(reset({ otp }))).toEqual(bad({ otp: MSG.otpInvalid }));
    });

    it('trims whitespace', () => {
      expect(validateResetPassword(reset({ otp: ' 123456 ' }))).toEqual(ok);
    });
  });

  describe('password', () => {
    it.each([undefined, null, 12345678, {}, '', '1234567'])('rejects %p as too short / non-string', (password) => {
      expect(validateResetPassword(reset({ password }))).toEqual(bad({ password: MSG.passwordMin }));
    });

    it('accepts 8 and 72 characters', () => {
      expect(validateResetPassword(reset({ password: 'a'.repeat(8) }))).toEqual(ok);
      expect(validateResetPassword(reset({ password: 'a'.repeat(72) }))).toEqual(ok);
    });

    it('rejects 73 characters', () => {
      expect(validateResetPassword(reset({ password: 'a'.repeat(73) }))).toEqual(
        bad({ password: MSG.passwordMax }),
      );
    });

    it('does not trim (8 spaces are accepted)', () => {
      expect(validateResetPassword(reset({ password: ' '.repeat(8) }))).toEqual(ok);
    });
  });
});

// ---------------------------------------------------------------------------
// validateChangeMyPassword
// ---------------------------------------------------------------------------
describe('validateChangeMyPassword', () => {
  const change = (extra = {}) => ({
    otp: '123456',
    currentPassword: 'oldpassword',
    newPassword: 'newpassword1',
    ...extra,
  });

  it('accepts a valid payload', () => {
    expect(validateChangeMyPassword(change())).toEqual(ok);
  });

  it('reports every field when called with no arguments', () => {
    expect(validateChangeMyPassword()).toEqual(
      bad({
        otp: MSG.otpRequired,
        currentPassword: MSG.currentRequired,
        newPassword: MSG.passwordMin,
      }),
    );
  });

  describe('otp', () => {
    it.each([undefined, null, '', '   ', 123456])('is required (%p)', (otp) => {
      expect(validateChangeMyPassword(change({ otp }))).toEqual(bad({ otp: MSG.otpRequired }));
    });

    it.each(['12345', '1234567', '12a456'])('rejects %p', (otp) => {
      expect(validateChangeMyPassword(change({ otp }))).toEqual(bad({ otp: MSG.otpInvalid }));
    });

    it('trims whitespace', () => {
      expect(validateChangeMyPassword(change({ otp: ' 123456 ' }))).toEqual(ok);
    });
  });

  describe('currentPassword', () => {
    it.each([undefined, null, '', 123, {}])('is required (%p)', (currentPassword) => {
      expect(validateChangeMyPassword(change({ currentPassword }))).toEqual(
        bad({ currentPassword: MSG.currentRequired }),
      );
    });

    it('has no length rule (only the new password does)', () => {
      expect(validateChangeMyPassword(change({ currentPassword: 'a' }))).toEqual(ok);
    });

    it('is not trimmed (whitespace-only counts as present)', () => {
      expect(validateChangeMyPassword(change({ currentPassword: '   ' }))).toEqual(ok);
    });
  });

  describe('newPassword', () => {
    it.each([undefined, null, 12345678, {}, '', '1234567'])('rejects %p as too short / non-string', (newPassword) => {
      expect(validateChangeMyPassword(change({ newPassword }))).toEqual(bad({ newPassword: MSG.passwordMin }));
    });

    it('accepts 8 and 72 characters', () => {
      expect(validateChangeMyPassword(change({ newPassword: 'b'.repeat(8) }))).toEqual(ok);
      expect(validateChangeMyPassword(change({ newPassword: 'b'.repeat(72) }))).toEqual(ok);
    });

    it('rejects 73 characters', () => {
      expect(validateChangeMyPassword(change({ newPassword: 'b'.repeat(73) }))).toEqual(
        bad({ newPassword: MSG.passwordMax }),
      );
    });

    it('must differ from the current password', () => {
      expect(validateChangeMyPassword(change({ currentPassword: 'samepassword', newPassword: 'samepassword' }))).toEqual(
        bad({ newPassword: MSG.newSameAsCurrent }),
      );
    });

    it('is case-sensitive when comparing with the current password', () => {
      expect(validateChangeMyPassword(change({ currentPassword: 'Samepassword', newPassword: 'samepassword' }))).toEqual(
        ok,
      );
    });

    it('reports the length error (not "same as current") when both are the same short value', () => {
      expect(validateChangeMyPassword(change({ currentPassword: 'abc', newPassword: 'abc' }))).toEqual(
        bad({ newPassword: MSG.passwordMin }),
      );
    });

    it('skips the "same as current" check when currentPassword is missing', () => {
      expect(validateChangeMyPassword(change({ currentPassword: '', newPassword: 'newpassword1' }))).toEqual(
        bad({ currentPassword: MSG.currentRequired }),
      );
    });
  });

  it('collects errors from several fields at once', () => {
    expect(validateChangeMyPassword({ otp: 'x', currentPassword: '', newPassword: 'short' })).toEqual(
      bad({
        otp: MSG.otpInvalid,
        currentPassword: MSG.currentRequired,
        newPassword: MSG.passwordMin,
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// validateListStaff
// ---------------------------------------------------------------------------
describe('validateListStaff', () => {
  it('accepts an empty query and no arguments', () => {
    expect(validateListStaff({})).toEqual(ok);
    expect(validateListStaff()).toEqual(ok);
  });

  it('throws on null input (the default parameter only covers undefined)', () => {
    expect(() => validateListStaff(null)).toThrow(TypeError);
  });

  it('ignores unknown query params', () => {
    expect(validateListStaff({ foo: 'bar' })).toEqual(ok);
  });

  it('accepts a fully populated query', () => {
    expect(
      validateListStaff({
        role: 'Veterinarian',
        status: 'Active',
        search: 'Nguyễn',
        workDate: '2026-12-01',
        date: '2026-12-02',
        shift: 'morning',
        time: '09:30',
        serviceId: ID,
        includeWorkload: 'true',
        page: '2',
        limit: '50',
      }),
    ).toEqual(ok);
  });

  describe('role', () => {
    it.each(['Veterinarian', 'Groomer'])('accepts %s', (role) => {
      expect(validateListStaff({ role })).toEqual(ok);
    });

    it.each(['Admin', 'Receptionist', 'groomer', '', null, 1])('rejects %p', (role) => {
      expect(validateListStaff({ role })).toEqual(bad({ role: 'Vai trò phải là một trong: Veterinarian, Groomer' }));
    });
  });

  describe('status', () => {
    it.each(['Active', 'Inactive', 'Locked'])('accepts %s', (status) => {
      expect(validateListStaff({ status })).toEqual(ok);
    });

    it.each(['active', 'Deleted', '', null, 1])('rejects %p', (status) => {
      expect(validateListStaff({ status })).toEqual(
        bad({ status: 'Trạng thái phải là một trong: Active, Inactive, Locked' }),
      );
    });
  });

  describe('search', () => {
    const TOO_LONG = { search: 'Từ khoá tìm kiếm không được vượt quá 100 ký tự' };

    it.each(['', 'abc', 'a'.repeat(100), ` ${'a'.repeat(100)} `])('accepts %#', (search) => {
      expect(validateListStaff({ search })).toEqual(ok);
    });

    it('rejects 101 characters', () => {
      expect(validateListStaff({ search: 'a'.repeat(101) })).toEqual(bad(TOO_LONG));
    });

    it.each([123, null, true, {}, ['x']])('rejects non-string %p', (search) => {
      expect(validateListStaff({ search })).toEqual(bad(TOO_LONG));
    });
  });

  describe('workDate', () => {
    const INVALID = { workDate: 'Ngày làm việc (workDate) phải đúng định dạng YYYY-MM-DD' };

    it.each(['2026-12-01', ' 2026-12-01 '])('accepts %p', (workDate) => {
      expect(validateListStaff({ workDate })).toEqual(ok);
    });

    it.each(['01-12-2026', '2026/12/01', '2026-1-1', '', 'abc', 20261201, null])('rejects %p', (workDate) => {
      expect(validateListStaff({ workDate })).toEqual(bad(INVALID));
    });

    // Documents current behavior: only the format is checked, not that the date exists.
    it('does not check that the calendar date is real', () => {
      expect(validateListStaff({ workDate: '2026-13-45' })).toEqual(ok);
    });
  });

  describe('date', () => {
    const INVALID = { date: 'Ngày kiểm tra lịch (date) phải đúng định dạng YYYY-MM-DD' };

    it.each(['2026-12-01', ' 2026-12-01 '])('accepts %p', (date) => {
      expect(validateListStaff({ date })).toEqual(ok);
    });

    it.each(['01-12-2026', '2026/12/01', '', 'abc', 20261201, null])('rejects %p', (date) => {
      expect(validateListStaff({ date })).toEqual(bad(INVALID));
    });
  });

  describe('shift', () => {
    const INVALID = { shift: 'Ca làm việc (shift) phải là một trong: MORNING, AFTERNOON, EVENING' };

    it.each(['MORNING', 'AFTERNOON', 'EVENING', 'morning', 'Afternoon', ' evening '])('accepts %p', (shift) => {
      expect(validateListStaff({ shift })).toEqual(ok);
    });

    it.each(['NIGHT', 'morn', '', 1, null])('rejects %p', (shift) => {
      expect(validateListStaff({ shift })).toEqual(bad(INVALID));
    });
  });

  describe('time', () => {
    const INVALID = { time: 'Giờ lọc ca (time) phải đúng định dạng HH:mm' };

    it.each(['00:00', '09:30', '23:59', ' 09:30 '])('accepts %p', (time) => {
      expect(validateListStaff({ time })).toEqual(ok);
    });

    it.each(['24:00', '9:30', '09:60', '0930', 'abc', '', 930, null])('rejects %p', (time) => {
      expect(validateListStaff({ time })).toEqual(bad(INVALID));
    });
  });

  describe('serviceId', () => {
    const INVALID = { serviceId: 'Mã dịch vụ (serviceId) không hợp lệ' };

    it.each([ID, ` ${ID} `])('accepts %p', (serviceId) => {
      expect(validateListStaff({ serviceId })).toEqual(ok);
    });

    it.each(['abc', 'zzzzzzzzzzzzzzzzzzzzzzzz', '', 123, null, {}])('rejects %p', (serviceId) => {
      expect(validateListStaff({ serviceId })).toEqual(bad(INVALID));
    });
  });

  describe('includeWorkload', () => {
    const INVALID = { includeWorkload: 'includeWorkload phải là true hoặc false' };

    it.each([true, false, 'true', 'false'])('accepts %p', (includeWorkload) => {
      expect(validateListStaff({ includeWorkload })).toEqual(ok);
    });

    it.each(['yes', 'TRUE', '1', 1, 0, '', null, {}])('rejects %p', (includeWorkload) => {
      expect(validateListStaff({ includeWorkload })).toEqual(bad(INVALID));
    });
  });

  describe('page', () => {
    const INVALID = { page: 'page phải là số nguyên dương' };

    it.each(['1', '2', '007', '9999'])('accepts %p', (page) => {
      expect(validateListStaff({ page })).toEqual(ok);
    });

    it.each(['0', '-1', '1.5', 'abc', '', ' 1', '1e2', null])('rejects %p', (page) => {
      expect(validateListStaff({ page })).toEqual(bad(INVALID));
    });

    // Documents current behavior: RegExp#test coerces numbers to strings, so numeric pages pass.
    it('accepts a positive number and rejects 0 as a number', () => {
      expect(validateListStaff({ page: 2 })).toEqual(ok);
      expect(validateListStaff({ page: 0 })).toEqual(bad(INVALID));
    });
  });

  describe('limit', () => {
    const INVALID = { limit: 'limit phải từ 1 đến 100' };

    it.each(['1', '20', '100'])('accepts %p', (limit) => {
      expect(validateListStaff({ limit })).toEqual(ok);
    });

    it.each(['0', '101', '-5', '10.5', 'abc', '', null])('rejects %p', (limit) => {
      expect(validateListStaff({ limit })).toEqual(bad(INVALID));
    });

    it('accepts an in-range number and rejects out-of-range numbers (coerced like page)', () => {
      expect(validateListStaff({ limit: 50 })).toEqual(ok);
      expect(validateListStaff({ limit: 101 })).toEqual(bad(INVALID));
    });
  });

  it('collects errors for every invalid parameter at once', () => {
    const { isValid, errors } = validateListStaff({
      role: 'x',
      status: 'x',
      search: 1,
      workDate: 'x',
      date: 'x',
      shift: 'x',
      time: 'x',
      serviceId: 'x',
      includeWorkload: 'x',
      page: 'x',
      limit: 'x',
    });
    expect(isValid).toBe(false);
    expect(Object.keys(errors).sort()).toEqual(
      [
        'date',
        'includeWorkload',
        'limit',
        'page',
        'role',
        'search',
        'serviceId',
        'shift',
        'status',
        'time',
        'workDate',
      ].sort(),
    );
  });
});

// ---------------------------------------------------------------------------
// validateStaffIdParam
// ---------------------------------------------------------------------------
describe('validateStaffIdParam', () => {
  it('accepts a valid ObjectId', () => {
    expect(validateStaffIdParam(ID)).toEqual(ok);
  });

  it('accepts upper-case hex and surrounding whitespace', () => {
    expect(validateStaffIdParam(ID.toUpperCase())).toEqual(ok);
    expect(validateStaffIdParam(`  ${ID}  `)).toEqual(ok);
  });

  it.each([
    undefined,
    null,
    123,
    {},
    [ID],
    '',
    '   ',
    'abc',
    'zzzzzzzzzzzzzzzzzzzzzzzz', // 24 chars, not hex
    '507f1f77bcf86cd79943901', // 23 chars
    '507f1f77bcf86cd7994390111', // 25 chars
  ])('rejects %p', (staffId) => {
    expect(validateStaffIdParam(staffId)).toEqual(bad({ staffId: 'Mã nhân sự (staffId) không hợp lệ' }));
  });

  it('does not return a value (callers must trim the id themselves)', () => {
    expect(validateStaffIdParam(`  ${ID}  `)).not.toHaveProperty('value');
  });
});