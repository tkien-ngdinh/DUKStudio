import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { EmptyState, ErrorState, LoadingState } from "../components/DataStates.jsx";
import { formatDate, formatDateTime, formatMoney } from "../utils/format.js";
import { translateApiError } from "../utils/labels.js";
import { getActivePayment, goToSandbox } from "../utils/payments.js";
import { getOnce } from "../utils/requests.js";

export default function CustomerBookingDetailPage() {
  const { id } = useParams();

  const [bookingState, setBookingState] = useState({
    phase: "loading",
    booking: null,
    notFound: false,
    message: "",
  });

  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositError, setDepositError] = useState(null);

  const requestId = useRef(0);

  useEffect(() => {
    document.title = `DUKStudio — Chi tiết booking ${id || ""}`;
  }, [id]);

  const loadBooking = useCallback(
    async ({ keepPaymentError = false } = {}) => {
      if (!id) return;
      const reqId = ++requestId.current;
      setBookingState((prev) => ({ ...prev, phase: "loading", notFound: false, message: "" }));
      if (!keepPaymentError) setDepositError(null);

      try {
        const data = await getOnce(`/api/bookings/${encodeURIComponent(id)}`);
        if (reqId !== requestId.current) return;

        if (!data?.booking) {
          setBookingState({
            phase: "ready",
            booking: null,
            notFound: true,
            message: `Không tìm thấy booking ${id}.`,
          });
          return;
        }

        setBookingState({
          phase: "ready",
          booking: data.booking,
          notFound: false,
          message: "",
        });
      } catch (err) {
        if (reqId !== requestId.current) return;
        if (err?.status === 404) {
          setBookingState({
            phase: "ready",
            booking: null,
            notFound: true,
            message: `Booking ${id} không tồn tại hoặc chưa được tạo.`,
          });
        } else {
          setBookingState({
            phase: "error",
            booking: null,
            notFound: false,
            message: translateApiError(err?.message, "Không thể tải thông tin chi tiết booking."),
          });
        }
      }
    },
    [id],
  );

  useEffect(() => {
    setDepositSubmitting(false);
    loadBooking();
    return () => {
      requestId.current += 1;
    };
  }, [loadBooking]);

  const { phase, booking, notFound, message } = bookingState;
  const activeDeposit = getActivePayment(booking, "deposit");
  const isCancelled = booking?.status === "Đã hủy" || booking?.status === "Đã huỷ";
  const isAwaitingDeposit = booking?.status === "Chờ cọc 30%" && !booking?.unappliedDeposit;

  const handleInitiateDeposit = async (event) => {
    event.preventDefault();
    if (depositSubmitting || booking?.id !== id || booking.unappliedDeposit) return;

    setDepositSubmitting(true);
    setDepositError(null);
    const pendingId = requestId.current;
    try {
      const payment =
        getActivePayment(booking, "deposit") ??
        (
          await apiFetch("/api/payments/deposit", {
            method: "POST",
            body: { bookingId: booking.id, paymentMethod },
          })
        )?.payment;
      if (requestId.current === pendingId) goToSandbox(payment?.redirectUrl);
    } catch (error) {
      if (requestId.current !== pendingId) return;
      const fieldMessage = Object.values(error.fields ?? {})
        .map((value) => translateApiError(value))
        .filter(Boolean)
        .join(" ");
      setDepositError(
        fieldMessage ||
          translateApiError(error.message, "Không thể khởi tạo thanh toán cọc. Vui lòng thử lại."),
      );
      setDepositSubmitting(false);
      if (error.status === 409 || activeDeposit) await loadBooking({ keepPaymentError: true });
    }
  };
  return (
    <div className="page-main">
      <nav className="booking-detail-nav" aria-label="Điều hướng">
        <Link to="/my-bookings" className="booking-back-link">
          &larr; Về Lịch chụp của tôi
        </Link>
      </nav>

      <div className="page-heading">
        <p className="eyebrow">&lt; Chi tiết lịch chụp &gt;</p>
        <h1>Chi tiết booking {id}</h1>
        <p className="page-subtitle">
          Xem thông tin gói chụp, lịch hẹn đã thống nhất, bảng chi phí và thực hiện thanh toán cọc
          30%.
        </p>
      </div>

      {phase === "loading" && <LoadingState label={`Đang tải chi tiết booking ${id}...`} />}

      {phase === "error" && (
        <ErrorState title="Không thể tải booking" message={message} onRetry={loadBooking} />
      )}

      {notFound && (
        <EmptyState
          title="Không tìm thấy booking"
          description={message || `Booking ${id} không tồn tại hoặc chưa được tạo.`}
          action={
            <Link to="/my-bookings" className="blue-cta">
              Quay về Lịch chụp của tôi
            </Link>
          }
        />
      )}

      {phase === "ready" && booking && (
        <div className="booking-layout">
          {/* Cột trái: Tóm tắt booking & Thanh toán cọc */}
          <section className="booking-summary package--blue" aria-labelledby="booking-title">
            <div className="booking-card-heading package-top">
              <h2 id="booking-title">Booking {booking.id}</h2>
              <span className="package-mark" aria-hidden="true">
                ✦
              </span>
              <p className="booking-status package-kicker">{booking.status}</p>
            </div>

            <div className="booking-package-inner package-inner">
              <p className="booking-package">
                {booking.packageName} · {booking.serviceName}
              </p>

              <dl className="booking-details">
                <div>
                  <dt>Mã booking</dt>
                  <dd>{booking.id}</dd>
                </div>
                <div>
                  <dt>Khách hàng</dt>
                  <dd>{booking.customerName}</dd>
                </div>
                <div>
                  <dt>Ngày chụp</dt>
                  <dd>{booking.date ? formatDate(booking.date) : "Chưa xếp ngày"}</dd>
                </div>
                <div>
                  <dt>Phụ kiện / Extras</dt>
                  <dd>
                    {booking.extras && booking.extras.length > 0
                      ? booking.extras.map((e) => e.name).join(", ")
                      : "Không có"}
                  </dd>
                </div>
                <div>
                  <dt>Trạng thái ảnh</dt>
                  <dd>{booking.photoStatus || "Chưa có ảnh"}</dd>
                </div>
              </dl>

              <h3 className="cost-heading">Chi phí</h3>
              <dl className="booking-costs">
                <div>
                  <dt>Giá gói trọn gói</dt>
                  <dd>{formatMoney(booking.price?.total)}</dd>
                </div>
                <div className={isAwaitingDeposit ? "deposit-row" : undefined}>
                  <dt>
                    {isCancelled && booking.unappliedDeposit
                      ? "Cọc 30% · đã nhận (hoàn ngoài hệ thống)"
                      : isCancelled
                        ? "Cọc 30%"
                        : booking.unappliedDeposit
                          ? "Cọc 30% · đã nhận (chờ đổi giờ)"
                          : isAwaitingDeposit
                            ? "Cọc 30% · thanh toán bây giờ"
                            : "Cọc 30% · đã thanh toán"}
                  </dt>
                  <dd>{formatMoney(booking.price?.deposit)}</dd>
                </div>
                <div>
                  <dt>Còn lại 70% · thanh toán sau buổi chụp</dt>
                  <dd>{formatMoney(booking.price?.remaining)}</dd>
                </div>
              </dl>
            </div>

            <div className="booking-package-bottom package-bottom">
              {depositError && (
                <div className="form-banner-error" role="alert">
                  {depositError}
                </div>
              )}
              {isCancelled ? (
                <>
                  <p role="status">
                    {booking.cancelReason ? (
                      <>
                        <strong>Lý do hủy:</strong> {booking.cancelReason}
                      </>
                    ) : (
                      "Booking đã hủy."
                    )}
                  </p>
                  {booking.unappliedDeposit && (
                    <p role="status">
                      Đã nhận cọc {formatMoney(booking.unappliedDeposit.amount)} — booking đã hủy,
                      studio sẽ liên hệ xử lý hoàn tiền ngoài hệ thống.
                    </p>
                  )}
                </>
              ) : booking.unappliedDeposit ? (
                <p role="status">
                  Đã nhận cọc {formatMoney(booking.unappliedDeposit.amount)} nhưng lịch vừa bị
                  trùng, studio sẽ liên hệ đổi giờ.
                </p>
              ) : booking.status === "Chờ cọc 30%" ? (
                <>
                  <p className="booking-hold-warning">
                    <strong>Lịch chưa được giữ.</strong> Studio chỉ giữ lịch sau khi bạn đặt cọc 30%
                    thành công và studio kiểm tra lại nhân sự, phòng chụp.
                  </p>

                  <form className="booking-detail-actions" onSubmit={handleInitiateDeposit}>
                    {activeDeposit ? (
                      <p>
                        Giao dịch đang chờ thanh toán đến {formatDateTime(activeDeposit.expiresAt)}.
                      </p>
                    ) : (
                      <div className="booking-field-group">
                        <label htmlFor="deposit-method">Phương thức thanh toán</label>
                        <select
                          id="deposit-method"
                          className="booking-select"
                          value={paymentMethod}
                          disabled={depositSubmitting}
                          onChange={(event) => setPaymentMethod(event.target.value)}
                        >
                          <option value="bank_transfer">Chuyển khoản ngân hàng</option>
                          <option value="vnpay">Cổng VNPAY</option>
                          <option value="momo">Ví điện tử MoMo</option>
                        </select>
                      </div>
                    )}
                    <div className="deposit-action">
                      <button
                        type="submit"
                        className="pink-cta"
                        disabled={depositSubmitting}
                        style={{ width: "100%" }}
                      >
                        {depositSubmitting
                          ? "Đang chuyển tới cổng thanh toán..."
                          : activeDeposit
                            ? "Tiếp tục đặt cọc"
                            : "Thanh toán cọc 30%"}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="deposit-success-banner" role="status">
                  <p style={{ margin: 0 }}>
                    ✦ Khoản cọc 30% đã được ghi nhận thành công ({booking.paymentStatus}). Lịch chụp
                    của bạn đã được xác nhận.
                  </p>
                  <div style={{ marginTop: "var(--space-2)" }}>
                    <Link
                      to={`/gallery/${encodeURIComponent(booking.id)}`}
                      className="pink-cta"
                      style={{ display: "inline-block", textDecoration: "none" }}
                    >
                      Xem thư viện ảnh &amp; Chọn ảnh &rarr;
                    </Link>
                  </div>
                </div>
              )}

              <p className="booking-reminder">
                Sau khi đặt lịch, bạn sẽ nhận nhắc lịch qua email và trong tài khoản trước mốc hẹn
                sớm nhất.
              </p>
            </div>
          </section>

          {/* Cột phải: Lịch chi tiết & Địa điểm */}
          <div className="booking-schedule-column">
            <section className="timeline-card chat-window" aria-labelledby="timeline-title">
              <div className="chat-header">
                <h2 id="timeline-title">
                  <span className="booking-date-prefix">Lịch hẹn ngày</span>{" "}
                  <strong className="booking-date-emphasis">
                    {booking.date ? formatDate(booking.date) : "Chưa xếp ngày"}
                  </strong>
                </h2>
              </div>
              <ol className="appointment-timeline chat-messages">
                {booking.makeup ? (
                  <li className="appointment-item appointment-item--makeup">
                    <p>
                      <strong>
                        {booking.makeup.start}–{booking.makeup.end} — Trang điểm
                      </strong>
                      <br />
                      Makeup với {booking.makeup.staffName || "chuyên viên"} tại studio.
                      <br />
                      <span>Có mặt sớm 10 phút để chuẩn bị.</span>
                    </p>
                  </li>
                ) : (
                  <li className="appointment-item">
                    <p>Gói chụp không bao gồm trang điểm.</p>
                  </li>
                )}

                {booking.shoot ? (
                  <li className="appointment-item appointment-item--shoot">
                    <p>
                      <strong>
                        {booking.shoot.start}–{booking.shoot.end} — Chụp ảnh
                      </strong>
                      <br />
                      Chụp với {booking.shoot.staffName}
                      {booking.shoot.roomName ? ` tại ${booking.shoot.roomName}` : ""}.
                    </p>
                  </li>
                ) : (
                  <li className="appointment-item">
                    <p>Chưa xếp lịch chụp ảnh.</p>
                  </li>
                )}
              </ol>
            </section>

            <section className="location-card note-card" aria-labelledby="location-title">
              <h2 id="location-title">Địa điểm studio</h2>
              <p className="studio-name">DUKStudio</p>
              <address>
                Tầng 3, Tòa nhà Phượng Vĩ, Số 88/12/5 Đường Lê Văn Việt, Khu phố 2, Phường Hiệp Phú,
                Thành phố Thủ Đức, Thành phố Hồ Chí Minh
              </address>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
