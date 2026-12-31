import { formatDateTime } from "./format.js";

const ROLE_LABELS = {
  customer: "Khách hàng",
  admin: "Quản lý studio",
  staff: "Nhân sự",
  superadmin: "Quản trị cấp cao",
};

const DEPOSIT_ACTION_LABELS = {
  "initiate deposit payment": "khởi tạo thanh toán cọc",
  "apply deposit payment": "áp dụng thanh toán cọc",
  "recover unapplied deposit": "khôi phục khoản cọc chưa áp dụng",
};

const EXACT_ERROR_MESSAGES = {
  // Auth & middleware
  "Invalid email or password": "Email hoặc mật khẩu không đúng.",
  "Invalid login payload": "Thông tin đăng nhập không hợp lệ.",
  "Missing or expired authentication token":
    "Phiên đăng nhập đã hết hạn hoặc bị thiếu. Vui lòng đăng nhập lại.",
  "Access denied.": "Bạn không có quyền truy cập nội dung này.",
  "Access denied. Superadmin role required":
    "Bạn không có quyền thực hiện thao tác này. Chỉ Quản trị cấp cao được phép.",
  "Access denied. Admin role required":
    "Bạn không có quyền thực hiện thao tác này. Chỉ Quản lý studio được phép.",
  "Access denied. Staff role required":
    "Bạn không có quyền thực hiện thao tác này. Chỉ Nhân sự được phép.",
  "Access denied. Only the booking owner can initiate payment":
    "Chỉ chủ booking mới có thể khởi tạo thanh toán.",
  "Access denied. Only the booking owner can select photos": "Chỉ chủ booking mới có thể chọn ảnh.",
  "Access denied. This job is assigned to another staff member":
    "Công việc này được giao cho nhân sự khác.",
  "Access denied. You are not authorized to view this conversation":
    "Bạn không có quyền xem hội thoại này.",
  "Access denied. You are not authorized to message this conversation":
    "Bạn không có quyền nhắn tin trong hội thoại này.",

  // Superadmin & settings
  "An administrator account with this email already exists":
    "Tài khoản Quản lý studio với email này đã tồn tại.",
  "Opening hours must be HH:MM - HH:MM with the opening time before closing":
    "Giờ mở cửa phải có dạng HH:MM - HH:MM và giờ mở cửa phải trước giờ đóng cửa.",
  "Reminder hours must be a positive integer": "Số giờ nhắc lịch phải là số nguyên dương.",
  "Reminder hours must fit in a PostgreSQL integer": "Số giờ nhắc lịch vượt quá giới hạn cho phép.",
  "Invalid administrator payload": "Thông tin tài khoản Quản lý studio không hợp lệ.",
  "Invalid settings payload": "Cấu hình hệ thống không hợp lệ.",

  // Payments (server/src/routes/payments.js)
  "Invalid payment payload": "Thông tin thanh toán không hợp lệ.",
  "Booking ID is required": "Thiếu mã booking.",
  "Payment method is required": "Vui lòng chọn phương thức thanh toán.",
  "Payment method must be one of bank_transfer, vnpay, momo":
    "Phương thức thanh toán phải là chuyển khoản ngân hàng, VNPay hoặc MoMo.",
  "This booking is not waiting for a deposit": "Booking này hiện không ở trạng thái chờ cọc 30%.",
  "Invalid VNPay return payload": "Dữ liệu phản hồi từ VNPay không hợp lệ.",
  "Invalid VNPay signature": "Chữ ký VNPay không hợp lệ.",
  "Signature verification failed": "Xác minh chữ ký VNPay thất bại.",
  "Transaction not found": "Không tìm thấy giao dịch thanh toán.",
  "Payment amount does not match booking": "Số tiền thanh toán không khớp với booking.",
  "Amount does not match expected booking amount":
    "Số tiền giao dịch không khớp với số tiền của booking.",
  "Transaction reference is required": "Thiếu mã tham chiếu giao dịch.",
  "Amount is required": "Thiếu số tiền thanh toán.",
  "Response code is required": "Thiếu mã phản hồi giao dịch.",
  "Transaction status is required": "Thiếu trạng thái giao dịch.",
  "Signature is required": "Thiếu chữ ký xác thực giao dịch.",
  "Payment cancelled or failed; you can retry.":
    "Thanh toán bị hủy hoặc không thành công; bạn có thể thử lại.",
  "Payment was received after its deadline and was not applied to the booking.":
    "Đã nhận thanh toán sau hạn nên khoản tiền này chưa được áp dụng cho booking.",

  // Booking lifecycle guards (server/src/services/booking-state.js)
  "The 30% deposit has already been paid": "Khoản cọc 30% đã được thanh toán trước đó.",
  "A paid deposit is already awaiting a rescheduled slot":
    "Đã nhận khoản cọc trước đó và đang chờ đổi lịch chụp mới.",
  "No unapplied deposit exists to recover": "Không có khoản cọc chưa áp dụng để khôi phục.",
  "Cannot pay remaining balance for a cancelled booking":
    "Không thể thanh toán 70% còn lại cho booking đã hủy.",
  "Cannot pay remaining balance for a completed booking":
    "Không thể thanh toán 70% còn lại cho booking đã hoàn thành.",
  "The 30% deposit must be paid before the remaining balance":
    "Cần thanh toán cọc 30% trước khi thanh toán 70% còn lại.",
  "The remaining 70% balance has already been paid":
    "Khoản thanh toán 70% còn lại đã được hoàn tất trước đó.",
  "The photography job must be completed before paying the remaining balance":
    "Công việc chụp ảnh phải hoàn thành trước khi thanh toán 70% còn lại.",
  "At least one photo must be selected before paying the remaining balance":
    "Cần chọn ít nhất một ảnh trước khi thanh toán 70% còn lại.",
  "Cannot select photos for a cancelled booking": "Không thể chọn ảnh cho booking đã hủy.",
  "Photo selection is locked after the booking is completed":
    "Danh sách ảnh đã chọn bị khóa sau khi booking hoàn thành.",
  "Photo selection is locked after the remaining balance has been paid":
    "Danh sách ảnh đã chọn bị khóa sau khi thanh toán 70% còn lại.",
  "Photo selection is locked after the final photo link has been attached":
    "Danh sách ảnh đã chọn bị khóa sau khi đã gắn link ảnh cuối.",
  "The 30% deposit must be paid before selecting photos":
    "Cần thanh toán cọc 30% trước khi chọn ảnh.",
  "Cannot add the final link for a cancelled booking":
    "Không thể gắn link ảnh cuối cho booking đã hủy.",
  "Cannot add the final link for a completed booking":
    "Không thể gắn link ảnh cuối cho booking đã hoàn thành.",
  "Cannot add the final link: the customer has not chosen photos yet":
    "Không thể gắn link ảnh cuối: khách hàng chưa chọn ảnh.",
  "Final link has already been attached for this booking":
    "Link ảnh cuối đã được gắn cho booking này trước đó.",
  "Cannot add the final link before the booking deposit is confirmed":
    "Không thể gắn link ảnh cuối trước khi khoản cọc 30% được xác nhận.",
  "Cannot confirm photo receipt for a cancelled booking":
    "Không thể xác nhận nhận ảnh cho booking đã hủy.",
  "Photo receipt has already been confirmed for this booking":
    "Booking này đã được xác nhận nhận ảnh trước đó.",
  "At least one photo must be selected before confirming photo receipt":
    "Cần chọn ít nhất một ảnh trước khi xác nhận nhận ảnh.",
  "Booking must be confirmed with 30% deposit before confirming photo receipt":
    "Booking cần được xác nhận cọc 30% trước khi xác nhận nhận ảnh.",
  "Remaining 70% balance must be settled before confirming photo receipt":
    "Cần thanh toán đủ 70% còn lại trước khi xác nhận nhận ảnh.",
  "Final photo deliverables archive link has not been attached yet":
    "Studio chưa gắn link file ảnh cuối cho booking này.",
  "Cannot update a cancelled booking": "Không thể cập nhật booking đã hủy.",
  "Cannot update a completed booking": "Không thể cập nhật booking đã hoàn thành.",
  "Booking not found": "Không tìm thấy booking.",

  // Clash check field errors (server/src/services/clash.js)
  "Date is required in format YYYY-MM-DD": "Vui lòng nhập ngày chụp đúng định dạng YYYY-MM-DD.",
  "Time is required in format HH:MM": "Vui lòng nhập giờ chụp đúng định dạng HH:MM.",
  "packageId is required": "Vui lòng chọn gói chụp.",
  "photographerId is required": "Vui lòng chọn thợ chụp.",
  "makeupArtistId is required": "Vui lòng chọn thợ trang điểm.",
  "roomId is required": "Vui lòng chọn phòng chụp.",
  "This package does not include make-up": "Gói chụp này không bao gồm trang điểm.",
  "This package does not use a studio room": "Gói chụp này không sử dụng phòng studio.",
  "Unknown package": "Không tìm thấy gói chụp.",
  "Unknown photographer": "Không tìm thấy thợ chụp.",
  "Unknown make-up artist": "Không tìm thấy thợ trang điểm.",
  "Unknown room": "Không tìm thấy phòng chụp.",
  "Unknown booking": "Không tìm thấy booking.",

  // Uploads & staff jobs (server/src/routes/uploads.js, jobs.js)
  "Invalid file format": "Định dạng tệp ảnh không hợp lệ.",
  "Only JPEG, PNG, and WebP image files are permitted":
    "Chỉ chấp nhận tệp ảnh JPEG, PNG hoặc WebP.",
  "File exceeds maximum size limit of 5MB": "Dung lượng tệp vượt quá giới hạn tối đa 5 MB.",
  "File size must not exceed 5MB (5242880 bytes)":
    "Dung lượng tệp không được vượt quá 5 MB (5.242.880 byte).",
  "Invalid upload": "Yêu cầu tải tệp lên không hợp lệ.",
  "File is required": "Vui lòng chọn tệp ảnh.",
  'A single image file is required in the "file" field':
    'Cần gửi đúng một tệp ảnh trong trường "file".',
  'A non-empty image file is required in the "file" field':
    'Tệp ảnh trong trường "file" không được để trống.',
  "Invalid job status": "Trạng thái công việc không hợp lệ.",
  "Status must be one of: Chưa bắt đầu, Đang làm, Hoàn thành":
    "Trạng thái phải là một trong: Chưa bắt đầu, Đang làm, Hoàn thành.",
  "Cannot update a job for a cancelled booking": "Không thể cập nhật công việc của booking đã hủy.",
  "Cannot update a job for a completed booking":
    "Không thể cập nhật công việc của booking đã hoàn thành.",
  "Cannot revert a job after the remaining 70% balance has been paid":
    "Không thể đổi ngược trạng thái công việc sau khi khách đã thanh toán 70% còn lại.",
  "Preview photos can only be uploaded for photography jobs":
    "Chỉ công việc chụp ảnh mới được tải ảnh xem trước.",
  "Cannot upload previews for a cancelled booking":
    "Không thể tải ảnh xem trước cho booking đã hủy.",
  "Cannot upload previews for a completed booking":
    "Không thể tải ảnh xem trước cho booking đã hoàn thành.",
  "Cannot upload previews after the remaining 70% balance has been paid":
    "Không thể tải thêm ảnh xem trước sau khi khách đã thanh toán 70% còn lại.",

  // Auth & superadmin field errors (server/src/routes/auth.js, admin.js)
  "Email or username is required": "Vui lòng nhập email hoặc tên đăng nhập.",
  "Password is required": "Vui lòng nhập mật khẩu.",
  "Admin name is required": "Vui lòng nhập họ tên Quản lý studio.",
  "Admin name must not contain a null character": "Họ tên Quản lý studio chứa ký tự không hợp lệ.",
  "Valid email address is required": "Vui lòng nhập địa chỉ email hợp lệ.",
  "Password must be at least 6 characters": "Mật khẩu phải có ít nhất 6 ký tự.",
  "Opening hours string is required": "Vui lòng nhập giờ mở cửa.",

  // Bookings, conversations, schedule, gallery
  "A booking already exists for this conversation": "Hội thoại này đã được tạo booking trước đó.",
  "The customer has not accepted the proposed time yet":
    "Khách hàng chưa đồng ý khung giờ studio đề xuất.",
  "Invalid booking update": "Thông tin cập nhật booking không hợp lệ.",
  "Invalid status filter": "Bộ lọc trạng thái không hợp lệ.",
  "Conversation id is required": "Thiếu mã hội thoại.",
  "Invalid package pricing parameters": "Thông tin tính giá gói chụp không hợp lệ.",
  "Final link must be a valid http or https URL":
    "Link ảnh cuối phải là địa chỉ URL http hoặc https hợp lệ.",
  "Date must be in format YYYY-MM-DD": "Ngày phải đúng định dạng YYYY-MM-DD.",
  "Time must be in format HH:MM": "Giờ phải đúng định dạng HH:MM.",
  "Cancel reason is required": "Vui lòng nhập lý do hủy booking.",
  "Status must be 'Đã hủy'": 'Trạng thái hủy phải là "Đã hủy".',
  "Either date/time to reschedule or status/cancelReason to cancel is required":
    "Cần cung cấp ngày/giờ mới để đổi lịch hoặc trạng thái/lý do để hủy booking.",
  "Cannot combine reschedule and cancel fields in the same request":
    "Không thể gửi đồng thời thông tin đổi lịch và hủy booking.",
  "Invalid conversation status": "Trạng thái hội thoại không hợp lệ.",
  "Invalid conversation payload": "Thông tin yêu cầu tư vấn không hợp lệ.",
  "Invalid message payload": "Nội dung tin nhắn không hợp lệ.",
  "Package ID is required": "Vui lòng chọn gói chụp.",
  "Unknown package ID": "Không tìm thấy mã gói chụp.",
  "Unknown extra ID": "Không tìm thấy dịch vụ cộng thêm.",
  "Preferred shoot date is required": "Vui lòng chọn ngày chụp mong muốn.",
  "Preferred shoot date must be YYYY-MM-DD": "Ngày chụp mong muốn phải đúng định dạng YYYY-MM-DD.",
  "Preferred time must be HH:MM": "Khung giờ mong muốn phải đúng định dạng HH:MM.",
  "Inquiry message is required": "Vui lòng nhập nội dung yêu cầu tư vấn.",
  "Message text is required": "Vui lòng nhập nội dung tin nhắn.",
  "Participant count is required for per-person packages":
    "Vui lòng nhập số lượng người cho gói tính theo người.",
  "Participant count must be an integer": "Số lượng người phải là số nguyên.",
  "Participant count must be a positive integer": "Số lượng người phải là số nguyên dương.",
  "Participant count is out of range": "Số lượng người vượt quá giới hạn cho phép.",
  "Participant count exceeds maximum supported booking total":
    "Số lượng người vượt quá tổng tiền booking tối đa được hỗ trợ.",
  "Invalid proposal payload": "Thông tin đề xuất lịch không hợp lệ.",
  "Invalid proposal response": "Phản hồi đề xuất không hợp lệ.",
  "Cannot propose a new time for a booked or completed conversation":
    "Không thể đề xuất giờ mới cho hội thoại đã có booking hoặc đã hoàn thành.",
  "Cannot propose a shoot time for a conversation without a booking request":
    "Không thể đề xuất lịch chụp cho hội thoại chưa có yêu cầu đặt lịch.",
  "Shoot date is required": "Vui lòng nhập ngày chụp.",
  "Shoot date must be YYYY-MM-DD": "Ngày chụp phải đúng định dạng YYYY-MM-DD.",
  "Makeup timeslot is required": "Vui lòng nhập khung giờ trang điểm.",
  "Makeup timeslot must be HH:MM - HH:MM": "Khung giờ trang điểm phải có dạng HH:MM - HH:MM.",
  "Shoot timeslot is required": "Vui lòng nhập khung giờ chụp.",
  "Shoot timeslot must be HH:MM - HH:MM": "Khung giờ chụp phải có dạng HH:MM - HH:MM.",
  "Studio room is required": "Vui lòng chọn phòng chụp.",
  "Unknown studio room": "Không tìm thấy phòng chụp.",
  "Proposal ID is required": "Thiếu mã đề xuất lịch.",
  "Decision must be either 'accept' or 'decline'": "Phản hồi đề xuất phải là đồng ý hoặc từ chối.",
  "This proposal is no longer the latest pending proposal":
    "Đề xuất này không còn là đề xuất chờ phản hồi mới nhất.",
  "Invalid clash check payload": "Thông tin kiểm tra trùng lịch không hợp lệ.",
  "Invalid selection payload": "Dữ liệu chọn ảnh không hợp lệ.",
  "Invalid receive payload": "Dữ liệu xác nhận nhận ảnh không hợp lệ.",
  "Invalid photo selection": "Lựa chọn ảnh không hợp lệ.",
  "Request body must be a JSON object": "Dữ liệu gửi lên không hợp lệ.",
  "photoIds is required and must be an array": "Danh sách ảnh đã chọn không hợp lệ.",
  "Each photoId must be a non-empty string": "Mã ảnh đã chọn không hợp lệ.",
  "At least 1 photo must be selected": "Vui lòng chọn ít nhất 1 ảnh.",
  "Duplicate preview photo IDs are not allowed":
    "Không được chọn trùng lặp cùng một ảnh xem trước.",
  "notes must be a string": "Ghi chú chọn ảnh không hợp lệ.",
  "notes contains invalid characters": "Ghi chú chọn ảnh chứa ký tự không hợp lệ.",

  // Generic server & middleware errors (server/src/middleware/error.js, app.js)
  "Internal server error.": "Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.",
  "Invalid JSON body.": "Dữ liệu yêu cầu không đúng định dạng JSON.",
  "Route not found.": "Không tìm thấy đường dẫn API.",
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

  const pendingPayment =
    /^A (deposit|remaining) payment is already pending until (.+?)\.(?: Continue the existing payment\.)?$/i.exec(
      raw,
    );
  if (pendingPayment) {
    const label = pendingPayment[1].toLowerCase() === "deposit" ? "cọc 30%" : "thanh toán 70%";
    const until = formatDateTime(pendingPayment[2]) || pendingPayment[2];
    return `Đã có giao dịch ${label} đang chờ đến ${until}. Vui lòng tiếp tục giao dịch hiện tại.`;
  }

  const settledPayment =
    /^A (deposit|remaining) payment for this booking has already been received or is being checked$/i.exec(
      raw,
    );
  if (settledPayment) {
    const label = settledPayment[1].toLowerCase() === "deposit" ? "cọc 30%" : "thanh toán 70%";
    return `Khoản ${label} của booking này đã được nhận hoặc đang được đối soát.`;
  }

  const depositClosed =
    /^Cannot (initiate deposit payment|apply deposit payment|recover unapplied deposit) for a (cancelled|completed) booking$/i.exec(
      raw,
    );
  if (depositClosed) {
    const action = DEPOSIT_ACTION_LABELS[depositClosed[1].toLowerCase()];
    const state = depositClosed[2].toLowerCase() === "cancelled" ? "đã hủy" : "đã hoàn thành";
    return `Không thể ${action} cho booking ${state}.`;
  }

  const depositWrongStatus =
    /^Cannot (initiate deposit payment|apply deposit payment|recover unapplied deposit): booking status is '(.+)'$/i.exec(
      raw,
    );
  if (depositWrongStatus) {
    const action = DEPOSIT_ACTION_LABELS[depositWrongStatus[1].toLowerCase()];
    return `Không thể ${action} khi booking đang ở trạng thái "${depositWrongStatus[2]}".`;
  }

  const transitionDenied = /^Booking status '(.+)' does not allow action '(.+)'$/i.exec(raw);
  if (transitionDenied) {
    return `Trạng thái booking "${transitionDenied[1]}" không cho phép thao tác này.`;
  }

  const bookingNotFound = /^Booking (.+) not found$/i.exec(raw);
  if (bookingNotFound) return `Không tìm thấy booking ${bookingNotFound[1]}.`;

  const convNotFound = /^Conversation (.+) not found$/i.exec(raw);
  if (convNotFound) return `Không tìm thấy hội thoại ${convNotFound[1]}.`;

  const jobNotFound = /^Job (.+) not found$/i.exec(raw);
  if (jobNotFound) return `Không tìm thấy công việc ${jobNotFound[1]}.`;

  const previewNotFound = /^Preview (.+) not found$/i.exec(raw);
  if (previewNotFound) return `Không tìm thấy ảnh xem trước ${previewNotFound[1]}.`;

  const requiredRoom = /^This package requires (.+)$/i.exec(raw);
  if (requiredRoom) {
    const roomLabel = requiredRoom[1].replace(/^phòng\s+/i, "");
    return `Gói chụp này yêu cầu phòng ${roomLabel}.`;
  }

  const notPhotographer = /^Staff (.+) is not a photographer$/i.exec(raw);
  if (notPhotographer) return `Nhân sự ${notPhotographer[1]} không phải là thợ chụp.`;

  const notMakeup = /^Staff (.+) is not a make-up artist$/i.exec(raw);
  if (notMakeup) return `Nhân sự ${notMakeup[1]} không phải là thợ trang điểm.`;

  const maxSelect = /^Maximum (\d+) photos can be selected for retouching$/i.exec(raw);
  if (maxSelect) return `Chỉ được chọn tối đa ${maxSelect[1]} ảnh để chỉnh sửa.`;

  if (/^Access denied\./i.test(raw)) {
    return "Bạn không có quyền truy cập hoặc thực hiện thao tác này.";
  }

  return raw;
}
