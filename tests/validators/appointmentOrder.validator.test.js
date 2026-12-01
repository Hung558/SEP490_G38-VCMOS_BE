const {
  validateCreateOnlineAppointment,
  validateListOnlineAppointments,
  validateListAllAppointments,
  validateAppointmentId,
  validateCancelAppointment,
  validateCheckInAppointment,
  validateRescheduleAppointment,
} = require('../../src/validators/appointmentOrder.validator');

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const ID = '507f1f77bcf86cd799439011';
const ID2 = '507f191e810c19729de860ea';
const ID3 = '5f8d0d55b54764421b7156c3';

// Frozen "now": 2026-12-01 10:00 in Vietnam (03:00 UTC)
const NOW = new Date('2026-12-01T03:00:00Z');
const YESTERDAY = '2026-11-30';
const TODAY = '2026-12-01';
const TOMORROW = '2026-12-02';

const STATUSES = ['Booked', 'CheckedIn', 'InProgress', 'WaitOwner', 'Done', 'Cancelled', 'Overdue'];

const fieldsOf = (errors) => errors.map((e) => e.field);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

// ---------------------------------------------------------------------------
// validateCreateOnlineAppointment
// ---------------------------------------------------------------------------
describe('validateCreateOnlineAppointment', () => {
  const base = () => ({ petId: ID, date: TOMORROW });

  it('accepts a minimal valid body', () => {
    const { errors, value } = validateCreateOnlineAppointment(base());
    expect(errors).toEqual([]);
    expect(value).toEqual({ petId: ID, date: TOMORROW, note: undefined });
    expect(value).not.toHaveProperty('slotStart');
    expect(value).not.toHaveProperty('slotEnd');
  });

  it('accepts a full valid body and trims note and slots', () => {
    const { errors, value } = validateCreateOnlineAppointment({
      petId: ID,
      date: TOMORROW,
      note: '  Khám tổng quát  ',
      slotStart: ' 09:00 ',
      slotEnd: ' 09:30 ',
    });
    expect(errors).toEqual([]);
    expect(value).toEqual({
      petId: ID,
      date: TOMORROW,
      note: 'Khám tổng quát',
      slotStart: '09:00',
      slotEnd: '09:30',
    });
  });

  it('reports petId and date errors when called with no arguments', () => {
    const { errors } = validateCreateOnlineAppointment();
    expect(fieldsOf(errors)).toEqual(['petId', 'date']);
  });

  describe('petId', () => {
    it.each([
      undefined,
      null,
      '',
      'abc',
      123,
      '507f1f77bcf86cd79943901', // 23 chars
      '507f1f77bcf86cd7994390111', // 25 chars
      'zzzzzzzzzzzzzzzzzzzzzzzz', // right length, non-hex
    ])('rejects %p', (petId) => {
      const { errors } = validateCreateOnlineAppointment({ ...base(), petId });
      expect(errors).toContainEqual({ field: 'petId', message: 'petId không hợp lệ' });
    });

    it('accepts upper and lower case hex', () => {
      expect(validateCreateOnlineAppointment({ ...base(), petId: ID.toUpperCase() }).errors).toEqual([]);
    });
  });

  describe('date', () => {
    it.each([
      undefined,
      '',
      '01-12-2026',
      '2026/12/01',
      '2026-2-1',
      '2026-13-01',
      '2026-02-31',
      '2027-02-29', // not a leap year
      '2026-12-01T00:00:00Z',
      20261201,
    ])('rejects invalid date %p', (date) => {
      const { errors } = validateCreateOnlineAppointment({ ...base(), date });
      expect(errors).toContainEqual({
        field: 'date',
        message: 'Ngày phải đúng định dạng YYYY-MM-DD và hợp lệ',
      });
    });

    it('accepts a real leap day', () => {
      expect(validateCreateOnlineAppointment({ ...base(), date: '2028-02-29' }).errors).toEqual([]);
    });

    it('rejects dates in the past', () => {
      const { errors } = validateCreateOnlineAppointment({ ...base(), date: YESTERDAY });
      expect(errors).toContainEqual({ field: 'date', message: 'Ngày hẹn không được ở trong quá khứ' });
    });

    it('accepts today', () => {
      expect(validateCreateOnlineAppointment({ ...base(), date: TODAY }).errors).toEqual([]);
    });

    it('uses Vietnam time, not UTC, to decide what "today" is', () => {
      // 20:00 UTC on Dec 1 is already 03:00 on Dec 2 in Vietnam
      jest.setSystemTime(new Date('2026-12-01T20:00:00Z'));
      const { errors } = validateCreateOnlineAppointment({ ...base(), date: '2026-12-01' });
      expect(errors).toContainEqual({ field: 'date', message: 'Ngày hẹn không được ở trong quá khứ' });
      expect(validateCreateOnlineAppointment({ ...base(), date: '2026-12-02' }).errors).toEqual([]);
    });
  });

  describe('note', () => {
    it.each([undefined, null, ''])('treats %p as not provided', (note) => {
      const { errors, value } = validateCreateOnlineAppointment({ ...base(), note });
      expect(errors).toEqual([]);
      expect(value.note).toBeUndefined();
    });

    it('rejects non-string notes', () => {
      const { errors } = validateCreateOnlineAppointment({ ...base(), note: 123 });
      expect(errors).toContainEqual({ field: 'note', message: 'Ghi chú phải là chuỗi' });
    });

    it('accepts exactly 500 characters', () => {
      const { errors } = validateCreateOnlineAppointment({ ...base(), note: 'a'.repeat(500) });
      expect(errors).toEqual([]);
    });

    it('rejects 501 characters', () => {
      const { errors } = validateCreateOnlineAppointment({ ...base(), note: 'a'.repeat(501) });
      expect(errors).toContainEqual({ field: 'note', message: 'Ghi chú tối đa 500 ký tự' });
    });

    it('measures length after trimming', () => {
      const { errors, value } = validateCreateOnlineAppointment({
        ...base(),
        note: `  ${'a'.repeat(500)}  `,
      });
      expect(errors).toEqual([]);
      expect(value.note).toHaveLength(500);
    });
  });

  describe('slotStart', () => {
    const withStart = (slotStart, date = TOMORROW) =>
      validateCreateOnlineAppointment({ petId: ID, date, slotStart });

    it.each(['9:00', '09:60', '24:00', '0900', 'abc', 900, true])('rejects bad format %p', (slotStart) => {
      const { errors } = withStart(slotStart);
      expect(errors).toContainEqual({
        field: 'slotStart',
        message: 'slotStart phải có định dạng HH:mm (ví dụ: 09:00)',
      });
    });

    it.each(['00:00', '07:59', '21:00', '23:59'])('rejects %s (outside 08:00-21:00)', (slotStart) => {
      const { errors } = withStart(slotStart);
      expect(fieldsOf(errors)).toContain('slotStart');
      expect(errors.find((e) => e.field === 'slotStart').message).toContain('khung giờ làm việc');
    });

    it.each(['08:00', '12:30', '20:59'])('accepts %s on a future date', (slotStart) => {
      const { errors, value } = withStart(slotStart);
      expect(errors).toEqual([]);
      expect(value.slotStart).toBe(slotStart);
    });

    it('rejects a slot earlier than the current time today', () => {
      const { errors } = withStart('09:00', TODAY);
      expect(errors).toContainEqual({ field: 'slotStart', message: 'Giờ hẹn không được ở trong quá khứ' });
    });

    it('rejects a slot equal to the current time today (10:00)', () => {
      const { errors } = withStart('10:00', TODAY);
      expect(errors).toContainEqual({ field: 'slotStart', message: 'Giờ hẹn không được ở trong quá khứ' });
    });

    it('accepts a slot after the current time today', () => {
      expect(withStart('10:01', TODAY).errors).toEqual([]);
    });

    it('does not apply the "past time" rule when the date is invalid', () => {
      const { errors } = withStart('09:00', 'not-a-date');
      expect(fieldsOf(errors)).toEqual(['date']);
    });
  });

  describe('slotEnd', () => {
    const withSlots = (slotStart, slotEnd) =>
      validateCreateOnlineAppointment({ petId: ID, date: TOMORROW, slotStart, slotEnd });

    it.each(['9:30', '10:61', 'abc', 930])('rejects bad format %p', (slotEnd) => {
      const { errors } = withSlots(undefined, slotEnd);
      expect(errors).toContainEqual({
        field: 'slotEnd',
        message: 'slotEnd phải có định dạng HH:mm (ví dụ: 09:30)',
      });
    });

    it('accepts a slotEnd without a slotStart', () => {
      const { errors, value } = withSlots(undefined, '09:30');
      expect(errors).toEqual([]);
      expect(value.slotEnd).toBe('09:30');
    });

    it('accepts closing time exactly (21:00)', () => {
      expect(withSlots('20:30', '21:00').errors).toEqual([]);
    });

    it('rejects an end time after closing', () => {
      const { errors } = withSlots('20:30', '21:01');
      expect(fieldsOf(errors)).toEqual(['slotEnd']);
      expect(errors[0].message).toContain('vượt quá giờ đóng cửa');
    });

    it.each(['09:00', '08:30'])('rejects slotEnd %s when it is <= slotStart 09:00', (slotEnd) => {
      const { errors } = withSlots('09:00', slotEnd);
      expect(errors).toContainEqual({ field: 'slotEnd', message: 'slotEnd phải lớn hơn slotStart' });
    });

    it('accepts slotEnd after slotStart', () => {
      expect(withSlots('09:00', '09:01').errors).toEqual([]);
    });

    it('skips the ordering check when slotStart is invalid', () => {
      const { errors } = withSlots('bad', '09:00');
      expect(fieldsOf(errors)).toEqual(['slotStart']);
    });
  });

  it('collects multiple errors at once', () => {
    const { errors } = validateCreateOnlineAppointment({
      petId: 'x',
      date: YESTERDAY,
      note: 5,
      slotStart: 'bad',
      slotEnd: 'bad',
    });
    expect(fieldsOf(errors)).toEqual(['petId', 'date', 'note', 'slotStart', 'slotEnd']);
  });
});

