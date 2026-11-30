# API Documentation: Reschedule Appointment Order

Allows a Receptionist to change the date and time slot (`date`, `slotStart`, `slotEnd`) of an appointment order that is still in `Booked` status.

## Endpoint

| | |
|---|---|
| **Method** | `PATCH` |
| **URL** | `http://localhost:9999/api/appointment-orders/:id/reschedule` |
| **Auth** | Bearer token (role: `Receptionist`) |
| **Content-Type** | `application/json` |

## Headers

| Header | Required | Description |
|---|---|---|
| `Authorization` | Yes | `Bearer {token}` |

## Path parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | string | Yes | MongoDB ObjectId of the appointment order |

## Request body

The body replaces the order's whole time (it is not a partial merge).

| Field | Type | Required | Description |
|---|---|---|---|
| `date` | string | Yes | New appointment date, `YYYY-MM-DD`. Must be a real date and not in the past (Vietnam time) |
| `slotStart` | string | No | New start time, `HH:mm`, within clinic hours (`08:00` – `21:00`, start must be before `21:00`). If `date` is today, must be later than the current time |
| `slotEnd` | string | No | Optional end time, `HH:mm` (must be later than `slotStart`; cannot be sent without `slotStart`). If the order has `Booked` services, BE automatically computes sequential `scheduledStart`/`scheduledEnd` per service by `defaultDuration` and sets `order.slotEnd` to the final service's end time (allowed to finish after `21:00`, up to `23:59`) |

Omit `slotStart` (or send `null`) to clear the time slot; `slotStart`, `slotEnd`, and all `Booked` services' `scheduledStart`/`scheduledEnd` are stored as `null`.

**Example**

```json
{
  "date": "2026-12-05",
  "slotStart": "09:00",
  "slotEnd": "09:30"
}
```

## Behavior

- Only orders with `derivedStatus = 'Booked'` can be rescheduled. The status check and the update are one atomic operation, so a concurrent check-in or cancellation cannot be overwritten.
- If the **date changes**:
  - The pet must not already have another active order (not `Cancelled` / `Done` / `Overdue`) on the new date (same rule as online booking).
  - `reservedCageId` is re-selected for the new date, because a cage reservation is only valid for the original date. It becomes `null` if no suitable cage is free.
- When `slotStart` is provided, `scheduledStart` / `scheduledEnd` of each `Booked` `AppointmentService` line are computed sequentially in `sequenceNo` order using each service's `defaultDuration` (fallback `30` minutes), and `order.slotEnd` is synced to the final service's end time (finishing past `21:00` is allowed up to `23:59`). When `slotStart` is cleared (`null`), all `Booked` service lines are cleared to `null`. Lines in any other status (e.g. `Cancelled`) are left unchanged. The order and its service lines are written in one transaction.
- If only the time slot changes on the same date, `reservedCageId` is left unchanged.

## Responses

### 200 OK: rescheduled

```json
{
  "message": "Đổi lịch hẹn thành công",
  "data": {
    "_id": "665f1c2e9b1e8a0012a4c111",
    "code": "APT-K7M2QX",
    "petId": "665f1c2e9b1e8a0012a4c222",
    "ownerId": "665f1c2e9b1e8a0012a4c333",
    "date": "2026-12-05",
    "slotStart": "09:00",
    "slotEnd": "09:30",
    "derivedStatus": "Booked",
    "isOnline": true,
    "reservedCageId": { "_id": "...", "label": "A-03", "size": "M" },
    "cage": { "_id": "...", "label": "A-03", "size": "M" },
    "services": [],
    "currentService": null
  }
}
```

#### Response fields

| Field | Type | Description |
|---|---|---|
| `message` | string | Success message |
| `data` | object | The updated appointment order (same shape as the check-in response, with `cage`, `services`, `currentService` attached) |
| `data.date` / `data.slotStart` / `data.slotEnd` | string / string / string \| null | The new time |
| `data.reservedCageId` | object \| null | Cage reserved for the new date (may change when the date changes) |

### 400 Bad Request: validation failed

```json
{
  "message": "Dữ liệu không hợp lệ",
  "errors": [
    { "field": "date", "message": "Ngày hẹn không được ở trong quá khứ" },
    { "field": "slotEnd", "message": "slotEnd phải lớn hơn slotStart" }
  ]
}
```

Possible field messages: invalid `id`; missing / malformed / past `date`; `slotStart` and `slotEnd` not sent together; wrong `HH:mm` format; outside clinic hours; start time already passed today; `slotEnd` not after `slotStart`.

### 401 Unauthorized: missing or invalid token

```json
{ "message": "Chưa đăng nhập" }
```

### 403 Forbidden: not a Receptionist

```json
{ "message": "Bạn không có quyền thực hiện chức năng này" }
```

### 404 Not Found: order does not exist

```json
{ "message": "Không tìm thấy lịch hẹn" }
```

### 409 Conflict: order is not Booked, or pet already has an appointment that day

```json
{ "message": "Chỉ có thể đổi lịch hẹn đang ở trạng thái \"Booked\" (hiện tại: \"CheckedIn\")" }
```

Or when the pet already has an active appointment on the new date:

```json
{ "message": "Thú cưng này đã có lịch hẹn trong ngày đã chọn" }
```

### 500 Internal Server Error

```json
{ "message": "Lỗi hệ thống" }
```