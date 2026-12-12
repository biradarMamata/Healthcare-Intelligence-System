const test = require("node:test");
const assert = require("node:assert/strict");
const { Writable } = require("node:stream");
const bcrypt = require("bcrypt");
const app = require("../app");
const User = require("../models/User");
const RevokedToken = require("../models/RevokedToken");
const { streamDiseaseReport, streamComparisonReport } = require("../services/reportService");

function createMockPdfResponse() {
  const chunks = [];
  const headers = {};
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      callback();
    },
  });
  stream.setHeader = (key, value) => {
    headers[key.toLowerCase()] = value;
  };
  const finished = new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
  return { res: stream, headers, finished };
}

test("auth endpoints return 503 when JWT_SECRET is missing or too short", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "too-short";
  const server = app.listen(0);
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    return new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.once("listening", resolve));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test User",
      email: "missing-secret@example.com",
      password: "ValidPassword123!",
    }),
  });
  const payload = await res.json();
  assert.equal(res.status, 503);
  assert.equal(payload.success, false);
  assert.match(payload.message, /JWT_SECRET/i);
});

test("register enforces user role and logout revokes the bearer token", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-0001";

  const usersByEmail = new Map();
  const usersById = new Map();
  const revokedHashes = new Set();

  const origExists = User.exists;
  const origCreate = User.create;
  const origFindById = User.findById;
  const origRevokedExists = RevokedToken.exists;
  const origRevokedUpsert = RevokedToken.findOneAndUpdate;

  User.exists = async ({ email }) => (usersByEmail.has(email) ? { _id: usersByEmail.get(email)._id } : null);
  User.create = async ({ name, email, passwordHash }) => {
    const user = {
      _id: "507f1f77bcf86cd799439011",
      name,
      email,
      passwordHash,
      role: "user",
      status: "active",
      comparePassword: (pw) => bcrypt.compare(pw, passwordHash),
    };
    usersByEmail.set(email, user);
    usersById.set(user._id, user);
    return user;
  };
  User.findById = (id) => ({
    select: async () => usersById.get(String(id)) || null,
  });
  RevokedToken.exists = async ({ tokenHash }) => (revokedHashes.has(tokenHash) ? { _id: "revoked" } : null);
  RevokedToken.findOneAndUpdate = async ({ tokenHash }) => {
    revokedHashes.add(tokenHash);
    return { tokenHash };
  };

  const server = app.listen(0);
  t.after(() => {
    User.exists = origExists;
    User.create = origCreate;
    User.findById = origFindById;
    RevokedToken.exists = origRevokedExists;
    RevokedToken.findOneAndUpdate = origRevokedUpsert;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    return new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.once("listening", resolve));

  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const registerRes = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Clinician Reader",
      email: "reader@example.com",
      password: "StrongPassword123!",
      role: "admin",
    }),
  });
  const registerPayload = await registerRes.json();
  assert.equal(registerRes.status, 201);
  assert.equal(registerPayload.data.user.role, "user");
  const token = registerPayload.data.token;
  assert.ok(token);

  const meRes = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meRes.status, 200);

  const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(logoutRes.status, 200);

  const meAfterLogout = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meAfterLogout.status, 401);
});

test("PDF services stream valid PDFs with management references and timestamps", async () => {
  const diseaseMock = createMockPdfResponse();
  const diseaseMeta = streamDiseaseReport(
    diseaseMock.res,
    {
      name: "Influenza",
      slug: "influenza",
      description: "Acute viral respiratory illness.",
      causes: ["Influenza A and B viruses"],
      references: [{ title: "CDC Flu", url: "https://www.cdc.gov/flu/index.html", organization: "CDC" }],
      lastMedicallyReviewedAt: "2026-01-15T00:00:00.000Z",
    },
    [
      {
        description: "Rest and hydration.",
        category: "supportive_care",
        safetyNotes: "Seek care if breathing worsens.",
        references: [{ title: "CDC Treatment", url: "https://www.cdc.gov/flu/treatment/index.html" }],
      },
    ]
  );
  const diseasePdfBuffer = await diseaseMock.finished;
  assert.equal(diseaseMock.headers["content-type"], "application/pdf");
  assert.ok(diseasePdfBuffer.subarray(0, 5).toString("ascii") === "%PDF-");
  assert.ok(diseaseMeta.generatedAt instanceof Date);

  const compMock = createMockPdfResponse();
  const compMeta = streamComparisonReport(compMock.res, {
    limitations: "Educational comparison only.",
    sharedSymptoms: [{ name: "Fever" }],
    distinguishingSymptoms: [{ diseaseName: "Influenza", symptoms: [{ name: "Myalgia" }] }],
    diseases: [
      {
        disease: {
          name: "Influenza",
          description: "Viral respiratory illness.",
          causes: ["Influenza virus"],
          references: [{ title: "CDC Flu", url: "https://www.cdc.gov/flu/index.html" }],
        },
        symptoms: [{ name: "Fever" }, { name: "Myalgia" }],
        management: [
          {
            description: "Supportive hydration.",
            references: [{ title: "CDC Care", url: "https://www.cdc.gov/flu/treatment/index.html" }],
          },
        ],
      },
      {
        disease: {
          name: "Common Cold",
          description: "Upper respiratory infection.",
          references: [{ title: "CDC Cold", url: "https://www.cdc.gov/common-cold/about/index.html" }],
        },
        symptoms: [{ name: "Fever" }],
        management: [],
      },
    ],
  });
  const compPdfBuffer = await compMock.finished;
  assert.equal(compMock.headers["content-type"], "application/pdf");
  assert.ok(compPdfBuffer.subarray(0, 5).toString("ascii") === "%PDF-");
  assert.ok(compMeta.generatedAt instanceof Date);
});
