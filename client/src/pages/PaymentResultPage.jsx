import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { EmptyState, ErrorState, LoadingState } from "../components/DataStates.jsx";
import { formatMoney } from "../utils/format.js";
import { translateApiError } from "../utils/labels.js";
import { readVnpayReturn } from "../utils/payments.js";

const OUTCOMES = {
  paid: ["Thanh toán đã được ghi nhận", "Khoản thanh toán đã được áp dụng cho booking."],
  failed: ["Thanh toán không thành công", "Trạng thái booking được giữ nguyên."],
  expired: ["Giao dịch đã hết hạn", "Bạn có thể xem lại trạng thái thanh toán trong booking."],
  paid_unapplied: ["Đã nhận cọc, lịch chưa được giữ", "Studio sẽ liên hệ để đổi lịch chụp."],
  received_late: ["Đã nhận thanh toán sau hạn", "Khoản tiền này chưa được áp dụng cho booking."],
  reconciliation_pending: [
    "Đang đối soát thanh toán",
    "Vui lòng chờ studio xác nhận giao dịch trước khi thanh toán lại.",
  ],
  captured_extra: [
    "Đã ghi nhận khoản thanh toán phát sinh",
    "Vui lòng liên hệ studio để được hỗ trợ.",
  ],
  pending: ["Đang chờ xác nhận", "Bạn có thể xem lại trạng thái giao dịch trong booking."],
};

function PaymentOutcome({ result }) {
  const { payment, booking } = result;
  const [title, description] = OUTCOMES[payment.status] ?? [
    "Kết quả thanh toán",
    "Xem trạng thái hiện tại trong chi tiết booking.",
  ];
  const bookingId = encodeURIComponent(booking.id);
  const bookingPath = "/bookings/" + bookingId;
  const galleryPath = "/gallery/" + bookingId;

  const cardTone =
    payment.status === "paid"
      ? " payment-result-card--success"
      : payment.status === "pending"
        ? " payment-result-card--pending"
        : " payment-result-card--failure";

  return (
    <section className={`payment-result-card${cardTone}`} aria-live="polite">
      <h2>{title}</h2>
      <p>{result.explanation || description}</p>
      {result.retryable === true && <p>Bạn có thể bắt đầu một giao dịch mới từ booking.</p>}
      {result.suggestions?.length > 0 && (
        <ul>
          {result.suggestions.map(({ time, text }) => (
            <li key={time}>{text || time}</li>
          ))}
        </ul>
      )}
      <dl className="test-payment-dl">
        <div className="test-payment-row">
          <dt>Booking</dt>
          <dd>{booking.id}</dd>
        </div>
        <div className="test-payment-row">
          <dt>{payment.type === "remaining" ? "Thanh toán 70%" : "Cọc 30%"}</dt>
          <dd>{formatMoney(payment.amount)}</dd>
        </div>
        <div className="test-payment-row">
          <dt>Trạng thái booking</dt>
          <dd>
            {booking.status} · {booking.paymentStatus}
          </dd>
        </div>
      </dl>
      <div className="payment-result-actions">
        {payment.type === "remaining" && (
          <Link to={galleryPath} className="pink-cta">
            Về thư viện ảnh
          </Link>
        )}
        <Link to={bookingPath} className="blue-cta">
          Xem chi tiết booking
        </Link>
        <Link to="/my-bookings" className="blue-cta">
          Về lịch chụp của tôi
        </Link>
      </div>
    </section>
  );
}

export default function PaymentResultPage() {
  const { search } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ phase: "loading" });

  useEffect(() => {
    document.title = "DUKStudio — Kết quả thanh toán";
  }, []);

  useEffect(() => {
    let payload;
    try {
      payload = readVnpayReturn(search);
    } catch (error) {
      setState({ phase: "error", message: error.message });
      return;
    }
    if (Object.keys(payload).length === 0) {
      setState({ phase: "empty" });
      return;
    }

    const controller = new AbortController();
    setState({ phase: "loading" });
    apiFetch("/api/payments/vnpay/return", {
      method: "POST",
      body: payload,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result?.payment || !result?.booking?.id) {
          throw new Error("Máy chủ chưa trả về kết quả giao dịch.");
        }
        setState({ phase: "ready", result });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        const translatedFields = Object.values(error.fields ?? {})
          .map((value) => translateApiError(value))
          .filter(Boolean)
          .join(" ");
        setState({
          phase: "error",
          message:
            translatedFields ||
            translateApiError(
              error.message,
              "Không thể xác minh kết quả thanh toán. Vui lòng thử lại.",
            ),
          retryable: !error.status || error.status >= 500,
        });
      });
    return () => controller.abort();
  }, [search, attempt]);

  return (
    <div className="page-main">
      <div className="test-payment-container">
        <div className="page-heading">
          <h1>Kết quả thanh toán</h1>
        </div>
        {state.phase === "loading" && <LoadingState label="Đang xác minh kết quả thanh toán..." />}
        {state.phase === "empty" && (
          <EmptyState
            title="Không có kết quả thanh toán"
            action={<Link to="/my-bookings">Về lịch chụp của tôi</Link>}
          />
        )}
        {state.phase === "error" && (
          <>
            <ErrorState
              title="Không thể xác minh kết quả thanh toán"
              message={state.message}
              onRetry={state.retryable ? () => setAttempt((previous) => previous + 1) : undefined}
            />
            <div className="payment-result-error-actions">
              <Link to="/my-bookings" className="blue-cta">
                Về lịch chụp của tôi
              </Link>
            </div>
          </>
        )}
        {state.phase === "ready" && <PaymentOutcome result={state.result} />}
      </div>
    </div>
  );
}
