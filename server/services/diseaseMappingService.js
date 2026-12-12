const mongoose = require("mongoose");
const Disease = require("../models/Disease");
const Symptom = require("../models/Symptom");
const DiseaseSymptom = require("../models/DiseaseSymptom");

const DISCLAIMER =
  "Educational association only; this is not a diagnosis, probability, or substitute for professional medical advice.";

function normalizeValue(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLowerCase() : "";
}

function normalizeInputs(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  return values.reduce((items, value) => {
    const normalized = normalizeValue(value);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      items.push({ original: value.trim(), normalized });
    }
    return items;
  }, []);
}

function scoreAssociations(inputCount, matchedCount) {
  return inputCount ? Math.round((matchedCount / inputCount) * 100) : 0;
}

async function mapSymptoms(values) {
  const normalizedInputs = normalizeInputs(values);
  if (!normalizedInputs.length) {
    return {
      results: [],
      matchedSymptoms: [],
      unknownSymptoms: [],
      insufficientInformation: true,
      limitations: DISCLAIMER,
    };
  }

  const ids = normalizedInputs
    .map(({ original }) => original)
    .filter((value) => mongoose.Types.ObjectId.isValid(value));
  const names = normalizedInputs.map(({ normalized }) => normalized);
  const symptomQuery = [{ slug: { $in: names } }];
  names.forEach((name) => {
    symptomQuery.push({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  });
  if (ids.length) symptomQuery.push({ _id: { $in: ids } });

  const symptoms = await Symptom.find({
    reviewStatus: "published",
    $or: symptomQuery,
  }).select("_id name slug categories references");

  const byId = new Map(symptoms.map((symptom) => [String(symptom._id), symptom]));
  const byName = new Map(symptoms.map((symptom) => [normalizeValue(symptom.name), symptom]));
  const bySlug = new Map(symptoms.map((symptom) => [normalizeValue(symptom.slug), symptom]));
  const resolved = new Map();
  const unknownSymptoms = [];

  normalizedInputs.forEach(({ original, normalized }) => {
    const symptom = mongoose.Types.ObjectId.isValid(original)
      ? byId.get(original.toLowerCase())
      : byName.get(normalized) || bySlug.get(normalized);
    if (symptom) resolved.set(String(symptom._id), symptom);
    else unknownSymptoms.push(original);
  });

  const recognized = [...resolved.values()];
  if (!recognized.length) {
    return {
      results: [],
      matchedSymptoms: [],
      unknownSymptoms,
      insufficientInformation: true,
      limitations: DISCLAIMER,
    };
  }

  const associations = await DiseaseSymptom.find({
    symptom: { $in: recognized.map((item) => item._id) },
    reviewStatus: "reviewed",
  })
    .populate({
      path: "disease",
      match: { reviewStatus: "published" },
      select: "name slug description references",
    })
    .populate({
      path: "symptom",
      match: { reviewStatus: "published" },
      select: "name slug references",
    })
    .lean();

  const groups = new Map();
  associations.forEach((association) => {
    if (!association.disease || !association.symptom) return;
    const diseaseId = String(association.disease._id);
    if (!groups.has(diseaseId)) groups.set(diseaseId, { disease: association.disease, associations: [] });
    groups.get(diseaseId).associations.push(association);
  });

  const candidateIds = [...groups.keys()].map((id) => new mongoose.Types.ObjectId(id));
  const candidateAssociations = candidateIds.length
    ? await DiseaseSymptom.find({ disease: { $in: candidateIds }, reviewStatus: "reviewed" })
        .populate({
          path: "symptom",
          match: { reviewStatus: "published" },
          select: "name slug references",
        })
        .lean()
    : [];
  const symptomsByDisease = new Map();
  candidateAssociations.forEach((association) => {
    if (!association.symptom) return;
    const id = String(association.disease);
    if (!symptomsByDisease.has(id)) symptomsByDisease.set(id, []);
    symptomsByDisease.get(id).push(association.symptom);
  });

  const matchedIds = new Set(recognized.map((item) => String(item._id)));
  const otherDiseaseCounts = new Map();
  groups.forEach(({ disease }) => {
    (symptomsByDisease.get(String(disease._id)) || []).forEach((symptom) => {
      const id = String(symptom._id);
      otherDiseaseCounts.set(id, (otherDiseaseCounts.get(id) || 0) + 1);
    });
  });

  const results = [...groups.values()].map(({ disease, associations: matched }) => {
    const matchedSymptomIds = new Set(matched.map((item) => String(item.symptom._id)));
    const additionalSymptoms = (symptomsByDisease.get(String(disease._id)) || [])
      .filter((symptom) => !matchedIds.has(String(symptom._id)))
      .map((symptom) => ({
        id: symptom._id,
        name: symptom.name,
        slug: symptom.slug,
        distinguishing: (otherDiseaseCounts.get(String(symptom._id)) || 0) < groups.size,
      }));

    return {
      disease: { id: disease._id, name: disease.name, slug: disease.slug, description: disease.description },
      associationScore: scoreAssociations(recognized.length, matchedSymptomIds.size),
      scoreMeaning: "Percent of recognized submitted symptoms with a reviewed association to this disease; not a probability.",
      matchedSymptoms: matched.map((item) => ({
        id: item.symptom._id,
        name: item.symptom.name,
        slug: item.symptom.slug,
        classification: item.classification,
        evidence: item.evidence,
        references: item.references,
      })),
      inputSymptomsWithoutAssociation: recognized
        .filter((symptom) => !matchedSymptomIds.has(String(symptom._id)))
        .map((symptom) => symptom.name),
      additionalSymptoms,
      references: [
        ...(disease.references || []),
        ...matched.flatMap((item) => item.references || []),
      ],
    };
  });
  results.sort((left, right) => right.associationScore - left.associationScore);

  return {
    results,
    matchedSymptoms: recognized.map(({ _id, name }) => ({ id: _id, name })),
    unknownSymptoms,
    insufficientInformation: results.length === 0,
    limitations: DISCLAIMER,
  };
}

module.exports = { mapSymptoms, normalizeInputs, normalizeValue, scoreAssociations };
