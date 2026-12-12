const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../app");

test("GET unknown route returns standard 404 error shape", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/does-not-exist`);
  const payload = await res.json();
  assert.equal(res.status, 404);
  assert.equal(payload.success, false);
  assert.equal(payload.message, "The requested resource was not found");
  assert.ok(Array.isArray(payload.errors));
});

test("GET /api/health returns degraded when DB disconnected", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  const payload = await res.json();
  assert.equal(res.status, 503);
  assert.equal(payload.success, true);
  assert.equal(payload.data.status, "degraded");
  assert.equal(payload.data.database, "disconnected");
  assert.ok(Date.parse(payload.data.timestamp));
  assert.ok(!JSON.stringify(payload).includes("MONGO_URI"));
});

test("POST /api/mapping/symptoms validates body shape", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/mapping/symptoms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symptoms: "not-an-array" }),
  });
  const payload = await res.json();
  assert.equal(res.status, 400);
  assert.equal(payload.success, false);
});

test("POST /api/comparisons validates body shape", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/comparisons`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diseases: ["only-one"] }),
  });
  const payload = await res.json();
  assert.equal(res.status, 400);
  assert.equal(payload.success, false);
});