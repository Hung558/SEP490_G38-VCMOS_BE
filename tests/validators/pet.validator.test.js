const {
  validateCreatePet,
  validateUpdatePet,
  validatePetId,
  parseListQuery,
} = require('../../src/validators/pet.validator');

// ---------------------------------------------------------------------------
// Fixtures & helpers
// ---------------------------------------------------------------------------
const ID = '507f1f77bcf86cd799439011';

// Frozen "now" so the date-of-birth "not in the future" rule is deterministic
const NOW = new Date('2026-12-01T03:00:00Z');

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

const jpeg = (extra = 10) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(extra)]);
const png = (extra = 10) =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(extra)]);
const webp = (extra = 10) =>
  Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(extra)]);

const MSG = {
  body: 'Dữ liệu không hợp lệ.',
  createFailed: 'Dữ liệu thú cưng không hợp lệ.',
  updateFailed: 'Dữ liệu cập nhật thú cưng không hợp lệ.',
  nameRequired: 'Tên thú cưng là bắt buộc.',
  nameNotString: 'Tên thú cưng phải là chuỗi.',
  nameTooLong: 'Tên thú cưng không được vượt quá 100 ký tự.',
  dobInvalid: 'Ngày sinh không hợp lệ.',
  dobFuture: 'Ngày sinh không được ở tương lai.',
  weightNotNumber: 'Cân nặng phải là một số.',
  weightRange: 'Cân nặng phải nằm trong khoảng 0 - 500 kg.',
  photoEmpty: 'Ảnh không được để trống.',
  photoTooBig: 'Ảnh không được vượt quá 5MB.',
  photoFormat: 'Ảnh phải có định dạng JPEG, PNG hoặc WebP.',
  photoDataUri: 'Ảnh phải là tệp tải lên hoặc data URI JPEG, PNG, WebP.',
  photoInvalid: 'Ảnh không hợp lệ.',
  nothingToUpdate: 'Cần ít nhất một thông tin để cập nhật.',
  petId: 'Mã thú cưng không hợp lệ.',
  query: 'Tham số truy vấn không hợp lệ.',
};

// Runs fn and returns the thrown error (fails the test if nothing is thrown)
const getError = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error('Expected the function to throw');
};

// Asserts a 400 error with the given message and `errors` array
const expectInvalid = (fn, message, errors) => {
  const e = getError(fn);
  expect(e).toBeInstanceOf(Error);
  expect(e.statusCode).toBe(400);
  expect(e.message).toBe(message);
  expect(e.errors).toEqual(errors);
};

const fieldsOf = (e) => e.errors.map((x) => x.field);

