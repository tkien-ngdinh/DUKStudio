import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { translateApiError } from "../utils/labels.js";

export default function BookingPreview({ id, alt }) {
  const { token } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    setPreview({});
    apiFetch("/api/previews/" + encodeURIComponent(id), {
      token,
      signal: controller.signal,
      responseType: "blob",
    })
      .then((blob) => {
        if (controller.signal.aborted) return;
        if (!/^image\/(jpeg|png|webp)$/i.test(blob.type)) {
          throw new Error("Máy chủ không trả về ảnh xem trước hợp lệ.");
        }
        objectUrl = URL.createObjectURL(blob);
        setPreview({ id, token, objectUrl });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setPreview({
            id,
            token,
            message: translateApiError(error?.message, "Không thể tải ảnh xem trước."),
          });
        }
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, token, attempt]);

  const current = preview.id === id && preview.token === token ? preview : {};
  if (current.message) {
    return (
      <div className="gallery-preview-error" role="status">
        <p>{current.message}</p>
        <button
          type="button"
          className="booking-secondary-button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Tải lại ảnh
        </button>
      </div>
    );
  }
  if (!current.objectUrl) return <p role="status">Đang tải ảnh xem trước...</p>;
  return (
    <>
      <img
        src={current.objectUrl}
        alt={alt}
        className="gallery-thumbnail"
        loading="lazy"
        onError={() => setPreview({ id, token, message: "Không thể hiển thị ảnh xem trước." })}
      />
      <div className="gallery-watermark">DUKStudio</div>
    </>
  );
}
