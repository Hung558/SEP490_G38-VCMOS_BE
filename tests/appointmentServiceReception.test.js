// Unit test (không cần MongoDB): kiểm tra dữ liệu khi Lễ tân thêm dịch vụ vào lịch hẹn
jest.mock('../src/models/AppointmentOrder', () => ({ findById: jest.fn() }));
jest.mock('../src/models/Invoice', () => ({ exists: jest.fn() }));
jest.mock('../src/models/Service', () => ({ findById: jest.fn() }));

const AppointmentOrder = require('../src/models/AppointmentOrder');
const Invoice = require('../src/models/Invoice');
const Service = require('../src/models/Service');
const { validateCreateReceptionAppointmentService } = require('../src/validators/appointmentService.validator');

const ORDER_ID = '64b000000000000000000001';
const SERVICE_ID = '64b000000000000000000002';

const mockOrder = (order) =>
  AppointmentOrder.findById.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(order),
  });
const mockService = (service) =>
  Service.findById.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(service),
  });

describe('validateCreateReceptionAppointmentService', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockOrder({ derivedStatus: 'WaitOwner' });
    Invoice.exists.mockResolvedValue(null);
    mockService({ status: 'Active' });
  });

  it.each(['CheckedIn', 'InProgress', 'WaitOwner'])('đơn %s (thú cưng đang ở phòng khám) được thêm dịch vụ', async (status) => {
    mockOrder({ derivedStatus: status, date: '2026-11-29', slotStart: '08:00' });
    mockService({ status: 'Active', defaultDuration: 20 });
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID, isEmergency: false })
    ).resolves.toEqual({
      orderId: ORDER_ID,
      serviceId: SERVICE_ID,
      isEmergency: false,
      orderStatus: status,
      orderDate: '2026-11-29',
      orderSlotStart: '08:00',
      duration: 20,
    });
  });

  it('đơn chưa check-in -> 409 kèm hướng dẫn', async () => {
    mockOrder({ derivedStatus: 'Booked' });
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID })
    ).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining('chưa check-in') });
  });

  it.each(['Done', 'Cancelled', 'Overdue'])('đơn %s -> 409', async (status) => {
    mockOrder({ derivedStatus: status });
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('đơn đã lập hóa đơn -> 409', async () => {
    Invoice.exists.mockResolvedValue({ _id: 'inv-1' });
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID })
    ).rejects.toMatchObject({ statusCode: 409, message: 'Lịch hẹn đã lập hóa đơn nên không thể thêm dịch vụ' });
    expect(Invoice.exists).toHaveBeenCalledWith({ orderId: ORDER_ID });
  });

  it('không tìm thấy đơn / dịch vụ -> 404; dịch vụ ngừng hoạt động -> 400', async () => {
    mockOrder(null);
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID })
    ).rejects.toMatchObject({ statusCode: 404 });

    mockOrder({ derivedStatus: 'InProgress' });
    mockService(null);
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID })
    ).rejects.toMatchObject({ statusCode: 404 });

    mockService({ status: 'Inactive' });
    await expect(
      validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('thiếu / sai id, isEmergency sai kiểu -> 400', async () => {
    for (const payload of [
      {},
      { orderId: 'abc', serviceId: SERVICE_ID },
      { orderId: ORDER_ID },
      { orderId: ORDER_ID, serviceId: 'x' },
      { orderId: ORDER_ID, serviceId: SERVICE_ID, isEmergency: 'yes' },
    ]) {
      await expect(validateCreateReceptionAppointmentService(payload)).rejects.toMatchObject({ statusCode: 400 });
    }
  });

  it('không nhận người phụ trách, trạng thái, số thứ tự, giờ dự kiến (phân công qua assign-staff)', async () => {
    for (const field of ['assignedStaffId', 'status', 'sequenceNo', 'scheduledStart', 'queueNo']) {
      await expect(
        validateCreateReceptionAppointmentService({ orderId: ORDER_ID, serviceId: SERVICE_ID, [field]: 'x' })
      ).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining(field) });
    }
    expect(AppointmentOrder.findById).not.toHaveBeenCalled();
  });
});
