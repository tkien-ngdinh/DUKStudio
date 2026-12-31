import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/DataStates.jsx";
import { formatDate, formatDateTime, formatMoney } from "../utils/format.js";
import { translateApiError } from "../utils/labels.js";
import { getOnce } from "../utils/requests.js";

const PAGE_TITLE = "Lịch chụp của tôi";

export default function MyBookingsPage() {
  const [state, setState] = useState({
    phase: "loading",
    bookings: [],
    reminders: [],
    message: "",
    remindersPhase: "loading",
    remindersMessage: "",
  });
  const requestId = useRef(0);
  const remindersRequestId = useRef(0);

  useEffect(() => {
    document.title = `DUKStudio — ${PAGE_TITLE}`;
  }, []);

  const loadReminders = useCallback(async () => {
    const id = ++remindersRequestId.current;
    setState((prev) => ({ ...prev, remindersPhase: "loading", remindersMessage: "" }));
    try {
      const remindersRes = await getOnce("/api/reminders");
      if (id !== remindersRequestId.current) return;
      setState((prev) => ({
        ...prev,
        reminders: Array.isArray(remindersRes?.reminders) ? remindersRes.reminders : [],
        remindersPhase: "ready",
        remindersMessage: "",
      }));
    } catch (err) {
      if (id !== remindersRequestId.current) return;
      setState((prev) => ({
        ...prev,
        remindersPhase: "error",
        remindersMessage: translateApiError(err?.message, "Không thể tải danh sách nhắc lịch."),
      }));
    }
  }, []);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setState((prev) => ({ ...prev, phase: "loading", message: "" }));
    try {
      const bookingsRes = await getOnce("/api/bookings");
      if (id !== requestId.current) return;
      setState((prev) => ({
        ...prev,
        phase: "ready",
        bookings: Array.isArray(bookingsRes?.bookings) ? bookingsRes.bookings : [],
        message: "",
      }));
    } catch (err) {
      if (id !== requestId.current) return;
      setState((prev) => ({
        ...prev,
        phase: "error",
        bookings: [],
        message: translateApiError(err?.message, "Không thể tải danh sách lịch chụp."),
      }));
    }
  }, []);

  useEffect(() => {
    load();
    loadReminders();
    return () => {
      requestId.current += 1;
      remindersRequestId.current += 1;
    };
  }, [load, loadReminders]);

  const { phase, bookings, reminders, message, remindersPhase, remindersMessage } = state;
  const ready = phase === "ready";

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case "Chờ cọc 30%":
        return "status-badge status-badge--waiting-deposit";
      case "Đã đặt lịch":
        return "status-badge status-badge--confirmed";
      case "Hoàn thành":
        return "status-badge status-badge--completed";
      case "Đã hủy":
      case "Đã huỷ":
        return "status-badge status-badge--cancelled";
      default:
        return "status-badge";
    }
  };

  return (
    <div className="page-main">
      <div className="page-heading">
        <p className="eyebrow">&lt; Lịch chụp &gt;</p>
        <h1>{PAGE_TITLE}</h1>
        <p className="page-subtitle">
          Theo dõi các buổi chụp đã thống nhất, thanh toán cọc và xem các thông báo nhắc lịch tự
          động từ DUKStudio.
        </p>
      </div>

      {phase === "loading" && <LoadingState label="Đang tải danh sách lịch chụp và lời nhắc..." />}

      {phase === "error" && (
        <ErrorState
          title="Không thể tải lịch chụp"
          message={message || "Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại."}
          onRetry={load}
        />
      )}

      {ready && (
        <>
          {/* 1. Danh sách booking */}
          <section className="customer-bookings-section" aria-labelledby="my-bookings-heading">
            <h2 id="my-bookings-heading">Lịch chụp của bạn ({bookings.length})</h2>

            {bookings.length === 0 ? (
              <EmptyState
                title="Chưa có lịch chụp nào"
                description="Bạn chưa có lịch chụp nào tại DUKStudio. Hãy trò chuyện tư vấn để chốt lịch và tạo booking nhé!"
                action={
                  <Link to="/chat" className="blue-cta">
                    Tư vấn đặt lịch ngay
                  </Link>
                }
              />
            ) : (
              <ul className="customer-bookings-list" aria-labelledby="my-bookings-heading">
                {bookings.map((b) => (
                  <li key={b.id} className="customer-booking-card">
                    <div className="customer-booking-card-header">
                      <div>
                        <Link
                          to={`/bookings/${encodeURIComponent(b.id)}`}
                          className="customer-booking-id-link"
                          aria-label={`Xem chi tiết booking ${b.id}`}
                        >
                          Booking {b.id}
                        </Link>
                      </div>
                      <div className="badge-group">
                        <span className={getStatusBadgeClass(b.status)}>{b.status}</span>
                        <span className="status-badge status-badge--payment">
                          {b.paymentStatus}
                        </span>
                      </div>
                    </div>

                    <div className="customer-booking-body">
                      <h3 className="customer-booking-package">
                        {b.packageName} · {b.serviceName}
                      </h3>

                      {(b.status === "Đã hủy" || b.status === "Đã huỷ") && b.cancelReason && (
                        <p className="section-note">
                          <strong>Lý do hủy:</strong> {b.cancelReason}
                        </p>
                      )}

                      {b.extras && b.extras.length > 0 && (
                        <p className="section-note">
                          <strong>Dịch vụ cộng thêm:</strong>{" "}
                          {b.extras.map((e) => e.name).join(", ")}
                        </p>
                      )}

                      <div className="customer-booking-schedule-box">
                        <div className="customer-booking-schedule-row">
                          <span className="customer-booking-schedule-label">Ngày chụp đã hẹn:</span>
                          <span className="customer-booking-schedule-value">
                            {b.date ? (
                              <time dateTime={b.date}>{formatDate(b.date)}</time>
                            ) : (
                              "Chưa xếp ngày"
                            )}
                          </span>
                        </div>

                        {b.makeup && (
                          <div className="customer-booking-schedule-row">
                            <span className="customer-booking-schedule-label">Trang điểm:</span>
                            <span className="customer-booking-schedule-value">
                              {b.makeup.start}–{b.makeup.end} (
                              {b.makeup.staffName || "Chuyên viên make-up"})
                            </span>
                          </div>
                        )}

                        {b.shoot && (
                          <div className="customer-booking-schedule-row">
                            <span className="customer-booking-schedule-label">Chụp ảnh:</span>
                            <span className="customer-booking-schedule-value">
                              {b.shoot.start}–{b.shoot.end} (Nhiếp ảnh {b.shoot.staffName}
                              {b.shoot.roomName ? ` · ${b.shoot.roomName}` : ""})
                            </span>
                          </div>
                        )}
                      </div>

                      <dl className="customer-booking-finance-grid">
                        <div className="customer-booking-finance-item">
                          <dt>Giá gói trọn gói</dt>
                          <dd>{formatMoney(b.price?.total)}</dd>
                        </div>
                        <div className="customer-booking-finance-item highlight">
                          <dt>Cọc 30%</dt>
                          <dd>{formatMoney(b.price?.deposit)}</dd>
                        </div>
                        <div className="customer-booking-finance-item">
                          <dt>Còn lại 70%</dt>
                          <dd>{formatMoney(b.price?.remaining)}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="customer-booking-actions">
                      <Link to={`/bookings/${encodeURIComponent(b.id)}`} className="blue-cta">
                        Chi tiết booking
                      </Link>

                      {b.status === "Chờ cọc 30%" && !b.unappliedDeposit ? (
                        <Link to={`/bookings/${encodeURIComponent(b.id)}`} className="pink-cta">
                          Thanh toán cọc 30%
                        </Link>
                      ) : b.status === "Đã đặt lịch" || b.status === "Hoàn thành" ? (
                        <Link to={`/gallery/${encodeURIComponent(b.id)}`} className="pink-cta">
                          Thư viện ảnh
                        </Link>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 2. Danh sách nhắc lịch */}
          <section className="customer-reminders-section" aria-labelledby="my-reminders-heading">
            <h2 id="my-reminders-heading">Danh sách nhắc lịch ({reminders.length})</h2>
            <p className="section-note">
              Thông báo nhắc lịch gửi qua email và ứng dụng trước buổi chụp theo cấu hình studio.
            </p>

            {remindersPhase === "loading" && (
              <LoadingState label="Đang tải danh sách nhắc lịch..." />
            )}

            {remindersPhase === "error" && (
              <ErrorState
                title="Không thể tải danh sách nhắc lịch"
                message={remindersMessage || "Đã xảy ra lỗi khi tải nhắc lịch. Vui lòng thử lại."}
                onRetry={loadReminders}
              />
            )}

            {remindersPhase === "ready" && reminders.length === 0 && (
              <EmptyState
                title="Chưa có thông báo nhắc lịch"
                description="Khi bạn có lịch hẹn sắp tới, các nhắc lịch gửi qua email và thông báo trong ứng dụng sẽ được lưu tại đây."
              />
            )}

            {remindersPhase === "ready" && reminders.length > 0 && (
              <ul className="reminders-list" aria-labelledby="my-reminders-heading">
                {reminders.map((r) => {
                  const isSent = r.emailStatus === "Đã gửi";
                  return (
                    <li key={r.id} className="reminder-item-card">
                      <div className="reminder-header">
                        <h3 className="reminder-title">{r.title}</h3>
                        <span
                          className={`status-badge ${
                            isSent ? "reminder-badge--sent" : "reminder-badge--pending"
                          }`}
                        >
                          {r.emailStatus || "Chờ gửi"}
                        </span>
                      </div>

                      <div className="reminder-meta-list">
                        <span className="reminder-meta-item">
                          Mã booking:{" "}
                          <Link
                            to={`/bookings/${encodeURIComponent(r.bookingId)}`}
                            className="customer-booking-id-link reminder-card-link"
                            style={{ fontSize: "1rem" }}
                          >
                            {r.bookingId}
                          </Link>
                        </span>
                        <span className="reminder-meta-item">
                          Thời gian gửi: <strong>{formatDateTime(r.sendAt)}</strong>
                        </span>
                        <span className="reminder-meta-item">
                          Kênh gửi:{" "}
                          <strong>
                            {Array.isArray(r.channels) ? r.channels.join(", ") : r.channels}
                          </strong>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
