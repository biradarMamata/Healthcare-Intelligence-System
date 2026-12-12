const test = require("node:test");
const assert = require("node:assert/strict");
const Symptom = require("../models/Symptom");
const app = require("../app");

function query(result) {
  return {
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
}

test("GET /api/symptoms returns published symptoms with pagination", async (t) => {
  const symptoms = [{ _id: "s1", name: "Cough", slug: "cough", description: "A", reviewStatus: "published", categories: [], references: [] }];
  const originalFind = Symptom.find;
  const originalCount = Symptom.countDocuments;
  Symptom.find = () => query([symptoms[0]]);
  Symptom.countDocuments = () => query(1);
  t.after(() => { Symptom.find = originalFind; Symptom.countDocuments = originalCount; });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/symptoms?page=1&limit=10`);
  const payload = await res.json();
  assert.equal(res.status, 200);
  assert.equal(payload.success, true);
  assert.equal(payload.data.length, 1);
  assert.equal(payload.data[0].name, "Cough");
  assert.equal(payload.meta.page, 1);
  assert.equal(payload.meta.total, 1);
});

test("GET /api/symptoms filters by search term", async (t) => {
  const originalFind = Symptom.find;
  const originalCount = Symptom.countDocuments;
  Symptom.find = () => query([]);
  Symptom.countDocuments = () => query(0);
  t.after(() => { Symptom.find = originalFind; Symptom.countDocuments = originalCount; });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/symptoms?search=cough`);
  const payload = await res.json();
  assert.equal(res.status, 200);
  assert.equal(payload.success, true);
});

test("GET /api/symptoms validates bad page/limit", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/symptoms?limit=200`);
  const payload = await res.json();
  assert.equal(res.status, 400);
  assert.equal(payload.success, false);
});