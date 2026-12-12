const test = require("node:test");
const assert = require("node:assert/strict");
const Disease = require("../models/Disease");
const DiseaseSymptom = require("../models/DiseaseSymptom");
const Treatment = require("../models/Treatment");
const { compareDiseases } = require("../services/diseaseComparisonService");

function query(result) {
  return {
    select() { return this; },
    populate() { return this; },
    lean() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
}

test("compareDiseases throws when fewer than 2 identifiers", async () => {
  await assert.rejects(compareDiseases(["disease-one"]), { statusCode: 400 });
});

test("compareDiseases throws when more than 5 identifiers", async () => {
  await assert.rejects(compareDiseases(["a", "b", "c", "d", "e", "f"]), { statusCode: 400 });
});

test("compareDiseases throws when not all diseases are found", async (t) => {
  const originalFind = Disease.find;
  Disease.find = () => query([{ _id: "d1", name: "Only One", slug: "only-one", description: "", references: [], lastMedicallyReviewedAt: null }]);
  t.after(() => { Disease.find = originalFind; });

  await assert.rejects(compareDiseases(["disease-one", "disease-two"]), { statusCode: 404 });
});

test("compareDiseases returns shared and distinguishing symptoms", async (t) => {
  const d1 = { _id: "d1", name: "Disease One", slug: "disease-one", description: "", references: [], lastMedicallyReviewedAt: null, overview: "", causes: [], riskFactors: [], complications: [], prevention: [] };
  const d2 = { _id: "d2", name: "Disease Two", slug: "disease-two", description: "", references: [], lastMedicallyReviewedAt: null, overview: "", causes: [], riskFactors: [], complications: [], prevention: [] };
  const sShared = { _id: "s1", name: "Fatigue", slug: "fatigue" };
  const sUnique = { _id: "s2", name: "Rash", slug: "rash" };

  const originalDiseaseFind = Disease.find;
  const originalAssociationFind = DiseaseSymptom.find;
  const originalTreatmentFind = Treatment.find;

  Disease.find = () => query([d1, d2]);
  DiseaseSymptom.find = () => query([
    { disease: d1._id, symptom: sShared },
    { disease: d2._id, symptom: sShared },
    { disease: d1._id, symptom: sUnique },
    { disease: d1._id, symptom: null },
    { disease: d2._id, symptom: null },
  ]);
  Treatment.find = () => query([]);
  t.after(() => {
    Disease.find = originalDiseaseFind;
    DiseaseSymptom.find = originalAssociationFind;
    Treatment.find = originalTreatmentFind;
  });

  const comparison = await compareDiseases(["disease-one", "disease-two"]);
  assert.equal(comparison.diseases.length, 2);
  assert.deepEqual(comparison.sharedSymptoms.map((s) => s.name), ["Fatigue"]);
  assert.ok(comparison.distinguishingSymptoms.length === 2);
  assert.ok(comparison.limitations.includes("diagnosis"));
});