// ---------------------------------------------------------------------------
// validateListOnlineAppointments
// ---------------------------------------------------------------------------
describe('validateListOnlineAppointments', () => {
  it('applies defaults when the query is empty or omitted', () => {
    const expected = {
      status: undefined,
      from: undefined,
      to: undefined,
      page: 1,
      limit: 10,
    };
    expect(validateListOnlineAppointments({})).toEqual({ errors: [], value: expected });
    expect(validateListOnlineAppointments()).toEqual({ errors: [], value: expected });
  });

  it('accepts and converts a fully populated query', () => {
    const { errors, value } = validateListOnlineAppointments({
      status: 'Booked',
      from: '2026-12-01',
      to: '2026-12-31',
      page: '3',
      limit: '25',
    });
    expect(errors).toEqual([]);
    expect(value).toEqual({
      status: 'Booked',
      from: '2026-12-01',
      to: '2026-12-31',
      page: 3,
      limit: 25,
    });
  });

  describe('status', () => {
    it.each(STATUSES)('accepts %s', (status) => {
      const { errors, value } = validateListOnlineAppointments({ status });
      expect(errors).toEqual([]);
      expect(value.status).toBe(status);
    });

    it.each(['booked', 'Unknown', 'DONE', 123])('rejects %p', (status) => {
      const { errors, value } = validateListOnlineAppointments({ status });
      expect(errors).toEqual([{ field: 'status', message: 'Trạng thái không hợp lệ' }]);
      expect(value.status).toBeUndefined();
    });

    it.each([undefined, null, ''])('ignores blank status %p', (status) => {
      const { errors, value } = validateListOnlineAppointments({ status });
      expect(errors).toEqual([]);
      expect(value.status).toBeUndefined();
    });
  });

  describe('date range', () => {
    it('accepts from only', () => {
      const { errors, value } = validateListOnlineAppointments({ from: '2026-12-01' });
      expect(errors).toEqual([]);
      expect(value).toMatchObject({ from: '2026-12-01', to: undefined });
    });

    it('accepts to only', () => {
      const { errors, value } = validateListOnlineAppointments({ to: '2026-12-01' });
      expect(errors).toEqual([]);
      expect(value).toMatchObject({ from: undefined, to: '2026-12-01' });
    });

    it('accepts from equal to to', () => {
      expect(validateListOnlineAppointments({ from: '2026-12-01', to: '2026-12-01' }).errors).toEqual([]);
    });

    it('rejects from after to', () => {
      const { errors } = validateListOnlineAppointments({ from: '2026-12-31', to: '2026-12-01' });
      expect(errors).toEqual([{ field: 'from', message: 'from không được lớn hơn to' }]);
    });

    it.each(['2026-02-31', '01/12/2026', 'abc', 20261201])('rejects invalid from %p', (from) => {
      const { errors, value } = validateListOnlineAppointments({ from });
      expect(fieldsOf(errors)).toEqual(['from']);
      expect(value.from).toBeUndefined();
    });

    it.each(['2026-02-31', '01/12/2026', 'abc'])('rejects invalid to %p', (to) => {
      const { errors, value } = validateListOnlineAppointments({ to });
      expect(fieldsOf(errors)).toEqual(['to']);
      expect(value.to).toBeUndefined();
    });

    it('does not run the ordering check when one side is invalid', () => {
      const { errors } = validateListOnlineAppointments({ from: 'bad', to: '2026-12-01' });
      expect(fieldsOf(errors)).toEqual(['from']);
    });

    it('reports both fields when both are invalid', () => {
      const { errors } = validateListOnlineAppointments({ from: 'bad', to: 'bad' });
      expect(fieldsOf(errors)).toEqual(['from', 'to']);
    });
  });

  describe('pagination', () => {
    it.each(['0', '-1', '1.5', 'abc', ' 1', '1e2', 2])('rejects page %p', (page) => {
      const { errors } = validateListOnlineAppointments({ page });
      expect(errors).toContainEqual({ field: 'page', message: 'page phải là số nguyên >= 1' });
    });

    it('accepts page "1" and large pages', () => {
      expect(validateListOnlineAppointments({ page: '1' }).value.page).toBe(1);
      expect(validateListOnlineAppointments({ page: '9999' }).value.page).toBe(9999);
    });

    it.each(['0', '101', '-5', 'abc', '10.5', 50])('rejects limit %p', (limit) => {
      const { errors } = validateListOnlineAppointments({ limit });
      expect(errors).toContainEqual({ field: 'limit', message: 'limit phải từ 1 đến 100' });
    });

    it('accepts limit boundaries 1 and 100', () => {
      expect(validateListOnlineAppointments({ limit: '1' })).toMatchObject({ errors: [], value: { limit: 1 } });
      expect(validateListOnlineAppointments({ limit: '100' })).toMatchObject({ errors: [], value: { limit: 100 } });
    });

    it.each([undefined, null, ''])('falls back to defaults for blank %p', (blank) => {
      const { errors, value } = validateListOnlineAppointments({ page: blank, limit: blank });
      expect(errors).toEqual([]);
      expect(value).toMatchObject({ page: 1, limit: 10 });
    });
  });

  it('collects errors from status, dates and pagination together', () => {
    const { errors } = validateListOnlineAppointments({
      status: 'nope',
      from: 'bad',
      to: 'bad',
      page: '0',
      limit: '500',
    });
    expect(fieldsOf(errors)).toEqual(['status', 'from', 'to', 'page', 'limit']);
  });
});

