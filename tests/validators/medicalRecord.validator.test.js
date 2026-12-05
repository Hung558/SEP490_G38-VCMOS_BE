const {
  validateObjectIdParam,
  validateMedicalRecordPayload,
  isBlank,
  isValidImageBuffer,
  MAX_MEDICAL_RECORD_IMAGES,
} = require('../../src/validators/medicalRecord.validator');

// mongoose.isValidObjectId is left real: 24-char hex strings are valid, 'abc' is not.
const ID = '507f1f77bcf86cd799439011';
const ID2 = '507f191e810c19729de860ea';

const MSG = {
  objectiveNote: 'Kết quả khám lâm sàng (Objective - O)',
  assessment: 'Chẩn đoán bệnh (Assessment - A)',
  plan: 'Phác đồ điều trị (Plan - P)',
};

const validPrescription = (extra = {}) => ({
  productId: ID,
  dosage: '1 viên',
  frequency: '2 lần/ngày',
  instructions: 'Uống sau ăn',
  durationDays: 5,
  ...extra,
});

// ---------------------------------------------------------------------------
// isBlank
// ---------------------------------------------------------------------------
describe('isBlank', () => {
  it.each([undefined, null, '', '   ', '\n\t '])('returns true for %p', (value) => {
    expect(isBlank(value)).toBe(true);
  });

  it.each(['a', ' a ', '0', 0, 123, false, true, {}, []])('returns false for %p', (value) => {
    expect(isBlank(value)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// validateObjectIdParam
// ---------------------------------------------------------------------------
describe('validateObjectIdParam', () => {
  it('accepts a valid ObjectId and returns it as value', () => {
    expect(validateObjectIdParam(ID)).toEqual({ isValid: true, errors: {}, value: ID });
  });

  it('trims surrounding whitespace', () => {
    expect(validateObjectIdParam(`  ${ID}  `)).toEqual({ isValid: true, errors: {}, value: ID });
  });

  it.each([undefined, null, '', '   ', 123, {}, [], 'abc', 'zzzzzzzzzzzzzzzzzzzzzzzz', '507f1f77bcf86cd79943901'])(
    'rejects %p',
    (id) => {
      expect(validateObjectIdParam(id)).toEqual({
        isValid: false,
        errors: { id: 'ID không hợp lệ' },
        value: null,
      });
    },
  );

  it('uses the custom label in the message but keeps the "id" error key', () => {
    expect(validateObjectIdParam('abc', 'petId')).toEqual({
      isValid: false,
      errors: { id: 'petId không hợp lệ' },
      value: null,
    });
  });

  it('uses the custom label for missing ids too', () => {
    expect(validateObjectIdParam(undefined, 'appointmentServiceId').errors).toEqual({
      id: 'appointmentServiceId không hợp lệ',
    });
  });
});

// ---------------------------------------------------------------------------
// validateMedicalRecordPayload
// ---------------------------------------------------------------------------
describe('validateMedicalRecordPayload', () => {
  describe('body shape', () => {
    it.each([[null], ['text'], [42], [true], [[]], [['a']]])('rejects body %p', (body) => {
      expect(validateMedicalRecordPayload(body)).toEqual({
        isValid: false,
        errors: { body: 'Dữ liệu bệnh án không hợp lệ' },
        value: null,
      });
    });

    it('treats an omitted body as empty', () => {
      expect(validateMedicalRecordPayload()).toEqual({ isValid: true, errors: {}, value: {} });
    });

    it('accepts an empty object', () => {
      expect(validateMedicalRecordPayload({})).toEqual({ isValid: true, errors: {}, value: {} });
    });

    it('accepts undefined options', () => {
      expect(validateMedicalRecordPayload({}, undefined)).toEqual({ isValid: true, errors: {}, value: {} });
    });

    it('ignores unknown fields', () => {
      expect(validateMedicalRecordPayload({ foo: 'bar' }).value).toEqual({});
    });
  });

  describe('SOAP text fields (objectiveNote, assessment, plan)', () => {
    const fields = ['objectiveNote', 'assessment', 'plan'];

    it.each(fields)('trims %s', (key) => {
      const { isValid, value } = validateMedicalRecordPayload({ [key]: '  nội dung  ' });
      expect(isValid).toBe(true);
      expect(value[key]).toBe('nội dung');
    });

    it.each(fields)('converts null %s to an empty string (clears the field)', (key) => {
      const { isValid, value } = validateMedicalRecordPayload({ [key]: null });
      expect(isValid).toBe(true);
      expect(value[key]).toBe('');
    });

    it.each(fields)('keeps an empty or whitespace-only %s as an empty string', (key) => {
      expect(validateMedicalRecordPayload({ [key]: '' }).value[key]).toBe('');
      expect(validateMedicalRecordPayload({ [key]: '   ' }).value[key]).toBe('');
    });

    it.each(fields)('omits %s when it is not sent', (key) => {
      expect(validateMedicalRecordPayload({}).value).not.toHaveProperty(key);
    });

    it.each(fields)('rejects non-string %s', (key) => {
      [123, true, {}, ['x']].forEach((raw) => {
        const { isValid, errors, value } = validateMedicalRecordPayload({ [key]: raw });
        expect(isValid).toBe(false);
        expect(errors).toEqual({ [key]: `${MSG[key]} phải là chuỗi ký tự` });
        expect(value).not.toHaveProperty(key);
      });
    });

    it.each(fields)('accepts exactly 3000 characters of %s', (key) => {
      const { isValid, value } = validateMedicalRecordPayload({ [key]: 'a'.repeat(3000) });
      expect(isValid).toBe(true);
      expect(value[key]).toHaveLength(3000);
    });

    it.each(fields)('rejects 3001 characters of %s', (key) => {
      const { isValid, errors, value } = validateMedicalRecordPayload({ [key]: 'a'.repeat(3001) });
      expect(isValid).toBe(false);
      expect(errors).toEqual({ [key]: `${MSG[key]} không được vượt quá 3000 ký tự` });
      expect(value).not.toHaveProperty(key);
    });

    it.each(fields)('measures the length of %s after trimming', (key) => {
      expect(validateMedicalRecordPayload({ [key]: `  ${'a'.repeat(3000)}  ` }).isValid).toBe(true);
    });

    it('never accepts subjectiveNote from the client (it is read-only)', () => {
      const { isValid, value } = validateMedicalRecordPayload({ subjectiveNote: 'hacked' });
      expect(isValid).toBe(true);
      expect(value).not.toHaveProperty('subjectiveNote');
    });

    it('reports errors for several SOAP fields at once', () => {
      const { errors } = validateMedicalRecordPayload({ objectiveNote: 1, assessment: 2, plan: 3 });
      expect(Object.keys(errors)).toEqual(['objectiveNote', 'assessment', 'plan']);
    });
  });

  describe('requireAllSoap', () => {
    it('marks unsent SOAP fields as undefined so the service can merge with the stored draft', () => {
      const { isValid, value } = validateMedicalRecordPayload({}, { requireAllSoap: true });
      expect(isValid).toBe(true);
      expect(Object.keys(value).sort()).toEqual(['assessment', 'objectiveNote', 'plan']);
      expect(value.objectiveNote).toBeUndefined();
      expect(value.assessment).toBeUndefined();
      expect(value.plan).toBeUndefined();
    });

    it('still cleans the fields that were sent', () => {
      const { value } = validateMedicalRecordPayload({ assessment: '  Viêm da  ' }, { requireAllSoap: true });
      expect(value.assessment).toBe('Viêm da');
      expect(value.objectiveNote).toBeUndefined();
      expect(value.plan).toBeUndefined();
    });

    it('does not add keys for invalid fields', () => {
      const { isValid, value } = validateMedicalRecordPayload({ plan: 123 }, { requireAllSoap: true });
      expect(isValid).toBe(false);
      expect(value).not.toHaveProperty('plan');
    });

    it('does not mark notes, weight or prescriptions as required', () => {
      const { value } = validateMedicalRecordPayload({}, { requireAllSoap: true });
      expect(value).not.toHaveProperty('notes');
      expect(value).not.toHaveProperty('weight');
      expect(value).not.toHaveProperty('prescriptions');
      expect(value).not.toHaveProperty('waitingCageId');
    });

    it('is off by default', () => {
      expect(validateMedicalRecordPayload({}, {}).value).toEqual({});
    });
  });

  describe('notes', () => {
    it('trims a string', () => {
      expect(validateMedicalRecordPayload({ notes: '  ghi chú  ' }).value.notes).toBe('ghi chú');
    });

    it('converts null to an empty string', () => {
      expect(validateMedicalRecordPayload({ notes: null }).value.notes).toBe('');
    });

    it('is omitted when not sent', () => {
      expect(validateMedicalRecordPayload({}).value).not.toHaveProperty('notes');
    });

    it.each([123, true, {}, ['x']])('rejects non-string %p', (notes) => {
      const { isValid, errors, value } = validateMedicalRecordPayload({ notes });
      expect(isValid).toBe(false);
      expect(errors).toEqual({ notes: 'Ghi chú bổ sung (notes) phải là chuỗi ký tự' });
      expect(value).not.toHaveProperty('notes');
    });

    it('accepts 3000 characters and rejects 3001', () => {
      expect(validateMedicalRecordPayload({ notes: 'a'.repeat(3000) }).isValid).toBe(true);
      expect(validateMedicalRecordPayload({ notes: 'a'.repeat(3001) }).errors).toEqual({
        notes: 'Ghi chú bổ sung không được vượt quá 3000 ký tự',
      });
    });
  });

  describe('weight', () => {
    it.each([undefined, null, ''])('is optional (%p)', (weight) => {
      const { isValid, value } = validateMedicalRecordPayload({ weight });
      expect(isValid).toBe(true);
      expect(value).not.toHaveProperty('weight');
    });

    it.each([
      [4.5, 4.5],
      [0.01, 0.01],
      [500, 500],
      ['4.5', 4.5],
      [' 12 ', 12],
    ])('accepts %p as %p', (input, expected) => {
      const { isValid, value } = validateMedicalRecordPayload({ weight: input });
      expect(isValid).toBe(true);
      expect(value.weight).toBe(expected);
    });

    it.each([0, -1, 500.01, 501, '0', '-3', '501', 'abc', '4,5', NaN, Infinity, true, {}, ['5'], '   '])(
      'rejects %p',
      (weight) => {
        const { isValid, errors, value } = validateMedicalRecordPayload({ weight });
        expect(isValid).toBe(false);
        expect(errors).toEqual({ weight: 'Cân nặng thú cưng phải là số lớn hơn 0 và tối đa 500 kg' });
        expect(value).not.toHaveProperty('weight');
      },
    );
  });

  describe('waitingCageId', () => {
    it.each([undefined, null, '', '   '])('is optional (%p)', (waitingCageId) => {
      const { isValid, value } = validateMedicalRecordPayload({ waitingCageId });
      expect(isValid).toBe(true);
      expect(value).not.toHaveProperty('waitingCageId');
    });

    it('accepts and trims a valid ObjectId', () => {
      expect(validateMedicalRecordPayload({ waitingCageId: `  ${ID}  ` }).value.waitingCageId).toBe(ID);
    });

    it.each(['abc', 'zzzzzzzzzzzzzzzzzzzzzzzz', 123, true, {}, [ID]])('rejects %p', (waitingCageId) => {
      const { isValid, errors, value } = validateMedicalRecordPayload({ waitingCageId });
      expect(isValid).toBe(false);
      expect(errors).toEqual({ waitingCageId: 'Mã chuồng chờ đón (waitingCageId) không hợp lệ' });
      expect(value).not.toHaveProperty('waitingCageId');
    });
  });

  describe('prescriptions', () => {
    const run = (prescriptions) => validateMedicalRecordPayload({ prescriptions });

    it('is omitted when not sent', () => {
      expect(validateMedicalRecordPayload({}).value).not.toHaveProperty('prescriptions');
    });

    it('accepts an empty array (clears the list)', () => {
      expect(run([])).toEqual({ isValid: true, errors: {}, value: { prescriptions: [] } });
    });

    it.each([null, {}, 'text', 5, true])('rejects non-array %p', (prescriptions) => {
      const { isValid, errors, value } = run(prescriptions);
      expect(isValid).toBe(false);
      expect(errors).toEqual({ prescriptions: 'Danh sách đơn thuốc (prescriptions) phải là một mảng' });
      expect(value).not.toHaveProperty('prescriptions');
    });

    it('accepts and cleans a valid list', () => {
      const { isValid, errors, value } = run([
        validPrescription({
          productId: `  ${ID}  `,
          dosage: '  1 viên  ',
          frequency: '  2 lần/ngày  ',
          instructions: '  Uống sau ăn  ',
          durationDays: ' 7 ',
        }),
        validPrescription({ productId: ID2, durationDays: 365 }),
      ]);
      expect(isValid).toBe(true);
      expect(errors).toEqual({});
      expect(value.prescriptions).toEqual([
        { productId: ID, dosage: '1 viên', frequency: '2 lần/ngày', instructions: 'Uống sau ăn', durationDays: 7 },
        { productId: ID2, dosage: '1 viên', frequency: '2 lần/ngày', instructions: 'Uống sau ăn', durationDays: 365 },
      ]);
    });

    describe('item shape', () => {
      it.each([[null], [undefined], ['text'], [5], [[]], [['x']]])('rejects item %p', (item) => {
        const { isValid, errors, value } = run([item]);
        expect(isValid).toBe(false);
        expect(errors).toEqual({ 'prescriptions[0]': 'Phần tử đơn thuốc không hợp lệ' });
        expect(value.prescriptions).toEqual([]); // invalid items are dropped from the clean list
      });

      it('reports the index of the invalid item and keeps the valid ones', () => {
        const { errors, value } = run([validPrescription(), null, validPrescription({ productId: ID2 })]);
        expect(errors).toEqual({ 'prescriptions[1]': 'Phần tử đơn thuốc không hợp lệ' });
        expect(value.prescriptions.map((p) => p.productId)).toEqual([ID, ID2]);
      });

      it('reports all required fields for an empty object', () => {
        const { errors, value } = run([{}]);
        expect(errors).toEqual({
          'prescriptions[0].productId': 'Mã thuốc/sản phẩm (productId) không hợp lệ',
          'prescriptions[0].dosage': 'Liều lượng (dosage) là bắt buộc',
          'prescriptions[0].frequency': 'Tần suất dùng (frequency) là bắt buộc',
          'prescriptions[0].durationDays': 'Số ngày dùng thuốc (durationDays) là bắt buộc',
        });
        expect(value.prescriptions).toEqual([
          { productId: undefined, dosage: '', frequency: '', instructions: '', durationDays: 1 },
        ]);
      });
    });

    describe('productId', () => {
      it.each([undefined, null, '', '   ', 123, {}, 'abc', 'zzzzzzzzzzzzzzzzzzzzzzzz'])('rejects %p', (productId) => {
        const { errors } = run([validPrescription({ productId })]);
        expect(errors).toEqual({
          'prescriptions[0].productId': 'Mã thuốc/sản phẩm (productId) không hợp lệ',
        });
      });
    });

    describe('dosage', () => {
      it.each([undefined, null, '', '   ', 123, {}])('is required (%p)', (dosage) => {
        expect(run([validPrescription({ dosage })]).errors).toEqual({
          'prescriptions[0].dosage': 'Liều lượng (dosage) là bắt buộc',
        });
      });

      it('accepts 300 characters and rejects 301', () => {
        expect(run([validPrescription({ dosage: 'a'.repeat(300) })]).isValid).toBe(true);
        expect(run([validPrescription({ dosage: 'a'.repeat(301) })]).errors).toEqual({
          'prescriptions[0].dosage': 'Liều lượng tối đa 300 ký tự',
        });
      });

      it('measures length after trimming', () => {
        expect(run([validPrescription({ dosage: ` ${'a'.repeat(300)} ` })]).isValid).toBe(true);
      });
    });

    describe('frequency', () => {
      it.each([undefined, null, '', '   ', 123, {}])('is required (%p)', (frequency) => {
        expect(run([validPrescription({ frequency })]).errors).toEqual({
          'prescriptions[0].frequency': 'Tần suất dùng (frequency) là bắt buộc',
        });
      });

      it('accepts 300 characters and rejects 301', () => {
        expect(run([validPrescription({ frequency: 'a'.repeat(300) })]).isValid).toBe(true);
        expect(run([validPrescription({ frequency: 'a'.repeat(301) })]).errors).toEqual({
          'prescriptions[0].frequency': 'Tần suất dùng tối đa 300 ký tự',
        });
      });
    });

    describe('instructions', () => {
      it.each([undefined, null, '', '   '])('is optional and becomes an empty string (%p)', (instructions) => {
        const { isValid, value } = run([validPrescription({ instructions })]);
        expect(isValid).toBe(true);
        expect(value.prescriptions[0].instructions).toBe('');
      });

      it('trims a valid value', () => {
        expect(run([validPrescription({ instructions: '  Sau ăn  ' })]).value.prescriptions[0].instructions).toBe(
          'Sau ăn',
        );
      });

      it.each([123, true, {}, ['x']])('rejects non-string %p', (instructions) => {
        expect(run([validPrescription({ instructions })]).errors).toEqual({
          'prescriptions[0].instructions': 'Hướng dẫn sử dụng phải là chuỗi tối đa 300 ký tự',
        });
      });

      it('accepts 300 characters and rejects 301', () => {
        expect(run([validPrescription({ instructions: 'a'.repeat(300) })]).isValid).toBe(true);
        expect(run([validPrescription({ instructions: 'a'.repeat(301) })]).errors).toEqual({
          'prescriptions[0].instructions': 'Hướng dẫn sử dụng phải là chuỗi tối đa 300 ký tự',
        });
      });
    });

    describe('durationDays', () => {
      it.each([undefined, null, ''])('is required (%p)', (durationDays) => {
        expect(run([validPrescription({ durationDays })]).errors).toEqual({
          'prescriptions[0].durationDays': 'Số ngày dùng thuốc (durationDays) là bắt buộc',
        });
      });

      it.each([
        [1, 1],
        [365, 365],
        ['7', 7],
        [' 30 ', 30],
      ])('accepts %p as %p', (input, expected) => {
        const { isValid, value } = run([validPrescription({ durationDays: input })]);
        expect(isValid).toBe(true);
        expect(value.prescriptions[0].durationDays).toBe(expected);
      });

      it.each([0, -1, 366, 1.5, '0', '366', '1.5', 'abc', NaN, Infinity, true, {}, ['3'], '   '])(
        'rejects %p',
        (durationDays) => {
          expect(run([validPrescription({ durationDays })]).errors).toEqual({
            'prescriptions[0].durationDays':
              'Số ngày dùng thuốc (durationDays) phải là số nguyên từ 1 đến 365',
          });
        },
      );

      it('falls back to 1 in the clean list when invalid', () => {
        const { value } = run([validPrescription({ durationDays: 999 })]);
        expect(value.prescriptions[0].durationDays).toBe(1);
      });
    });

    it('reports errors with the right index for each failing item', () => {
      const { isValid, errors } = run([
        validPrescription(),
        validPrescription({ dosage: '' }),
        validPrescription({ frequency: '' }),
      ]);
      expect(isValid).toBe(false);
      expect(Object.keys(errors)).toEqual(['prescriptions[1].dosage', 'prescriptions[2].frequency']);
    });
  });

  describe('combined payloads', () => {
    it('accepts and cleans a complete finalize payload', () => {
      const result = validateMedicalRecordPayload(
        {
          objectiveNote: '  Nhiệt độ 39°C  ',
          assessment: '  Viêm da  ',
          plan: '  Bôi thuốc 7 ngày  ',
          notes: '  Tái khám sau 1 tuần  ',
          weight: '5.2',
          prescriptions: [validPrescription()],
          waitingCageId: ID2,
        },
        { requireAllSoap: true },
      );
      expect(result).toEqual({
        isValid: true,
        errors: {},
        value: {
          objectiveNote: 'Nhiệt độ 39°C',
          assessment: 'Viêm da',
          plan: 'Bôi thuốc 7 ngày',
          notes: 'Tái khám sau 1 tuần',
          weight: 5.2,
          prescriptions: [validPrescription()],
          waitingCageId: ID2,
        },
      });
    });

    it('collects errors from every section at once', () => {
      const { isValid, errors } = validateMedicalRecordPayload({
        objectiveNote: 1,
        assessment: 'a'.repeat(3001),
        notes: 5,
        weight: -1,
        prescriptions: [{}],
        waitingCageId: 'abc',
      });
      expect(isValid).toBe(false);
      expect(Object.keys(errors).sort()).toEqual(
        [
          'assessment',
          'notes',
          'objectiveNote',
          'prescriptions[0].dosage',
          'prescriptions[0].durationDays',
          'prescriptions[0].frequency',
          'prescriptions[0].productId',
          'waitingCageId',
          'weight',
        ].sort(),
      );
    });

    it('still returns the valid fields in value when other fields fail', () => {
      const { isValid, value } = validateMedicalRecordPayload({ plan: '  OK  ', weight: 'abc' });
      expect(isValid).toBe(false);
      expect(value).toEqual({ plan: 'OK' });
    });
  });

  describe('prescriptions JSON string (multipart/form-data) & clinical exam images', () => {
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const validWebp = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');

    const makeFile = (overrides = {}) => ({
      mimetype: 'image/jpeg',
      size: 1024,
      buffer: validJpeg,
      ...overrides,
    });

    it('detects JPEG, PNG and WebP signatures properly', () => {
      expect(isValidImageBuffer(validJpeg)).toBe(true);
      expect(isValidImageBuffer(validPng)).toBe(true);
      expect(isValidImageBuffer(validWebp)).toBe(true);
      expect(isValidImageBuffer(Buffer.from('not-an-image'))).toBe(false);
    });

    it('parses prescriptions sent as a JSON array string in multipart/form-data', () => {
      const { isValid, errors, value } = validateMedicalRecordPayload({
        prescriptions: JSON.stringify([validPrescription()]),
      });
      expect(isValid).toBe(true);
      expect(errors).toEqual({});
      expect(value.prescriptions).toEqual([validPrescription()]);
    });

    it('rejects malformed JSON array string for prescriptions', () => {
      const { isValid, errors } = validateMedicalRecordPayload({ prescriptions: '[{bad-json' });
      expect(isValid).toBe(false);
      expect(errors.prescriptions).toBe('Danh sách đơn thuốc (prescriptions) phải là một mảng');
    });

    it('accepts imageUrls as array, JSON string, or single URL string and deduplicates', () => {
      const url1 = 'https://res.cloudinary.com/demo/image/upload/v1/medical-records/1.jpg';
      const url2 = 'https://res.cloudinary.com/demo/image/upload/v1/medical-records/2.png';

      expect(validateMedicalRecordPayload({ imageUrls: [url1, url1, url2] }).value.imageUrls).toEqual([
        url1,
        url2,
      ]);
      expect(
        validateMedicalRecordPayload({ imageUrls: JSON.stringify([url1, url2]) }).value.imageUrls,
      ).toEqual([url1, url2]);
      expect(validateMedicalRecordPayload({ imageUrls: `  ${url1}  ` }).value.imageUrls).toEqual([url1]);
      expect(validateMedicalRecordPayload({ imageUrls: '[]' }).value.imageUrls).toEqual([]);
    });

    it.each([null, 123, {}, 'not-a-url', ['ftp://bad.com/a.jpg'], ['']])(
      'rejects invalid imageUrls %p',
      (imageUrls) => {
        const { isValid, errors } = validateMedicalRecordPayload({ imageUrls });
        expect(isValid).toBe(false);
        expect(errors.imageUrls).toBeDefined();
      },
    );

    it('rejects more than MAX_MEDICAL_RECORD_IMAGES URLs', () => {
      const tooMany = Array.from(
        { length: MAX_MEDICAL_RECORD_IMAGES + 1 },
        (_, i) => `https://res.cloudinary.com/demo/image/upload/${i}.jpg`,
      );
      const { isValid, errors } = validateMedicalRecordPayload({ imageUrls: tooMany });
      expect(isValid).toBe(false);
      expect(errors.imageUrls).toContain(String(MAX_MEDICAL_RECORD_IMAGES));
    });

    it('accepts up to MAX_MEDICAL_RECORD_IMAGES valid files', () => {
      const files = [
        makeFile({ mimetype: 'image/jpeg', buffer: validJpeg }),
        makeFile({ mimetype: 'image/png', buffer: validPng }),
        makeFile({ mimetype: 'image/webp', buffer: validWebp }),
      ];
      const { isValid, errors } = validateMedicalRecordPayload({}, { files });
      expect(isValid).toBe(true);
      expect(errors).toEqual({});
    });

    it('rejects fake image files whose magic bytes do not match JPEG/PNG/WebP', () => {
      const { isValid, errors } = validateMedicalRecordPayload(
        {},
        { files: [makeFile({ buffer: Buffer.from('MZ-fake-executable') })] },
      );
      expect(isValid).toBe(false);
      expect(errors.images).toBeDefined();
    });

    it('rejects combined kept imageUrls + uploaded files exceeding MAX_MEDICAL_RECORD_IMAGES', () => {
      const kept = Array.from(
        { length: 8 },
        (_, i) => `https://res.cloudinary.com/demo/image/upload/${i}.jpg`,
      );
      const files = [makeFile(), makeFile(), makeFile()];
      const { isValid, errors } = validateMedicalRecordPayload({ imageUrls: kept }, { files });
      expect(isValid).toBe(false);
      expect(errors.images).toContain(String(MAX_MEDICAL_RECORD_IMAGES));
    });
  });
});