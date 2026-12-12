const cache = new Map();
const inFlight = new Map();
const MAX_ENTRIES = 400;
let hits = 0;
let misses = 0;

function getCachedOrLoad(key, loader, ttlMs) {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    hits += 1;
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached.value);
  }
  const stale = cached;
  if (inFlight.has(key)) return stale ? Promise.resolve(stale.value) : inFlight.get(key);
  misses += 1;

  if (stale) {
    const refresh = Promise.resolve()
      .then(loader)
      .then((value) => {
        cache.set(key, { value, expiresAt: Date.now() + ttlMs });
        while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
        return value;
      })
      .catch(() => {
        cache.set(key, {
          value: stale.value,
          expiresAt: Date.now() + Math.min(ttlMs, 60 * 1000),
        });
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, refresh);
    return Promise.resolve(stale.value);
  }

  const request = Promise.resolve()
    .then(loader)
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + ttlMs });
      while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
      return value;
    })
    .catch((error) => {
      if (stale) {
        cache.set(key, { value: stale.value, expiresAt: stale.expiresAt });
        return stale.value;
      }
      throw error;
    })
    .finally(() => inFlight.delete(key));

  inFlight.set(key, request);
  return request;
}

function clearExternalApiCache() {
  cache.clear();
  inFlight.clear();
  hits = 0;
  misses = 0;
}

function getExternalApiCacheStats() {
  const total = hits + misses;
  return {
    entries: cache.size,
    inFlight: inFlight.size,
    hits,
    misses,
    hitRate: total ? Number((hits / total).toFixed(4)) : 0,
  };
}

module.exports = { getCachedOrLoad, clearExternalApiCache, getExternalApiCacheStats };