// ---------------------------------------------------------------------------
// validateListAllAppointments
// ---------------------------------------------------------------------------
describe('validateListAllAppointments', () => {
  it('applies defaults for an empty or omitted query', () => {
    const expected = {
      status: undefined,
      from: undefined,
      to: undefined,
      page: 1,
      limit: 10,
      isOnline: undefined,
      ownerId: undefined,
      petId: undefined,
      code: undefined,
    };
    expect(validateListAllAppointments({})).toEqual({ errors: [], value: expected });
    expect(validateListAllAppointments()).toEqual({ errors: [], value: expected });
  });

  it('accepts a fully populated query and normalizes it', () => {
    const { errors, value } = validateListAllAppointments({
      status: 'Booked',
      from: '2026-12-01',
      to: '2026-12-31',
      page: '2',
      limit: '20',
      isOnline: 'true',
      ownerId: ID,
      petId: ID2,
      code: ' apt-abc123 ',
    });
    expect(errors).toEqual([]);
    expect(value).toEqual({
      status: 'Booked',
      from: '2026-12-01',
      to: '2026-12-31',
      page: 2,
      limit: 20,
      isOnline: true,
      ownerId: ID,
      petId: ID2,
      code: 'APT-ABC123',
    });
  });

  describe('isOnline', () => {
    it.each([
      ['true', true],
      [true, true],
      ['false', false],
      [false, false],
    ])('parses %p as %p', (input, expected) => {
      const { errors, value } = validateListAllAppointments({ isOnline: input });
      expect(errors).toEqual([]);
      expect(value.isOnline).toBe(expected);
    });

    it.each(['yes', '1', 'TRUE', 1, 0, {}])('rejects %p', (isOnline) => {
      const { errors, value } = validateListAllAppointments({ isOnline });
      expect(errors).toEqual([{ field: 'isOnline', message: 'isOnline phải là true hoặc false' }]);
      expect(value.isOnline).toBeUndefined();
    });

    it.each([undefined, null, ''])('ignores blank %p', (isOnline) => {
      const { errors, value } = validateListAllAppointments({ isOnline });
      expect(errors).toEqual([]);
      expect(value.isOnline).toBeUndefined();
    });
  });

  describe('code', () => {
    it('uppercases and trims valid codes', () => {
      const { errors, value } = validateListAllAppointments({ code: '  apt-k7m2qx ' });
      expect(errors).toEqual([]);
      expect(value.code).toBe('APT-K7M2QX');
    });

    it.each(['APT-12345', 'APT-1234567', 'APT_K7M2QX', 'K7M2QX', 'APT-K7M2Q!', 'XYZ-K7M2QX', 'APT- K7M2Q'])(
      'rejects %p',
      (code) => {
        const { errors } = validateListAllAppointments({ code });
        expect(errors).toContainEqual({
          field: 'code',
          message: 'Mã lịch hẹn không hợp lệ (ví dụ: APT-K7M2QX)',
        });
      },
    );

    it('rejects non-string codes', () => {
      const { errors } = validateListAllAppointments({ code: 123456 });
      expect(fieldsOf(errors)).toEqual(['code']);
    });

    it.each([undefined, null, ''])('ignores blank %p', (code) => {
      const { errors, value } = validateListAllAppointments({ code });
      expect(errors).toEqual([]);
      expect(value.code).toBeUndefined();
    });
  });

  describe('ownerId / petId', () => {
    it('accepts valid ObjectIds', () => {
      const { errors, value } = validateListAllAppointments({ ownerId: ID, petId: ID2 });
      expect(errors).toEqual([]);
      expect(value).toMatchObject({ ownerId: ID, petId: ID2 });
    });

    it('rejects invalid ownerId', () => {
      const { errors, value } = validateListAllAppointments({ ownerId: 'abc' });
      expect(errors).toEqual([{ field: 'ownerId', message: 'ownerId không hợp lệ' }]);
      expect(value.ownerId).toBeUndefined();
    });

    it('rejects invalid petId', () => {
      const { errors, value } = validateListAllAppointments({ petId: 123 });
      expect(errors).toEqual([{ field: 'petId', message: 'petId không hợp lệ' }]);
      expect(value.petId).toBeUndefined();
    });

    it.each([undefined, null, ''])('ignores blank %p', (blank) => {
      const { errors, value } = validateListAllAppointments({ ownerId: blank, petId: blank });
      expect(errors).toEqual([]);
      expect(value.ownerId).toBeUndefined();
      expect(value.petId).toBeUndefined();
    });
  });

  it('also validates the shared status / date / pagination filters', () => {
    const { errors } = validateListAllAppointments({
      status: 'nope',
      from: '2026-12-31',
      to: '2026-12-01',
      page: '0',
      limit: '101',
    });
    expect(fieldsOf(errors)).toEqual(expect.arrayContaining(['status', 'from', 'page', 'limit']));
  });
});

