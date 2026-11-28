const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';
const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/vcmos_test';

const app = require('../server');
const User = require('../src/models/User');
const Cage = require('../src/models/Cage');

let adminToken;
let receptionToken;

const signToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

beforeAll(async () => {
  await mongoose.connect(TEST_MONGO_URI);
  await mongoose.connection.db.dropDatabase();
  await Promise.all([User.syncIndexes(), Cage.syncIndexes()]);

  const passwordHash = await bcrypt.hash('123456', 10);
  const [admin, reception] = await User.create([
    { code: 'USR-CAGE01', fullName: 'Admin Cage', phone: '0909000001', passwordHash, role: 'Admin', status: 'Active' },
    { code: 'USR-CAGE02', fullName: 'Reception Cage', phone: '0909000002', passwordHash, role: 'Receptionist', status: 'Active' },
  ]);

  adminToken = signToken(admin);
  receptionToken = signToken(reception);
});

afterEach(async () => {
  await Cage.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

describe('Cage API — zone (Holding / InpatientWard) & maxWeightKg', () => {
  it('Admin tạo chuồng khu nội trú (InpatientWard) kèm maxWeightKg thành công', async () => {
    const res = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'NT-01',
        size: 'L',
        zone: 'InpatientWard',
        maxWeightKg: 25,
        isIsolated: false,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.label).toBe('NT-01');
    expect(res.body.data.zone).toBe('InpatientWard');
    expect(res.body.data.maxWeightKg).toBe(25);
    expect(res.body.data.status).toBe('Available');
  });

  it('Admin tạo chuồng không truyền zone -> tự mặc định là Holding', async () => {
    const res = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'H-01', size: 'M' });

    expect(res.status).toBe(201);
    expect(res.body.data.zone).toBe('Holding');
    expect(res.body.data.maxWeightKg).toBeNull();
  });

  it('Trả 400 khi truyền zone không hợp lệ hoặc maxWeightKg <= 0', async () => {
    const badZone = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'NT-BAD', size: 'M', zone: 'InvalidZone' });
    expect(badZone.status).toBe(400);

    const badWeight = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'NT-BAD2', size: 'M', zone: 'InpatientWard', maxWeightKg: -5 });
    expect(badWeight.status).toBe(400);
  });

  it('Admin cập nhật chuồng từ Holding sang InpatientWard và gỡ maxWeightKg về null', async () => {
    const created = await Cage.create({ label: 'C-10', size: 'M', zone: 'Holding', maxWeightKg: 12 });

    const res = await request(app)
      .patch(`/api/cages/${created._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ zone: 'InpatientWard', maxWeightKg: null });

    expect(res.status).toBe(200);
    expect(res.body.data.zone).toBe('InpatientWard');
    expect(res.body.data.maxWeightKg).toBeNull();
  });

  it('Lọc danh sách chuồng theo ?zone=InpatientWard và ?zone=Holding chính xác', async () => {
    await Cage.create([
      { label: 'H-01', size: 'S', zone: 'Holding' },
      { label: 'NT-01', size: 'M', zone: 'InpatientWard' },
      { label: 'NT-02', size: 'L', zone: 'InpatientWard', isIsolated: true },
    ]);

    const resWard = await request(app)
      .get('/api/cages?zone=InpatientWard')
      .set('Authorization', `Bearer ${receptionToken}`);
    expect(resWard.status).toBe(200);
    expect(resWard.body.data.items).toHaveLength(2);
    expect(resWard.body.data.items.every((c) => c.zone === 'InpatientWard')).toBe(true);

    const resBad = await request(app)
      .get('/api/cages?zone=Unknown')
      .set('Authorization', `Bearer ${receptionToken}`);
    expect(resBad.status).toBe(400);
  });

  it('Receptionist không được tạo chuồng (403)', async () => {
    const res = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ label: 'NT-99', size: 'M', zone: 'InpatientWard' });

    expect(res.status).toBe(403);
  });
});
