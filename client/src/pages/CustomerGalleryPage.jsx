import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import { getOnce } from '../utils/requests.js';
import { LoadingState, ErrorState, EmptyState } from '../components/DataStates.jsx';
import { formatMoney } from '../utils/format.js';

const PENDING_STORAGE_KEY = 'dukstudio_pending_tx';
const LAST_TERMINAL_KEY = 'dukstudio_last_terminal_tx';

export default function CustomerGalleryPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const requestIdRef = useRef(0);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Selection state
  const [selectedIds, setSelectedIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [selectionSaving, setSelectionSaving] = useState(false);
  const [selectionError, setSelectionError] = useState(null);
  const [selectionSuccess, setSelectionSuccess] = useState(null);

  // Remaining payment state
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [payingRemaining, setPayingRemaining] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [jobIncompleteError, setJobIncompleteError] = useState(false);

  // Receive deliverables state
  const [receiving, setReceiving] = useState(false);
  const [receiveError, setReceiveError] = useState(null);
  const [receiveSuccess, setReceiveSuccess] = useState(null);

  const handleRetry = useCallback(() => {
    setReloadTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!id) return;

    const currentRequestId = ++requestIdRef.current;
    let isCancelled = false;

    // 1. Immediately reset / sync all state for the new route/ID
    setBooking(null);
    setLoading(true);
    setError(null);
    setSelectedIds([]);
    setSelectionError(null);
    setSelectionSuccess(null);
    setSelectionSaving(false);
    setPaymentError(null);
    setPayingRemaining(false);
    setReceiveError(null);
    setReceiveSuccess(null);
    setReceiving(false);

    // Load notes specifically for this ID from sessionStorage (isolated per booking)
    try {
      const savedNotes = sessionStorage.getItem(`dukstudio_notes_${id}`);
      setNotes(savedNotes || '');
    } catch {
      setNotes('');
    }

    // Load persisted job-incomplete block specifically for this booking ID
    try {
      const isBlocked = sessionStorage.getItem(`dukstudio_job_incomplete_${id}`) === 'true';
      setJobIncompleteError(isBlocked);
    } catch {
      setJobIncompleteError(false);
    }

    // 2. Fetch booking using getOnce to coalesce StrictMode duplicate GETs
    getOnce(`/api/bookings/${encodeURIComponent(id)}`)
      .then((data) => {
        // Drop response if unmounted or superseded by a newer request/route change
        if (isCancelled || requestIdRef.current !== currentRequestId) return;

        const b = data?.booking;
        if (!b) {
          setBooking(null);
          return;
        }

        setBooking(b);
        setSelectedIds(Array.isArray(b?.selectedPhotoIds) ? b.selectedPhotoIds : []);

        if (b?.retouchNotes || b?.notes) {
          setNotes(b.retouchNotes || b.notes);
          try {
            sessionStorage.setItem(`dukstudio_notes_${id}`, b.retouchNotes || b.notes);
          } catch {
            // ignore
          }
        }

        // Reliable evidence from API data that final payment or completion is reached:
        // Clear persisted incomplete block
        if (b?.hasFinalPayment || b?.paymentStatus === 'Đã thanh toán đủ' || b?.status === 'Hoàn thành') {
          try {
            sessionStorage.removeItem(`dukstudio_job_incomplete_${id}`);
          } catch {
            // ignore
          }
          setJobIncompleteError(false);
        }
      })
      .catch((err) => {
        if (isCancelled || requestIdRef.current !== currentRequestId) return;
        setError(err?.message || 'Không thể tải thông tin thư viện ảnh.');
      })
      .finally(() => {
        if (!isCancelled && requestIdRef.current === currentRequestId) {
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
      if (requestIdRef.current === currentRequestId) requestIdRef.current += 1;
    };
  }, [id, reloadTrigger]);

  useEffect(() => {
    if (booking?.id) {
      document.title = `DUKStudio — Thư viện ảnh & Nhận ảnh (${booking.id})`;
    } else {
      document.title = 'DUKStudio — Thư viện ảnh';
    }
  }, [booking?.id]);

  const maxSelect = Math.min(30, Number.isInteger(booking?.maxSelect) ? booking.maxSelect : 30);
  const previews = Array.isArray(booking?.previews) ? booking.previews : [];
  const isSelectionLocked = Boolean(
    booking?.hasFinalPayment ||
    booking?.paymentStatus === 'Đã thanh toán đủ' ||
    booking?.status === 'Hoàn thành'
  );

  // Toggle photo selection
  const handleTogglePhoto = (photoId) => {
    if (isSelectionLocked) return;

    setSelectionError(null);
    setSelectionSuccess(null);

    setSelectedIds((prev) => {
      if (prev.includes(photoId)) {
        return prev.filter((pid) => pid !== photoId);
      } else {
        if (prev.length >= maxSelect) {
          setSelectionError(`Gói chụp chỉ cho phép chọn tối đa ${maxSelect} ảnh. Vui lòng bỏ chọn bớt trước khi chọn thêm.`);
          return prev;
        }
        return [...prev, photoId];
      }
    });
  };

  // Submit selected photos to POST /api/gallery/:id/select
  const handleSaveSelection = async (e) => {
    e?.preventDefault();
    if (selectionSaving || isSelectionLocked || !booking || booking.id !== id) return;
    const bookingId = id;
    const requestId = requestIdRef.current;
    const photoIds = [...selectedIds];
    const submittedNotes = notes.trim();

    if (photoIds.length === 0) {
      setSelectionError('Vui lòng chọn ít nhất 1 ảnh để gửi chỉnh sửa.');
      return;
    }
    if (photoIds.length > maxSelect) {
      setSelectionError('Số ảnh đã chọn vượt quá giới hạn tối đa ' + maxSelect + ' ảnh.');
      return;
    }

    setSelectionSaving(true);
    setSelectionError(null);
    setSelectionSuccess(null);
    try {
      const payload = { photoIds };
      if (submittedNotes) {
        payload.notes = submittedNotes;
        try { sessionStorage.setItem('dukstudio_notes_' + bookingId, submittedNotes); } catch { /* ignore */ }
      }
      const res = await apiFetch('/api/gallery/' + encodeURIComponent(bookingId) + '/select', {
        method: 'POST', body: payload
      });
      if (requestIdRef.current !== requestId) return;

      setSelectionSuccess('Đã lưu thành công ' + (res.selectedCount || photoIds.length) + ' ảnh cần chỉnh sửa vào hệ thống!');
      setBooking((prev) => prev?.id === bookingId ? {
        ...prev,
        selectedPhotoIds: photoIds,
        photoStatus: res.status || 'Đã chọn ảnh'
      } : prev);
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      const fieldsErr = err?.fields?.photoIds || err?.fields?.notes;
      setSelectionError(fieldsErr || err?.message || 'Không thể lưu lựa chọn ảnh. Vui lòng thử lại.');
    } finally {
      if (requestIdRef.current === requestId) setSelectionSaving(false);
    }
  };

  // Check conditions for 70% remaining balance payment
  const hasDepositSettled = Boolean(
    booking?.hasDeposit ||
    booking?.paymentStatus === 'Đã cọc 30%' ||
    booking?.paymentStatus === 'Đã thanh toán đủ'
  );

  // Condition 2: Photographer job complete
  // From customer-readable booking data:
  // - Previews must be present
  // - photoStatus must be active beyond 'Chưa có ảnh' (e.g. 'Chờ chọn ảnh', 'Đã chọn ảnh', etc.)
  // - And not flagged as incomplete by server response (409 CONFLICT)
  const isPhotoStatusReady = Boolean(
    booking?.photoStatus &&
    booking?.photoStatus !== 'Chưa có ảnh'
  );
  const isPhotographyJobComplete = Boolean(
    previews.length > 0 &&
    isPhotoStatusReady &&
    !jobIncompleteError
  );

  const hasSavedSelection = Array.isArray(booking?.selectedPhotoIds) && booking.selectedPhotoIds.length > 0;
  const isRemainingUnpaid = !(booking?.hasFinalPayment || booking?.paymentStatus === 'Đã thanh toán đủ');
  const isBookingConfirmed = booking?.status === 'Đã đặt lịch';

  const canPayRemaining =
    hasDepositSettled &&
    isPhotographyJobComplete &&
    hasSavedSelection &&
    isRemainingUnpaid &&
    isBookingConfirmed;

  // After a prior 409, let the customer explicitly recheck with the authoritative server.
  const canRecheckRemainingPayment = Boolean(
    jobIncompleteError && hasDepositSettled && hasSavedSelection && isRemainingUnpaid && isBookingConfirmed
  );
  const canInitiateRemainingPayment = canPayRemaining || canRecheckRemainingPayment;

  // Initiate 70% remaining payment -> redirect to /payment/test
  const handleInitiateRemainingPayment = async () => {
    if (payingRemaining || !canInitiateRemainingPayment || !booking || booking.id !== id) return;
    const bookingId = id;
    const requestId = requestIdRef.current;
    setPayingRemaining(true);
    setPaymentError(null);
    try {
      const res = await apiFetch('/api/payments/remaining', {
        method: 'POST', body: { bookingId, paymentMethod }
      });
      const payment = res?.payment;
      if (!payment?.transactionId) throw new Error('Máy chủ không trả về thông tin giao dịch thanh toán.');
      const txWithMethod = { ...payment, paymentMethod };
      try {
        sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(txWithMethod));
        sessionStorage.removeItem(LAST_TERMINAL_KEY);
        sessionStorage.removeItem('dukstudio_job_incomplete_' + bookingId);
      } catch { /* router state still carries the transaction */ }
      if (requestIdRef.current === requestId) setJobIncompleteError(false);
      // Finish the exact checkout the customer explicitly initiated.
      navigate('/payment/test', { state: { transaction: txWithMethod } });
    } catch (err) {
      const isPrerequisiteConflict = err?.code === 'CONFLICT' &&
        (err?.message?.includes('photography job') || err?.message?.includes('photo selections'));
      if (isPrerequisiteConflict) {
        try { sessionStorage.setItem('dukstudio_job_incomplete_' + bookingId, 'true'); } catch { /* ignore */ }
      }
      if (requestIdRef.current === requestId) {
        if (isPrerequisiteConflict) setJobIncompleteError(true);
        setPaymentError(err?.message || 'Không thể khởi tạo giao dịch thanh toán 70% còn lại.');
      }
    } finally {
      if (requestIdRef.current === requestId) setPayingRemaining(false);
    }
  };

  // Conditions for confirming photo receipt
  const isPaidInFull = Boolean(booking?.hasFinalPayment || booking?.paymentStatus === 'Đã thanh toán đủ');
  const hasFinalLink = Boolean(booking?.finalLink);
  const isCompleted = booking?.status === 'Hoàn thành' || booking?.photoStatus === 'Đã nhận ảnh';

  const canReceivePhotos = hasSavedSelection && isPaidInFull && hasFinalLink && !isCompleted;

  // Confirm photo receipt -> POST /api/gallery/:id/receive
  const handleReceivePhotos = async () => {
    if (receiving || !canReceivePhotos || !booking || booking.id !== id) return;
    const bookingId = id;
    const requestId = requestIdRef.current;
    setReceiving(true);
    setReceiveError(null);
    setReceiveSuccess(null);
    try {
      const res = await apiFetch('/api/gallery/' + encodeURIComponent(bookingId) + '/receive', {
        method: 'POST', body: {}
      });
      if (requestIdRef.current !== requestId) return;
      setReceiveSuccess('Đã xác nhận nhận ảnh thành công! Hợp đồng dịch vụ hoàn tất.');
      setBooking((prev) => prev?.id === bookingId ? {
        ...prev,
        status: res?.booking?.status || 'Hoàn thành',
        photoStatus: 'Đã nhận ảnh',
        finalLink: res?.booking?.finalLink || prev.finalLink
      } : prev);
    } catch (err) {
      if (requestIdRef.current === requestId) {
        setReceiveError(err?.message || 'Không thể xác nhận nhận ảnh. Vui lòng thử lại.');
      }
    } finally {
      if (requestIdRef.current === requestId) setReceiving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-main">
        <div className="page-heading">
          <h1>Thư viện ảnh</h1>
        </div>
        <LoadingState label="Đang tải thư viện ảnh và thông tin bàn giao..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-main">
        <div className="page-heading">
          <h1>Thư viện ảnh</h1>
        </div>
        <ErrorState message={error} onRetry={handleRetry} />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="page-main">
        <div className="page-heading">
          <h1>Thư viện ảnh</h1>
        </div>
        <EmptyState
          title="Không tìm thấy booking"
          description="Booking không tồn tại hoặc bạn không có quyền xem thư viện ảnh này."
          action={
            <Link to="/my-bookings" className="blue-cta">
              Về Lịch chụp của tôi
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="page-main">
      <div className="customer-bookings-container">
        {/* Navigation Breadcrumb */}
        <nav className="booking-detail-nav" aria-label="Điều hướng">
          <Link to="/my-bookings" className="booking-back-link">
            &larr; Về Lịch chụp của tôi
          </Link>
          <span className="booking-detail-nav-separator" aria-hidden="true">/</span>
          <Link to={`/bookings/${encodeURIComponent(booking.id)}`} className="booking-back-link">
            Chi tiết booking {booking.id}
          </Link>
        </nav>

        {/* Page Heading */}
        <div className="page-heading">
          <p className="eyebrow">&lt; G9 · Khách hàng &gt;</p>
          <h1>Thư viện ảnh &amp; Nhận ảnh</h1>
          <p className="page-subtitle">
            Xem trước ảnh chụp, lựa chọn ảnh cần chỉnh sửa chuyên nghiệp, hoàn tất thanh toán và nhận bộ ảnh hoàn thiện.
          </p>
        </div>

        <div className="gallery-layout">
          {/* Section 1: Photo Selection Control & Preview Grid */}
          <section className="gallery-control-panel" aria-labelledby="gallery-select-heading">
            <div className="gallery-control-header">
              <div>
                <h2 id="gallery-select-heading" style={{ margin: 0, color: 'var(--deep-blue)' }}>
                  Chọn ảnh chỉnh sửa ({booking.packageName || booking.serviceName})
                </h2>
                <p style={{ margin: 'var(--space-1) 0 0', color: 'var(--forest-ink-subtle)', fontSize: '1rem' }}>
                  Gói chụp cho phép chọn tối đa <strong>{maxSelect}</strong> ảnh để nhiếp ảnh gia chỉnh sửa hoàn thiện.
                </p>
              </div>

              <div
                className={`gallery-counter-badge ${selectedIds.length >= maxSelect ? 'is-max' : ''}`}
                aria-live="polite"
              >
                Đã chọn: <span>{selectedIds.length}</span> / {maxSelect} ảnh
              </div>
            </div>

            {isSelectionLocked && (
              <div className="test-payment-notice" role="note">
                🔒 <strong>Lựa chọn ảnh đã được khóa:</strong> Bạn đã hoàn tất thanh toán 70% còn lại hoặc hợp đồng đã hoàn thành. Danh sách ảnh chọn đã được chuyển cho đội ngũ hậu kỳ và không thể thay đổi thêm.
              </div>
            )}

            {selectionError && (
              <div className="form-banner-error" role="alert">
                {selectionError}
              </div>
            )}

            {selectionSuccess && (
              <div className="form-banner-success" role="alert">
                {selectionSuccess}
              </div>
            )}

            {/* Preview photos grid */}
            {previews.length === 0 ? (
              <EmptyState
                title="Chưa có ảnh xem trước"
                description="Nhiếp ảnh gia đang xử lý ảnh sau buổi chụp và sẽ tải ảnh xem trước lên hệ thống sớm. Vui lòng quay lại sau."
              />
            ) : (
              <>
                <ul className="gallery-grid">
                  {previews.map((photo, idx) => {
                    const isSelected = selectedIds.includes(photo.id);
                    const checkboxId = `photo-check-${photo.id}`;

                    return (
                      <li
                        key={photo.id}
                        className={`gallery-photo-card ${isSelected ? 'is-selected' : ''}`}
                      >
                        <div className="gallery-thumbnail-wrap">
                          <img
                            src={photo.url}
                            alt={photo.alt || photo.filename || `Ảnh xem trước ${idx + 1}`}
                            className="gallery-thumbnail"
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = `data:image/svg+xml;utf8,${encodeURIComponent(
                                `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#f1f5f9"/><text x="50%" y="45%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="20" fill="#64748b">DUKStudio</text><text x="50%" y="60%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#94a3b8">Ảnh xem trước #${idx + 1}</text></svg>`
                              )}`;
                            }}
                          />
                          <div className="gallery-watermark">DUKStudio</div>
                        </div>

                        <div className="gallery-photo-footer">
                          <label htmlFor={checkboxId} className="gallery-photo-checkbox-label">
                            <input
                              type="checkbox"
                              id={checkboxId}
                              checked={isSelected}
                              disabled={isSelectionLocked}
                              onChange={() => handleTogglePhoto(photo.id)}
                            />
                            <span className="gallery-photo-meta">
                              <span>Ảnh #{idx + 1} ({photo.id})</span>
                              {isSelected && (
                                <span style={{ color: 'var(--blue)', fontSize: '1rem' }}>
                                  ✓ Đã chọn
                                </span>
                              )}
                            </span>
                          </label>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {/* Retouching Notes and Save Button */}
                {!isSelectionLocked && (
                  <form onSubmit={handleSaveSelection} style={{ marginTop: 'var(--space-3)' }}>
                    <div className="booking-field-group">
                      <label htmlFor="retouch-notes" className="booking-field-label">
                        Yêu cầu chỉnh sửa chi tiết (Tùy chọn)
                      </label>
                      <textarea
                        id="retouch-notes"
                        rows={3}
                        className="booking-textarea"
                        placeholder="Ví dụ: Chỉnh sáng da tự nhiên, làm mờ hậu cảnh góc chụp bên phải..."
                        value={notes}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNotes(val);
                          try {
                            sessionStorage.setItem(`dukstudio_notes_${id}`, val);
                          } catch {
                            // ignore
                          }
                        }}
                        disabled={selectionSaving}
                      />
                    </div>

                    <div style={{ marginTop: 'var(--space-3)', display: 'flex', gap: 'var(--space-2)' }}>
                      <button
                        type="submit"
                        className="pink-cta"
                        disabled={selectionSaving || selectedIds.length === 0}
                      >
                        {selectionSaving ? 'Đang lưu lựa chọn...' : `Lưu lựa chọn (${selectedIds.length} ảnh)`}
                      </button>
                    </div>

                    {selectionSuccess && (
                      <div className="form-banner-success" role="alert" style={{ marginTop: 'var(--space-2)' }}>
                        {selectionSuccess}
                      </div>
                    )}
                    {selectionError && (
                      <div className="form-banner-error" role="alert" style={{ marginTop: 'var(--space-2)' }}>
                        {selectionError}
                      </div>
                    )}
                  </form>
                )}
              </>
            )}
          </section>

          {/* Section 2: 70% Remaining Payment Gate */}
          <section className="gallery-section-card" aria-labelledby="remaining-payment-heading">
            <h2 id="remaining-payment-heading">Thanh toán 70% còn lại</h2>
            <p style={{ margin: 0, color: 'var(--forest-ink-subtle)', fontSize: '1rem' }}>
              Số tiền còn lại cần thanh toán sau buổi chụp:{' '}
              <strong style={{ color: 'var(--deep-blue)', fontSize: '1.1rem' }}>
                {formatMoney(booking.price?.remaining || 0)}
              </strong>
            </p>

            <div style={{ marginTop: 'var(--space-2)' }}>
              <p style={{ margin: '0 0 var(--space-1)', fontWeight: 600 }}>Điều kiện để thanh toán 70% còn lại:</p>
              <ul className="conditions-checklist">
                <li className={`checklist-item ${hasDepositSettled ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{hasDepositSettled ? '✓' : '✗'}</span>
                  <span>1. Đã thanh toán cọc 30% ({hasDepositSettled ? 'Đã hoàn tất' : 'Chưa hoàn tất'})</span>
                </li>
                <li className={`checklist-item ${isPhotographyJobComplete ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{isPhotographyJobComplete ? '✓' : '✗'}</span>
                  <span>
                    2. Công việc nhiếp ảnh (Photographer):{' '}
                    {isPhotographyJobComplete
                      ? 'Đã có ảnh xem trước (Chờ xác thực máy chủ khi thanh toán)'
                      : jobIncompleteError
                        ? 'Chưa hoàn thành (Máy chủ xác nhận studio chưa hoàn tất)'
                        : previews.length === 0 || !isPhotoStatusReady
                          ? 'Chưa hoàn thành (Studio chưa phát hành ảnh xem trước)'
                          : 'Chưa hoàn thành'}
                  </span>
                </li>
                <li className={`checklist-item ${hasSavedSelection ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{hasSavedSelection ? '✓' : '✗'}</span>
                  <span>3. Đã lưu ít nhất 1 ảnh chọn chỉnh sửa ({hasSavedSelection ? `Đã lưu ${booking.selectedPhotoIds.length} ảnh` : 'Chưa lưu lựa chọn'})</span>
                </li>
                <li className={`checklist-item ${isRemainingUnpaid ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{isRemainingUnpaid ? '✓' : '★'}</span>
                  <span>4. Trạng thái thanh toán 70%: {isRemainingUnpaid ? 'Chưa thanh toán' : 'Đã thanh toán đủ'}</span>
                </li>
              </ul>
            </div>

            {paymentError && (
              <div className="form-banner-error" role="alert">
                {paymentError}
              </div>
            )}

            {!isRemainingUnpaid ? (
              <div className="form-banner-success" role="alert">
                ✓ Bạn đã thanh toán đủ 100% hợp đồng dịch vụ ({formatMoney(booking.price?.total || 0)}). Không còn khoản nợ nào cần thanh toán.
              </div>
            ) : (
              <div>
                {!canPayRemaining && (
                  <div style={{ margin: 'var(--space-2) 0' }}>
                    <p style={{ color: '#b91c1c', fontSize: '1rem', fontWeight: 600, margin: 'var(--space-1) 0' }}>
                      Chưa đủ điều kiện thanh toán 70%. Bạn cần hoàn thành tất cả các điều kiện được đánh dấu [✗] ở trên:
                    </p>
                    <ul style={{ margin: 'var(--space-1) 0', paddingLeft: 'var(--space-4)', color: '#b91c1c', fontSize: '1rem' }}>
                      {!hasDepositSettled && <li>1. Khoản cọc 30% chưa được thanh toán.</li>}
                      {!isPhotographyJobComplete && (
                        <li>
                          2.{' '}
                          {jobIncompleteError
                            ? 'Công việc của nhiếp ảnh gia chưa ở trạng thái "Hoàn thành" trên hệ thống. Vui lòng liên hệ studio để cập nhật tiến độ.'
                            : 'Buổi chụp ảnh chưa hoàn tất hoặc ảnh xem trước chưa được studio tải lên.'}
                        </li>
                      )}
                      {!hasSavedSelection && <li>3. Bạn chưa lưu danh sách ảnh chọn cần chỉnh sửa (tối thiểu 1 ảnh).</li>}
                      {!isRemainingUnpaid && <li>4. Hợp đồng đã hoàn tất thanh toán 70%.</li>}
                      {!isBookingConfirmed && <li>Booking chưa ở trạng thái &quot;Đã đặt lịch&quot;.</li>}
                    </ul>
                  </div>
                )}

                <div className="booking-field-group" style={{ maxWidth: 360, marginTop: 'var(--space-2)' }}>
                  <label htmlFor="payment-method-select" className="booking-field-label">
                    Phương thức thanh toán
                  </label>
                  <select
                    id="payment-method-select"
                    className="booking-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={!canPayRemaining || payingRemaining}
                  >
                    <option value="bank_transfer">Chuyển khoản ngân hàng</option>
                    <option value="vnpay">Cổng thanh toán VNPAY</option>
                    <option value="momo">Ví điện tử MoMo</option>
                  </select>
                </div>

                <div style={{ marginTop: 'var(--space-3)' }}>
                  <button
                    type="button"
                    className="pink-cta"
                    onClick={handleInitiateRemainingPayment}
                    disabled={!canPayRemaining || payingRemaining}
                  >
                    {payingRemaining
                      ? 'Đang khởi tạo thanh toán...'
                      : `Thanh toán 70% còn lại (${formatMoney(booking.price?.remaining || 0)})`}
                  </button>
                  {jobIncompleteError && canRecheckRemainingPayment && (
                    <button
                      type="button"
                      className="blue-cta"
                      onClick={handleInitiateRemainingPayment}
                      disabled={payingRemaining}
                      style={{ marginTop: 'var(--space-2)', width: '100%' }}
                    >
                      {payingRemaining ? '\u0110ang ki\u1ec3m tra \u0111i\u1ec1u ki\u1ec7n v\u1edbi m\u00e1y ch\u1ee7...' : 'Ki\u1ec3m tra l\u1ea1i \u0111i\u1ec1u ki\u1ec7n thanh to\u00e1n'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Final Deliverables & "Nhận ảnh" */}
          <section className="gallery-section-card" aria-labelledby="receive-photos-heading">
            <h2 id="receive-photos-heading">Bàn giao &amp; Nhận ảnh hoàn thiện</h2>
            <p style={{ margin: 0, color: 'var(--forest-ink-subtle)', fontSize: '1rem' }}>
              Sau khi đã chọn ảnh, thanh toán 70% còn lại và studio đính kèm liên kết hoàn thiện, bạn có thể tải ảnh và xác nhận nhận sản phẩm.
            </p>

            <div style={{ marginTop: 'var(--space-2)' }}>
              <p style={{ margin: '0 0 var(--space-1)', fontWeight: 600 }}>Điều kiện bàn giao ảnh:</p>
              <ul className="conditions-checklist">
                <li className={`checklist-item ${hasSavedSelection ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{hasSavedSelection ? '✓' : '✗'}</span>
                  <span>1. Đã chọn ảnh cần chỉnh sửa ({hasSavedSelection ? 'Đã lưu' : 'Chưa lưu'})</span>
                </li>
                <li className={`checklist-item ${isPaidInFull ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{isPaidInFull ? '✓' : '✗'}</span>
                  <span>2. Đã thanh toán đủ 100% chi phí ({isPaidInFull ? 'Đã thanh toán đủ' : 'Chưa thanh toán đủ'})</span>
                </li>
                <li className={`checklist-item ${hasFinalLink ? 'checklist-item--met' : 'checklist-item--pending'}`}>
                  <span className="checklist-icon">{hasFinalLink ? '✓' : '✗'}</span>
                  <span>3. Studio đính kèm liên kết tải ảnh hoàn thiện ({hasFinalLink ? 'Đã đính kèm' : 'Đang xử lý hậu kỳ'})</span>
                </li>
              </ul>
            </div>

            {hasFinalLink && (
              <div className="gallery-final-link-box">
                <strong style={{ color: 'var(--deep-blue)' }}>Liên kết tải bộ ảnh hoàn thiện (Google Drive / Cloud):</strong>
                <a
                  href={booking.finalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pink-cta"
                  style={{ alignSelf: 'flex-start', textDecoration: 'none' }}
                >
                  Tải ảnh hoàn thiện (Mở liên kết) &rarr;
                </a>
              </div>
            )}

            {isCompleted ? (
              <div className="form-banner-success" role="alert" style={{ marginTop: 'var(--space-2)' }}>
                🎉 <strong>Hợp đồng hoàn thành!</strong> Bạn đã xác nhận nhận đủ bộ ảnh hoàn thiện. Cảm ơn bạn đã tin tưởng và đồng hành cùng DUKStudio!
              </div>
            ) : (
              <div>
                {receiveError && (
                  <div className="form-banner-error" role="alert" style={{ marginTop: 'var(--space-2)' }}>
                    {receiveError}
                  </div>
                )}

                {receiveSuccess && (
                  <div className="form-banner-success" role="alert" style={{ marginTop: 'var(--space-2)' }}>
                    {receiveSuccess}
                  </div>
                )}

                <div style={{ marginTop: 'var(--space-3)' }}>
                  <button
                    type="button"
                    className="pink-cta"
                    onClick={handleReceivePhotos}
                    disabled={!canReceivePhotos || receiving}
                  >
                    {receiving ? 'Đang xử lý...' : 'Nhận ảnh'}
                  </button>
                  {!canReceivePhotos && (
                    <p style={{ color: 'var(--forest-ink-subtle)', fontSize: '1rem', marginTop: 'var(--space-1)' }}>
                      Nút &quot;Nhận ảnh&quot; sẽ sẵn sàng khi bạn đã thanh toán 70% còn lại và studio đã đính kèm liên kết tải ảnh hoàn thiện.
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}