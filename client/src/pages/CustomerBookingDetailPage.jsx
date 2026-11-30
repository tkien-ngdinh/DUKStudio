import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import { EmptyState, ErrorState, LoadingState } from '../components/DataStates.jsx';
import { formatDate, formatMoney } from '../utils/format.js';
import { getOnce } from '../utils/requests.js';

export default function CustomerBookingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [bookingState, setBookingState] = useState({
    phase: 'loading',
    booking: null,
    notFound: false,
    message: ''
  });

  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositError, setDepositError] = useState(null);

  const requestId = useRef(0);

  useEffect(() => {
    document.title = `DUKStudio — Chi tiết booking ${id || ''}`;
  }, [id]);

  const loadBooking = useCallback(async () => {
    if (!id) return;
    const reqId = ++requestId.current;
    setBookingState((prev) => ({ ...prev, phase: 'loading', notFound: false, message: '' }));
    setDepositError(null);

    try {
      const data = await getOnce(`/api/bookings/${encodeURIComponent(id)}`);
      if (reqId !== requestId.current) return;

      if (!data?.booking) {
        setBookingState({
          phase: 'ready',
          booking: null,
          notFound: true,
          message: `Không tìm thấy booking ${id}.`
        });
        return;
      }

      setBookingState({
        phase: 'ready',
        booking: data.booking,
        notFound: false,
        message: ''
      });
    } catch (err) {
      if (reqId !== requestId.current) return;
      if (err?.status === 404) {
        setBookingState({
          phase: 'ready',
          booking: null,
          notFound: true,
          message: `Booking ${id} không tồn tại hoặc chưa được tạo.`
        });
      } else {
        setBookingState({
          phase: 'error',
          booking: null,
          notFound: false,
          message: err?.message || 'Không thể tải thông tin chi tiết booking.'
        });
      }
    }
  }, [id]);

  useEffect(() => {
    loadBooking();
    return () => {
      requestId.current += 1;
    };
  }, [loadBooking]);

  const handleInitiateDeposit = async (e) => {
    e.preventDefault();
    if (depositSubmitting || !bookingState.booking) return;

    setDepositSubmitting(true);
    setDepositError(null);

    try {
      const res = await apiFetch('/api/payments/deposit', {
        method: 'POST',
        body: {
          bookingId: bookingState.booking.id,
          paymentMethod
        }
      });

      const payment = res?.payment;
      if (payment && payment.redirectUrl) {
        const txPayload = {
          ...payment,
          paymentMethod
        };
        try {
          sessionStorage.setItem('dukstudio_pending_tx', JSON.stringify(txPayload));
          sessionStorage.removeItem('dukstudio_last_terminal_tx');
        } catch {
          // ignore storage failure
        }
        navigate(payment.redirectUrl, {
          state: { transaction: txPayload }
        });
      } else {
        throw new Error('Máy chủ không trả về địa chỉ chuyển hướng thanh toán.');
      }
    } catch (err) {
      setDepositError(err?.message || 'Không thể khởi tạo giao dịch thanh toán cọc.');
      setDepositSubmitting(false);
    }
  };

  const { phase, booking, notFound, message } = bookingState;

  return (
    <div className="page-main">
      <nav className="booking-detail-nav" aria-label="Điều hướng">
        <Link to="/my-bookings" className="booking-back-link">
          &larr; Về Lịch chụp của tôi
        </Link>
      </nav>

      <div className="page-heading">
        <p className="eyebrow">&lt; G7 &gt;</p>
        <h1>Chi tiết booking {id}</h1>
        <p className="page-subtitle">
          Xem thông tin gói chụp, lịch hẹn đã thống nhất, bảng chi phí và thực hiện thanh toán cọc 30%.
        </p>
      </div>

      {phase === 'loading' && <LoadingState label={`Đang tải chi tiết booking ${id}...`} />}

      {phase === 'error' && (
        <ErrorState
          title="Không thể tải booking"
          message={message}
          onRetry={loadBooking}
        />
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

      {phase === 'ready' && booking && (
        <div className="booking-layout">
          {/* Cột trái: Tóm tắt booking & Thanh toán cọc */}
          <section className="booking-summary package--blue" aria-labelledby="booking-title">
            <div className="booking-card-heading package-top">
              <h2 id="booking-title">Booking {booking.id}</h2>
              <span className="package-mark" aria-hidden="true">✦</span>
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
                  <dd>{booking.date ? formatDate(booking.date) : 'Chưa xếp ngày'}</dd>
                </div>
                <div>
                  <dt>Phụ kiện / Extras</dt>
                  <dd>
                    {booking.extras && booking.extras.length > 0
                      ? booking.extras.map((e) => e.name).join(', ')
                      : 'Không có'}
                  </dd>
                </div>
                <div>
                  <dt>Trạng thái ảnh</dt>
                  <dd>{booking.photoStatus || 'Chưa có ảnh'}</dd>
                </div>
              </dl>

              <h3 className="cost-heading">Chi phí</h3>
              <dl className="booking-costs">
                <div>
                  <dt>Giá gói trọn gói</dt>
                  <dd>{formatMoney(booking.price?.total)}</dd>
                </div>
                <div className="deposit-row">
                  <dt>Cọc 30% · thanh toán bây giờ</dt>
                  <dd>{formatMoney(booking.price?.deposit)}</dd>
                </div>
                <div>
                  <dt>Còn lại 70% · thanh toán sau buổi chụp</dt>
                  <dd>{formatMoney(booking.price?.remaining)}</dd>
                </div>
              </dl>
            </div>

            <div className="booking-package-bottom package-bottom">
              {booking.status === 'Chờ cọc 30%' ? (
                <>
                  <p className="booking-hold-warning">
                    <strong>Lịch chưa được giữ.</strong> Studio chỉ giữ lịch sau khi bạn đặt cọc 30% thành công và studio kiểm tra lại nhân sự, phòng chụp.
                  </p>

                  <form className="booking-detail-actions" onSubmit={handleInitiateDeposit}>
                    <fieldset className="payment-method-fieldset">
                      <legend className="payment-method-legend">Chọn phương thức thanh toán</legend>
                      <div className="payment-methods-options">
                        <label className="payment-method-option" htmlFor="method-bank">
                          <input
                            type="radio"
                            id="method-bank"
                            name="paymentMethod"
                            value="bank_transfer"
                            checked={paymentMethod === 'bank_transfer'}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            disabled={depositSubmitting}
                          />
                          <span className="payment-method-label">Chuyển khoản ngân hàng</span>
                        </label>

                        <label className="payment-method-option" htmlFor="method-vnpay">
                          <input
                            type="radio"
                            id="method-vnpay"
                            name="paymentMethod"
                            value="vnpay"
                            checked={paymentMethod === 'vnpay'}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            disabled={depositSubmitting}
                          />
                          <span className="payment-method-label">Cổng VNPAY</span>
                        </label>

                        <label className="payment-method-option" htmlFor="method-momo">
                          <input
                            type="radio"
                            id="method-momo"
                            name="paymentMethod"
                            value="momo"
                            checked={paymentMethod === 'momo'}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            disabled={depositSubmitting}
                          />
                          <span className="payment-method-label">Ví MoMo</span>
                        </label>
                      </div>
                    </fieldset>

                    {depositError && (
                      <div className="form-banner-error" role="alert">
                        {depositError}
                      </div>
                    )}

                    <div className="deposit-action">
                      <button
                        type="submit"
                        className="pink-cta"
                        disabled={depositSubmitting}
                        style={{ width: '100%' }}
                      >
                        {depositSubmitting ? 'Đang chuyển tới cổng thanh toán...' : 'Thanh toán cọc 30%'}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="deposit-success-banner" role="status">
                  <p style={{ margin: 0 }}>
                    ✦ Khoản cọc 30% đã được ghi nhận thành công ({booking.paymentStatus}). Lịch chụp của bạn đã được xác nhận.
                  </p>
                  <div style={{ marginTop: 'var(--space-2)' }}>
                    <Link
                      to={`/gallery/${encodeURIComponent(booking.id)}`}
                      className="pink-cta"
                      style={{ display: 'inline-block', textDecoration: 'none' }}
                    >
                      Xem thư viện ảnh &amp; Chọn ảnh &rarr;
                    </Link>
                  </div>
                </div>
              )}

              <p className="booking-reminder">
                Sau khi đặt lịch, bạn sẽ nhận nhắc lịch qua email và trong tài khoản 24 giờ trước mốc sớm nhất.
              </p>
            </div>
          </section>

          {/* Cột phải: Lịch chi tiết & Địa điểm */}
          <div className="booking-schedule-column">
            <section className="timeline-card chat-window" aria-labelledby="timeline-title">
              <div className="chat-header">
                <h2 id="timeline-title">
                  <span className="booking-date-prefix">Lịch hẹn ngày</span>{' '}
                  <strong className="booking-date-emphasis">
                    {booking.date ? formatDate(booking.date) : 'Chưa xếp ngày'}
                  </strong>
                </h2>
              </div>
              <ol className="appointment-timeline chat-messages">
                {booking.makeup ? (
                  <li className="appointment-item appointment-item--makeup">
                    <p>
                      <strong>{booking.makeup.start}–{booking.makeup.end} — Trang điểm</strong>
                      <br />
                      Makeup với {booking.makeup.staffName || 'chuyên viên'} tại studio.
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
                      <strong>{booking.shoot.start}–{booking.shoot.end} — Chụp ảnh</strong>
                      <br />
                      Chụp với {booking.shoot.staffName}
                      {booking.shoot.roomName ? ` tại ${booking.shoot.roomName}` : ''}.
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
                Tầng 3, Tòa nhà Phượng Vĩ, Số 88/12/5 Đường Lê Văn Việt, Khu phố 2, Phường Hiệp Phú, Thành phố Thủ Đức, Thành phố Hồ Chí Minh
              </address>
            </section>

            <div className="booking-return">
              <Link to="/my-bookings" className="blue-cta">
                ← Quay về Lịch chụp của tôi
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
