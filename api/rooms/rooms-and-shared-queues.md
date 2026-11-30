# Shared Room Queue (Subtask), Cage Grid Layout (2 Zones), Doctor Queue Workload & Overdue 30m

## 1. Rooms (`/api/rooms`) — Dành cho Subtask
- `GET /api/rooms?roomType=Grooming|Paraclinical&status=Active|Inactive&allowedRole=Groomer|Veterinarian&search=`
  - Auth: `Admin`, `Receptionist`, `Veterinarian`, `Groomer`
  - Response `200`: `{ message, data: Room[] }` (`code: "RM-XXXXXX"`, `name`, `roomType`, `allowedRole`, `status`)
- `POST /api/rooms` (`Admin`): `{ name, roomType, allowedRole?, status? }` → `201` | `400` | `409` duplicate name
- `PATCH /api/rooms/:id` (`Admin`): `{ name?, roomType?, allowedRole?, status? }` → `200` | `404` | `409`
- `PATCH /api/rooms/:id/status` (`Admin`): `{ status: "Active" | "Inactive" }` → `200` | `409` nếu còn `SubtaskRequest` `Pending`/`InProgress`

## 2. Service Default Room (`/api/services`)
- `POST /api/services` & `PUT /api/services/:id` (`Admin`) accept optional `defaultRoomId` (ObjectId or `null`), auto-assigned for `Grooming`/`Paraclinical` if omitted.

## 3. Subtask Shared Room Queue (`/api/subtask-requests`)
- `POST /api/subtask-requests` (`Veterinarian`): `{ appointmentServiceId, serviceId?, roomId?, taskType, instructions? }` (không truyền `assignedStaffId`) → `201` với `code: "SUB-XXXXXX"`, `roomId`, `assignedStaffId: null`, `status: "Pending"`.
- `GET /api/subtask-requests/room-queue?roomId=&search=&scope=room|myAssigned|all&status=` (`Veterinarian`, `Groomer`).
- `GET /api/subtask-requests/my-queue?status=&roomId=&search=&scope=myAssigned|room|all` (`Veterinarian`, `Groomer`).
- `POST /api/subtask-requests/:id/claim` (`Veterinarian`, `Groomer`): atomic claim (`Pending -> InProgress`, `assignedStaffId`, `claimedAt`); `403` wrong role | `404` | `409` already claimed.
- `PATCH /api/subtask-requests/:id/complete` (`Veterinarian`, `Groomer`): chỉ người đã claim mới được hoàn tất (`409` nếu chưa claim).

*(Dịch vụ Spa/Grooming chính giữ nguyên luồng đặt lịch, check-in, walk-in và phân công nhân sự cũ; không dùng Shared Room Queue.)*

## 4. Cage Grid Layout (`/api/cages`) — 2 Khu (`holding`, `inpatient`)
- `POST /api/cages` (`Admin`): `{ label, size, zone, gridRow, gridCol, maxWeightKg?, isIsolated? }` → `201` | `409` trùng `label` hoặc `(zone, isIsolated, gridRow, gridCol)`.
- `PATCH /api/cages/:id` (`Admin`): chặn `409` sửa cấu trúc/tọa độ khi `status === 'Occupied'`.
- `DELETE /api/cages/:id` (`Admin`): xóa mềm (`status: 'Deleted'`, `deletedAt`) — bảo toàn lịch sử kiểm toán (`BR-22`), nhả nhãn & tọa độ lưới để tái sử dụng, ẩn khỏi danh sách/layout và tự gỡ `reservedCageId` khỏi đơn `Booked`; chặn `409` nếu đang `Occupied` hoặc còn lưu giữ/nội trú mở.
- `GET /api/cages/layout` (`Admin`, `Receptionist`, `Veterinarian`, `Groomer`):
  - Response `200`: `{ success: true, data: { totalCages, zones: { holding, inpatient }, cages } }`
  - Mỗi khu (`holding` và `inpatient`) có dạng:
    `{ maxRow, maxCol, cages, normal: { maxRow, maxCol, cages }, isolated: { maxRow, maxCol, cages } }`.
  - Chuồng `Occupied` có thêm `activeAssignment: { assignmentId, orderId, orderCode, assignedAt, pet }`.

## 5. Doctor Queue Workload (`/api/users/staff`)
- `GET /api/users/staff?role=Veterinarian&includeWorkload=true` → thêm `workload` (`inProgressCount`, `waitingCount`, `totalActiveCount`, `estimatedWaitMinutes`, `workloadStatus`: `'Free'|'InExam'|'Busy'`), sort bác sĩ rảnh nhất lên đầu.
- `GET /api/users/staff/:staffId/queue` (`Receptionist`, `Admin`) → `{ message, data: { staff, workload, items } }`.

## 6. Overdue Job after 30 Minutes (`JOB-01`)
- Cron `*/5 * * * *` (`Asia/Ho_Chi_Minh`), grace period `30` phút (`OVERDUE_GRACE_MINUTES`).
- `POST /api/appointment-orders/flag-overdue` (`Admin`): `{ date?, includePastDates?, graceMinutes? }`.
