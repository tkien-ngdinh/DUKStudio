import { apiFetch, getStoredSession } from "../api/client.js";

/**
 * GET helper for the admin screens: while a GET for the same path is in flight, every caller
 * within the same session shares it. React StrictMode mounts a page twice in development; the server log
 * still shows one request per thing loaded. Nothing is cached after the answer arrives.
 */
const inflight = new Map();

export function getOnce(path, { skipAuth = false } = {}) {
  const token = skipAuth ? undefined : getStoredSession()?.token;
  const key = `${skipAuth ? "public" : (token ?? "anonymous")} ${path}`;
  if (inflight.has(key)) return inflight.get(key);
  const promise = apiFetch(path, { skipAuth, token }).finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}
