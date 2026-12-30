const ROLE_LABELS = {
  customer: "Khách hàng",
  admin: "Quản lý studio",
  staff: "Nhân sự",
  superadmin: "Quản trị cấp cao",
};

const EXACT_ERROR_MESSAGES = {
  "Invalid email or password": "Email hoặc mật khẩu không đúng.",
  "Invalid login payload": "Thông tin đăng nhập không hợp lệ.",
  "Missing or expired authentication token":
    "Phiên đăng nhập đã hết hạn hoặc bị thiếu. Vui lòng đăng nhập lại.",
  "Access denied.": "Bạn không có quyền truy cập nội dung này.",
  "Access denied. Superadmin role required":
    "Bạn không có quyền thực hiện thao tác này. Chỉ Quản trị cấp cao được phép.",
  "An administrator account with this email already exists":
    "Tài khoản Quản lý studio với email này đã tồn tại.",
  "Opening hours must be HH:MM - HH:MM with the opening time before closing":
    "Giờ mở cửa phải có dạng HH:MM - HH:MM và giờ mở cửa phải trước giờ đóng cửa.",
  "Reminder hours must be a positive integer": "Số giờ nhắc lịch phải là số nguyên dương.",
  "Reminder hours must fit in a PostgreSQL integer": "Số giờ nhắc lịch vượt quá giới hạn cho phép.",
  "Invalid administrator payload": "Thông tin tài khoản Quản lý studio không hợp lệ.",
  "Invalid settings payload": "Cấu hình hệ thống không hợp lệ.",
  "Invalid payment return signature": "Chữ ký phản hồi thanh toán không hợp lệ.",
  "Payment cancelled or failed; you can retry.":
    "Thanh toán bị hủy hoặc không thành công; bạn có thể thử lại.",
  "Payment was received after its deadline and was not applied to the booking.":
    "Đã nhận thanh toán sau hạn nên khoản tiền này chưa được áp dụng cho booking.",
};

/**
 * Map internal role codes to Vietnamese labels for display.
 */
export function getRoleLabel(role) {
  if (!role) return "";
  return ROLE_LABELS[String(role).toLowerCase()] || String(role);
}

/**
 * Translate known English API error messages into Vietnamese on the client,
 * keeping backend API responses and existing Vietnamese messages (e.g. clash reasons) intact.
 */
export function translateApiError(message, fallback = "") {
  const raw = typeof message === "string" ? message.trim() : "";
  if (!raw) return fallback;
  if (EXACT_ERROR_MESSAGES[raw]) return EXACT_ERROR_MESSAGES[raw];

  const bookingNotFound = /^Booking (.+) not found$/i.exec(raw);
  if (bookingNotFound) return `Không tìm thấy booking ${bookingNotFound[1]}.`;

  const convNotFound = /^Conversation (.+) not found$/i.exec(raw);
  if (convNotFound) return `Không tìm thấy hội thoại ${convNotFound[1]}.`;

  const jobNotFound = /^Job (.+) not found$/i.exec(raw);
  if (jobNotFound) return `Không tìm thấy công việc ${jobNotFound[1]}.`;

  const previewNotFound = /^Preview (.+) not found$/i.exec(raw);
  if (previewNotFound) return `Không tìm thấy ảnh xem trước ${previewNotFound[1]}.`;

  if (/^Access denied\./i.test(raw)) {
    return "Bạn không có quyền truy cập hoặc thực hiện thao tác này.";
  }

  return raw;
}
