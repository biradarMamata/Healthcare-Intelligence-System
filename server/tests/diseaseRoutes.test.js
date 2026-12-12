const test = require("node:test");
const assert = require("node:assert/strict");
const Disease = require("../models/Disease");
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

test("GET /api/diseases returns published diseases with pagination", async (t) => {
  const diseases = [{ _id: "d1", name: "Asthma", slug: "asthma", description: "A", reviewStatus: "published", categories: [], references: [] }];
  const originalFind = Disease.find;
  const originalCount = Disease.countDocuments;
  Disease.find = () => query([diseases[0]]);
  Disease.countDocuments = () => query(1);
  t.after(() => { Disease.find = originalFind; Disease.countDocuments = originalCount; });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/diseases?page=1&limit=10`);
  const payload = await res.json();
  assert.equal(res.status, 200);
  assert.equal(payload.success, true);
  assert.equal(payload.data.length, 1);
  assert.equal(payload.data[0].name, "Asthma");
  assert.equal(payload.meta.page, 1);
  assert.equal(payload.meta.total, 1);
});

test("GET /api/diseases filters by search term", async (t) => {
  const originalFind = Disease.find;
  const originalCount = Disease.countDocuments;
  Disease.find = () => query([]);
  Disease.countDocuments = () => query(0);
  t.after(() => { Disease.find = originalFind; Disease.countDocuments = originalCount; });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/diseases?search=asthma`);
  const payload = await res.json();
  assert.equal(res.status, 200);
  assert.equal(payload.success, true);
});

test("GET /api/diseases/:identifier returns 404 for unpublished disease", async (t) => {
  const originalFindOne = Disease.findOne;
  Disease.findOne = () => query(null);
  t.after(() => { Disease.findOne = originalFindOne; });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/diseases/slug-not-found`);
  const payload = await res.json();
  assert.equal(res.status, 404);
  assert.equal(payload.success, false);
});

test("GET /api/diseases validates bad page/limit", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/diseases?page=0`);
  const payload = await res.json();
  assert.equal(res.status, 400);
  assert.equal(payload.success, false);
});