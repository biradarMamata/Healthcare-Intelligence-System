const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/$/, "");
const TOKEN_KEY = "hcis_token";

let unauthorizedHandler = null;
const frontendResponseCache = new Map();
const frontendInFlight = new Map();

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, status, errors = [], { aborted = false } = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.aborted = aborted;
  }
}

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const controller = new AbortController();
  const externalSignal = options.signal;
  let timedOut = false;

  const abortFromExternal = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", abortFromExternal, { once: true });
  }

  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeout || 15000);

  const headers = { ...(options.headers || {}) };
  if (token && options.auth !== false) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";

  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
      body:
        options.body && typeof options.body !== "string" && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
    });

    if (options.blob) {
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        if (response.status === 401 && options.auth !== false && token) {
          unauthorizedHandler?.();
        }
        throw new ApiError(payload?.message || "Report download failed", response.status, payload?.errors || []);
      }
      return {
        blob: await response.blob(),
        filename: response.headers.get("content-disposition")?.match(/filename="?([^";]+)"?/i)?.[1],
      };
    }

    const payload = await response.json().catch(() => ({
      success: false,
      message: "The server returned an unreadable response",
      errors: [],
    }));

    if (!response.ok) {
      if (
        response.status === 401 &&
        options.auth !== false &&
        token &&
        !path.startsWith("/auth/login") &&
        !path.startsWith("/auth/register")
      ) {
        unauthorizedHandler?.();
      }
      throw new ApiError(payload.message || "Request failed", response.status, payload.errors || []);
    }

    return payload;
  } catch (error) {
    if (error.name === "AbortError") {
      if (externalSignal?.aborted && !timedOut) {
        throw new ApiError("Request cancelled", 0, [], { aborted: true });
      }
      throw new ApiError("The request timed out", 408);
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError("Unable to connect to the Healthcare Intelligence API", 0);
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromExternal);
  }
}

export function cachedApiRequest(path, options = {}, ttlMs = 60000) {
  const key = `${path}:${options.method || "GET"}`;
  const cached = frontendResponseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  if (cached) frontendResponseCache.delete(key);
  if (frontendInFlight.has(key)) return frontendInFlight.get(key);

  const request = apiRequest(path, options)
    .then((value) => {
      frontendResponseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => frontendInFlight.delete(key));

  frontendInFlight.set(key, request);
  return request;
}

export async function downloadPdfReport(path, options = {}) {
  const result = await apiRequest(path, { ...options, blob: true });
  const url = URL.createObjectURL(result.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = result.filename || options.fallbackFilename || "healthcare-report.pdf";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return result.filename || options.fallbackFilename || "healthcare-report.pdf";
}

function recentKey(userId) {
  return `hcis_recent_${userId || "anon"}`;
}

export function getRecentlyViewed(userId) {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(recentKey(userId));
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(userId, entry) {
  if (!userId || !entry?.slug || !entry?.kind) return;
  try {
    const existing = getRecentlyViewed(userId).filter(
      (item) => !(item.kind === entry.kind && item.slug === entry.slug)
    );
    const updated = [{ ...entry, viewedAt: new Date().toISOString() }, ...existing].slice(0, 6);
    localStorage.setItem(recentKey(userId), JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}

export { API_URL, TOKEN_KEY };
