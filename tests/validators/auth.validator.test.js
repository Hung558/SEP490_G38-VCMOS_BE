const {
  validateRegister,
  validateLogin,
  PHONE_REGEX,
  EMAIL_REGEX,
  MAX_FULLNAME,
  MIN_PASSWORD,
  MAX_PASSWORD,
  isBlank,
} = require('../../src/validators/auth.validator');

const validRegister = (extra = {}) => ({
  fullName: 'Nguyễn Văn A',
  phone: '0912345678',
  email: 'a@example.com',
  password: 'password123',
  ...extra,
});

// ---------------------------------------------------------------------------
// Exported constants and helpers
// ---------------------------------------------------------------------------
describe('exported constants', () => {
  it('exposes the expected limits', () => {
    expect(MAX_FULLNAME).toBe(100);
    expect(MIN_PASSWORD).toBe(8);
    expect(MAX_PASSWORD).toBe(72);
  });
});

describe('isBlank', () => {
  it.each([undefined, null, '', '   ', '\n\t ', 0, 123, true, {}, []])('returns true for %p', (value) => {
    expect(isBlank(value)).toBe(true);
  });

  it.each(['a', ' a ', '0', 'false'])('returns false for %p', (value) => {
    expect(isBlank(value)).toBe(false);
  });
});

describe('PHONE_REGEX', () => {
  it.each(['0912345678', '0123456789', '0000000000'])('matches %s', (phone) => {
    expect(PHONE_REGEX.test(phone)).toBe(true);
  });

  it.each(['091234567', '09123456789', '1912345678', '+84912345678', '0912 345 678', '09123abc78', ' 0912345678', ''])(
    'does not match %p',
    (phone) => {
      expect(PHONE_REGEX.test(phone)).toBe(false);
    },
  );
});

describe('EMAIL_REGEX', () => {
  it.each(['a@b.co', 'user.name+tag@example.com', 'a@sub.domain.vn'])('matches %s', (email) => {
    expect(EMAIL_REGEX.test(email)).toBe(true);
  });

  it.each(['abc', 'a@b', '@b.com', 'a@.com', 'a b@c.com', 'a@b c.com', 'a@@b.com', ''])(
    'does not match %p',
    (email) => {
      expect(EMAIL_REGEX.test(email)).toBe(false);
    },
  );
});

