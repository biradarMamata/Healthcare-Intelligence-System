const Disease = require("../models/Disease");
const DiseaseSymptom = require("../models/DiseaseSymptom");
const Treatment = require("../models/Treatment");

async function getReviewedSymptoms(diseaseId) {
  const associations = await DiseaseSymptom.find({ disease: diseaseId, reviewStatus: "reviewed" })
    .populate({ path: "symptom", match: { reviewStatus: "published" }, select: "name slug description categories references" })
    .select("classification evidence references symptom")
    .lean();

  return associations
    .filter((association) => association.symptom)
    .map((association) => ({
      ...association.symptom,
      association: association.classification,
      evidence: association.evidence,
      associationReferences: association.references,
    }));
}

async function getReviewedManagement(diseaseId) {
  return Treatment.find({ disease: diseaseId, reviewStatus: "reviewed" })
    .select("description category safetyNotes references lastMedicallyReviewedAt")
    .lean();
}

async function getRelatedPublishedDiseases(disease, limit = 4) {
  const categories = Array.isArray(disease.categories) ? disease.categories.filter(Boolean) : [];
  if (!categories.length) return [];

  return Disease.find({
    _id: { $ne: disease._id },
    reviewStatus: "published",
    categories: { $in: categories },
  })
    .select("name slug description categories")
    .sort({ name: 1 })
    .limit(limit)
    .lean();
}

module.exports = { getReviewedSymptoms, getReviewedManagement, getRelatedPublishedDiseases };
