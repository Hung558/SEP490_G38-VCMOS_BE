# API Documentation: Receptionist Adds A Service To An Appointment (SCR-16)

The receptionist adds one service to the appointment of a pet that is at the clinic.
- Allowed only while the parent `AppointmentOrder` is `CheckedIn`, `InProgress` or `WaitOwner`, and no invoice exists for the order yet.
- The new `AppointmentService` is created as **`Booked`** with no staff and the next `sequenceNo` of the order. Assign the staff afterwards with `PATCH /appointment-services/:id/assign-staff`; that moves the service to **`Waiting`** in the staff member's queue.
- The BE sets its time window (`scheduledStart`, `scheduledEnd`): it starts when the latest-ending service of the order (cancelled ones ignored) ends, never before the order's `slotStart` or 08:00, and, for an order dated today, never before now rounded up to 5 minutes. It lasts the catalog `defaultDuration` (30 minutes when missing). A window ending after 21:00 is refused with `409`.
- If the order was **`WaitOwner`** (every service done), it goes back to **`InProgress`**, because it has a service that is not done again (BR-09).

Pet owners no longer add services from the app: they ask at the desk.

## Endpoint

| | |
|---|---|
| **Method** | `POST` |
| **URL** | http://localhost:9999/api/appointment-services |
| **Auth** | Required: `Authorization: Bearer <token>` (**Receptionist** role only) |
| **Content-Type** | `application/json` |

## Request body

| Field | Type | Required | Description |
|---|---|---|---|
| `orderId` | string | Yes | Valid MongoDB ObjectId of the `AppointmentOrder`. |
| `serviceId` | string | Yes | Valid MongoDB ObjectId of an `Active` catalog `Service`. |
| `isEmergency` | boolean | No | Marks the new service as an emergency. |

`assignedStaffId`, `preferredStaffId`, `status`, `queueNo`, `enqueueAt`, `dequeueAt`, `groomingNote`, `sequenceNo`, `scheduledStart` and `scheduledEnd` are rejected with `400`.

**Example**

```json
{
  "orderId": "6ad96d4a9664da6b2c0d8f10",
  "serviceId": "6ad96d4a9664da6b2c0d8e07"
}
```

## Responses

### 201 Created: success

`data.orderStatus` is the order status after the call (`InProgress` when it was `WaitOwner`).

```json
{
  "message": "Thêm dịch vụ vào lịch hẹn thành công",
  "data": {
    "appointmentService": {
      "_id": "6ad96d4a9664da6b2c0d8f14",
      "orderId": "6ad96d4a9664da6b2c0d8f10",
      "serviceId": "6ad96d4a9664da6b2c0d8e07",
      "sequenceNo": 4,
      "preferredStaffId": null,
      "assignedStaffId": null,
      "status": "Booked",
      "isEmergency": false,
      "scheduledStart": "10:20",
      "scheduledEnd": "10:40",
      "queueNo": null,
      "enqueueAt": null
    },
    "orderStatus": "InProgress"
  }
}
```

### Errors

| Status | When | `message` |
|---|---|---|
| 400 | Missing or invalid `orderId` / `serviceId`, `isEmergency` not boolean, a forbidden field sent, service not `Active` | e.g. `orderId là bắt buộc`, `Dịch vụ hiện không hoạt động` |
| 401 / 403 | No token, or the role is not Receptionist | |
| 404 | Order or service not found | `Không tìm thấy lịch hẹn`, `Không tìm thấy dịch vụ` |
| 409 | Order `Booked` (not checked in) | `Khách chưa check-in: chỉ thêm dịch vụ khi thú cưng đã được tiếp nhận tại phòng khám` |
| 409 | Order `Done`, `Cancelled` or `Overdue` | `Không thể thêm dịch vụ vào lịch hẹn đang ở trạng thái "Done"` |
| 409 | An invoice already exists for the order | `Lịch hẹn đã lập hóa đơn nên không thể thêm dịch vụ` |
| 409 | The computed window would end after 21:00 | `Không còn đủ thời gian trong giờ làm việc (08:00 - 21:00) để thêm dịch vụ 30 phút` |
| 409 | Another service was added to the same order at the same moment | `Lịch hẹn vừa được thêm dịch vụ khác, vui lòng thử lại` |

## Related change: assign-staff on a `WaitOwner` order

`PATCH /appointment-services/:id/assign-staff` now also queues the service (`Waiting`, `enqueueAt`, `queueNo`) when the order is `WaitOwner`, and moves the order back to `InProgress`. Before, the service stayed `Booked`, so it never reached the staff member's queue and `start` returned `409`.
