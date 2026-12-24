const SANDBOX_HOSTS = new Set(["sandbox.vnpayment.vn", "sandbox.vnpaytest.vn"]);

export function goToSandbox(redirectUrl) {
  let url;
  try {
    url = new URL(redirectUrl);
  } catch {
    throw new Error("Máy chủ không trả về địa chỉ thanh toán hợp lệ.");
  }
  if (
    url.protocol !== "https:" ||
    !SANDBOX_HOSTS.has(url.host) ||
    url.pathname !== "/paymentv2/vpcpay.html" ||
    url.username ||
    url.password
  ) {
    throw new Error("Địa chỉ thanh toán không thuộc cổng thử nghiệm VNPAY.");
  }
  window.location.assign(url.href);
  // A cached page restored with Back needs the current payment state from Express.
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) window.location.reload();
    },
    { once: true },
  );
}

export function getActivePayment(booking, type) {
  const payment = booking?.activePayment;
  return payment?.type === type && Date.parse(payment.expiresAt) > Date.now() ? payment : null;
}

export function readVnpayReturn(search) {
  const params = new URLSearchParams(search);
  const payload = {};
  for (const [name, value] of params) {
    if (!name.startsWith("vnp_")) continue;
    if (Object.hasOwn(payload, name)) {
      throw new Error("Kết quả thanh toán có tham số trùng lặp.");
    }
    payload[name] = value;
  }
  return payload;
}