// ---------------------------------------------------------------------------
// validateAppointmentId
// ---------------------------------------------------------------------------
describe('validateAppointmentId', () => {
  it('accepts a valid ObjectId and returns it as value', () => {
    expect(validateAppointmentId({ id: ID })).toEqual({ errors: [], value: ID });
  });

  it.each([undefined, null, '', 'abc', 123, '507f1f77bcf86cd79943901', 'zzzzzzzzzzzzzzzzzzzzzzzz'])(
    'rejects %p',
    (id) => {
      const { errors } = validateAppointmentId({ id });
      expect(errors).toEqual([{ field: 'id', message: 'id không hợp lệ' }]);
    },
  );

  it('handles missing params', () => {
    const { errors, value } = validateAppointmentId();
    expect(errors).toEqual([{ field: 'id', message: 'id không hợp lệ' }]);
    expect(value).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// validateCancelAppointment
// ---------------------------------------------------------------------------
describe('validateCancelAppointment', () => {
  const REQUIRED = { field: 'reason', message: 'Vui lòng nhập lý do hủy' };

  it('accepts and trims a valid reason', () => {
    expect(validateCancelAppointment({ reason: '  Bận việc đột xuất  ' })).toEqual({
      errors: [],
      value: { reason: 'Bận việc đột xuất' },
    });
  });

  it('accepts cancelReason as an alias', () => {
    expect(validateCancelAppointment({ cancelReason: 'Đổi kế hoạch' })).toEqual({
      errors: [],
      value: { reason: 'Đổi kế hoạch' },
    });
  });

  it('prefers reason over cancelReason when both are present', () => {
    const { value } = validateCancelAppointment({ reason: 'A', cancelReason: 'B' });
    expect(value.reason).toBe('A');
  });

  it('does not fall back to cancelReason when reason is defined but empty', () => {
    const { errors } = validateCancelAppointment({ reason: '', cancelReason: 'B' });
    expect(errors).toEqual([REQUIRED]);
  });

  it('requires a reason when the body is empty or omitted', () => {
    expect(validateCancelAppointment({}).errors).toEqual([REQUIRED]);
    expect(validateCancelAppointment().errors).toEqual([REQUIRED]);
  });

  it.each([null, '', '   ', '\n\t '])('requires a reason for %p', (reason) => {
    const { errors, value } = validateCancelAppointment({ reason });
    expect(errors).toEqual([REQUIRED]);
    // Whitespace-only input is trimmed to '' by the validator; null stays undefined.
    expect(value.reason || undefined).toBeUndefined();
  });

  it.each([123, true, {}, ['x']])('rejects non-string reason %p', (reason) => {
    const { errors } = validateCancelAppointment({ reason });
    expect(errors).toEqual([{ field: 'reason', message: 'Lý do hủy phải là chuỗi' }]);
  });

  it('accepts exactly 200 characters', () => {
    expect(validateCancelAppointment({ reason: 'a'.repeat(200) }).errors).toEqual([]);
  });

  it('rejects 201 characters', () => {
    const { errors } = validateCancelAppointment({ reason: 'a'.repeat(201) });
    expect(errors).toEqual([{ field: 'reason', message: 'Lý do hủy tối đa 200 ký tự' }]);
  });

  it('measures length after trimming', () => {
    const { errors } = validateCancelAppointment({ reason: ` ${'a'.repeat(200)} ` });
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// validateCheckInAppointment
// ---------------------------------------------------------------------------
describe('validateCheckInAppointment', () => {
  it('returns defaults for an empty body', () => {
    expect(validateCheckInAppointment({})).toEqual({
      errors: [],
      value: {
        cageId: undefined,
        requiresIsolation: false,
        note: undefined,
        assignedStaffId: undefined,
        serviceAssignments: undefined,
      },
    });
  });

  it.each([undefined, null, 'string', 42, ['array']])('treats body %p as empty', (body) => {
    const { errors, value } = validateCheckInAppointment(body);
    expect(errors).toEqual([]);
    expect(value.requiresIsolation).toBe(false);
  });

  it('accepts a fully populated body with a single assignedStaffId', () => {
    const { errors, value } = validateCheckInAppointment({
      cageId: ID,
      requiresIsolation: true,
      note: '  Chó hung dữ  ',
      assignedStaffId: ID2,
    });
    expect(errors).toEqual([]);
    expect(value).toEqual({
      cageId: ID,
      requiresIsolation: true,
      note: 'Chó hung dữ',
      assignedStaffId: ID2,
      serviceAssignments: undefined,
    });
  });

  describe('cageId', () => {
    it.each(['abc', 123, {}, 'zzzzzzzzzzzzzzzzzzzzzzzz'])('rejects %p', (cageId) => {
      const { errors, value } = validateCheckInAppointment({ cageId });
      expect(errors).toEqual([{ field: 'cageId', message: 'cageId không hợp lệ' }]);
      expect(value.cageId).toBeUndefined();
    });

    it.each([undefined, null, ''])('ignores blank %p', (cageId) => {
      const { errors, value } = validateCheckInAppointment({ cageId });
      expect(errors).toEqual([]);
      expect(value.cageId).toBeUndefined();
    });
  });

  describe('requiresIsolation', () => {
    it.each([true, false])('accepts boolean %p', (requiresIsolation) => {
      const { errors, value } = validateCheckInAppointment({ requiresIsolation });
      expect(errors).toEqual([]);
      expect(value.requiresIsolation).toBe(requiresIsolation);
    });

    it.each([undefined, null])('defaults to false for %p', (requiresIsolation) => {
      const { errors, value } = validateCheckInAppointment({ requiresIsolation });
      expect(errors).toEqual([]);
      expect(value.requiresIsolation).toBe(false);
    });

    it.each(['true', 'false', 1, 0, ''])('rejects non-boolean %p', (requiresIsolation) => {
      const { errors, value } = validateCheckInAppointment({ requiresIsolation });
      expect(errors).toEqual([
        { field: 'requiresIsolation', message: 'requiresIsolation phải là true hoặc false' },
      ]);
      expect(value.requiresIsolation).toBe(false);
    });
  });

  describe('note', () => {
    it('trims the note', () => {
      expect(validateCheckInAppointment({ note: '  hi  ' }).value.note).toBe('hi');
    });

    it('keeps an empty string note as an empty string', () => {
      const { errors, value } = validateCheckInAppointment({ note: '   ' });
      expect(errors).toEqual([]);
      expect(value.note).toBe('');
    });

    it('treats null as not provided', () => {
      expect(validateCheckInAppointment({ note: null }).value.note).toBeUndefined();
    });

    it.each([123, true, {}, ['x']])('rejects non-string %p', (note) => {
      const { errors } = validateCheckInAppointment({ note });
      expect(errors).toEqual([{ field: 'note', message: 'Ghi chú phải là chuỗi' }]);
    });

    it('accepts 500 and rejects 501 characters', () => {
      expect(validateCheckInAppointment({ note: 'a'.repeat(500) }).errors).toEqual([]);
      const { errors, value } = validateCheckInAppointment({ note: 'a'.repeat(501) });
      expect(errors).toEqual([{ field: 'note', message: 'Ghi chú tối đa 500 ký tự' }]);
      expect(value.note).toBeUndefined();
    });
  });

  describe('assignedStaffId', () => {
    it.each(['abc', 123, 'zzzzzzzzzzzzzzzzzzzzzzzz'])('rejects %p', (assignedStaffId) => {
      const { errors, value } = validateCheckInAppointment({ assignedStaffId });
      expect(errors).toEqual([{ field: 'assignedStaffId', message: 'assignedStaffId không hợp lệ' }]);
      expect(value.assignedStaffId).toBeUndefined();
    });

    it.each([undefined, null, ''])('ignores blank %p', (assignedStaffId) => {
      const { errors, value } = validateCheckInAppointment({ assignedStaffId });
      expect(errors).toEqual([]);
      expect(value.assignedStaffId).toBeUndefined();
    });
  });

  describe('serviceAssignments', () => {
    const assignment = (serviceId = ID, staffId = ID2) => ({
      appointmentServiceId: serviceId,
      assignedStaffId: staffId,
    });

    it('accepts a valid list', () => {
      const { errors, value } = validateCheckInAppointment({
        serviceAssignments: [assignment(ID, ID2), assignment(ID3, ID2)],
      });
      expect(errors).toEqual([]);
      expect(value.serviceAssignments).toEqual([assignment(ID, ID2), assignment(ID3, ID2)]);
    });

    it('allows the same staff member on several services', () => {
      const { errors } = validateCheckInAppointment({
        serviceAssignments: [assignment(ID, ID2), assignment(ID3, ID2)],
      });
      expect(errors).toEqual([]);
    });

    it('treats null as not provided', () => {
      const { errors, value } = validateCheckInAppointment({ serviceAssignments: null });
      expect(errors).toEqual([]);
      expect(value.serviceAssignments).toBeUndefined();
    });

    it.each([[[]], ['abc'], [{}], [123]])('rejects %p (must be a non-empty array)', (serviceAssignments) => {
      const { errors } = validateCheckInAppointment({ serviceAssignments });
      expect(errors).toEqual([
        { field: 'serviceAssignments', message: 'serviceAssignments phải là mảng không rỗng' },
      ]);
    });

    it.each([null, 'str', 5, ['nested']])('rejects invalid item %p', (item) => {
      const { errors, value } = validateCheckInAppointment({
        serviceAssignments: [assignment(), item],
      });
      expect(errors).toEqual([
        { field: 'serviceAssignments[1]', message: 'Thông tin phân công dịch vụ không hợp lệ' },
      ]);
      expect(value.serviceAssignments).toEqual([assignment()]);
    });

    it('rejects an invalid or missing appointmentServiceId', () => {
      const { errors } = validateCheckInAppointment({
        serviceAssignments: [{ appointmentServiceId: 'bad', assignedStaffId: ID2 }, { assignedStaffId: ID2 }],
      });
      expect(errors).toEqual([
        { field: 'serviceAssignments[0].appointmentServiceId', message: 'appointmentServiceId không hợp lệ' },
        { field: 'serviceAssignments[1].appointmentServiceId', message: 'appointmentServiceId không hợp lệ' },
      ]);
    });

    it('rejects an invalid or missing assignedStaffId', () => {
      const { errors } = validateCheckInAppointment({
        serviceAssignments: [{ appointmentServiceId: ID, assignedStaffId: 'bad' }, { appointmentServiceId: ID3 }],
      });
      expect(errors).toEqual([
        { field: 'serviceAssignments[0].assignedStaffId', message: 'assignedStaffId không hợp lệ' },
        { field: 'serviceAssignments[1].assignedStaffId', message: 'assignedStaffId không hợp lệ' },
      ]);
    });

    it('rejects duplicate appointmentServiceId values', () => {
      const { errors } = validateCheckInAppointment({
        serviceAssignments: [assignment(ID, ID2), assignment(ID, ID3)],
      });
      expect(errors).toEqual([
        {
          field: 'serviceAssignments[1].appointmentServiceId',
          message: 'Dịch vụ bị trùng lặp trong danh sách phân công',
        },
      ]);
    });

    it('only includes valid items in the sanitized list', () => {
      const { errors, value } = validateCheckInAppointment({
        serviceAssignments: [assignment(ID, ID2), { appointmentServiceId: 'bad', assignedStaffId: ID2 }],
      });
      expect(fieldsOf(errors)).toEqual(['serviceAssignments[1].appointmentServiceId']);
      expect(value.serviceAssignments).toEqual([assignment(ID, ID2)]);
    });

    it('reports both ids for a completely invalid item', () => {
      const { errors } = validateCheckInAppointment({ serviceAssignments: [{}] });
      expect(fieldsOf(errors)).toEqual([
        'serviceAssignments[0].appointmentServiceId',
        'serviceAssignments[0].assignedStaffId',
      ]);
    });

    describe('"services" alias', () => {
      it('is accepted in place of serviceAssignments', () => {
        const { errors, value } = validateCheckInAppointment({ services: [assignment()] });
        expect(errors).toEqual([]);
        expect(value.serviceAssignments).toEqual([assignment()]);
      });

      it('uses "services" in error field names', () => {
        expect(validateCheckInAppointment({ services: [] }).errors).toEqual([
          { field: 'services', message: 'services phải là mảng không rỗng' },
        ]);
        expect(
          validateCheckInAppointment({ services: [{ appointmentServiceId: 'bad', assignedStaffId: ID }] }).errors,
        ).toEqual([{ field: 'services[0].appointmentServiceId', message: 'appointmentServiceId không hợp lệ' }]);
      });

      it('is ignored when serviceAssignments is also provided', () => {
        const { errors, value } = validateCheckInAppointment({
          serviceAssignments: [assignment(ID, ID2)],
          services: [assignment(ID3, ID3)],
        });
        expect(errors).toEqual([]);
        expect(value.serviceAssignments).toEqual([assignment(ID, ID2)]);
      });
    });
  });

  describe('assignedStaffId vs serviceAssignments exclusivity', () => {
    const CONFLICT = {
      field: 'assignedStaffId',
      message: 'Chỉ chọn một cách truyền: assignedStaffId chung hoặc danh sách serviceAssignments',
    };
    const item = { appointmentServiceId: ID, assignedStaffId: ID2 };

    it('rejects assignedStaffId together with serviceAssignments', () => {
      const { errors } = validateCheckInAppointment({ assignedStaffId: ID3, serviceAssignments: [item] });
      expect(errors).toEqual([CONFLICT]);
    });

    it('rejects assignedStaffId together with the "services" alias', () => {
      const { errors } = validateCheckInAppointment({ assignedStaffId: ID3, services: [item] });
      expect(errors).toEqual([CONFLICT]);
    });

    it('does not report a conflict when assignedStaffId is invalid (only the format error)', () => {
      const { errors } = validateCheckInAppointment({ assignedStaffId: 'bad', serviceAssignments: [item] });
      expect(errors).toEqual([{ field: 'assignedStaffId', message: 'assignedStaffId không hợp lệ' }]);
    });

    it('does not report a conflict when serviceAssignments is null', () => {
      const { errors } = validateCheckInAppointment({ assignedStaffId: ID3, serviceAssignments: null });
      expect(errors).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------
// validateRescheduleAppointment
// ---------------------------------------------------------------------------
describe('validateRescheduleAppointment', () => {
  it('accepts a date only and nulls the slots', () => {
    expect(validateRescheduleAppointment({ date: TOMORROW })).toEqual({
      errors: [],
      value: { date: TOMORROW, slotStart: null, slotEnd: null },
    });
  });

  it('accepts date with both slots and trims them', () => {
    expect(
      validateRescheduleAppointment({ date: TOMORROW, slotStart: ' 09:00 ', slotEnd: ' 10:00 ' }),
    ).toEqual({
      errors: [],
      value: { date: TOMORROW, slotStart: '09:00', slotEnd: '10:00' },
    });
  });

  describe('date', () => {
    it.each([undefined, null, ''])('requires a date for %p', (date) => {
      const { errors } = validateRescheduleAppointment({ date });
      expect(errors).toEqual([{ field: 'date', message: 'Vui lòng chọn ngày hẹn mới' }]);
    });

    it.each([null, undefined, 'string', ['array']])('treats body %p as empty', (body) => {
      const { errors } = validateRescheduleAppointment(body);
      expect(errors).toEqual([{ field: 'date', message: 'Vui lòng chọn ngày hẹn mới' }]);
    });

    it('works with no arguments', () => {
      expect(fieldsOf(validateRescheduleAppointment().errors)).toEqual(['date']);
    });

    it.each(['01-12-2026', '2026-02-31', '2026-13-01', 20261201, '2026-12-01T00:00:00Z'])(
      'rejects invalid date %p',
      (date) => {
        const { errors } = validateRescheduleAppointment({ date });
        expect(errors).toEqual([
          { field: 'date', message: 'Ngày phải đúng định dạng YYYY-MM-DD và hợp lệ' },
        ]);
      },
    );

    it('rejects a date in the past', () => {
      const { errors } = validateRescheduleAppointment({ date: YESTERDAY });
      expect(errors).toEqual([{ field: 'date', message: 'Ngày hẹn không được ở trong quá khứ' }]);
    });

    it('accepts today', () => {
      expect(validateRescheduleAppointment({ date: TODAY }).errors).toEqual([]);
    });

    it('uses Vietnam time for "today"', () => {
      jest.setSystemTime(new Date('2026-12-01T20:00:00Z')); // 03:00 on Dec 2 in VN
      expect(validateRescheduleAppointment({ date: '2026-12-01' }).errors).toEqual([
        { field: 'date', message: 'Ngày hẹn không được ở trong quá khứ' },
      ]);
      expect(validateRescheduleAppointment({ date: '2026-12-02' }).errors).toEqual([]);
    });

    it('echoes the submitted date in value even when it is invalid', () => {
      expect(validateRescheduleAppointment({ date: YESTERDAY }).value.date).toBe(YESTERDAY);
    });
  });

  describe('slotStart', () => {
    const withStart = (slotStart, date = TOMORROW) => validateRescheduleAppointment({ date, slotStart });

    it.each([undefined, null, ''])('treats %p as no slot (slotStart = null)', (slotStart) => {
      const { errors, value } = withStart(slotStart);
      expect(errors).toEqual([]);
      expect(value.slotStart).toBeNull();
    });

    it.each(['9:00', '09:60', '24:00', 'abc', 900])('rejects bad format %p', (slotStart) => {
      expect(withStart(slotStart).errors).toContainEqual({
        field: 'slotStart',
        message: 'slotStart phải có định dạng HH:mm (ví dụ: 09:00)',
      });
    });

    it.each(['07:59', '21:00', '23:30'])('rejects %s (outside working hours)', (slotStart) => {
      const { errors } = withStart(slotStart);
      expect(fieldsOf(errors)).toEqual(['slotStart']);
      expect(errors[0].message).toContain('khung giờ làm việc');
    });

    it.each(['08:00', '20:59'])('accepts boundary %s', (slotStart) => {
      expect(withStart(slotStart).errors).toEqual([]);
    });

    it('rejects a slot at or before the current time today', () => {
      const past = { field: 'slotStart', message: 'Giờ hẹn không được ở trong quá khứ' };
      expect(withStart('09:00', TODAY).errors).toContainEqual(past);
      expect(withStart('10:00', TODAY).errors).toContainEqual(past);
    });

    it('accepts a slot after the current time today', () => {
      expect(withStart('10:01', TODAY).errors).toEqual([]);
    });

    it('does not apply the past-time rule on future dates', () => {
      expect(withStart('08:00', TOMORROW).errors).toEqual([]);
    });
  });

  describe('slotEnd', () => {
    const withSlots = (slotStart, slotEnd) =>
      validateRescheduleAppointment({ date: TOMORROW, slotStart, slotEnd });

    it.each([undefined, null, ''])('treats %p as no end (slotEnd = null)', (slotEnd) => {
      const { errors, value } = withSlots('09:00', slotEnd);
      expect(errors).toEqual([]);
      expect(value.slotEnd).toBeNull();
    });

    it.each([null, undefined, ''])('requires slotStart when slotEnd is given and start is %p', (slotStart) => {
      const { errors } = withSlots(slotStart, '10:00');
      expect(errors).toEqual([{ field: 'slotStart', message: 'Vui lòng nhập slotStart khi có slotEnd' }]);
    });

    it.each(['9:30', '10:61', 'abc', 1000])('rejects bad format %p', (slotEnd) => {
      expect(withSlots('09:00', slotEnd).errors).toContainEqual({
        field: 'slotEnd',
        message: 'slotEnd phải có định dạng HH:mm (ví dụ: 09:30)',
      });
    });

    it.each(['09:00', '08:30'])('rejects slotEnd %s when slotStart is 09:00', (slotEnd) => {
      expect(withSlots('09:00', slotEnd).errors).toEqual([
        { field: 'slotEnd', message: 'slotEnd phải lớn hơn slotStart' },
      ]);
    });

    it('accepts slotEnd after slotStart', () => {
      expect(withSlots('09:00', '09:01').errors).toEqual([]);
    });

    it('allows slotEnd beyond closing time (backend computes it from service durations)', () => {
      const { errors, value } = withSlots('20:00', '22:30');
      expect(errors).toEqual([]);
      expect(value.slotEnd).toBe('22:30');
    });

    it('skips the ordering check when slotStart is invalid', () => {
      expect(fieldsOf(withSlots('bad', '09:00').errors)).toEqual(['slotStart']);
    });
  });

  it('collects multiple errors at once', () => {
    const { errors } = validateRescheduleAppointment({ date: 'bad', slotStart: 'bad', slotEnd: 'bad' });
    expect(fieldsOf(errors)).toEqual(['date', 'slotStart', 'slotEnd']);
  });
});