# Shared Room Queue (Subtask), Cage Grid Layout (2 Zones), Doctor Queue Workload & Overdue 30m

## 1. Rooms (`/api/rooms`) — Dành cho Subtask (Đã bỏ `roomType`, dùng `staffIds` & `serviceIds`)
- `GET /api/rooms?status=Active|Inactive&allowedRole=Groomer|Veterinarian&staffId=&serviceId=&search=`
  - Auth: `Admin`, `Receptionist`, `Veterinarian`, `Groomer`
  - Response `200`: `{ message, data: Room[] }` (`code: "RM-XXXXXX"`, `name`, `allowedRole`, `staffIds` (populated), `serviceIds` (populated), `status`)
- `GET /api/rooms/:id` (`Admin`, `Receptionist`, `Veterinarian`, `Groomer`): xem chi tiết 1 phòng kèm danh sách nhân sự & dịch vụ đã populate.
- `POST /api/rooms` (`Admin`): `{ name, staffIds?: ObjectId[], serviceIds?: ObjectId[], allowedRole?: "Groomer"|"Veterinarian"|null, status? }` → `201` | `400` | `404` | `409` duplicate name
- `PATCH /api/rooms/:id` (`Admin`): `{ name?, staffIds?, serviceIds?, allowedRole?, status? }` → `200` | `400` | `404` | `409`
- `PATCH /api/rooms/:id/status` (`Admin`): `{ status: "Active" | "Inactive" }` → `200` | `409` nếu còn `SubtaskRequest` `Pending`/`InProgress`
- Quy tắc mở rộng phòng:
  - 2 phòng mặc định (`Grooming Room`, `Paraclinical Room`) có `staffIds: []` nên mở cho toàn bộ `Groomer`/`Veterinarian` (nếu không dùng chỉ cần tắt `Inactive`).
  - Phòng mới tạo có truyền `staffIds` (> 0): **chỉ** nhân sự nằm trong `staffIds` mới thấy hàng đợi và nhận việc (`claim`) của phòng đó.
  - Phòng có truyền `serviceIds` (> 0): khi Bác sĩ tạo Subtask với `serviceId` thuộc phòng đó (không cần truyền `roomId`), BE tự định tuyến thẳng vào phòng đó.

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
- `POST /api/cages` (`Admin`): `{ label, size, zone, gridRow, gridCol, maxWeightKg?, isIsolated? }` → `201` (luôn tự set `status: "Available"`, chặn `400` nếu cố gửi `status` khác `Available`) | `409` trùng `label` hoặc `(zone, isIsolated, gridRow, gridCol)`.
- `PATCH /api/cages/:id` (`Admin`): chặn `400` nếu gửi `status` (không cho sửa thủ công `Available`/`Occupied`; hệ thống tự đổi khi gán/trả chuồng); chặn `409` sửa cấu trúc/tọa độ khi `status === 'Occupied'`.
- `DELETE /api/cages/:id` (`Admin`): xóa mềm (`status: 'Deleted'`, `deletedAt`) — bảo toàn lịch sử kiểm toán (`BR-22`), nhả nhãn & tọa độ lưới để tái sử dụng, ẩn khỏi danh sách/layout và tự gỡ `reservedCageId` khỏi đơn `Booked`; chặn `409` nếu đang `Occupied` hoặc còn lưu giữ/nội trú mở.
- `GET /api/cages/layout` (`Admin`, `Receptionist`, `Veterinarian`, `Groomer`):
  - Response `200`: `{ success: true, data: { totalCages, zones: { holding, inpatient }, cages } }`
  - Mỗi khu (`holding` và `inpatient`) có dạng:
    `{ maxRow, maxCol, cages, normal: { maxRow, maxCol, cages }, isolated: { maxRow, maxCol, cages } }`.
  - Chuồng `Occupied` có thêm `activeAssignment: { assignmentId, orderId, orderCode, assignedAt, pet }`.

## 5. Staff Queue Workload (`/api/users/staff`) — Áp dụng cho cả `Veterinarian` và `Groomer`
- `GET /api/users/staff?role=Veterinarian|Groomer&includeWorkload=true` (hoặc Lễ tân gọi kèm `role`/`serviceId`) → thêm `workload` (`inProgressCount`, `waitingCount`, `totalActiveCount`, `estimatedWaitMinutes`, `workloadStatus`: `'Free'|'InExam'|'Busy'`), sort nhân sự rảnh nhất lên đầu.
- `GET /api/users/staff/:staffId/queue` (`Receptionist`, `Admin`) → `{ message, data: { staff, workload, items } }` (hỗ trợ cả `Veterinarian` và `Groomer`; trả `400` nếu không phải 2 vai trò này).

## 6. Overdue Job after 30 Minutes (`JOB-01`)
- Cron `*/5 * * * *` (`Asia/Ho_Chi_Minh`), grace period `30` phút (`OVERDUE_GRACE_MINUTES`).
- `POST /api/appointment-orders/flag-overdue` (`Admin`): `{ date?, includePastDates?, graceMinutes? }`.