// ---------------------------------------------------------------------------
// validateRegister
// ---------------------------------------------------------------------------
describe('validateRegister', () => {
  it('accepts a fully valid payload', () => {
    expect(validateRegister(validRegister())).toEqual({ isValid: true, errors: {} });
  });

  it('accepts a payload without email', () => {
    const { email, ...withoutEmail } = validRegister();
    expect(validateRegister(withoutEmail)).toEqual({ isValid: true, errors: {} });
  });

  it('reports every required field when called with no arguments', () => {
    const { isValid, errors } = validateRegister();
    expect(isValid).toBe(false);
    expect(errors).toEqual({
      fullName: 'Họ tên là bắt buộc',
      phone: 'Số điện thoại là bắt buộc',
      password: 'Mật khẩu phải có ít nhất 8 ký tự',
    });
    expect(errors).not.toHaveProperty('email');
  });

  it('treats an empty object the same as no arguments', () => {
    expect(validateRegister({}).errors).toEqual(validateRegister().errors);
  });

  it('throws on null input (the default parameter only covers undefined)', () => {
    expect(() => validateRegister(null)).toThrow(TypeError);
  });

  it('collects errors for several fields at once', () => {
    const { isValid, errors } = validateRegister({
      fullName: '',
      phone: '123',
      email: 'nope',
      password: 'short',
    });
    expect(isValid).toBe(false);
    expect(Object.keys(errors).sort()).toEqual(['email', 'fullName', 'password', 'phone']);
  });

  describe('fullName', () => {
    it.each([undefined, null, '', '   ', 123, {}, ['x']])('is required (%p)', (fullName) => {
      const { isValid, errors } = validateRegister(validRegister({ fullName }));
      expect(isValid).toBe(false);
      expect(errors).toEqual({ fullName: 'Họ tên là bắt buộc' });
    });

    it('accepts exactly 100 characters', () => {
      expect(validateRegister(validRegister({ fullName: 'a'.repeat(100) })).isValid).toBe(true);
    });

    it('rejects 101 characters', () => {
      expect(validateRegister(validRegister({ fullName: 'a'.repeat(101) })).errors).toEqual({
        fullName: 'Họ tên không được vượt quá 100 ký tự',
      });
    });

    it('measures length after trimming', () => {
      expect(validateRegister(validRegister({ fullName: `  ${'a'.repeat(100)}  ` })).isValid).toBe(true);
    });

    it('accepts names with Vietnamese diacritics', () => {
      expect(validateRegister(validRegister({ fullName: 'Trần Thị Ngọc Ánh' })).isValid).toBe(true);
    });
  });

  describe('phone', () => {
    it.each([undefined, null, '', '   ', 912345678, {}])('is required (%p)', (phone) => {
      expect(validateRegister(validRegister({ phone })).errors).toEqual({
        phone: 'Số điện thoại là bắt buộc',
      });
    });

    it.each([
      '091234567', // 9 digits
      '09123456789', // 11 digits
      '1912345678', // does not start with 0
      '+84912345678',
      '0912 345 678',
      '09123abc78',
    ])('rejects %p', (phone) => {
      expect(validateRegister(validRegister({ phone })).errors).toEqual({
        phone: 'Số điện thoại phải gồm 10 số, bắt đầu bằng 0',
      });
    });

    it('accepts a valid number and trims surrounding whitespace', () => {
      expect(validateRegister(validRegister({ phone: '0912345678' })).isValid).toBe(true);
      expect(validateRegister(validRegister({ phone: '  0912345678  ' })).isValid).toBe(true);
    });
  });

  describe('email', () => {
    it.each([undefined, null, ''])('is optional (%p)', (email) => {
      expect(validateRegister(validRegister({ email })).isValid).toBe(true);
    });

    it.each(['abc', 'a@b', '@b.com', 'a b@c.com', 'a@@b.com', '   ', 123, true, {}])(
      'rejects %p',
      (email) => {
        expect(validateRegister(validRegister({ email })).errors).toEqual({ email: 'Email không hợp lệ' });
      },
    );

    it.each(['a@b.co', 'user.name+tag@example.com', '  a@example.com  '])('accepts %p', (email) => {
      expect(validateRegister(validRegister({ email })).isValid).toBe(true);
    });
  });

  describe('password', () => {
    it.each([undefined, null, 12345678, {}, ['password']])('rejects non-string %p', (password) => {
      expect(validateRegister(validRegister({ password })).errors).toEqual({
        password: 'Mật khẩu phải có ít nhất 8 ký tự',
      });
    });

    it.each(['', 'a', '1234567'])('rejects %p (shorter than 8)', (password) => {
      expect(validateRegister(validRegister({ password })).errors).toEqual({
        password: 'Mật khẩu phải có ít nhất 8 ký tự',
      });
    });

    it('accepts exactly 8 characters', () => {
      expect(validateRegister(validRegister({ password: '12345678' })).isValid).toBe(true);
    });

    it('accepts exactly 72 characters', () => {
      expect(validateRegister(validRegister({ password: 'a'.repeat(72) })).isValid).toBe(true);
    });

    it('rejects 73 characters', () => {
      expect(validateRegister(validRegister({ password: 'a'.repeat(73) })).errors).toEqual({
        password: 'Mật khẩu không được vượt quá 72 ký tự',
      });
    });

    it('does not trim: 8 spaces count as a valid length', () => {
      expect(validateRegister(validRegister({ password: ' '.repeat(8) })).isValid).toBe(true);
    });

    it('does not trim: padding does not rescue a short password', () => {
      expect(validateRegister(validRegister({ password: ' abc    ' })).isValid).toBe(true); // 8 chars incl. spaces
      expect(validateRegister(validRegister({ password: ' abc ' })).isValid).toBe(false);
    });

    // Documents current behavior: the limit counts characters, but bcrypt truncates at 72 BYTES.
    it('counts characters, not bytes (a 40-char multibyte password is 80 bytes yet passes)', () => {
      const password = 'é'.repeat(40);
      expect(Buffer.byteLength(password)).toBeGreaterThan(MAX_PASSWORD);
      expect(validateRegister(validRegister({ password })).isValid).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// validateLogin
// ---------------------------------------------------------------------------
describe('validateLogin', () => {
  it('accepts a phone number identifier', () => {
    expect(validateLogin({ identifier: '0912345678', password: 'secret' })).toEqual({
      isValid: true,
      errors: {},
    });
  });

  it('accepts an email identifier', () => {
    expect(validateLogin({ identifier: 'a@example.com', password: 'secret' })).toEqual({
      isValid: true,
      errors: {},
    });
  });

  it('does not validate the identifier format (only that it is present)', () => {
    expect(validateLogin({ identifier: 'not-a-phone-or-email', password: 'x' }).isValid).toBe(true);
  });

  it('reports both fields when called with no arguments', () => {
    expect(validateLogin()).toEqual({
      isValid: false,
      errors: {
        identifier: 'Vui lòng nhập số điện thoại hoặc email',
        password: 'Vui lòng nhập mật khẩu',
      },
    });
  });

  it('treats an empty object the same as no arguments', () => {
    expect(validateLogin({})).toEqual(validateLogin());
  });

  it('throws on null input (the default parameter only covers undefined)', () => {
    expect(() => validateLogin(null)).toThrow(TypeError);
  });

  describe('identifier', () => {
    it.each([undefined, null, '', '   ', '\t\n', 123, {}])('is required (%p)', (identifier) => {
      expect(validateLogin({ identifier, password: 'secret' })).toEqual({
        isValid: false,
        errors: { identifier: 'Vui lòng nhập số điện thoại hoặc email' },
      });
    });

    it('accepts an identifier with surrounding whitespace', () => {
      expect(validateLogin({ identifier: '  0912345678  ', password: 'secret' }).isValid).toBe(true);
    });
  });

  describe('password', () => {
    it.each([undefined, null, '', 123456, {}, ['secret']])('is required (%p)', (password) => {
      expect(validateLogin({ identifier: '0912345678', password })).toEqual({
        isValid: false,
        errors: { password: 'Vui lòng nhập mật khẩu' },
      });
    });

    it('is not trimmed: a whitespace-only password counts as present', () => {
      expect(validateLogin({ identifier: '0912345678', password: '   ' }).isValid).toBe(true);
    });

    it('does not enforce length rules on login', () => {
      expect(validateLogin({ identifier: '0912345678', password: 'a' }).isValid).toBe(true);
      expect(validateLogin({ identifier: '0912345678', password: 'a'.repeat(200) }).isValid).toBe(true);
    });
  });
});