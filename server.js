// 1. Nạp biến môi trường từ tệp .env (BẮT BUỘC ĐẶT Ở DÒNG ĐẦU TIÊN)
require('dotenv').config();
require('./src/config/cloudinary');

const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');
const authRoutes = require('./src/routes/auth.routes');
const userRoutes = require('./src/routes/user.routes');
const petRoutes = require('./src/routes/pet.routes');
const adminRoutes = require('./src/routes/admin.routes');
const serviceRoutes = require('./src/routes/service.routes');
const productRoutes = require('./src/routes/product.routes');
const appointmentOrderRoutes = require('./src/routes/appointmentOrder.routes');
const cageRoutes = require('./src/routes/cage.routes');
const cageAssignmentRoutes = require('./src/routes/cageAssignment.routes');
const roomRoutes = require('./src/routes/room.routes');
const appointmentServiceRoutes = require('./src/routes/appointmentService.routes');
const medicalRecordRoutes = require('./src/routes/medicalRecord.routes');
const subtaskRequestRoutes = require('./src/routes/subtaskRequest.routes');
const staffScheduleRoutes = require('./src/routes/staffSchedule.routes');
const inpatientRecordRoutes = require('./src/routes/inpatientRecord.routes');
const invoiceRoutes = require('./src/routes/invoice.routes');
const communityPostRoutes = require('./src/routes/communityPost.routes');
const communityModerationRoutes = require('./src/routes/communityModeration.routes');
const reportRoutes = require('./src/routes/report.routes');
const aiAssessmentRoutes = require('./src/routes/aiAssessment.routes');
const { startBackgroundJobs } = require('./src/jobs');

const app = express();

// Cho phép FE gọi API
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
// Middleware để đọc dữ liệu JSON từ body request
app.use(express.json());

app.get('/', (req, res) => {
    res.send({ message: 'VCMOS API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/pets', petRoutes);
app.use('/api/admin/users', adminRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/products', productRoutes);
app.use('/api/appointment-orders', appointmentOrderRoutes);
app.use('/api/cages', cageRoutes);
app.use('/api/cage-assignments', cageAssignmentRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/appointment-services', appointmentServiceRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/subtask-requests', subtaskRequestRoutes);
app.use('/api/staff-schedules', staffScheduleRoutes);
app.use('/api/inpatient-records', inpatientRecordRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/community-posts', communityPostRoutes);
app.use('/api/admin/community', communityModerationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/ai-assessments', aiAssessmentRoutes);

// Global Error Middleware: mọi lỗi đẩy qua next(err) đều trả về JSON thống nhất kèm message tiếng Việt
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || err.status || 500;
    const response = {
        message: err.message || 'Lỗi hệ thống',
    };
    if (err.errors) {
        response.errors = err.errors;
    }
    return res.status(statusCode).json(response);
});

// Chỉ kết nối DB, khởi chạy background jobs + mở port khi chạy trực tiếp (npm start); test sẽ require app mà không listen
if (require.main === module) {
    connectDB().then(async () => {
        try {
            const { ensureDefaultRooms } = require('./src/services/room.service');
            await ensureDefaultRooms();
        } catch (err) {
            console.error('Không thể khởi tạo phòng chuyên dụng mặc định:', err.message);
        }
        startBackgroundJobs();
    });
    const PORT = process.env.PORT || 9999;
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;