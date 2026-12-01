import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import { EmptyState } from '../components/DataStates.jsx';
import { formatDateTime, formatMoney } from '../utils/format.js';

const PENDING_STORAGE_KEY = 'dukstudio_pending_tx';
const TERMINAL_STORAGE_KEY = 'dukstudio_terminal_txs';
const LAST_TERMINAL_KEY = 'dukstudio_last_terminal_tx';

function getTerminalTxs() {
  try {
    const raw = sessionStorage.getItem(TERMINAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function isTxTerminal(txId) {
  if (!txId) return false;
  const terminals = getTerminalTxs();
  return Boolean(terminals[txId]);
}

function markTerminalTx(txId, outcomeData) {
  if (!txId) return;
  try {
    const terminals = getTerminalTxs();
    terminals[txId] = outcomeData;
    sessionStorage.setItem(TERMINAL_STORAGE_KEY, JSON.stringify(terminals));
  } catch {
    // ignore
  }
}

export default function TestPaymentPage() {
  const location = useLocation();

  const [init] = useState(() => {
    // 1. Check if there is an active pending transaction in sessionStorage
    try {
      const rawPending = sessionStorage.getItem(PENDING_STORAGE_KEY);
      if (rawPending) {
        const parsed = JSON.parse(rawPending);
        if (parsed?.transactionId) {
          if (isTxTerminal(parsed.transactionId)) {
            sessionStorage.removeItem(PENDING_STORAGE_KEY);
          } else {
            return { tx: parsed, outcome: null };
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. Check location.state if passed via router navigate
    if (location.state?.transaction) {
      const navTx = location.state.transaction;
      if (navTx?.transactionId && !isTxTerminal(navTx.transactionId)) {
        try {
          sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(navTx));
        } catch {
          // ignore
        }
        return { tx: navTx, outcome: null };
      }
    }

    // 3. Check if there is a last terminal transaction (e.g. reloaded after success or failure)
    try {
      const rawTerminal = sessionStorage.getItem(LAST_TERMINAL_KEY);
      if (rawTerminal) {
        const parsed = JSON.parse(rawTerminal);
        if (parsed?.tx?.transactionId && parsed.outcome) {
          return { tx: parsed.tx, outcome: parsed.outcome };
        }
      }
    } catch {
      // ignore
    }

    // 4. Default: No pending or terminal transaction
    return { tx: null, outcome: null };
  });

  const [tx, setTx] = useState(init.tx);
  const [outcome, setOutcome] = useState(init.outcome);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [apiError, setApiError] = useState(null);

  useEffect(() => {
    document.title = 'DUKStudio — Cổng thanh toán thử';
  }, []);

  const handleResult = async (resultType) => {
    if (submitting || retrying || !tx || !tx.transactionId) return;

    // Terminal guard: cannot submit outcome if transaction has already ended
    if (isTxTerminal(tx.transactionId)) {
      setApiError('Giao dịch này đã kết thúc và không thể chuyển sang kết quả khác.');
      return;
    }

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

      // HTTP 200 OK: API confirmed result. Mark as terminal and cease pending state.
      const outcomeData = {
        result: resultType,
        data: res
      };

      markTerminalTx(tx.transactionId, outcomeData);

      try {
        sessionStorage.removeItem(PENDING_STORAGE_KEY);
        sessionStorage.setItem(LAST_TERMINAL_KEY, JSON.stringify({ tx, outcome: outcomeData }));
        const currentState = window.history.state || {};
        window.history.replaceState({ ...currentState, usr: null }, document.title);
      } catch {
        // ignore storage removal errors
      }

      setOutcome(outcomeData);
    } catch (err) {
      // HTTP / Network failure: Keep transaction pending so customer can retry sending the same transaction
      setApiError(err?.message || 'Không thể gửi kết quả thanh toán tới máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const isRemaining = tx?.type === 'remaining';

  const handleRetryWithNewTransaction = async () => {
    if (submitting || retrying || !tx || !tx.bookingId) return;

    // Precondition guard: Only allow retry when previous transaction reached terminal failure
    if (!outcome || outcome.result !== 'failure') {
      setApiError('Chỉ có thể tạo giao dịch mới khi giao dịch trước đó đã kết thúc thất bại.');
      return;
    }

    setRetrying(true);
    setApiError(null);

    try {
      const endpoint = isRemaining ? '/api/payments/remaining' : '/api/payments/deposit';
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: {
          bookingId: tx.bookingId,
          paymentMethod: tx.paymentMethod || 'bank_transfer'
        }
      });

      const newPayment = res?.payment;
      if (!newPayment || !newPayment.transactionId) {
        throw new Error('Máy chủ không trả về thông tin giao dịch mới.');
      }

      const updatedTx = {
        ...newPayment,
        paymentMethod: tx.paymentMethod || 'bank_transfer'
      };

      // Save new transaction as the ONLY active pending transaction
      try {
        sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(updatedTx));
        sessionStorage.removeItem(LAST_TERMINAL_KEY);
        const currentState = window.history.state || {};
        window.history.replaceState({ ...currentState, usr: { transaction: updatedTx } }, document.title);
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

  const isCurrentTxTerminal = tx && isTxTerminal(tx.transactionId);

  return (
    <div className="page-main">
      <div className="test-payment-container">
        <div className="page-heading">
          <p className="eyebrow">{isRemaining ? '< G9 · Sandbox >' : '< G7 · Sandbox >'}</p>
          <h1>Cổng thanh toán thử nghiệm</h1>
          <p className="page-subtitle">
            {isRemaining
              ? 'Thanh toán thử nghiệm quy trình xử lý giao dịch thanh toán 70% còn lại tại cổng thanh toán bên thứ ba.'
              : 'Thanh toán thử nghiệm quy trình xử lý giao dịch cọc 30% tại cổng thanh toán bên thứ ba.'}
          </p>
        </div>

        {/* Cảnh báo rõ ràng đây là thanh toán thử */}
        <div className="test-payment-notice" role="note">
          <strong>Thông báo thử nghiệm:</strong> Đây là môi trường thanh toán thử nghiệm (sandbox) của DUKStudio. Không có khoản tiền thật nào bị trừ khỏi tài khoản của bạn.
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

        {/* Trường hợp 2: Có giao dịch đang pending (chưa terminal và chưa có outcome) */}
        {tx && !outcome && !isCurrentTxTerminal && (
          <section className="test-payment-card" aria-labelledby="tx-info-heading">
            <h2 id="tx-info-heading">
              {isRemaining ? 'Thông tin giao dịch thanh toán 70% còn lại' : 'Thông tin giao dịch cọc 30%'}
            </h2>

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
                <dt>{isRemaining ? 'Số tiền thanh toán 70%' : 'Số tiền cọc 30%'}</dt>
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
              ✦ Giao dịch đang chờ bạn xác nhận kết quả thử nghiệm. Hệ thống không tự gửi kết quả thanh toán khi bạn chưa chọn.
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
                disabled={submitting || retrying}
              >
                {submitting ? 'Đang gửi kết quả...' : 'Thanh toán thử: Thành công'}
              </button>

              <button
                type="button"
                className="btn-payment-failure"
                onClick={() => handleResult('failure')}
                disabled={submitting || retrying}
              >
                {submitting ? 'Đang gửi kết quả...' : 'Thanh toán thử: Thất bại'}
              </button>
            </div>
          </section>
        )}

        {/* Trường hợp 3: Kết quả Thành công */}
        {tx && outcome && outcome.result === 'success' && (
          <section className="payment-result-card payment-result-card--success" role="alert">
            <h2>{isRemaining ? 'Thanh toán 70% còn lại thành công!' : 'Thanh toán cọc 30% thành công!'}</h2>
            <p>
              Khoản {isRemaining ? 'thanh toán 70% còn lại' : 'cọc 30%'} <strong>{formatMoney(tx.amount)}</strong> cho booking{' '}
              <strong>{tx.bookingId}</strong> đã được ghi nhận thành công vào hệ thống DUKStudio.
            </p>
            <p>
              <strong>Trạng thái thanh toán:</strong>{' '}
              <span className="status-badge status-badge--confirmed">
                {outcome.data?.booking?.paymentStatus || (isRemaining ? 'Đã thanh toán đủ' : outcome.data?.booking?.status || 'Đã đặt lịch')}
              </span>
            </p>
            <p className="section-note">
              {isRemaining
                ? 'Bạn đã hoàn tất thanh toán toàn bộ chi phí hợp đồng. Giờ đây bạn có thể quay lại trang Thư viện ảnh để xác nhận nhận ảnh và tải bộ ảnh hoàn thiện khi studio đính kèm.'
                : 'Lịch chụp của bạn đã được giữ an toàn. Studio sẽ liên hệ và gửi nhắc lịch tự động trước ngày chụp.'}
            </p>

            <div className="payment-result-actions">
              {isRemaining && (
                <Link to={`/gallery/${encodeURIComponent(tx.bookingId)}`} className="pink-cta">
                  Về Thư viện ảnh / Nhận ảnh
                </Link>
              )}
              <Link to={`/bookings/${encodeURIComponent(tx.bookingId)}`} className={isRemaining ? 'blue-cta' : 'pink-cta'}>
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
              {outcome.data?.message?.startsWith('Payment failed')
                ? 'Thanh toán thất bại. Trạng thái đặt lịch của bạn không đổi; bạn có thể thử lại.'
                : outcome.data?.message ||
                  (isRemaining
                    ? 'Giao dịch thanh toán 70% còn lại đã thất bại. Trạng thái thanh toán của bạn không thay đổi.'
                    : 'Giao dịch thanh toán cọc đã thất bại. Trạng thái booking của bạn không thay đổi.')}
            </p>
            <p>
              <strong>Trạng thái hiện tại:</strong>{' '}
              <span className="status-badge status-badge--waiting-deposit">
                {outcome.data?.booking?.paymentStatus || outcome.data?.booking?.status || (isRemaining ? 'Đã cọc 30%' : 'Chờ cọc 30%')}
              </span>
            </p>
            <p className="section-note">
              Giao dịch này đã kết thúc thất bại. Bạn có thể khởi tạo một giao dịch mới để thử lại, hoặc quay về trang chi tiết booking để chọn phương thức khác.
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
                disabled={retrying || submitting}
              >
                {retrying ? 'Đang khởi tạo giao dịch mới...' : 'Thử lại thanh toán (Tạo giao dịch mới)'}
              </button>

              {isRemaining && (
                <Link to={`/gallery/${encodeURIComponent(tx.bookingId)}`} className="blue-cta">
                  Quay về Thư viện ảnh
                </Link>
              )}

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
