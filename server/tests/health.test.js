const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../app");

test("health endpoint reports API and database state without internal details", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  const payload = await response.json();

  assert.equal(response.status, 503);
  assert.equal(payload.success, true);
  assert.equal(payload.data.status, "degraded");
  assert.equal(payload.data.database, "disconnected");
  assert.ok(Number.isNaN(Date.parse(payload.data.timestamp)) === false);
  assert.equal(JSON.stringify(payload).includes("MONGO_URI"), false);
});

test("unknown API routes use the standard error shape", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/not-a-route`);
  const payload = await response.json();
  assert.equal(response.status, 404);
  assert.equal(payload.success, false);
  assert.ok(Array.isArray(payload.errors));
});