// Returns the validation errors produced by a photo alone ([] if valid)
const photoErrorsOf = (photo) => {
  try {
    validateCreatePet({ name: 'Mimi' }, photo);
    return [];
  } catch (e) {
    return e.errors;
  }
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

// ---------------------------------------------------------------------------
// validateCreatePet
// ---------------------------------------------------------------------------
describe('validateCreatePet', () => {
  describe('body shape', () => {
    it.each([[undefined], [null], ['text'], [42], [true], [[]], [['name']]])('rejects data %p', (data) => {
      expectInvalid(() => validateCreatePet(data), MSG.body, [{ field: 'body', message: MSG.body }]);
    });
  });

  describe('happy path', () => {
    it('accepts a name only and trims it', () => {
      expect(validateCreatePet({ name: '  Mimi  ' })).toEqual({ name: 'Mimi' });
    });

    it('accepts and cleans every field', () => {
      const value = validateCreatePet({
        name: ' Mimi ',
        species: ' Mèo ',
        breed: ' Anh lông ngắn ',
        coatColor: ' Xám ',
        notes: ' Hiền lành ',
        dob: '2020-01-01',
        weight: '4.5',
      });
      expect(value).toEqual({
        name: 'Mimi',
        species: 'Mèo',
        breed: 'Anh lông ngắn',
        coatColor: 'Xám',
        notes: 'Hiền lành',
        dob: new Date('2020-01-01'),
        weight: 4.5,
      });
      expect(value.dob).toBeInstanceOf(Date);
    });

    it('returns only the allowed fields', () => {
      const value = validateCreatePet({ name: 'Mimi', ownerId: ID, isDeleted: true, foo: 'bar' });
      expect(value).toEqual({ name: 'Mimi' });
    });

    it('does not include the photo in the returned value', () => {
      expect(validateCreatePet({ name: 'Mimi' }, jpeg())).toEqual({ name: 'Mimi' });
    });
  });

  describe('name', () => {
    it.each([undefined, null, '', '   ', '\n\t'])('is required (%p)', (name) => {
      expectInvalid(() => validateCreatePet({ name }), MSG.createFailed, [
        { field: 'name', message: MSG.nameRequired },
      ]);
    });

    it('is required when the key is missing', () => {
      expectInvalid(() => validateCreatePet({}), MSG.createFailed, [{ field: 'name', message: MSG.nameRequired }]);
    });

    it.each([123, 0, true, {}, ['Mimi']])('must be a string (%p)', (name) => {
      expectInvalid(() => validateCreatePet({ name }), MSG.createFailed, [
        { field: 'name', message: MSG.nameNotString },
      ]);
    });

    it('accepts 100 characters and rejects 101', () => {
      expect(validateCreatePet({ name: 'a'.repeat(100) }).name).toHaveLength(100);
      expectInvalid(() => validateCreatePet({ name: 'a'.repeat(101) }), MSG.createFailed, [
        { field: 'name', message: MSG.nameTooLong },
      ]);
    });

    it('measures length after trimming', () => {
      expect(validateCreatePet({ name: `  ${'a'.repeat(100)}  ` }).name).toHaveLength(100);
    });
  });

  describe('optional text fields', () => {
    it.each([
      ['species', 'Loài', 50],
      ['breed', 'Giống', 50],
      ['coatColor', 'Màu lông', 50],
      ['notes', 'Ghi chú', 1000],
    ])('%s (%s, max %i)', (key, label, max) => {
      // trims
      expect(validateCreatePet({ name: 'Mimi', [key]: '  abc  ' })[key]).toBe('abc');

      // blank values are ignored on create (key is absent, not null)
      [undefined, null, '', '   '].forEach((blank) => {
        expect(validateCreatePet({ name: 'Mimi', [key]: blank })).not.toHaveProperty(key);
      });

      // non-strings are rejected
      [123, true, {}, ['x']].forEach((raw) => {
        expectInvalid(() => validateCreatePet({ name: 'Mimi', [key]: raw }), MSG.createFailed, [
          { field: key, message: `${label} phải là chuỗi.` },
        ]);
      });

      // length boundary, measured after trimming
      expect(validateCreatePet({ name: 'Mimi', [key]: 'a'.repeat(max) })[key]).toHaveLength(max);
      expect(validateCreatePet({ name: 'Mimi', [key]: ` ${'a'.repeat(max)} ` })[key]).toHaveLength(max);
      expectInvalid(() => validateCreatePet({ name: 'Mimi', [key]: 'a'.repeat(max + 1) }), MSG.createFailed, [
        { field: key, message: `${label} không được vượt quá ${max} ký tự.` },
      ]);
    });
  });

  describe('dob', () => {
    it.each([undefined, null, '', '   '])('is optional on create (%p)', (dob) => {
      expect(validateCreatePet({ name: 'Mimi', dob })).not.toHaveProperty('dob');
    });

    it('accepts an ISO date string and returns a Date', () => {
      const { dob } = validateCreatePet({ name: 'Mimi', dob: '2020-05-17' });
      expect(dob).toBeInstanceOf(Date);
      expect(dob.toISOString()).toBe('2020-05-17T00:00:00.000Z');
    });

    it('accepts a Date instance', () => {
      const input = new Date('2021-03-04T00:00:00Z');
      expect(validateCreatePet({ name: 'Mimi', dob: input }).dob).toEqual(input);
    });

    it.each(['abc', '2020-13-45', 'tomorrow-ish', 1577836800000, true, {}, ['2020-01-01'], new Date('nope')])(
      'rejects invalid dob %p',
      (dob) => {
        expectInvalid(() => validateCreatePet({ name: 'Mimi', dob }), MSG.createFailed, [
          { field: 'dob', message: MSG.dobInvalid },
        ]);
      },
    );

    it('rejects a date in the future', () => {
      expectInvalid(() => validateCreatePet({ name: 'Mimi', dob: '2026-12-02' }), MSG.createFailed, [
        { field: 'dob', message: MSG.dobFuture },
      ]);
    });

    it('accepts exactly "now" and rejects one second later', () => {
      expect(validateCreatePet({ name: 'Mimi', dob: '2026-12-01T03:00:00Z' }).dob).toEqual(NOW);
      expectInvalid(() => validateCreatePet({ name: 'Mimi', dob: '2026-12-01T03:00:01Z' }), MSG.createFailed, [
        { field: 'dob', message: MSG.dobFuture },
      ]);
    });
  });

  describe('weight', () => {
    it.each([undefined, null, '', '   '])('is optional on create (%p)', (weight) => {
      expect(validateCreatePet({ name: 'Mimi', weight })).not.toHaveProperty('weight');
    });

    it.each([
      [0, 0],
      [4.5, 4.5],
      [500, 500],
      ['0', 0],
      ['4.5', 4.5],
      [' 12 ', 12],
    ])('accepts %p as %p', (input, expected) => {
      expect(validateCreatePet({ name: 'Mimi', weight: input }).weight).toBe(expected);
    });

    it.each([-0.1, '-1', 500.01, '501'])('rejects out-of-range %p', (weight) => {
      expectInvalid(() => validateCreatePet({ name: 'Mimi', weight }), MSG.createFailed, [
        { field: 'weight', message: MSG.weightRange },
      ]);
    });

    it.each(['abc', '4,5', NaN, Infinity, -Infinity, true, {}, ['5']])('rejects non-numeric %p', (weight) => {
      expectInvalid(() => validateCreatePet({ name: 'Mimi', weight }), MSG.createFailed, [
        { field: 'weight', message: MSG.weightNotNumber },
      ]);
    });
  });

  describe('photo', () => {
    it.each([undefined, null, '', '   '])('is optional (%p)', (photo) => {
      expect(photoErrorsOf(photo)).toEqual([]);
    });

    describe('Buffer uploads', () => {
      it.each([
        ['JPEG', jpeg()],
        ['PNG', png()],
        ['WebP', webp()],
      ])('accepts a %s', (_name, buf) => {
        expect(photoErrorsOf(buf)).toEqual([]);
      });

      it('rejects an empty buffer', () => {
        expect(photoErrorsOf(Buffer.alloc(0))).toEqual([{ field: 'photo', message: MSG.photoEmpty }]);
      });

      it('rejects content with a faked type (real signature is checked)', () => {
        expect(photoErrorsOf(Buffer.from('<?php echo 1; ?> not an image'))).toEqual([
          { field: 'photo', message: MSG.photoFormat },
        ]);
        expect(photoErrorsOf(Buffer.from('GIF89a......'))).toEqual([{ field: 'photo', message: MSG.photoFormat }]);
      });

      it('accepts a 5 MB file and rejects one byte more', () => {
        const atLimit = Buffer.alloc(MAX_PHOTO_SIZE);
        atLimit[0] = 0xff;
        atLimit[1] = 0xd8;
        atLimit[2] = 0xff;
        expect(photoErrorsOf(atLimit)).toEqual([]);
        expect(photoErrorsOf(Buffer.alloc(MAX_PHOTO_SIZE + 1))).toEqual([
          { field: 'photo', message: MSG.photoTooBig },
        ]);
      });

      describe('signature length boundaries', () => {
        it('JPEG needs more than 3 bytes', () => {
          expect(photoErrorsOf(Buffer.from([0xff, 0xd8, 0xff]))).toEqual([
            { field: 'photo', message: MSG.photoFormat },
          ]);
          expect(photoErrorsOf(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual([]);
        });

        it('PNG needs more than 8 bytes', () => {
          expect(photoErrorsOf(png(0))).toEqual([{ field: 'photo', message: MSG.photoFormat }]);
          expect(photoErrorsOf(png(1))).toEqual([]);
        });

        it('WebP needs more than 12 bytes', () => {
          expect(photoErrorsOf(webp(0))).toEqual([{ field: 'photo', message: MSG.photoFormat }]);
          expect(photoErrorsOf(webp(1))).toEqual([]);
        });
      });

      it('rejects a RIFF container that is not WebP', () => {
        const wave = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(10)]);
        expect(photoErrorsOf(wave)).toEqual([{ field: 'photo', message: MSG.photoFormat }]);
      });
    });

    describe('string photos (data URIs only)', () => {
      it.each([
        'data:image/jpeg;base64,AAAA',
        'data:image/png;base64,AAAA',
        'data:image/webp;base64,AAAA',
        'data:image/png;base64,QUJD',
        'data:image/png;base64,QUI=',
        'data:image/png;base64,QQ==',
      ])('accepts %s', (photo) => {
        expect(photoErrorsOf(photo)).toEqual([]);
      });

      it.each([
        'http://example.com/pet.jpg',
        'https://example.com/pet.jpg',
        'file:///etc/passwd',
        '/etc/passwd',
        'C:\\pets\\mimi.jpg',
        'pet.jpg',
        'data:image/gif;base64,AAAA',
        'data:image/jpg;base64,AAAA',
        'data:image/svg+xml;base64,AAAA',
        'data:text/html;base64,AAAA',
        'data:image/png;base64,', // empty payload
        'data:image/png;base64,AA AA', // whitespace in payload
        'data:image/png;base64,AAAA===', // too much padding
        'data:image/png;base64,AAAA!',
        'data:image/png,AAAA', // not base64
        'DATA:image/png;base64,AAAA',
        ' data:image/png;base64,AAAA',
      ])('rejects %p', (photo) => {
        expect(photoErrorsOf(photo)).toEqual([{ field: 'photo', message: MSG.photoDataUri }]);
      });

      it('accepts a payload that decodes to exactly 5 MB and rejects one byte more', () => {
        // decoded size = floor(length * 3 / 4)
        const ok = `data:image/png;base64,${'A'.repeat(6990507)}`;
        const tooBig = `data:image/png;base64,${'A'.repeat(6990508)}`;
        expect(photoErrorsOf(ok)).toEqual([]);
        expect(photoErrorsOf(tooBig)).toEqual([{ field: 'photo', message: MSG.photoTooBig }]);
      });
    });

    describe('other types', () => {
      it.each([123, true, {}, [], { buffer: jpeg() }, new Uint8Array([0xff, 0xd8, 0xff, 0xe0])])(
        'rejects %p',
        (photo) => {
          expect(photoErrorsOf(photo)).toEqual([{ field: 'photo', message: MSG.photoInvalid }]);
        },
      );
    });
  });

  describe('multiple errors', () => {
    it('collects field errors and the photo error together, in field order', () => {
      const e = getError(() =>
        validateCreatePet(
          { name: '', species: 1, breed: 2, coatColor: 3, notes: 4, dob: 'bad', weight: 'bad' },
          Buffer.from('nope'),
        ),
      );
      expect(e.statusCode).toBe(400);
      expect(e.message).toBe(MSG.createFailed);
      expect(fieldsOf(e)).toEqual(['name', 'species', 'breed', 'coatColor', 'notes', 'dob', 'weight', 'photo']);
    });
  });
});

// ---------------------------------------------------------------------------
// validateUpdatePet
// ---------------------------------------------------------------------------
describe('validateUpdatePet', () => {
  const NOTHING = [{ field: 'body', message: MSG.nothingToUpdate }];

  describe('body shape', () => {
    it.each([[null], ['text'], [42], [true], [[]]])('rejects data %p', (data) => {
      expectInvalid(() => validateUpdatePet(data), MSG.body, [{ field: 'body', message: MSG.body }]);
    });
  });

  describe('"nothing to update"', () => {
    it('rejects when called without arguments', () => {
      expectInvalid(() => validateUpdatePet(), MSG.updateFailed, NOTHING);
    });

    it('rejects an empty object', () => {
      expectInvalid(() => validateUpdatePet({}), MSG.updateFailed, NOTHING);
    });

    it('rejects an object with only unknown fields', () => {
      expectInvalid(() => validateUpdatePet({ foo: 'bar', ownerId: ID }), MSG.updateFailed, NOTHING);
    });

    it.each([undefined, null, '', '   '])('rejects an empty object with a blank photo (%p)', (photo) => {
      expectInvalid(() => validateUpdatePet({}, photo), MSG.updateFailed, NOTHING);
    });

    it('accepts a photo-only update (returns an empty value)', () => {
      expect(validateUpdatePet({}, jpeg())).toEqual({});
      expect(validateUpdatePet(undefined, png())).toEqual({});
    });

    it('does not add the "nothing to update" error when other errors exist', () => {
      expectInvalid(() => validateUpdatePet({ name: '' }), MSG.updateFailed, [
        { field: 'name', message: MSG.nameRequired },
      ]);
    });

    it('reports only the photo error for an invalid photo with an empty body', () => {
      expectInvalid(() => validateUpdatePet({}, Buffer.from('nope')), MSG.updateFailed, [
        { field: 'photo', message: MSG.photoFormat },
      ]);
    });
  });

  describe('partial semantics', () => {
    it('returns only the fields that were sent', () => {
      expect(validateUpdatePet({ weight: 3 })).toEqual({ weight: 3 });
      expect(validateUpdatePet({ species: ' Chó ' })).toEqual({ species: 'Chó' });
    });

    it('accepts and cleans several fields at once', () => {
      expect(
        validateUpdatePet({
          name: ' Mun ',
          species: 'Chó',
          breed: ' Poodle ',
          coatColor: 'Nâu',
          notes: ' Sợ tiếng ồn ',
          dob: '2019-02-03',
          weight: '7.25',
        }),
      ).toEqual({
        name: 'Mun',
        species: 'Chó',
        breed: 'Poodle',
        coatColor: 'Nâu',
        notes: 'Sợ tiếng ồn',
        dob: new Date('2019-02-03'),
        weight: 7.25,
      });
    });

    it('leaves fields that are undefined untouched', () => {
      const value = validateUpdatePet({ name: 'Mun', species: undefined, weight: undefined });
      expect(value).toEqual({ name: 'Mun' });
      expect(value).not.toHaveProperty('species');
      expect(value).not.toHaveProperty('weight');
    });
  });

  describe('name', () => {
    it('is validated only when sent', () => {
      expect(validateUpdatePet({ weight: 1 })).not.toHaveProperty('name');
    });

    it.each([null, '', '   '])('cannot be blanked (%p)', (name) => {
      expectInvalid(() => validateUpdatePet({ name }), MSG.updateFailed, [
        { field: 'name', message: MSG.nameRequired },
      ]);
    });

    it.each([123, true, {}])('must be a string (%p)', (name) => {
      expectInvalid(() => validateUpdatePet({ name }), MSG.updateFailed, [
        { field: 'name', message: MSG.nameNotString },
      ]);
    });

    it('enforces the 100-character limit', () => {
      expect(validateUpdatePet({ name: 'a'.repeat(100) }).name).toHaveLength(100);
      expectInvalid(() => validateUpdatePet({ name: 'a'.repeat(101) }), MSG.updateFailed, [
        { field: 'name', message: MSG.nameTooLong },
      ]);
    });
  });

  describe('clearing optional fields (blank => null)', () => {
    it.each(['species', 'breed', 'coatColor', 'notes', 'dob', 'weight'])('clears %s', (key) => {
      [null, '', '   '].forEach((blank) => {
        const value = validateUpdatePet({ [key]: blank });
        expect(value).toEqual({ [key]: null });
      });
    });

    it('treats a clear as a real update (so the request is not "empty")', () => {
      expect(() => validateUpdatePet({ notes: '' })).not.toThrow();
    });
  });

  describe('optional text fields', () => {
    it.each([
      ['species', 'Loài', 50],
      ['breed', 'Giống', 50],
      ['coatColor', 'Màu lông', 50],
      ['notes', 'Ghi chú', 1000],
    ])('%s (%s, max %i)', (key, label, max) => {
      [123, true, {}, ['x']].forEach((raw) => {
        expectInvalid(() => validateUpdatePet({ [key]: raw }), MSG.updateFailed, [
          { field: key, message: `${label} phải là chuỗi.` },
        ]);
      });
      expect(validateUpdatePet({ [key]: 'a'.repeat(max) })[key]).toHaveLength(max);
      expectInvalid(() => validateUpdatePet({ [key]: 'a'.repeat(max + 1) }), MSG.updateFailed, [
        { field: key, message: `${label} không được vượt quá ${max} ký tự.` },
      ]);
    });
  });

  describe('dob', () => {
    it('accepts a valid past date', () => {
      expect(validateUpdatePet({ dob: '2018-08-08' }).dob).toEqual(new Date('2018-08-08'));
    });

    it.each(['abc', 1577836800000, true, new Date('nope')])('rejects invalid dob %p', (dob) => {
      expectInvalid(() => validateUpdatePet({ dob }), MSG.updateFailed, [{ field: 'dob', message: MSG.dobInvalid }]);
    });

    it('rejects a future date', () => {
      expectInvalid(() => validateUpdatePet({ dob: '2027-01-01' }), MSG.updateFailed, [
        { field: 'dob', message: MSG.dobFuture },
      ]);
    });
  });

  describe('weight', () => {
    it.each([
      [0, 0],
      [500, 500],
      ['9.5', 9.5],
    ])('accepts %p as %p', (input, expected) => {
      expect(validateUpdatePet({ weight: input }).weight).toBe(expected);
    });

    it.each([-1, 501, '-2'])('rejects out-of-range %p', (weight) => {
      expectInvalid(() => validateUpdatePet({ weight }), MSG.updateFailed, [
        { field: 'weight', message: MSG.weightRange },
      ]);
    });

    it.each(['abc', NaN, Infinity, true, {}])('rejects non-numeric %p', (weight) => {
      expectInvalid(() => validateUpdatePet({ weight }), MSG.updateFailed, [
        { field: 'weight', message: MSG.weightNotNumber },
      ]);
    });
  });

  describe('photo', () => {
    it('accepts a valid replacement photo alongside field changes', () => {
      expect(validateUpdatePet({ name: 'Mun' }, webp())).toEqual({ name: 'Mun' });
    });

    it('accepts a data URI photo', () => {
      expect(validateUpdatePet({}, 'data:image/png;base64,AAAA')).toEqual({});
    });

    it('rejects remote URLs and file paths', () => {
      expectInvalid(() => validateUpdatePet({ name: 'Mun' }, 'https://example.com/a.jpg'), MSG.updateFailed, [
        { field: 'photo', message: MSG.photoDataUri },
      ]);
      expectInvalid(() => validateUpdatePet({ name: 'Mun' }, '/etc/passwd'), MSG.updateFailed, [
        { field: 'photo', message: MSG.photoDataUri },
      ]);
    });

    it('rejects an empty buffer and oversize buffers', () => {
      expectInvalid(() => validateUpdatePet({ name: 'Mun' }, Buffer.alloc(0)), MSG.updateFailed, [
        { field: 'photo', message: MSG.photoEmpty },
      ]);
      expectInvalid(() => validateUpdatePet({ name: 'Mun' }, Buffer.alloc(MAX_PHOTO_SIZE + 1)), MSG.updateFailed, [
        { field: 'photo', message: MSG.photoTooBig },
      ]);
    });

    it('rejects non-string, non-buffer values', () => {
      expectInvalid(() => validateUpdatePet({ name: 'Mun' }, 123), MSG.updateFailed, [
        { field: 'photo', message: MSG.photoInvalid },
      ]);
    });
  });

  it('collects errors from several fields and the photo in order', () => {
    const e = getError(() =>
      validateUpdatePet({ name: '', species: 1, dob: 'bad', weight: 'bad' }, Buffer.from('nope')),
    );
    expect(e.statusCode).toBe(400);
    expect(fieldsOf(e)).toEqual(['name', 'species', 'dob', 'weight', 'photo']);
  });
});

// ---------------------------------------------------------------------------
// validatePetId
// ---------------------------------------------------------------------------
describe('validatePetId', () => {
  it('returns a valid id unchanged', () => {
    expect(validatePetId(ID)).toBe(ID);
  });

  it('accepts upper-case hex', () => {
    expect(validatePetId(ID.toUpperCase())).toBe(ID.toUpperCase());
  });

  it.each([
    undefined,
    null,
    123,
    {},
    [ID],
    '',
    'abc',
    'zzzzzzzzzzzzzzzzzzzzzzzz', // 24 chars, not hex
    '507f1f77bcf86cd79943901', // 23 chars
    '507f1f77bcf86cd7994390111', // 25 chars
    ` ${ID}`, // whitespace is not trimmed
    `${ID} `,
  ])('rejects %p', (petId) => {
    expectInvalid(() => validatePetId(petId), MSG.petId, [{ field: 'petId', message: MSG.petId }]);
  });
});

// ---------------------------------------------------------------------------
// parseListQuery
// ---------------------------------------------------------------------------
describe('parseListQuery', () => {
  it('applies defaults for an empty query', () => {
    expect(parseListQuery({})).toEqual({ status: 'Active', page: 1, limit: 20 });
  });

  it('parses a full query and converts numbers', () => {
    expect(parseListQuery({ status: 'Deleted', page: '3', limit: '50' })).toEqual({
      status: 'Deleted',
      page: 3,
      limit: 50,
    });
  });

  it('ignores unrelated query params', () => {
    expect(parseListQuery({ foo: 'bar' })).toEqual({ status: 'Active', page: 1, limit: 20 });
  });

  it('throws a TypeError when the query object is missing', () => {
    expect(() => parseListQuery()).toThrow(TypeError);
  });

  describe('status', () => {
    it.each(['Active', 'Deleted', 'All'])('accepts %s', (status) => {
      expect(parseListQuery({ status }).status).toBe(status);
    });

    it.each(['active', 'ALL', 'foo', '', null, 123, ['Active']])('rejects %p', (status) => {
      expectInvalid(() => parseListQuery({ status }), MSG.query, [
        { field: 'status', message: 'Trạng thái phải là một trong: Active, Deleted, All.' },
      ]);
    });
  });

  describe('page', () => {
    it.each([
      ['1', 1],
      ['2', 2],
      ['007', 7],
      ['9999', 9999],
    ])('accepts %p as %p', (page, expected) => {
      expect(parseListQuery({ page }).page).toBe(expected);
    });

    it.each(['0', '-1', '1.5', 'abc', '', ' 1', '1e2', null, 2, ['1', '2']])('rejects %p', (page) => {
      expectInvalid(() => parseListQuery({ page }), MSG.query, [
        { field: 'page', message: 'Trang phải là số nguyên từ 1 trở lên.' },
      ]);
    });
  });

  describe('limit', () => {
    it.each([
      ['1', 1],
      ['20', 20],
      ['100', 100],
    ])('accepts %p as %p', (limit, expected) => {
      expect(parseListQuery({ limit }).limit).toBe(expected);
    });

    it.each(['0', '101', '-5', '10.5', 'abc', '', null, 50, ['10']])('rejects %p', (limit) => {
      expectInvalid(() => parseListQuery({ limit }), MSG.query, [
        { field: 'limit', message: 'Số lượng mỗi trang phải từ 1 đến 100.' },
      ]);
    });
  });

  it('collects all errors at once, in order', () => {
    const e = getError(() => parseListQuery({ status: 'nope', page: '0', limit: '500' }));
    expect(e.statusCode).toBe(400);
    expect(e.message).toBe(MSG.query);
    expect(fieldsOf(e)).toEqual(['status', 'page', 'limit']);
  });
});