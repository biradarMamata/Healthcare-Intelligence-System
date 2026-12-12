const test = require("node:test");
const assert = require("node:assert/strict");
const { clearExternalApiCache, getExternalApiCacheStats } = require("../utils/externalApiCache");
const { requestJson } = require("../services/external/httpClient");
const { resolvePhenotypeIds } = require("../services/external/phenotypeResolver.service");
const app = require("../app");

function testRequest(validateResponse) {
  return {
    provider: "Test biomedical source",
    baseUrl: "https://example.test/",
    path: "terms",
    validateResponse,
  };
}

test("successful concurrent external requests coalesce and cache validated data", async (t) => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(JSON.stringify({ items: [{ id: "HP:0001250" }] }), {
      headers: { "Content-Type": "application/json" },
    });
  };
  clearExternalApiCache();
  t.after(() => {
    global.fetch = originalFetch;
    clearExternalApiCache();
  });

  const request = testRequest((payload) => Array.isArray(payload.items));
  const [first, second] = await Promise.all([
    requestJson(request),
    requestJson(request),
  ]);
  const cached = await requestJson(request);

  assert.deepEqual(first, second);
  assert.deepEqual(second, cached);
  assert.equal(calls, 1);
});

test("failed upstream responses are reported and never cached", async (t) => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return calls === 1
      ? new Response("upstream validation failure", { status: 400 })
      : new Response(JSON.stringify({ items: [{ id: "HP:0001250" }] }), {
          headers: { "Content-Type": "application/json" },
        });
  };
  clearExternalApiCache();
  t.after(() => {
    global.fetch = originalFetch;
    clearExternalApiCache();
  });

  const request = testRequest((payload) => Array.isArray(payload.items));
  await assert.rejects(requestJson(request), { statusCode: 502 });
  const recovered = await requestJson(request);

  assert.equal(recovered.items[0].id, "HP:0001250");
  assert.equal(calls, 2);
});

test("expired successful data falls back when an upstream request fails", async (t) => {
  const originalFetch = global.fetch;
  const originalTtl = process.env.EXTERNAL_API_CACHE_TTL_MS;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ items: [{ id: "HP:0001250" }] }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("temporarily unavailable", { status: 503 });
  };
  process.env.EXTERNAL_API_CACHE_TTL_MS = "1000";
  clearExternalApiCache();
  t.after(() => {
    global.fetch = originalFetch;
    if (originalTtl === undefined) delete process.env.EXTERNAL_API_CACHE_TTL_MS;
    else process.env.EXTERNAL_API_CACHE_TTL_MS = originalTtl;
    clearExternalApiCache();
  });

  const request = testRequest((payload) => Array.isArray(payload.items));
  await requestJson(request);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const fallback = await requestJson(request);
  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.equal(fallback.items[0].id, "HP:0001250");
  assert.equal(calls, 2);
});

test("phenotype mapping accepts only unique HPO identifiers before upstream calls", async () => {
  await assert.rejects(resolvePhenotypeIds(["MONDO:0005027"]), {
    statusCode: 400,
    message: "Use unique, supported HPO identifiers such as HP:0001250.",
  });
  await assert.rejects(resolvePhenotypeIds(["HP:0001250", "HP:0001250"]), {
    statusCode: 400,
  });
});

test("external cache exposes bounded usage statistics", () => {
  clearExternalApiCache();
  const stats = getExternalApiCacheStats();
  assert.deepEqual(stats, {
    entries: 0,
    inFlight: 0,
    hits: 0,
    misses: 0,
    hitRate: 0,
  });
});

test("external search and mapping routes validate user input", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/external`;

  const missingSearch = await fetch(`${baseUrl}/symptoms`);
  assert.ok(missingSearch.headers.get("x-response-time-ms"));
  const missingSearchPayload = await missingSearch.json();
  assert.equal(missingSearch.status, 400);
  assert.equal(missingSearchPayload.success, false);

  const duplicatePhenotypes = await fetch(`${baseUrl}/disease-mapping`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phenotypeIds: ["HP:0001250", "HP:0001250"] }),
  });
  const duplicatePayload = await duplicatePhenotypes.json();
  assert.equal(duplicatePhenotypes.status, 400);
  assert.equal(duplicatePayload.success, false);

  const invalidReverseId = await fetch(`${baseUrl}/symptoms/MONDO:0004979/diseases`);
  const invalidReversePayload = await invalidReverseId.json();
  assert.equal(invalidReverseId.status, 400);
  assert.equal(invalidReversePayload.success, false);
});
