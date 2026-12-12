const ApiError = require("../../utils/ApiError");
const { getCachedOrLoad } = require("../../utils/externalApiCache");

const DEFAULT_TIMEOUT_MS = 12000;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RETRIES = 1;

class ExternalApiError extends ApiError {
  constructor(provider, statusCode, message, upstreamStatus = null) {
    super(statusCode, message);
    this.name = "ExternalApiError";
    this.provider = provider;
    this.upstreamStatus = upstreamStatus;
  }
}

function configuredNumber(name, fallback, min, max) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

function retryDelay(response, attempt) {
  const retryAfter = Number(response?.headers?.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 1000);
  return 200 * (attempt + 1);
}

function appendQuery(url, query = {}) {
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      url.searchParams.append(key, String(item));
    }
  }
}

async function fetchJson(provider, url, method, body, validateResponse) {
  const timeoutMs = configuredNumber("EXTERNAL_API_TIMEOUT_MS", DEFAULT_TIMEOUT_MS, 1000, 60000);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (attempt < MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay(null, attempt)));
        continue;
      }
      if (error.name === "TimeoutError" || error.name === "AbortError") {
        throw new ExternalApiError(provider, 504, `${provider} did not respond before the request timed out.`);
      }
      if (error instanceof TypeError) {
        throw new ExternalApiError(provider, 503, `${provider} is temporarily unreachable.`);
      }
      throw error;
    }

    if (!response.ok) {
      if (response.status >= 500 || response.status === 408 || response.status === 429) {
        if (attempt < MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
          continue;
        }
      }
      if (response.status === 404) {
        throw new ExternalApiError(provider, 404, `${provider} did not find the requested record.`, 404);
      }
      if (response.status === 429) {
        throw new ExternalApiError(provider, 503, `${provider} is rate-limiting requests. Please retry shortly.`, 429);
      }
      if (response.status >= 500 || response.status === 408) {
        throw new ExternalApiError(provider, 502, `${provider} is temporarily unavailable.`, response.status);
      }
      throw new ExternalApiError(
        provider,
        502,
        `${provider} rejected the request with HTTP ${response.status}.`,
        response.status
      );
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new ExternalApiError(provider, 502, `${provider} returned an unreadable response.`);
    }
    if (validateResponse && !validateResponse(payload)) {
      throw new ExternalApiError(provider, 502, `${provider} returned data in an unexpected format.`);
    }
    return payload;
  }

  throw new ExternalApiError(provider, 503, `${provider} is temporarily unavailable.`);
}

function requestJson({
  provider,
  baseUrl,
  path,
  method = "GET",
  query,
  body,
  validateResponse,
  cache = true,
}) {
  const url = new URL(path, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  appendQuery(url, query);
  const key = `${method}:${url.href}:${body ? JSON.stringify(body) : ""}`;
  const load = () => fetchJson(provider, url, method, body, validateResponse);
  const ttlMs = configuredNumber("EXTERNAL_API_CACHE_TTL_MS", DEFAULT_CACHE_TTL_MS, 1000, 86400000);
  return cache ? getCachedOrLoad(key, load, ttlMs) : load();
}

module.exports = { ExternalApiError, requestJson };
