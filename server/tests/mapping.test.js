const test = require("node:test");
const assert = require("node:assert/strict");
const Disease = require("../models/Disease");
const Symptom = require("../models/Symptom");
const DiseaseSymptom = require("../models/DiseaseSymptom");
const Treatment = require("../models/Treatment");
const { mapSymptoms, normalizeInputs, scoreAssociations } = require("../services/diseaseMappingService");
const { compareDiseases } = require("../services/diseaseComparisonService");

function query(result) {
  return {
    select() { return this; },
    populate() { return this; },
    lean() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
}

test("normalization trims, folds case, collapses whitespace, and removes duplicates", () => {
  assert.deepEqual(normalizeInputs(["  Dry   cough ", "dry cough", "FEVER"]).map((item) => item.normalized), [
    "dry cough",
    "fever",
  ]);
});

test("empty symptom input returns insufficient information without querying the database", async () => {
  const result = await mapSymptoms([]);
  assert.equal(result.insufficientInformation, true);
  assert.deepEqual(result.results, []);
});

test("unknown symptom input is reported explicitly and not silently fuzzy-matched", async (t) => {
  const originalFind = Symptom.find;
  Symptom.find = () => query([]);
  t.after(() => { Symptom.find = originalFind; });

  const result = await mapSymptoms(["symptom-that-is-not-in-the-catalog"]);
  assert.deepEqual(result.unknownSymptoms, ["symptom-that-is-not-in-the-catalog"]);
  assert.equal(result.insufficientInformation, true);
});

test("duplicate inputs count once and overlapping reviewed associations get transparent scores", async (t) => {
  const originalSymptomFind = Symptom.find;
  const originalAssociationFind = DiseaseSymptom.find;
  const symptoms = [
    { _id: "000000000000000000000001", name: "Cough", slug: "cough", references: [] },
    { _id: "000000000000000000000002", name: "Fever", slug: "fever", references: [] },
  ];
  const diseaseA = { _id: "100000000000000000000001", name: "Condition A", slug: "condition-a", description: "" };
  const diseaseB = { _id: "100000000000000000000002", name: "Condition B", slug: "condition-b", description: "" };
  const associationA = [
    { disease: diseaseA, symptom: symptoms[0], classification: "common", references: [] },
    { disease: diseaseA, symptom: symptoms[1], classification: "associated", references: [] },
    { disease: diseaseB, symptom: symptoms[0], classification: "associated", references: [] },
  ];
  Symptom.find = () => query(symptoms);
  DiseaseSymptom.find = (filter) =>
    query(filter.symptom ? associationA : associationA);
  t.after(() => {
    Symptom.find = originalSymptomFind;
    DiseaseSymptom.find = originalAssociationFind;
  });

  const result = await mapSymptoms([
    "cough",
    " Cough ",
    "fever",
    "000000000000000000000001".toUpperCase(),
  ]);
  assert.equal(result.matchedSymptoms.length, 2);
  assert.equal(result.results.length, 2);
  assert.equal(result.results[0].disease.name, "Condition A");
  assert.equal(result.results[0].associationScore, 100);
  assert.equal(result.results[1].associationScore, 50);
  assert.match(result.results[0].scoreMeaning, /not a probability/i);
});

test("association score has a safe zero-input result", () => {
  assert.equal(scoreAssociations(0, 0), 0);
});

test("mapping and comparison source paths enforce published symptom population", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const mappingSource = fs.readFileSync(path.join(__dirname, "../services/diseaseMappingService.js"), "utf8");
  const comparisonSource = fs.readFileSync(path.join(__dirname, "../services/diseaseComparisonService.js"), "utf8");

  assert.match(mappingSource, /match:\s*\{\s*reviewStatus:\s*"published"\s*\}/);
  assert.match(comparisonSource, /match:\s*\{\s*reviewStatus:\s*"published"\s*\}/);
});

test("regression: unpublished symptoms and diseases are excluded from mapping additionalSymptoms and results", async (t) => {
  const originalSymptomFind = Symptom.find;
  const originalAssociationFind = DiseaseSymptom.find;

  const publishedSymptom = { _id: "000000000000000000000011", name: "Cough", slug: "cough", references: [] };
  const publishedExtraSymptom = { _id: "000000000000000000000012", name: "Fever", slug: "fever", references: [] };
  const publishedDisease = { _id: "100000000000000000000011", name: "Influenza", slug: "influenza", description: "" };

  Symptom.find = () => query([publishedSymptom]);
  DiseaseSymptom.find = (filter) => {
    if (filter.symptom) {
      return query([
        { disease: publishedDisease, symptom: publishedSymptom, classification: "common", references: [] },
        // Unpublished disease populated as null by Mongoose match filter:
        { disease: null, symptom: publishedSymptom, classification: "associated", references: [] },
      ]);
    }
    return query([
      { disease: publishedDisease._id, symptom: publishedSymptom },
      { disease: publishedDisease._id, symptom: publishedExtraSymptom },
      // Draft/unpublished symptom populated as null by Mongoose match filter:
      { disease: publishedDisease._id, symptom: null },
    ]);
  };
  t.after(() => {
    Symptom.find = originalSymptomFind;
    DiseaseSymptom.find = originalAssociationFind;
  });

  const result = await mapSymptoms(["cough"]);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].disease.name, "Influenza");
  assert.deepEqual(
    result.results[0].additionalSymptoms.map((s) => s.name),
    ["Fever"]
  );
});

test("regression: unpublished symptoms are excluded from disease comparison results", async (t) => {
  const originalDiseaseFind = Disease.find;
  const originalAssociationFind = DiseaseSymptom.find;
  const originalTreatmentFind = Treatment.find;

  const d1 = {
    _id: "100000000000000000000021",
    name: "Disease One",
    slug: "disease-one",
    description: "Desc 1",
    references: [],
  };
  const d2 = {
    _id: "100000000000000000000022",
    name: "Disease Two",
    slug: "disease-two",
    description: "Desc 2",
    references: [],
  };
  const sShared = { _id: "000000000000000000000021", name: "Fatigue", slug: "fatigue" };
  const sUnique = { _id: "000000000000000000000022", name: "Rash", slug: "rash" };

  Disease.find = () => query([d1, d2]);
  DiseaseSymptom.find = () =>
    query([
      { disease: d1._id, symptom: sShared },
      { disease: d2._id, symptom: sShared },
      { disease: d1._id, symptom: sUnique },
      // Unpublished/draft symptom populated as null by Mongoose match filter:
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
  assert.deepEqual(
    comparison.sharedSymptoms.map((s) => s.name),
    ["Fatigue"]
  );
  assert.deepEqual(
    comparison.diseases[0].symptoms.map((s) => s.name),
    ["Fatigue", "Rash"]
  );
  assert.deepEqual(
    comparison.diseases[1].symptoms.map((s) => s.name),
    ["Fatigue"]
  );
});
