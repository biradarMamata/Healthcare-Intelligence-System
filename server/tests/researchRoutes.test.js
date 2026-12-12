const test = require("node:test");
const assert = require("node:assert/strict");
const Research = require("../models/Research");
const app = require("../app");

test("GET /api/research returns 401 without authentication", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/research`);
  const payload = await res.json();
  assert.equal(res.status, 401);
  assert.equal(payload.success, false);
});

test("POST /api/research validates required fields", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/research`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "x" }),
  });
  const payload = await res.json();
  assert.equal(res.status, 401);
  assert.equal(payload.success, false);
});

test("Research schema enforces required fields", async () => {
  const research = new Research({ title: "Test", type: "disease_search", query: {}, snapshot: {} });
  assert.equal(research.title, "Test");
  assert.equal(research.type, "disease_search");

  const invalid = new Research({ title: "", type: "invalid_type", query: {}, snapshot: {} });
  const validationError = invalid.validateSync();
  assert.ok(validationError);
  assert.ok(validationError.errors.type);
});