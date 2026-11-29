import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import { EmptyState } from '../components/DataStates.jsx';
import { formatDateTime, formatMoney } from '../utils/format.js';

const STORAGE_KEY = 'dukstudio_pending_tx';

export default function TestPaymentPage() {
  const location = useLocation();

  // Retrieve pending transaction from router state or sessionStorage
  const [tx, setTx] = useState(() => {
    if (location.state?.transaction) {
      return location.state.transaction;
    }
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore JSON parse error
    }
    return null;
  });

  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [outcome, setOutcome] = useState(null); // { result: 'success' | 'failure', data: {...} }

  useEffect(() => {
    document.title = 'DUKStudio — Cổng thanh toán thử';
  }, []);

  const handleResult = async (resultType) => {
    if (submitting || !tx || !tx.transactionId) return;

    setSubmitting(true);
    setApiError(null);

    try {
      const res = await apiFetch('/api/payments/test-result', {
        method: 'POST',
        body: {
          transactionId: tx.transactionId,
          result: resultType
        }
      });

      if (resultType === 'success') {
        try {
          sessionStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore storage removal error
        }
      }

      setOutcome({
        result: resultType,
        data: res
      });
    } catch (err) {
      setApiError(err?.message || 'Không thể gửi kết quả thanh toán tới máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryWithNewTransaction = async () => {
    if (retrying || !tx || !tx.bookingId) return;

    setRetrying(true);
    setApiError(null);

    try {
      const res = await apiFetch('/api/payments/deposit', {
        method: 'POST',
        body: {
          bookingId: tx.bookingId,
          paymentMethod: tx.paymentMethod || 'bank_transfer'
        }
      });

      const newPayment = res?.payment;
      if (!newPayment || !newPayment.transactionId) {
        throw new Error('Không nhận được mã giao dịch mới từ máy chủ.');
      }

      const updatedTx = {
        ...newPayment,
        paymentMethod: tx.paymentMethod || 'bank_transfer'
      };

      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTx));
      } catch {
        // ignore
      }

      setTx(updatedTx);
      setOutcome(null);
    } catch (err) {
      setApiError(err?.message || 'Không thể khởi tạo giao dịch thanh toán mới để thử lại.');
    } finally {
      setRetrying(false);
    }
  };

  const formatMethodLabel = (method) => {
    switch (method) {
      case 'bank_transfer':
        return 'Chuyển khoản ngân hàng';
      case 'vnpay':
        return 'Cổng thanh toán VNPAY';
      case 'momo':
        return 'Ví điện tử MoMo';
      default:
        return method || 'Chuyển khoản';
    }
  };

  return (
    <div className="page-main">
      <div className="test-payment-container">
        <div className="page-heading">
          <p className="eyebrow">&lt; G7 · Sandbox &gt;</p>
          <h1>Cổng thanh toán thử nghiệm</h1>
          <p className="page-subtitle">
            Mô phỏng quy trình xử lý giao dịch cọc 30% tại cổng thanh toán bên thứ ba.
          </p>
        </div>

        {/* Cảnh báo rõ ràng đây là thanh toán thử */}
        <div className="test-payment-notice" role="note">
          <strong>Thông báo thử nghiệm:</strong> Đây là môi trường mô phỏng thanh toán thử nghiệm (sandbox) của DUKStudio. Không có khoản tiền thật nào bị trừ khỏi tài khoản của bạn.
        </div>

        {/* Trường hợp 1: Mở trực tiếp không có giao dịch đang chờ */}
        {!tx && (
          <EmptyState
            title="Không có giao dịch đang chờ"
            description="Không tìm thấy giao dịch thanh toán nào đang chờ xử lý. Bạn chưa khởi tạo giao dịch hoặc phiên giao dịch trước đó đã kết thúc."
            action={
              <Link to="/my-bookings" className="blue-cta">
                Về trang Lịch chụp của tôi
              </Link>
            }
          />
        )}

        {/* Trường hợp 2: Có giao dịch và chưa chọn kết quả */}
        {tx && !outcome && (
          <section className="test-payment-card" aria-labelledby="tx-info-heading">
            <h2 id="tx-info-heading">Thông tin giao dịch cọc 30%</h2>

            <dl className="test-payment-dl">
              <div className="test-payment-row">
                <dt>Mã giao dịch</dt>
                <dd>
                  <code>{tx.transactionId}</code>
                </dd>
              </div>
              <div className="test-payment-row">
                <dt>Mã booking</dt>
                <dd>
                  <Link
                    to={`/bookings/${encodeURIComponent(tx.bookingId)}`}
                    className="customer-booking-id-link"
                    style={{ fontSize: '1rem' }}
                  >
                    {tx.bookingId}
                  </Link>
                </dd>
              </div>
              <div className="test-payment-row">
                <dt>Số tiền cọc 30%</dt>
                <dd>{formatMoney(tx.amount)}</dd>
              </div>
              <div className="test-payment-row">
                <dt>Phương thức thanh toán</dt>
                <dd>{formatMethodLabel(tx.paymentMethod)}</dd>
              </div>
              <div className="test-payment-row">
                <dt>Trạng thái giao dịch</dt>
                <dd>
                  <span className="status-badge status-badge--waiting-deposit">
                    Chờ xử lý kết quả
                  </span>
                </dd>
              </div>
            </dl>

            <div className="test-payment-status-message">
              ✦ Giao dịch đang chờ bạn xác nhận kết quả mô phỏng. Hệ thống không tự gửi kết quả thanh toán khi bạn chưa chọn.
            </div>

            {apiError && (
              <div className="form-banner-error" role="alert">
                {apiError}
              </div>
            )}

            <div className="test-payment-actions">
              <button
                type="button"
                className="btn-payment-success"
                onClick={() => handleResult('success')}
                disabled={submitting}
              >
                {submitting ? 'Đang gửi kết quả...' : 'Mô phỏng thanh toán thành công'}
              </button>

              <button
                type="button"
                className="btn-payment-failure"
                onClick={() => handleResult('failure')}
                disabled={submitting}
              >
                {submitting ? 'Đang gửi kết quả...' : 'Mô phỏng thanh toán thất bại'}
              </button>
            </div>
          </section>
        )}

        {/* Trường hợp 3: Kết quả Thành công */}
        {tx && outcome && outcome.result === 'success' && (
          <section className="payment-result-card payment-result-card--success" role="alert">
            <h2>Thanh toán cọc 30% thành công!</h2>
            <p>
              Khoản cọc <strong>{formatMoney(tx.amount)}</strong> cho booking{' '}
              <strong>{tx.bookingId}</strong> đã được ghi nhận thành công vào hệ thống DUKStudio.
            </p>
            <p>
              <strong>Trạng thái booking đã cập nhật:</strong>{' '}
              <span className="status-badge status-badge--confirmed">Đã đặt lịch</span>
            </p>
            <p className="section-note">
              Lịch chụp của bạn đã được giữ an toàn. Studio sẽ liên hệ và gửi nhắc lịch tự động trước ngày chụp.
            </p>

            <div className="payment-result-actions">
              <Link to={`/bookings/${encodeURIComponent(tx.bookingId)}`} className="pink-cta">
                Xem chi tiết booking {tx.bookingId}
              </Link>
              <Link to="/my-bookings" className="blue-cta">
                Về Lịch chụp của tôi
              </Link>
            </div>
          </section>
        )}

        {/* Trường hợp 4: Kết quả Thất bại */}
        {tx && outcome && outcome.result === 'failure' && (
          <section className="payment-result-card payment-result-card--failure" role="alert">
            <h2>Thanh toán không thành công</h2>
            <p>
              {outcome.data?.message ||
                'Giao dịch thanh toán cọc đã thất bại. Trạng thái booking của bạn không thay đổi.'}
            </p>
            <p>
              <strong>Trạng thái booking hiện tại:</strong>{' '}
              <span className="status-badge status-badge--waiting-deposit">Chờ cọc 30%</span>{' '}
              (Lịch chụp chưa được giữ).
            </p>
            <p className="section-note">
              Bạn có thể khởi tạo một giao dịch mới để thử lại, hoặc quay về trang chi tiết booking để chọn phương thức khác.
            </p>

            {apiError && (
              <div className="form-banner-error" role="alert">
                {apiError}
              </div>
            )}

            <div className="payment-result-actions">
              <button
                type="button"
                className="pink-cta"
                onClick={handleRetryWithNewTransaction}
                disabled={retrying}
              >
                {retrying ? 'Đang khởi tạo giao dịch mới...' : 'Thử lại thanh toán (Tạo giao dịch mới)'}
              </button>

              <Link to={`/bookings/${encodeURIComponent(tx.bookingId)}`} className="blue-cta">
                Quay về chi tiết booking {tx.bookingId}
              </Link>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
