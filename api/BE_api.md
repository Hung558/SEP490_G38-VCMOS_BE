# 🐾 Tổng Hợp Toàn Bộ API Backend — VCMOS (`http://localhost:9999`)

> **Mẹo sử dụng nhanh trên VS Code:**
> - Bấm **`Ctrl + Shift + V`** để mở chế độ **Markdown Preview** nhìn bảng biểu và khối JSON cực dễ đọc.
> - Di chuột vào góc phải mỗi khối JSON để bấm nút **Copy** dán thẳng vào Postman.
> - Với các API có ghi **🔒 Cần Bearer Token**: Vào tab **Authorization** trên Postman → chọn **Bearer Token** → dán chuỗi `token` lấy từ API Đăng nhập.

---

## 📌 Mục Lục Nhanh

1. [Xác Thực (`Auth` — `/api/auth`)](#1--xác-thực-auth--apiauth)
2. [Hồ Sơ Cá Nhân, OTP & Nhân Sự (`Users` — `/api/users`)](#2--hồ-sơ-cá-nhân-otp--nhân-sự-users--apiusers)
3. [Hồ Sơ Thú Cưng (`Pets` — `/api/pets`)](#3--hồ-sơ-thú-cưng-pets--apipets)
4. [Quản Trị Tài Khoản Nhân Sự & Người Dùng (`Admin` — `/api/admin/users`)](#4--quản-trị-tài-khoản-nhân-sự--người-dùng-admin--apiadminusers)
5. [Quản Lý Danh Mục Dịch Vụ & Bảng Giá (`Services` — `/api/services`)](#5--quản-lý-danh-mục-dịch-vụ--bảng-giá-services--apiservices)
6. [Quản Lý Sản Phẩm, Thuốc & Vật Tư (`Products` — `/api/products`)](#6--quản-lý-sản-phẩm-thuốc--vật-tư-products--apiproducts)
7. [Quản Lý Chuồng Nuôi & Phân Công Chuồng (`Cages` — `/api/cages` & `/api/cage-assignments`)](#7--quản-lý-chuồng-nuôi--phân-công-chuồng-cages--apicages--apicage-assignments)
8. [Đặt Lịch Hẹn Online & Lễ Tân Check-in (`Appointments` — `/api/appointment-orders` & `/api/appointment-services`)](#8--đặt-lịch-hẹn-online--lễ-tân-check-in-appointments)
9. [Bác Sĩ & Groomer Nhận Ca, Tra Cứu & Giải Phóng Chuồng (`Work Queue` — `/api/appointment-services/my-queue` & `/api/cage-assignments`)](#9--bác-sĩ--groomer-nhận-ca-tra-cứu--giải-phóng-chuồng-work-queue)
10. [Bác Sĩ Khám Lâm Sàng, Ghi Bệnh Án Chuẩn SOAP & Kê Đơn Thuốc (`Medical Records` — `/api/medical-records`)](#10--bác-sĩ-khám-lâm-sàng-ghi-bệnh-án-chuẩn-soap--kê-đơn-thuốc-medical-records--apimedical-records)
11. [Sub-task Cận Lâm Sàng & Dịch Vụ Phụ (`Sub-task Requests` — `/api/subtask-requests`)](#11--sub-task-cận-lâm-sàng--dịch-vụ-phụ-sub-task-requests--apisubtask-requests)
12. [Lịch Báo Bận 3 Ca Theo Cơ Chế Blacklist (`Staff Schedules` — `/api/staff-schedules`)](#12--lịch-báo-bận-3-ca-theo-cơ-chế-blacklist-staff-schedules--apistaff-schedules)
13. [Hóa Đơn Tổng Hợp & Thanh Toán Tiền Mặt / VNPay (`Invoices` — `/api/invoices`)](#13--hóa-đơn-tổng-hợp--thanh-toán-tiền-mặt--vnpay-invoices--apiinvoices)
14. [Thống Kê & Báo Cáo Dashboard (`Reports` — `/api/reports`)](#14--thống-kê--báo-cáo-dashboard-reports--apireports)
15. [Cộng Đồng & Kiểm Duyệt Nội Dung (`Community` — `/api/community-posts` & `/api/admin/community`)](#15--cộng-đồng--kiểm-duyệt-nội-dung-community--apicommunity-posts--apiadmincommunity)
16. [Trợ Lý AI Đánh Giá Sức Khỏe Tham Khảo (`AI Assessments` — `/api/ai-assessments`)](#16--trợ-lý-ai-đánh-giá-sức-khỏe-tham-khảo-ai-assessments--apiai-assessments)

---

## 1. 🔐 Xác Thực (`Auth` — `/api/auth`)

### 1.1. Đăng ký tài khoản (`PetOwner`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/auth/register`
- **Auth**: 🌐 Công khai (Không cần token)
- **Body (`JSON`)**:
  ```json
  {
    "fullName": "Test User",
    "phone": "0911111111",
    "email": "test@mail.com",
    "password": "12345678"
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Tạo tài khoản `PetOwner` thành công (tự sinh mã `USR-XXXXXX`).
  - `409 Conflict`: Bấm Send lần 2 sẽ báo trùng số điện thoại hoặc email.

---

### 1.2. Đăng nhập (bằng SĐT hoặc Email)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/auth/login`
- **Auth**: 🌐 Công khai (Không cần token)
- **Body (`JSON`)**:
  ```json
  {
    "identifier": "0911111111",
    "password": "12345678"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ token, user }`. 👉 **Copy chuỗi `token` này để dùng cho các API bên dưới.**
  - `401 Unauthorized`: Sai SĐT/email hoặc mật khẩu.
  - `403 Forbidden`: 
    - Tài khoản đang bị khóa (`Locked`) hoặc ngừng hoạt động (`Inactive`).
    - Nhập sai mật khẩu 5 lần liên tiếp sẽ bị tạm khóa 30 phút theo **`BR-03`** (`MSG12`).

---

### 1.3. Đăng xuất
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/auth/logout`
- **Auth**: 🔒 Cần Bearer Token (Mọi role)
- **Body**: Không cần
- **Kết quả mong đợi**:
  - `200 OK`: Đăng xuất thành công.
  - `401 Unauthorized`: Chưa gắn token.

---

## 2. 👤 Hồ Sơ Cá Nhân, OTP & Nhân Sự (`Users` — `/api/users`)

### 2.1. Xem thông tin cá nhân của chính mình
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/users/me`
- **Auth**: 🔒 Cần Bearer Token (Mọi role)
- **Kết quả mong đợi**:
  - `200 OK`: Trả về thông tin `user` (`code`, `fullName`, `phone`, `email`, `isEmailVerified`, `role`, `status`, `createdAt`), không có `passwordHash`.

---

### 2.2. Cập nhật thông tin cá nhân của chính mình
- **Method**: `PUT`
- **URL**: `http://localhost:9999/api/users/me`
- **Auth**: 🔒 Cần Bearer Token (Mọi role)
- **Body (`JSON`)**:
  ```json
  {
    "fullName": "Test User Mới",
    "phone": "0911111111",
    "email": "test@mail.com"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Trả về thông tin `user` đã cập nhật (nếu đổi sang email mới thì `isEmailVerified` tự động về `false`).

---

### 2.3. Gửi mã OTP xác thực Email
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/users/me/email/send-otp`
- **Auth**: 🔒 Cần Bearer Token
- **Body**: Không cần
- **Kết quả mong đợi**:
  - `200 OK`: Gửi mã OTP 6 số về Gmail (hoặc trả kèm `devToken` khi chưa cấu hình SMTP).

---

### 2.4. Xác nhận mã OTP để xác thực Email
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/users/me/email/verify`
- **Auth**: 🔒 Cần Bearer Token
- **Body (`JSON`)**:
  ```json
  {
    "otp": "123456"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Xác thực email thành công (`user.isEmailVerified = true`).

---

### 2.5. Gửi mã OTP đổi mật khẩu (khi đang đăng nhập)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/users/me/password/send-otp`
- **Auth**: 🔒 Cần Bearer Token (Yêu cầu tài khoản đã xác thực email)
- **Body**: Không cần
- **Kết quả mong đợi**:
  - `200 OK`: Mã OTP đổi mật khẩu được gửi về Gmail.

---

### 2.6. Đổi mật khẩu bằng mã OTP (khi đang đăng nhập)
- **Method**: `PUT`
- **URL**: `http://localhost:9999/api/users/me/password`
- **Auth**: 🔒 Cần Bearer Token
- **Body (`JSON`)**:
  ```json
  {
    "otp": "123456",
    "currentPassword": "12345678",
    "newPassword": "newpassword123"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Đổi mật khẩu thành công.

---

### 2.7. Quên mật khẩu — Bước 1: Gửi mã OTP về Email đã xác thực
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/users/forgot-password`
- **Auth**: 🌐 Công khai
- **Body (`JSON`)**:
  ```json
  {
    "email": "test@mail.com"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Mã OTP khôi phục mật khẩu được gửi về Gmail (nếu email chưa xác thực sẽ trả `400`).

---

### 2.8. Quên mật khẩu — Bước 2: Đặt lại mật khẩu mới bằng OTP
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/users/reset-password`
- **Auth**: 🌐 Công khai
- **Body (`JSON`)**:
  ```json
  {
    "email": "test@mail.com",
    "token": "123456",
    "password": "resetpassword123"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Đặt lại mật khẩu thành công.

---

### 2.9. Xem danh sách Bác sĩ / Groomer khả dụng (`GET /api/users/staff`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/users/staff?serviceId=<id_dich_vu>&date=2026-11-20&shift=MORNING&status=Active&page=1&limit=10`
- **Auth**: 🔒 Cần Bearer Token (Mọi role đã đăng nhập)
- **Query tùy chọn**:
  - `serviceId`: Tự động lọc đúng vai trò được phép làm dịch vụ đó (`Service.requiredRole`: `Veterinarian` hoặc `Groomer`)
  - `role`: `Veterinarian` hoặc `Groomer`
  - `status`: `Active` (mặc định), `Inactive`, `Locked`
  - `search`: Tìm theo họ tên, mã `code`, SĐT
  - `date` (hoặc `workDate`): Ngày cần điều phối (`YYYY-MM-DD`); tự động ẩn các nhân sự đang báo bận trong `StaffSchedule` tại ca tương ứng
  - `shift`: Ca làm việc `MORNING` | `AFTERNOON` | `EVENING` (hoặc truyền `time=HH:mm` để BE tự suy ra ca; nếu không truyền ca khi lọc ngày hôm nay thì BE lấy ca theo giờ hiện tại)
  - `page`, `limit`: Phân trang
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ items, pagination }` gồm các nhân sự đang khả dụng (mặc định sẵn sàng nếu không có bản ghi báo bận).

---

## 3. 🐶 Hồ Sơ Thú Cưng (`Pets` — `/api/pets`)

| Method | Endpoint | Quyền | Mô tả nhanh |
| :--- | :--- | :--- | :--- |
| `GET` | `http://localhost:9999/api/pets` | 🔒 `PetOwner` | Xem danh sách thú cưng của chính mình |
| `GET` | `http://localhost:9999/api/pets/:id` | 🔒 `PetOwner`, Nhân sự PK | Xem chi tiết 1 thú cưng (Chủ nuôi xem của mình, Nhân sự PK xem mọi thú cưng) |
| `GET` | `http://localhost:9999/api/pets/:petId/timeline?type=All&status=&from=&to=&page=1&limit=20` | 🔒 `PetOwner` (chủ sở hữu), Nhân sự PK | Dòng thời gian thú cưng hợp nhất (`UC-13`, `SCR-08`, `BR-23`): gộp lịch hẹn, bệnh án SOAP, Sub-task, Grooming Note, nội trú + nhật ký, chuồng, bài chia sẻ & hoá đơn (ẩn hoá đơn với Vet/Groomer) |
| `POST` | `http://localhost:9999/api/pets` | 🔒 `PetOwner` | Thêm thú cưng mới (`multipart/form-data` hoặc `JSON`, tự sinh `PET-XXXXXX`) |
| `PUT` | `http://localhost:9999/api/pets/:id` | 🔒 `PetOwner` | Cập nhật thông tin / ảnh thú cưng của mình |
| `DELETE` | `http://localhost:9999/api/pets/:id` | 🔒 `PetOwner` | Xóa mềm thú cưng (`status: 'Deleted'`) |

**Body mẫu khi tạo/sửa thú cưng (`POST /api/pets`)**:
```json
{
  "name": "Milo",
  "species": "Dog",
  "breed": "Poodle",
  "coatColor": "Brown",
  "dob": "2023-05-01",
  "weight": 5.2,
  "notes": "Dị ứng hải sản"
}
```

---

## 4. 🛡️ Quản Trị Tài Khoản Nhân Sự & Người Dùng (`Admin` — `/api/admin/users`)
*(Tài liệu test từng bước: [admin-quan-tri-tai-khoan.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/admin-quan-tri-tai-khoan.md))*

### 4.1. Xem danh sách, lọc & tìm kiếm tài khoản (`UC-60`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/admin/users?role=Veterinarian&status=Active&search=0977111222`
- **Auth**: 🔒 Chỉ `Admin`
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ users: [...] }` (sắp xếp mới nhất lên đầu, không có `passwordHash`).

---

### 4.2. Xem chi tiết 1 tài khoản (`SCR-32`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/admin/users/:id`
- **Auth**: 🔒 Chỉ `Admin`
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ user }` (Nếu tài khoản đó là `PetOwner` sẽ có thêm mảng `user.pets`).

---

### 4.3. Tạo tài khoản nhân sự mới (`UC-61` & `BR-24`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/admin/users`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "fullName": "BS Trần Minh",
    "phone": "0977111222",
    "email": "vet.minh@vcmos.vn",
    "password": "password123",
    "role": "Veterinarian"
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Tự sinh mã `USR-XXXXXX`, `status: "Active"`. (`role` chỉ nhận `Receptionist`, `Veterinarian`, `Groomer`).
  - `409 Conflict`: Trùng SĐT hoặc email.

---

### 4.4. Cập nhật họ tên & điều chuyển vai trò nhân sự (`SCR-32`)
- **Method**: `PUT`
- **URL**: `http://localhost:9999/api/admin/users/:id`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "fullName": "Trần Minh (Groomer)",
    "role": "Groomer"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Cập nhật họ tên và `role` nhân sự (SĐT và Email là định danh cá nhân nên không sửa qua API này).

---

### 4.5. Khóa / Mở khóa tài khoản (`UC-62`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/admin/users/:id/status`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "status": "Locked"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Nhận `"Active"` hoặc `"Locked"`. Tài khoản bị `Locked` sẽ bị chặn đăng nhập (`403`). Admin không thể tự khóa chính mình (`400`).

---

### 4.6. Xóa tài khoản (Kiểm tra quy tắc cấm xóa vật lý `BR-22`)
- **Method**: `DELETE`
- **URL**: `http://localhost:9999/api/admin/users/:id`
- **Auth**: 🔒 Chỉ `Admin`
- **Kết quả mong đợi**:
  - `403 Forbidden`: Chặn xóa vật lý theo `BR-22`, hướng dẫn sử dụng chức năng khóa tài khoản.

---

## 5. 🩺 Quản Lý Danh Mục Dịch Vụ & Bảng Giá (`Services` — `/api/services`)
*(Tài liệu test từng bước: [admin-quan-ly-dich-vu.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/admin-quan-ly-dich-vu.md))*

### 5.1. Xem danh sách, lọc & tìm kiếm dịch vụ (`UC-01` & `UC-66`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/services?category=Examination&status=Active&search=tổng quát`
- **Auth**: 🌐 Công khai (Không cần token)
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ services: [...] }`.
  - `category` nhận: `Examination`, `Vaccination`, `Grooming`, `Paraclinical`, `Inpatient`.
  - `status` nhận: `Active`, `Inactive`.

---

### 5.2. Xem chi tiết 1 dịch vụ theo ID
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/services/:id`
- **Auth**: 🌐 Công khai
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ service }`.

---

### 5.3. Admin tạo dịch vụ mới (`UC-66` & `BR-24`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/services`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "name": "Khám tổng quát chuyên sâu",
    "category": "Examination",
    "requiredRole": "Veterinarian",
    "defaultDuration": 30,
    "basePrice": 150000,
    "description": "Khám lâm sàng toàn diện cho thú cưng"
  }
  ```
  *(Lưu ý: `requiredRole` là `"Veterinarian"` hoặc `"Groomer"`; nếu không truyền, BE tự mặc định `"Groomer"` cho `Grooming` và `"Veterinarian"` cho các danh mục còn lại).*
- **Kết quả mong đợi**:
  - `201 Created`: Tự sinh mã `SRV-XXXXXX` bất biến, `status: "Active"`. (`defaultDuration` là số nguyên `5–480` phút; `basePrice >= 0`).
  - `409 Conflict`: Trùng tên dịch vụ trong cùng `category`.

---

### 5.4. Admin cập nhật thông tin dịch vụ (`UC-66`)
- **Method**: `PUT`
- **URL**: `http://localhost:9999/api/services/:id`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "name": "Khám tổng quát chuyên sâu (Gói tiêu chuẩn)",
    "category": "Examination",
    "requiredRole": "Veterinarian",
    "defaultDuration": 45,
    "basePrice": 180000,
    "description": "Cập nhật thời lượng 45 phút và giá niêm yết mới"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Cập nhật thành công, giữ nguyên mã `SRV-XXXXXX`.

---

### 5.5. Admin tạm ngưng / kích hoạt lại dịch vụ (`UC-66`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/services/:id/status`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "status": "Inactive"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Chuyển trạng thái giữa `"Active"` và `"Inactive"`.

---

### 5.6. Admin xóa dịch vụ (Kiểm tra quy tắc cấm xóa vật lý `SCR-29` & `BR-16`)
- **Method**: `DELETE`
- **URL**: `http://localhost:9999/api/services/:id`
- **Auth**: 🔒 Chỉ `Admin`
- **Kết quả mong đợi**:
  - `403 Forbidden`: Chặn xóa vật lý để bảo toàn đơn hẹn và hóa đơn cũ.

---

## 6. 💊 Quản Lý Sản Phẩm, Thuốc & Vật Tư (`Products` — `/api/products`)
*(Tài liệu test từng bước: [admin-quan-ly-san-pham.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/admin-quan-ly-san-pham.md))*

### 6.1. Xem danh sách, lọc, tìm kiếm & phân trang sản phẩm
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/products?category=Medicine&status=Active&search=Amoxicillin&page=1&limit=20`
- **Auth**: 🌐 Công khai (Không cần token)
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ success: true, data: { items, total, page, limit, totalPages } }`.
  - `category` nhận: `Medicine`, `Vaccine`, `Retail`.

---

### 6.2. Xem chi tiết 1 sản phẩm theo ID
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/products/:id`
- **Auth**: 🌐 Công khai
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ success: true, data: product }`.

---

### 6.3. Admin tạo sản phẩm mới (`UC-67` & `BR-24`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/products`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "name": "Amoxicillin 250mg",
    "category": "Medicine",
    "unit": "Viên",
    "unitPrice": 5000
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Tự sinh mã `PRD-XXXXXX`, `status: "Active"`. *(Lưu ý: Không truyền `code` hoặc `status` vào body).*
  - `409 Conflict`: Trùng cặp `{ name, unit }`.

---

### 6.4. Admin cập nhật thông tin sản phẩm
- **Method**: `PUT`
- **URL**: `http://localhost:9999/api/products/:id`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "name": "Amoxicillin 250mg (Nhập khẩu)",
    "unitPrice": 6500
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Cập nhật thành công.

---

### 6.5. Admin tạm ngưng (`inactivate`) hoặc kích hoạt (`activate`) sản phẩm
- **Tạm ngưng (`Inactive`)**:
  - **Method**: `PATCH`
  - **URL**: `http://localhost:9999/api/products/:id/inactivate`
  - **Auth**: 🔒 Chỉ `Admin`
- **Kích hoạt lại (`Active`)**:
  - **Method**: `PATCH`
  - **URL**: `http://localhost:9999/api/products/:id/activate`
  - **Auth**: 🔒 Chỉ `Admin`

---

## 7. 🏠 Quản Lý Chuồng Nuôi & Phân Công Chuồng (`Cages` — `/api/cages` & `/api/cage-assignments`)
*(Tài liệu test từng bước: [quan-ly-chuong-va-phan-cong-chuong.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/quan-ly-chuong-va-phan-cong-chuong.md))*

### 7.1. Admin tạo chuồng nuôi mới (`SCR-30`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/cages`
- **Auth**: 🔒 Chỉ `Admin`
- **Body (`JSON`)**:
  ```json
  {
    "label": "A-101",
    "size": "M",
    "zone": "Holding",
    "isIsolated": false
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Tạo chuồng với `status: "Available"`. (`size` nhận `S`, `M`, `L`, `XL`; `zone` nhận `Holding`, `InpatientWard`). Trùng `label` trả `409`.

---

### 7.2. Xem danh sách & lọc chuồng nuôi (`Admin`, `Receptionist`, `Veterinarian`, `Groomer`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/cages?status=Available&size=M&isIsolated=false&page=1&limit=20`
- **Auth**: 🔒 `Admin`, `Receptionist`, `Veterinarian` hoặc `Groomer`
- **Kết quả mong đợi**:
  - `200 OK`: Trả về danh sách chuồng có phân trang.

---

### 7.3. Xem chi tiết 1 chuồng & Cập nhật chuồng
- **Xem chi tiết (`Admin` / `Receptionist` / `Veterinarian` / `Groomer`)**:
  - `GET http://localhost:9999/api/cages/:id`
- **Cập nhật chuồng (Chỉ `Admin`)**:
  - `PATCH http://localhost:9999/api/cages/:id`
  - **Body (`JSON`)**:
    ```json
    {
      "size": "L",
      "isIsolated": true
    }
    ```

---

### 7.4. Xếp chuồng cho đơn lịch hẹn (`POST /api/cage-assignments` — `SCR-23`, `BR-10`, `UC-27`, `UC-29`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/cage-assignments`
- **Auth**: 🔒 `Receptionist`, `Veterinarian` hoặc `Groomer`
- **Body (`JSON`)**:
  ```json
  {
    "cageId": "<id_chuồng_đang_Available>",
    "orderId": "<id_đơn_lịch_hẹn>"
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Xếp chuồng thành công, chuồng tự động chuyển sang `"Occupied"`.
  - `400 Bad Request`: Kích thước chuồng không đủ tải trọng theo cân nặng thú cưng (S $\le$ 5kg, M $\le$ 15kg, L $\le$ 30kg, XL > 30kg) hoặc không khớp cờ cách ly (**`BR-11`**).
  - `409 Conflict`: Chuồng không ở trạng thái `Available` hoặc đã có phân công đang hoạt động.

---

### 7.5. Xem danh sách & chi tiết phân công chuồng
- **Xem danh sách**: `GET http://localhost:9999/api/cage-assignments?active=true` (🔒 `Receptionist`, `Veterinarian` hoặc `Groomer`)
- **Xem chi tiết**: `GET http://localhost:9999/api/cage-assignments/:id` (🔒 `Receptionist`, `Veterinarian` hoặc `Groomer`)

---

## 8. 📅 Đặt Lịch Hẹn Online & Lễ Tân Check-in (`Appointments`)
*(Tài liệu test từng bước: [dat-lich-online-va-le-tan-check-in.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/dat-lich-online-va-le-tan-check-in.md))*

### 8.1. `PetOwner` đặt lịch hẹn Online trọn gói kèm dịch vụ (Khuyên dùng — `SCR-12`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/appointment-services/online-booking`
- **Auth**: 🔒 Chỉ `PetOwner`
- **Body (`JSON`)**:
  ```json
  {
    "petId": "<id_thú_cưng_của_bạn>",
    "date": "2026-11-15",
    "slotStart": "09:00",
    "note": "Bé hơi nhát, nhờ bác sĩ khám nhẹ nhàng",
    "services": [
      {
        "serviceId": "<id_dịch_vụ_Active>"
      }
    ]
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Tạo đơn hẹn mã `APT-XXXXXX` (`derivedStatus: "Booked"`, `isOnline: true`), tạo danh sách dịch vụ đi kèm (`sequenceNo: 1, 2...`), tự động giữ 1 chuồng phù hợp cân nặng thú cưng theo **đúng ngày hẹn** vào `reservedCageId` (populate kèm `label`, `size`, `maxWeightKg`, `zone`, `isIsolated`, `status` và trả thêm field `cage`) nhưng **chưa đổi** `Cage.status` sang `"Occupied"` để không chặn các ngày khác, đồng thời gửi email thông báo cho các Lễ tân đang `Active`.
    - Nếu có gửi `slotStart` (ví dụ `"09:00"` hoặc ca tối `"19:00"`, nằm trong giờ làm việc `08:00` – `21:00`): BE tự động cộng nối tiếp thời lượng `defaultDuration` của từng dịch vụ (mặc định 30 phút nếu trống) để tính `scheduledStart`, `scheduledEnd` cho từng dịch vụ và `slotEnd` cho đơn tổng.
  - `400 Bad Request`: `slotStart` sai định dạng `HH:mm`, nằm ngoài khung giờ `08:00` – `21:00`, ở trong quá khứ (nếu đặt ngày hôm nay), hoặc tổng thời lượng dịch vụ vượt quá giờ đóng cửa `21:00`.
  - `409 Conflict`: Thú cưng đã có lịch hẹn trong ngày đã chọn, hoặc hết chuồng phù hợp cân nặng trống trong ngày đó.

*(Lưu ý: Nếu muốn tách rời 2 bước thì gọi `POST /api/appointment-orders/online` tạo đơn trước, sau đó gọi `POST /api/appointment-services/online` để thêm từng dịch vụ).*

---

### 8.2. `PetOwner` xem danh sách & chi tiết lịch hẹn Online của mình (`SCR-14`)
- **Xem danh sách lịch hẹn của tôi**:
  - **Method**: `GET`
  - **URL**: `http://localhost:9999/api/appointment-orders/me?status=Booked&from=2026-11-01&to=2026-11-30&page=1&limit=10`
  - **Auth**: 🔒 Chỉ `PetOwner`
- **Xem chi tiết 1 lịch hẹn (kèm mảng `services` đã đặt)**:
  - **Method**: `GET`
  - **URL**: `http://localhost:9999/api/appointment-orders/me/:id`
  - **Auth**: 🔒 Chỉ `PetOwner`
- **Kết quả mong đợi**:
  - `200 OK`: Mỗi đơn trả về luôn có `cage` (ưu tiên chuồng đang nhốt thực tế khi đã Check-in, nếu chưa Check-in thì lấy từ chuồng giữ chỗ `reservedCageId`, đủ mã `label` + kích cỡ `size`), `reservedCageId`, `services` (mảng dịch vụ kèm `assignedStaffId`), và `currentService` (dịch vụ hiện tại ưu tiên `InProgress → Waiting → Booked → Done cuối`; trước khi Check-in thì `assignedStaffId` là `null`).

---

### 8.3. `Receptionist` / `Admin` xem toàn bộ danh sách lịch hẹn tại phòng khám (`SCR-16`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/appointment-orders?status=Booked&isOnline=true&from=2026-11-01&to=2026-11-30&page=1&limit=10`
- **Auth**: 🔒 `Receptionist` hoặc `Admin`
- **Query tùy chọn**: `status`, `isOnline`, `code`, `ownerId`, `petId`, `from`, `to`, `page`, `limit`.
- **Kết quả mong đợi**:
  - `200 OK`: Trả về danh sách đơn hẹn đã populate sẵn tên thú cưng (`petId.name`, `petId.weight`), họ tên + SĐT chủ nuôi (`ownerId.fullName`, `ownerId.phone`), thông tin chuồng (`cage`, `reservedCageId`), `services` và `currentService`.

---

### 8.4. `Receptionist` bấm Check-in khi khách đến phòng khám (`SCR-16`, `UC-22`, `BR-09`, `BR-11`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/appointment-orders/:id/check-in`
- **Auth**: 🔒 Chỉ `Receptionist`
- **Body (`JSON` gộp 3 trong 1: Chuồng + Ghi chú/Tình trạng ban đầu + Phân công nhân sự)**:
  ```json
  {
    "cageId": "<id_chuồng_tùy_chọn_nếu_muốn_đổi_khác_chuồng_đã_giữ>",
    "requiresIsolation": false,
    "note": "Ghi chú tiếp đón của lễ tân (tùy chọn)",
    "assignedStaffId": "<id_Bác_sĩ_hoặc_Groomer_nếu_gán_chung_cho_các_dịch_vụ>",
    "serviceAssignments": [
      {
        "appointmentServiceId": "<id_dịch_vụ>",
        "assignedStaffId": "<id_Bác_sĩ_hoặc_Groomer_tương_ứng>"
      }
    ]
  }
  ```
  *(Lưu ý: Nếu không truyền `cageId`, hệ thống mặc định cho thú cưng vào đúng chuồng `reservedCageId` đã giữ sẵn lúc đặt lịch. Có thể truyền `assignedStaffId` dùng chung khi đơn chỉ có 1 dịch vụ hoặc cùng nhóm vai trò, hoặc truyền `serviceAssignments` / `services` để gán riêng cho từng dịch vụ).*
- **Kết quả mong đợi**:
  - `200 OK`: 
    - Chuyển `derivedStatus` từ `"Booked"` sang **`"CheckedIn"`**, lưu `checkedInAt` và `note` (nếu truyền).
    - Tự động gán nhân sự cho dịch vụ (kiểm tra `Active` và khớp vai trò `Veterinarian` / `Groomer`), chuyển các dịch vụ đã có nhân sự sang **`"Waiting"`**, tự động cấp `queueNo` và ghi `enqueueAt`.
    - Kiểm tra tải trọng chuồng theo cân nặng thú cưng (`BR-11`: S $\le$ 5kg, M $\le$ 15kg, L $\le$ 30kg, XL > 30kg) và cờ cách ly (`requiresIsolation`), tạo `CageAssignment` và đổi `Cage.status` sang `"Occupied"`.
  - `400 Bad Request`: Chuồng chọn không đủ kích cỡ/không khớp cờ cách ly (`BR-11`), thiếu chuồng để Check-in, hoặc nhân sự không hợp lệ/sai vai trò dịch vụ.
  - `409 Conflict`: Nếu đơn hẹn đã check-in rồi, đang ở trạng thái khác `"Booked"`, hoặc chuồng vừa bị thú cưng khác chiếm.

---

### 8.5. `Receptionist` / `Admin` xem danh sách dịch vụ của 1 đơn hẹn (`GET /api/appointment-services`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/appointment-services?orderId=<id_đơn_lịch_hẹn>`
- **Auth**: 🔒 `Receptionist` hoặc `Admin`
- **Kết quả mong đợi**:
  - `200 OK`: Trả về danh sách các dịch vụ (`AppointmentService`) thuộc đơn hẹn đó, đã populate thông tin dịch vụ và nhân sự.

---

### 8.6. `Receptionist` phân công hoặc đổi Bác sĩ / Groomer cho dịch vụ sau Check-in (`SCR-16`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/appointment-services/:id/assign-staff`
- **Auth**: 🔒 Chỉ `Receptionist`
- **Body (`JSON`)**:
  ```json
  {
    "assignedStaffId": "<id_Bác_sĩ_hoặc_Groomer_đang_Active>"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Gán hoặc đổi `assignedStaffId` cho dịch vụ (dùng cho trường hợp đổi nhân sự hoặc gán nhân sự cho dịch vụ phát sinh thêm sau khi đã Check-in). Dịch vụ tự động chuyển `status` sang **`"Waiting"`**, tự động cấp số thứ tự hàng đợi `queueNo` và ghi nhận thời điểm `enqueueAt`.
  - `400 Bad Request`: Nếu đơn hẹn đang ở trạng thái `"Booked"` (chưa Check-in — phải phân công tại bước Check-in), hoặc nhân sự sai vai trò (`Service.requiredRole`) / không ở trạng thái `Active`.
  - `409 Conflict`: Nếu đơn/dịch vụ không còn ở trạng thái cho phép phân công hoặc nhân sự đã báo bận ca đó.

---

### 8.7. `Receptionist` / `Admin` tra cứu khách hàng theo SĐT tại quầy (`UC-20` — `SCR-18`)
*(Tài liệu test từng bước: [le-tan-tiep-nhan-khach-vang-lai-walk-in.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/le-tan-tiep-nhan-khach-vang-lai-walk-in.md))*

- **Method**: `GET`
- **URL**: `http://localhost:9999/api/appointment-orders/walk-in/customer-lookup?phone=0988777666`
- **Auth**: 🔒 `Receptionist` hoặc `Admin`
- **Kết quả mong đợi**:
  - `200 OK`:
    - Nếu SĐT đã tồn tại: trả về `{ found: true, customer, pets }` (gồm thông tin khách và danh sách thú cưng đang `Active`).
    - Nếu SĐT chưa có: trả về `{ found: false, customer: null, pets: [] }`.

---

### 8.8. `Receptionist` đăng ký khám vãng lai tại quầy (Walk-in — `UC-19`, `UC-21`, `BR-04`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/appointment-orders/walk-in`
- **Auth**: 🔒 Chỉ `Receptionist`
- **Body (`JSON`)**:
  ```json
  {
    "phone": "0988777666",
    "fullName": "Trần Thị Khách Vãng Lai",
    "petInfo": {
      "name": "Milo",
      "species": "Chó",
      "breed": "Poodle",
      "weight": 4.5,
      "coatColor": "Nâu đỏ"
    },
    "note": "Khách đưa bé đến khám trực tiếp tại quầy",
    "services": [
      {
        "serviceId": "<id_dịch_vụ_Active>",
        "assignedStaffId": "<id_Bác_sĩ_hoặc_Groomer_Active>",
        "isEmergency": false
      }
    ],
    "cageId": null
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`:
    - Nếu SĐT chưa có: tự động tạo tài khoản `PetOwner` ở trạng thái **`"Inactive"`** (`passwordHash: null`) theo **`BR-04`**.
    - Tạo thú cưng mới (`petInfo`) hoặc dùng lại thú cưng cũ (`petId`).
    - Tạo đơn hẹn `AppointmentOrder` với `isOnline: false`, **`derivedStatus: "CheckedIn"`** và `checkedInAt` ngay lập tức.
    - Dịch vụ có `assignedStaffId` tự động nhảy sang **`status: "Waiting"`** kèm `queueNo` và `enqueueAt`.

---

### 8.9. `PetOwner` / `Receptionist` hủy toàn bộ đơn lịch hẹn (`UC-18`, `BR-07`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/appointment-orders/:id/cancel`
- **Auth**: 🔒 `PetOwner` hoặc `Receptionist`
- **Body (`JSON`)**:
  ```json
  {
    "reason": "Bận việc đột xuất không đưa bé đi khám được"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Chuyển `derivedStatus` của đơn sang **`"Cancelled"`**, lưu `cancelReason`, `cancelledAt`, `cancelledBy` và tự động hủy tất cả dịch vụ chưa bắt đầu (`Booked`, `Waiting`) thuộc đơn đó (đồng thời rút khỏi hàng đợi nhân sự).
  - `400 Bad Request`: Không nhập lý do hủy hoặc lý do vượt quá 200 ký tự.
  - `403 Forbidden`: `PetOwner` cố hủy lịch hẹn của người khác.
  - `409 Conflict`: `PetOwner` tự hủy khi đã `CheckedIn` hoặc sát giờ hẹn `< 2 giờ` (`BR-07`), hoặc `Receptionist` hủy đơn đã có dịch vụ `InProgress` / `Done`.

---

### 8.10. `PetOwner` / `Receptionist` hủy lẻ 1 dịch vụ trong lịch hẹn (`UC-18`, `BR-07`, `BR-09`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/appointment-services/:id/cancel`
- **Auth**: 🔒 `PetOwner` hoặc `Receptionist`
- **Body (`JSON`)**:
  ```json
  {
    "reason": "Chỉ khám tổng quát, tạm hoãn dịch vụ tắm spa"
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`: Chuyển `status` của dịch vụ sang **`"Cancelled"`**, giải phóng `queueNo` / `enqueueAt`.
    - Nếu đơn vẫn còn dịch vụ khác chưa hủy: đơn giữ nguyên trạng thái `Booked` (hoặc chuyển sang `WaitOwner` nếu đơn đã `CheckedIn` và mọi dịch vụ còn lại đều đã `Done`).
    - Nếu toàn bộ dịch vụ trong đơn đều đã bị hủy: tự động chuyển `derivedStatus` của đơn sang **`"Cancelled"`**.
  - `400 Bad Request`: Không nhập lý do hủy hoặc vượt quá 200 ký tự.
  - `403 Forbidden`: `PetOwner` cố hủy dịch vụ trong đơn của người khác.
  - `409 Conflict`: Dịch vụ đã bắt đầu/hoàn tất hoặc vi phạm điều kiện thời gian `BR-07`.

---

## 9. 🩺 Bác Sĩ & Groomer Nhận Ca, Tra Cứu & Giải Phóng Chuồng (`Work Queue`)
*(Tài liệu test từng bước: [bac-si-va-groomer-nhan-ca-va-giai-phong-chuong.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/bac-si-va-groomer-nhan-ca-va-giai-phong-chuong.md))*

### 9.1. Bác sĩ / Groomer xem hàng đợi làm việc của mình (`GET /api/appointment-services/my-queue`)
*(Tài liệu chi tiết: [get-my-queue.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/appointment-services/get-my-queue.md))*

- **Method**: `GET`
- **URL**: `http://localhost:9999/api/appointment-services/my-queue?status=Waiting`
- **Auth**: 🔒 `Veterinarian` hoặc `Groomer`
- **Query tùy chọn**: `status` (Một trong: `Booked`, `Waiting`, `InProgress`, `Done`, `Cancelled`, `Overdue`. Nếu không truyền thì lấy tất cả).
- **Kết quả mong đợi**:
  - `200 OK`: Trả về danh sách dịch vụ được phân công cho nhân viên đang đăng nhập, tự động ưu tiên ca cấp cứu lên đầu (`isEmergency: -1`), sau đó theo số thứ tự hàng đợi `queueNo` và thời điểm xếp hàng `enqueueAt` tăng dần. Đã populate chi tiết đơn hẹn `orderId` (kèm thú cưng và chủ nuôi) và dịch vụ `serviceId`.
  - `400 Bad Request`: `status` không hợp lệ.
  - `403 Forbidden`: Người dùng không có role `Veterinarian` hoặc `Groomer`.

---

### 9.2. Bác sĩ / Groomer tra cứu vị trí chuồng của thú cưng theo đơn hẹn (`GET /api/cage-assignments/order/:orderId`)
*(Tài liệu chi tiết: [get-cage-assignment-by-order.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/cage-assignments/get-cage-assignment-by-order.md))*

- **Method**: `GET`
- **URL**: `http://localhost:9999/api/cage-assignments/order/:orderId`
- **Auth**: 🔒 `Veterinarian` hoặc `Groomer`
- **Kết quả mong đợi**:
  - `200 OK`: Trả về thông tin phân công chuồng đang mở (`releasedAt = null`) của đơn hẹn, populate thông tin chuồng `cageId` (đang ở trạng thái `Occupied`), nhãn chuồng `label` để bác sĩ đến đón bé vào phòng khám.
  - `404 Not Found`: Đơn hẹn này không xếp chuồng.

---

### 9.3. Bác sĩ / Groomer giải phóng chuồng lưu giữ (`PATCH /api/cage-assignments/:id/release`)
*(Tài liệu chi tiết: [release-cage-assignment.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/cage-assignments/release-cage-assignment.md))*

- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/cage-assignments/:id/release`
- **Auth**: 🔒 `Veterinarian` hoặc `Groomer`
- **Body**: Không cần body (`none`)
- **Kết quả mong đợi**:
  - `200 OK`: Ghi nhận `releasedAt` thành thời gian hiện tại và tự động chuyển chuồng `cageId.status` về trạng thái `"Available"` (trống).
  - `409 Conflict`: Chuồng này đã được giải phóng trước đó.

---

## 10. 📋 Bác Sĩ Khám Lâm Sàng, Ghi Bệnh Án Chuẩn SOAP & Kê Đơn Thuốc (`Medical Records` — `/api/medical-records`)
*(Đặc tả chi tiết cho FE: [medical-records.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/medical-records/medical-records.md) | Quy trình test: [bac-si-va-groomer-nhan-ca-va-giai-phong-chuong.md](file:///d:/FA_ki9_FU_Final/FINAL_GRADE/VCMOS_Project/VCMOS_BE/api/quy-trinh-cac-buoc-test/bac-si-va-groomer-nhan-ca-va-giai-phong-chuong.md))*

### 10.1. Bác sĩ bắt đầu ca khám (`POST /api/medical-records/service/:appointmentServiceId/start`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/medical-records/service/:appointmentServiceId/start`
- **Auth**: 🔒 Chỉ `Veterinarian` (đúng bác sĩ được phân công `assignedStaffId`)
- **Body**: Không cần (`none`)
- **Kết quả mong đợi**:
  - `200 OK`:
    - Kiểm tra thứ tự `sequenceNo` theo **`BR-12`** (nếu dịch vụ đứng trước trong cùng đơn hẹn chưa `Done` thì chặn `409`).
    - Tự động giải phóng chuồng chờ (nếu thú cưng đang nằm trong chuồng chờ lúc đợi khám) theo **`BR-10`**.
    - Chuyển dịch vụ khám sang **`InProgress`** (ghi nhận `dequeueAt`), chuyển đơn hẹn sang **`InProgress`**, và khởi tạo bản nháp (`Draft`) `MedicalRecord` (`imageUrls: []`).
    - **Tự động điền & khóa chữ `S` (`subjectiveNote`)**: BE tự copy nguyên văn ghi chú đơn khám từ `AppointmentOrder.note` vào `subjectiveNote` và khóa chỉ đọc đối với bác sĩ.
  - `403 Forbidden`: Không phải bác sĩ được phân công phụ trách ca khám này.
  - `409 Conflict`: Khách chưa Check-in hoặc dịch vụ đứng trước chưa hoàn thành (`BR-12`).

---

### 10.2. Bác sĩ lưu nháp bệnh án chuẩn SOAP, ảnh khám lâm sàng, cân nặng & kê đơn thuốc (`PUT /api/medical-records/service/:appointmentServiceId`)
- **Method**: `PUT`
- **URL**: `http://localhost:9999/api/medical-records/service/:appointmentServiceId`
- **Auth**: 🔒 Chỉ `Veterinarian` (đúng bác sĩ được phân công)
- **Content-Type**: Hỗ trợ cả `application/json` lẫn `multipart/form-data` (nếu gửi kèm ảnh mới qua trường `images` hoặc `image`, tối đa `10` ảnh JPG/PNG/WebP `<= 5MB/ảnh`).
- **Body (`JSON`)** *(chữ `S` `subjectiveNote` được giữ nguyên chỉ đọc, BE tự bỏ qua nếu gửi lên khi cập nhật)*:
  ```json
  {
    "objectiveNote": "Nhiệt độ 39.2 độ C, niêm mạc hồng nhạt",
    "assessment": "Viêm dạ dày ruột cấp nhẹ",
    "plan": "Uống kháng sinh 5 ngày, ăn thức ăn mềm, tái khám sau 7 ngày",
    "notes": "Theo dõi triệu chứng nôn tại nhà",
    "weight": 9.2,
    "imageUrls": ["https://res.cloudinary.com/.../anh-cu-giu-lai.jpg"],
    "prescriptions": [
      {
        "productId": "<id_thuốc_Active>",
        "dosage": "1 viên",
        "frequency": "2 lần/ngày sau ăn",
        "instructions": "Nghiền nhỏ trộn thức ăn mềm",
        "durationDays": 5
      }
    ]
  }
  ```
- **Quy tắc xử lý ảnh nhiều tấm (tối đa 10 ảnh/bệnh án):**
  - Khi gửi `multipart/form-data`, `prescriptions` và `imageUrls` truyền dạng `JSON.stringify(...)`, file ảnh mới truyền vào `images` (kiểm tra Magic Bytes).
  - Nếu gửi ảnh mới mà không truyền `imageUrls`: tự động giữ ảnh cũ và nối thêm ảnh mới.
  - Nếu truyền `imageUrls`: chỉ giữ đúng các URL cũ được chọn (chặn URL lạ ngoài bệnh án `400`), tự xóa ảnh cũ bị gỡ khỏi Cloudinary sau khi lưu DB.
- **Kết quả mong đợi**:
  - `200 OK`:
    - Lưu bản nháp (`status: "Draft"`) bệnh án SOAP kèm `imageUrls[]`, giữ nguyên `subjectiveNote` gốc từ tiếp nhận.
    - Nếu truyền `weight`: tự động cập nhật cân nặng mới nhất vào hồ sơ gốc của thú cưng (`Pet.weight`).
    - Kiểm tra danh sách thuốc kê đơn theo **`BR-16`** (chỉ cho phép thuốc đang `Active` / Còn hàng) và chụp snapshot `productNameSnapshot`, `unitSnapshot`.
  - `400 Bad Request`: Kê thuốc đang `Inactive` (hết hàng), sai Magic Bytes ảnh, quá 5MB/10 ảnh, hoặc URL lạ trong `imageUrls`.
  - `409 Conflict`: Bệnh án đã bị khóa (`Finalized` - **`BR-14`**).
  - `502 Bad Gateway`: Lỗi upload ảnh lên Cloudinary (tự xóa ảnh vừa upload dở).

---

### 10.3. Bác sĩ hoàn tất bệnh án SOAP & kết thúc ca khám (`POST /api/medical-records/service/:appointmentServiceId/complete`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/medical-records/service/:appointmentServiceId/complete`
- **Auth**: 🔒 Chỉ `Veterinarian` (đúng bác sĩ được phân công)
- **Content-Type**: Hỗ trợ cả `application/json` lẫn `multipart/form-data` (cùng field ảnh `images`/`imageUrls` như `PUT` — nếu gửi JSON không truyền `imageUrls`, hệ thống bảo toàn nguyên ảnh của bản nháp).
- **Body (`JSON`)** *(có thể gửi bổ sung O-A-P còn thiếu so với bản nháp và tùy chọn `waitingCageId`; chữ `S` giữ nguyên read-only)*:
  ```json
  {
    "objectiveNote": "Nhiệt độ 39.2 độ C, niêm mạc hồng nhạt",
    "assessment": "Viêm dạ dày ruột cấp nhẹ",
    "plan": "Uống kháng sinh 5 ngày, ăn thức ăn mềm, tái khám sau 7 ngày",
    "notes": "Theo dõi triệu chứng nôn tại nhà",
    "waitingCageId": null
  }
  ```
- **Kết quả mong đợi**:
  - `200 OK`:
    - Bắt buộc bác sĩ nhập đủ **O - A - P** theo **`BR-13`** (chữ **S** tự lấy từ kê khai tiếp nhận).
    - Chặn hoàn tất nếu vẫn còn chỉ định Cận lâm sàng (`SubtaskRequest`) ở trạng thái `Pending` hoặc `InProgress` (**`MSG26`**).
    - Theo **`BR-14`**: Giữ bệnh án ở trạng thái **`status: "Draft"`** khi bác sĩ vừa khám xong; chỉ khi Lễ tân thu tiền xong (`Invoice.paymentStatus = "Paid"`) thì bệnh án mới chuyển sang **`Finalized`** và khóa vĩnh viễn.
    - Chuyển trạng thái dịch vụ khám sang **`Done`**.
    - Nếu tất cả dịch vụ trong đơn hẹn đã hoàn tất: tự động chuyển `AppointmentOrder.derivedStatus` sang **`"WaitOwner"`** (Chờ chủ đón & thanh toán) theo **`BR-09`**.
    - Nếu truyền `waitingCageId`: tự động xếp thú cưng vào chuồng chờ đón theo **`BR-10`**.

---

### 10.4. Xem chi tiết bệnh án SOAP theo ca khám (`GET /api/medical-records/service/:appointmentServiceId`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/medical-records/service/:appointmentServiceId`
- **Auth**: 🔒 `Veterinarian`, `Groomer`, `Receptionist`, `Admin`, hoặc `PetOwner` (chỉ chủ sở hữu thú cưng đó theo **`BR-23`**)
- **Kết quả mong đợi**:
  - `200 OK`: Trả về chi tiết bệnh án SOAP kèm `imageUrls[]` (ảnh khám lâm sàng), đơn thuốc và thông tin bác sĩ khám.
  - `403 Forbidden`: `PetOwner` cố xem bệnh án của thú cưng người khác (**`BR-23`**).

---

### 10.5. Xem tiền sử bệnh lý của thú cưng (`GET /api/medical-records/pet/:petId` — `UC-32`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/medical-records/pet/:petId`
- **Auth**: 🔒 `Veterinarian`, `Groomer`, `Receptionist`, `Admin`, hoặc đúng `PetOwner` sở hữu thú cưng (**`BR-23`**)
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ pet, records }` (danh sách lịch sử các lần khám trước của thú cưng kèm `imageUrls[]` ảnh khám lâm sàng, sắp xếp từ mới nhất đến cũ nhất để bác sĩ mở **Medical History Drawer** tra cứu nhanh).

---

## 11. 🧪 Sub-task Cận Lâm Sàng & Dịch Vụ Phụ (`Sub-task Requests` — `/api/subtask-requests`)

### 11.1. Bác sĩ chính chỉ định cận lâm sàng / dịch vụ phụ (`POST /api/subtask-requests` — `UC-33`)
- **Method**: `POST`
- **URL**: `http://localhost:9999/api/subtask-requests`
- **Auth**: 🔒 Chỉ `Veterinarian` (đúng bác sĩ đang phụ trách ca khám chính ở trạng thái `InProgress`)
- **Body (`JSON`)**:
  ```json
  {
    "appointmentServiceId": "<id_AppointmentService_đang_InProgress>",
    "serviceId": "<id_dịch_vụ_tùy_chọn_để_kiểm_tra_requiredRole>",
    "assignedStaffId": "<id_Veterinarian_hoặc_Groomer_Active>",
    "taskType": "Xét nghiệm sinh hóa máu",
    "instructions": "Kiểm tra men gan ALT và ure trước khi kê đơn"
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Tạo Sub-task trạng thái `Pending`, trả về `{ message, data }` kèm thông tin thú cưng, đơn hẹn (`note`) và nhân sự liên quan.
  - `403 Forbidden`: Không phải bác sĩ được phân công phụ trách ca khám chính.
  - `409 Conflict`: Ca khám chính chưa ở trạng thái `InProgress` hoặc bệnh án đã khóa `Finalized`.

---

### 11.2. Nhân sự xem hàng đợi Sub-task được giao (`GET /api/subtask-requests/my-queue` — `SCR-24`, `UC-34`)
- **Method**: `GET`
- **URL**: `http://localhost:9999/api/subtask-requests/my-queue?status=Pending` *(query `status` tùy chọn: `Pending` | `InProgress` | `Completed`)*
- **Auth**: 🔒 `Veterinarian`, `Groomer`
- **Kết quả mong đợi**:
  - `200 OK`: Trả về danh sách các yêu cầu được giao cho chính mình.

---

### 11.3. Xem danh sách Sub-task của 1 ca khám / Xem chi tiết 1 Sub-task
- **Danh sách theo ca khám**: `GET http://localhost:9999/api/subtask-requests/service/:appointmentServiceId`
- **Chi tiết 1 yêu cầu**: `GET http://localhost:9999/api/subtask-requests/:id`
- **Auth**: 🔒 `Veterinarian`, `Groomer`, `Receptionist`, `Admin`, hoặc đúng `PetOwner` sở hữu thú cưng (**`BR-23`**)
- **Kết quả mong đợi**:
  - `200 OK`: Trả về `{ message, data }`.
  - `403 Forbidden`: `PetOwner` xem ca khám của thú cưng không phải của mình (**`BR-23`**).

---

### 11.4. Nhân sự nhận thực hiện Sub-task (`PATCH /api/subtask-requests/:id/start` — `UC-34`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/subtask-requests/:id/start`
- **Auth**: 🔒 `Veterinarian` hoặc `Groomer` (đúng người được phân công `assignedStaffId`)
- **Kết quả mong đợi**:
  - `200 OK`: Chuyển trạng thái từ `Pending` → `InProgress`.
  - `409 Conflict`: Sub-task không còn ở trạng thái `Pending`.

---

### 11.5. Nhân sự trả kết quả & hoàn tất Sub-task (`PATCH /api/subtask-requests/:id/complete` — `UC-34`)
- **Method**: `PATCH`
- **URL**: `http://localhost:9999/api/subtask-requests/:id/complete`
- **Auth**: 🔒 `Veterinarian` hoặc `Groomer` (đúng người được phân công `assignedStaffId`)
- **Body**: `multipart/form-data` *(nếu gửi kèm ảnh)* hoặc `JSON` *(nếu chỉ gửi chữ)* — bắt buộc có ít nhất `resultText` hoặc file `resultImage` (`JPEG/PNG/WebP`, tối đa 5MB):
  - `resultText`: `"ALT 42 U/L, Ure bình thường"`
  - `resultImage`: `<file ảnh kết quả xét nghiệm / X-quang / siêu âm>`
- **Kết quả mong đợi**:
  - `200 OK`: Upload ảnh lên Cloudinary (nếu có), lưu `resultText` / `resultImageUrl`, chuyển `status` → `Completed` và gán `completedAt`. Khi toàn bộ Sub-task của ca khám đã `Completed`, bác sĩ chính mới được hoàn tất ca khám chính (**`MSG26`**).

---

### 11.6. Bác sĩ chính hủy Sub-task khi còn `Pending` (`DELETE /api/subtask-requests/:id`)
- **Method**: `DELETE`
- **URL**: `http://localhost:9999/api/subtask-requests/:id`
- **Auth**: 🔒 Chỉ `Veterinarian` đã tạo yêu cầu (`requestedById`)
- **Kết quả mong đợi**:
  - `200 OK`: Xóa yêu cầu khi còn ở trạng thái `Pending` (tránh kẹt chốt chặn `MSG26` nếu chỉ định nhầm).
  - `409 Conflict`: Sub-task đã chuyển sang `InProgress` hoặc `Completed`.

---

## 12. 📅 Lịch Báo Bận 3 Ca Theo Cơ Chế Blacklist (`Staff Schedules` — `/api/staff-schedules`)

- **Quy ước 3 ca**: `MORNING` (`08:00–12:00`), `AFTERNOON` (`12:00–17:00`), `EVENING` (`17:00–21:00`). Nhân sự mặc định sẵn sàng nhận ca; chỉ lưu bản ghi khi báo bận.

### 12.1. Đăng ký báo bận (`POST /api/staff-schedules`)
- **Auth**: 🔒 `Veterinarian`, `Groomer` (tự báo cho mình), hoặc `Receptionist`, `Admin` (báo hộ qua `staffId`)
- **Body (`JSON`)**:
  ```json
  {
    "staffId": "<bắt_buộc_nếu_Lễ_tân_hoặc_Admin_báo_hộ>",
    "date": "2026-11-20",
    "shift": "MORNING",
    "reason": "Bận việc gia đình đột xuất"
  }
  ```
- **Kết quả mong đợi**:
  - `201 Created`: Trả về `{ message, data, warning, conflictingServices }`. Nếu nhân sự đang có ca `Waiting` / `InProgress` trong ngày/ca đó, BE vẫn tạo bản ghi và trả thêm chuỗi `warning` + mảng `conflictingServices` để giao diện cảnh báo đổi người.
  - `400 Bad Request`: Ngày ở trong quá khứ hoặc `shift` sai giá trị.
  - `409 Conflict`: Nhân sự đã báo bận đúng ca và ngày đó rồi.

### 12.2. Xem danh sách lịch báo bận (`GET /api/staff-schedules` & `GET /api/staff-schedules/me`)
- **URL**: `http://localhost:9999/api/staff-schedules?staffId=...&date=2026-11-20&shift=MORNING&from=2026-11-20&to=2026-11-27` *(hoặc `/api/staff-schedules/me` để Vet/Groomer xem lịch của chính mình)*
- **Auth**: 🔒 `Veterinarian`, `Groomer`, `Receptionist`, `Admin`

### 12.3. Hủy lịch báo bận (`DELETE /api/staff-schedules/:id`)
- **Auth**: 🔒 `Veterinarian`, `Groomer` (chỉ hủy của chính mình), `Receptionist`, `Admin`
- **Kết quả mong đợi**: `200 OK` — Xóa khỏi blacklist để nhân sự xuất hiện lại trên danh sách điều phối ca đó.

---

## 13. 💳 Hóa Đơn Tổng Hợp & Thanh Toán Tiền Mặt / VNPay (`Invoices` — `/api/invoices`)

### 13.1. Lễ tân lập hóa đơn tổng hợp (`POST /api/invoices` — `UC-45`, `SCR-20`)
- **Auth**: 🔒 Cần Bearer Token (`Receptionist`)
- **Body (`JSON`)**:
  ```json
  {
    "orderId": "<ID_đơn_hẹn_ở_trạng_thái_WaitOwner>",
    "inpatientRecordId": "<tùy_chọn_nếu_lập_cho_hồ_sơ_nội_trú_đã_Discharged>",
    "prescriptionQuantities": [
      { "productId": "<ID_thuốc_kê_đơn>", "quantity": 2 }
    ],
    "retailItems": [
      { "productId": "<ID_sản_phẩm_bán_lẻ_đang_Active>", "quantity": 1 }
    ]
  }
  ```
- **Lưu ý `prescriptionQuantities`**: Chấp nhận số nguyên `quantity` từ `0..999` (mặc định `0` nếu bỏ trống hoặc không truyền → hiểu là khách không mua thuốc tại phòng khám, không đưa vào hóa đơn). Còn `retailItems` vẫn bắt buộc `quantity` từ `1..99`.
- **Kết quả mong đợi**:
  - `201 Created`: Tự động gom dịch vụ đã `Done`, đơn thuốc trong `MedicalRecord` có `quantity >= 1`, số ngày nằm viện nội trú (`InpatientDay`) và sản phẩm bán lẻ (`Active`), chụp lại tên & đơn giá (`BR-16`), tự sinh mã `INV-XXXXXX` (`BR-24`) với `paymentStatus: "Unpaid"`.
  - `400 Bad Request`: Số lượng không hợp lệ (vd: chuỗi rỗng `""`, số âm, `retailItems` có `quantity = 0`) hoặc chọn sản phẩm đang `Inactive` (`BR-16` / `MSG27`).
  - `409 Conflict`: Đơn chưa `WaitOwner`, còn đợt nội trú `Admitted`, hoặc đơn đã có hóa đơn.

### 13.2. Thêm / bớt sản phẩm bán lẻ trước khi thanh toán (`PATCH /api/invoices/:id/items`)
- **Auth**: 🔒 Cần Bearer Token (`Receptionist`)
- **Body (`JSON`)**:
  ```json
  {
    "addItems": [{ "productId": "<ID_sản_phẩm_Active>", "quantity": 2 }],
    "removeItemIds": ["<ID_dòng_sản_phẩm_trong_items>"]
  }
  ```
- **Kết quả mong đợi**: `200 OK` — Cập nhật lại danh sách sản phẩm và tự động cộng lại `totalAmount` khi hóa đơn còn `Unpaid` (chặn xóa các dòng `Service` / `InpatientDay`).

### 13.3. Thanh toán Tiền mặt (`PATCH /api/invoices/:id/pay-cash` — `UC-46`)
- **Auth**: 🔒 Cần Bearer Token (`Receptionist`)
- **Body (`JSON`)**:
  ```json
  {
    "cashReceived": 500000
  }
  ```
- **Kết quả mong đợi**: `200 OK` — Chuyển hóa đơn sang `Paid` (`Cash`), tính tiền thừa `changeAmount`, đồng thời tự động chuyển đơn sang `Done`, khóa vĩnh viễn bệnh án `MedicalRecord` sang `Finalized` (`BR-14`) và giải phóng chuồng về `Available` (`UC-31`).

### 13.4. Tạo link / QR thanh toán VNPay Sandbox (`POST /api/invoices/:id/vnpay-url` — `UC-47`, `API-02`)
- **Auth**: 🔒 Cần Bearer Token (`Receptionist`)
- **Kết quả mong đợi**: `200 OK` — Trả về `paymentUrl` (hiệu lực 15 phút), `vnpayTxnRef`, `expiresAt`.

### 13.5. Thanh toán PayOS VietQR thật (`POST /api/invoices/:id/payos-url` & `GET /api/invoices/:id/payos-status`)
- `POST /api/invoices/:id/payos-url` (`Receptionist`): Gọi PayOS API v2 tạo `qrCode` chuẩn VietQR (quét được bằng app ngân hàng thật) + `checkoutUrl`.
- `GET /api/invoices/:id/payos-status` (và tự động kiểm tra trong `GET /api/invoices/:id`): Chủ động hỏi PayOS xem khách đã chuyển khoản xong chưa; nếu `PAID` tự động chốt `Paid` (`PayOS`), đơn `Done`, khóa `MedicalRecord` -> `Finalized`, nhả chuồng -> `Available` ngay cả trên `localhost`.
- `POST /api/invoices/payos-webhook`: Webhook cho PayOS (xác thực `HMAC-SHA256`).

### 13.6. Callback từ VNPay (`GET /api/invoices/vnpay-ipn` & `GET /api/invoices/vnpay-return` — `BR-17`)
- **Auth**: 🌐 Xác thực bằng chữ ký `HMAC-SHA512` (`vnp_SecureHash`)
- **Nghiệp vụ**:
  - `/vnpay-return`: Kiểm tra chữ ký và trả kết quả hiển thị, **không tự đổi trạng thái hóa đơn** (`API-04`).
  - `/vnpay-ipn`: Xác thực chữ ký + mã giao dịch + số tiền -> chuyển hóa đơn sang `Paid` (`VNPay`), đơn sang `Done`, khóa `MedicalRecord` -> `Finalized`, giải phóng chuồng -> `Available`; trả mã `{ RspCode, Message }` chuẩn VNPay (`00`, `97`, `01`, `04`, `02`).

### 13.6. Tra cứu hóa đơn & Tải biên lai PDF (`GET /api/invoices`, `/me`, `/:id`, `/:id/pdf` — `UC-48`)
- `GET /api/invoices?paymentStatus=Paid&paymentMethod=Cash&from=2026-11-01&to=2026-11-30` (`Receptionist`, `Admin`)
- `GET /api/invoices/me` (`PetOwner` — chỉ thấy hóa đơn của thú cưng mình)
- `GET /api/invoices/:id` & `GET /api/invoices/:id/pdf` (`Receptionist`, `Admin`, hoặc đúng `PetOwner` sở hữu thú cưng theo `BR-23`; trả file PDF `application/pdf`).
- `DELETE /api/invoices/:id`: Trả `403 Forbidden` theo quy định không xóa vật lý hóa đơn (**`BR-22`**).

---

## 14. 📊 Thống Kê & Báo Cáo Dashboard (`Reports` — `/api/reports`)
*(Tài liệu chi tiết cho FE nằm trong `api/reports/`: `revenue-analytics.md`, `operational-analytics.md`, `front-desk-statistics.md`)*

| Method | Endpoint | Quyền | Mô tả nhanh |
| :--- | :--- | :--- | :--- |
| `GET` | `http://localhost:9999/api/reports/revenue?period=month&from=&to=&groupBy=day` | 🔒 `Admin` | Thống kê doanh thu (`UC-63`, `SCR-28`): KPI tổng doanh thu, % tăng trưởng so kỳ trước, biểu đồ theo ngày/tháng, phân bổ theo phương thức thanh toán (`Cash`/`VNPay`/`PayOS`), nhóm dịch vụ & loại dòng hoá đơn |
| `GET` | `http://localhost:9999/api/reports/operations?period=month&from=&to=` | 🔒 `Admin` | Thống kê vận hành (`UC-64`, `SCR-28`): đơn hẹn theo 7 trạng thái, tỷ lệ Online vs Walk-in, lượt dịch vụ theo danh mục, Top 5 dịch vụ nổi bật, công suất chuồng (`Holding`/`InpatientWard`), tổng quan khách hàng/thú cưng/tồn kho |
| `GET` | `http://localhost:9999/api/reports/front-desk?period=day&from=&to=` | 🔒 `Receptionist`, `Admin` | Widget thống kê nhanh tại quầy Lễ tân (`SCR-16`): bộ đếm trực tiếp hôm nay, đơn theo trạng thái, thời gian chờ trung bình (phút), tổng hoá đơn & số tiền thu theo phương thức |
| `GET` | `http://localhost:9999/api/invoices/reports/best-selling-products?from=&to=&category=&sortBy=quantity&limit=10` | 🔒 `Admin` | Top sản phẩm / thuốc bán chạy (`UC-65`, `SCR-28`) |

---

## 15. 💬 Cộng Đồng & Kiểm Duyệt Nội Dung (`Community` — `/api/community-posts` & `/api/admin/community`)
*(Tài liệu chi tiết cho FE nằm trong `api/community-posts/` và `api/admin/community-moderation.md`)*

| Method | Endpoint | Quyền | Mô tả nhanh |
| :--- | :--- | :--- | :--- |
| `GET` | `http://localhost:9999/api/community-posts/public?page=1&limit=10&postType=` | 🌐 Công khai | Bảng tin cộng đồng các bài đã duyệt `Published` (`UC-51`, `SCR-03`) |
| `GET` | `http://localhost:9999/api/community-posts/public/:id` | 🌐 Công khai | Xem chi tiết 1 bài viết `Published` |
| `GET` | `http://localhost:9999/api/community-posts/:id/comments?page=1&limit=20` | 🌐 Công khai | Xem danh sách bình luận gốc kèm `replies` cấp 1 của bài `Published` |
| `GET` | `http://localhost:9999/api/community-posts/timeline-share/preview?petId=...` | 🔒 `PetOwner` | Xem trước mốc hành trình đã cắt bỏ SOAP / đơn thuốc / giá tiền (`UC-49`, `BR-18`) |
| `POST` | `http://localhost:9999/api/community-posts/timeline-share` | 🔒 `PetOwner` | Tạo bài chia sẻ hành trình từ lịch sử đơn `Done` (`PendingReview`) |
| `POST/GET/PUT/DELETE` | `http://localhost:9999/api/community-posts` & `/:id` | 🔒 `PetOwner` | Quản lý bài viết cá nhân (`POST`/`PUT` dùng `multipart/form-data`, sửa/xoá khi còn `PendingReview`) |
| `PATCH` | `http://localhost:9999/api/community-posts/:id/withdraw` | 🔒 `PetOwner` | Thu hồi bài chia sẻ / bài viết của chính mình kể cả khi đã `Published` (`UC-50`) |
| `POST` | `http://localhost:9999/api/community-posts/:id/like` | 🔒 `PetOwner` | Toggle thả tim / bỏ thích bài `Published` (`UC-53`, `BR-19`) |
| `GET` | `http://localhost:9999/api/community-posts/:id/like-status` | 🔒 `PetOwner` | Kiểm tra user hiện tại đã thích bài viết này chưa |
| `POST` | `http://localhost:9999/api/community-posts/:id/comments` | 🔒 `PetOwner` | Gửi bình luận hoặc trả lời 1 cấp (`parentCommentId`, chặn lồng cấp 2 theo `BR-19`) |
| `DELETE` | `http://localhost:9999/api/community-posts/comments/:commentId` | 🔒 `PetOwner` | Tác giả tự xoá mềm bình luận của chính mình |
| `POST` | `http://localhost:9999/api/community-posts/reports` | 🔒 `PetOwner` | Báo cáo vi phạm bài viết hoặc bình luận (`UC-56`) |
| `GET` | `http://localhost:9999/api/admin/community/posts?status=PendingReview` | 🔒 `Admin` | Hàng đợi kiểm duyệt bài viết kèm cảnh báo từ khóa nhạy cảm (`UC-57`, `SCR-33`) |
| `PATCH` | `http://localhost:9999/api/admin/community/posts/:id/moderate` | 🔒 `Admin` | Duyệt (`Approve -> Published`) hoặc Từ chối (`Reject -> Hidden`, bắt buộc `moderationNote` — `UC-58`) |
| `GET` | `http://localhost:9999/api/admin/community/reports?status=Pending` | 🔒 `Admin` | Hàng đợi báo cáo vi phạm kèm ngữ cảnh bài/bình luận & `reportCount` (`UC-59`, `SCR-33`) |
| `PATCH` | `http://localhost:9999/api/admin/community/reports/:id/resolve` | 🔒 `Admin` | Xử lý báo cáo (`Keep` / `Hide` / `Delete`, bắt buộc `note` khi Ẩn/Xoá — `UC-59`) |

---

## 16. 🤖 Trợ Lý AI Đánh Giá Sức Khỏe Tham Khảo (`AI Assessments` — `/api/ai-assessments`)
*(Tài liệu chi tiết cho FE nằm trong `api/ai-assessments/ai-assessments.md`)*

| Method | Endpoint | Quyền | Mô tả nhanh |
| :--- | :--- | :--- | :--- |
| `POST` | `http://localhost:9999/api/ai-assessments` | 🔒 `PetOwner` (chủ thú cưng) | Gửi `petId`, `description` (10–1000 ký tự), `symptoms` (chọn sẵn hoặc tự nhập) và `0–3` ảnh JPG/PNG (`<= 5MB`). Tự động nạp ngữ cảnh bệnh án SOAP / dị ứng / dịch vụ `Active` của VCMOS; luân chuyển tự động `Gemini <-> Groq` (`<= 30s`); trả kết quả chuẩn AAHA/AVMA kèm `MSG33` và tách biệt hoàn toàn `MedicalRecord` (`BR-20`) |
| `GET` | `http://localhost:9999/api/ai-assessments?petId=&urgency=&page=1&limit=20` | 🔒 Chỉ `PetOwner` (thú cưng của mình) | Xem lịch sử đánh giá AI của thú cưng (chặn mọi vai trò khác `403`) |
| `GET` | `http://localhost:9999/api/ai-assessments/:id` | 🔒 Chỉ `PetOwner` (thú cưng của mình) | Xem chi tiết 1 bản ghi đánh giá AI (chặn mọi vai trò khác `403`) |

---

## 17. ⏰ Tiến Trình Ngầm (`Background Jobs` — `src/jobs/`)

| Job / Endpoint | Lịch chạy / Quyền | Mô tả nhanh |
| :--- | :--- | :--- |
| **`JOB-01`** (`src/jobs/flagOverdueAppointments.job.js`) | Tự động mỗi 5 phút (`*/5 * * * *`, `Asia/Ho_Chi_Minh`) + quét bù khi server khởi động | Đánh dấu quá hạn `Overdue` cho các đơn `Booked` chưa `CheckedIn` khi quá giờ hẹn **30 phút** (`OVERDUE_GRACE_MINUTES=30`) hoặc thuộc ngày trước đó (`UC-23`, `BR-08`): chuyển đơn và **chỉ dịch vụ đầu tiên** sang `Overdue` (không huỷ đơn), có retry 3 lần khi DB lỗi (`SRS 6.1`) |
| `POST http://localhost:9999/api/appointment-orders/flag-overdue` | 🔒 Chỉ `Admin` | Kích hoạt thủ công `JOB-01` (Body tùy chọn: `{ "date": "YYYY-MM-DD", "includePastDates": true, "graceMinutes": 30 }`) để kiểm thử / demo ngay |

---

## 18. 🏥 Phòng Chuyên Dụng (Shared Room Queue), Sơ Đồ Chuồng Lưới & Độ Đông Hàng Đợi Bác Sĩ

*(Tài liệu chi tiết cho FE nằm trong `api/rooms/rooms-and-shared-queues.md`)*

| Method | Endpoint | Quyền | Mô tả nhanh |
| :--- | :--- | :--- | :--- |
| `GET` | `http://localhost:9999/api/rooms?roomType=&status=&allowedRole=&search=` | 🔒 `Admin`, `Receptionist`, `Veterinarian`, `Groomer` | Danh sách phòng chuyên dụng (`Grooming` / `Paraclinical`, mặc định có sẵn `Grooming Room` & `Paraclinical Room`) |
| `POST` | `http://localhost:9999/api/rooms` | 🔒 `Admin` | Tạo phòng chuyên dụng mới, tự sinh mã `RM-XXXXXX` (`409` nếu trùng tên) |
| `PATCH` | `http://localhost:9999/api/rooms/:id` | 🔒 `Admin` | Cập nhật tên/loại/vai trò/trạng thái phòng (`409` nếu tắt `Inactive` khi còn việc đang chờ/đang làm) |
| `PATCH` | `http://localhost:9999/api/rooms/:id/status` | 🔒 `Admin` | Bật/tắt `Active`/`Inactive` (`409` nếu còn `SubtaskRequest` `Pending`/`InProgress` gắn với phòng) |
| `POST` | `http://localhost:9999/api/subtask-requests` | 🔒 `Veterinarian` | Tạo Subtask mã `SUB-XXXXXX` đẩy vào hàng đợi chung phòng chuyên dụng (`roomId` / suy từ `service.defaultRoomId`, `assignedStaffId: null`, không truyền `assignedStaffId`) |
| `GET` | `http://localhost:9999/api/subtask-requests/room-queue?roomId=&search=&scope=` | 🔒 `Veterinarian`, `Groomer` | Xem hàng đợi chung `Pending` (FIFO) thuộc các phòng khớp vai trò; hỗ trợ tìm theo `SUB-XXXXXX` / tên thú cưng |
| `POST` | `http://localhost:9999/api/subtask-requests/:id/claim` | 🔒 `Veterinarian`, `Groomer` | Nhận việc nguyên tử (`Pending -> InProgress`, gán `assignedStaffId` + `claimedAt`); trả `409` nếu nhân viên khác đã nhận trước |
| `GET` | `http://localhost:9999/api/cages/layout` | 🔒 `Admin`, `Receptionist`, `Veterinarian`, `Groomer` | Sơ đồ lưới 2 khu (`holding`, `inpatient`); trong mỗi khu có `{ maxRow, maxCol, cages, normal: { maxRow, maxCol, cages }, isolated: { maxRow, maxCol, cages } }` và `activeAssignment` cho chuồng `Occupied` |
| `POST/PATCH/DELETE` | `http://localhost:9999/api/cages` & `/:id` | 🔒 `Admin` | Quản lý sơ đồ chuồng theo `(zone, isIsolated, gridRow, gridCol)` (`409` trùng tọa độ/nhãn, `409` sửa chuồng `Occupied` hoặc xóa chuồng đã có lịch sử `BR-22`) |
| `GET` | `http://localhost:9999/api/users/staff?role=Veterinarian&includeWorkload=true` | 🔒 Nội bộ / `PetOwner` | Kèm `workload` (`inProgressCount`, `waitingCount`, `totalActiveCount`, `estimatedWaitMinutes`, `workloadStatus`: `Free`/`InExam`/`Busy`), sắp xếp bác sĩ rảnh nhất lên đầu |
| `GET` | `http://localhost:9999/api/users/staff/:staffId/queue` | 🔒 `Receptionist`, `Admin` | Chi tiết hàng đợi `InProgress` + `Waiting` của 1 Bác sĩ kèm `waitingMinutes` & thông tin thú cưng/dịch vụ |





