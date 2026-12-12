const mongoose = require("mongoose");
const Disease = require("../models/Disease");
const DiseaseSymptom = require("../models/DiseaseSymptom");
const Treatment = require("../models/Treatment");
const ApiError = require("../utils/ApiError");

async function compareDiseases(identifiers) {
  const unique = [...new Set(identifiers.map((item) => item.trim().toLowerCase()))];
  if (unique.length < 2 || unique.length > 5) {
    throw new ApiError(400, "Compare between 2 and 5 different diseases");
  }

  const ids = unique.filter((value) => mongoose.Types.ObjectId.isValid(value));
  const slugs = unique.filter((value) => !mongoose.Types.ObjectId.isValid(value));
  const query = [];
  if (ids.length) query.push({ _id: { $in: ids } });
  if (slugs.length) query.push({ slug: { $in: slugs } });

  const diseases = await Disease.find({ reviewStatus: "published", $or: query })
    .select("name slug description overview causes riskFactors complications prevention references lastMedicallyReviewedAt")
    .lean();

  if (diseases.length !== unique.length) {
    throw new ApiError(404, "One or more published diseases could not be found");
  }

  const diseaseIds = diseases.map((disease) => disease._id);
  const associations = await DiseaseSymptom.find({
    disease: { $in: diseaseIds },
    reviewStatus: "reviewed",
  })
    .populate({
      path: "symptom",
      match: { reviewStatus: "published" },
      select: "name slug",
    })
    .lean();
  const treatments = await Treatment.find({
    disease: { $in: diseaseIds },
    reviewStatus: "reviewed",
  })
    .select("disease description category safetyNotes references lastMedicallyReviewedAt")
    .lean();

  const perDisease = new Map(diseases.map((disease) => [String(disease._id), []]));
  associations.forEach((item) => {
    if (item.symptom) perDisease.get(String(item.disease)).push(item.symptom);
  });

  const comparisonRows = diseases.map((disease) => {
    const symptoms = perDisease.get(String(disease._id)) || [];
    return {
      disease: {
        id: disease._id,
        name: disease.name,
        slug: disease.slug,
        description: disease.description,
        overview: disease.overview,
        causes: disease.causes,
        riskFactors: disease.riskFactors,
        complications: disease.complications,
        prevention: disease.prevention,
        references: disease.references,
        lastMedicallyReviewedAt: disease.lastMedicallyReviewedAt,
      },
      symptoms: symptoms.map((symptom) => ({ id: symptom._id, name: symptom.name, slug: symptom.slug })),
      management: treatments
        .filter((item) => String(item.disease) === String(disease._id))
        .map(({ description, category, safetyNotes, references, lastMedicallyReviewedAt }) => ({
          description,
          category,
          safetyNotes,
          references,
          lastMedicallyReviewedAt,
        })),
    };
  });

  const symptomCount = new Map();
  perDisease.forEach((symptoms) => {
    symptoms.forEach((symptom) => {
      const key = String(symptom._id);
      const existing = symptomCount.get(key) || { symptom, count: 0 };
      existing.count += 1;
      symptomCount.set(key, existing);
    });
  });

  return {
    diseases: comparisonRows,
    sharedSymptoms: [...symptomCount.values()]
      .filter((item) => item.count === diseases.length)
      .map(({ symptom }) => ({ id: symptom._id, name: symptom.name, slug: symptom.slug })),
    distinguishingSymptoms: comparisonRows.map(({ disease, symptoms }) => ({
      diseaseId: disease.id,
      diseaseName: disease.name,
      symptoms: symptoms.filter((symptom) => symptomCount.get(String(symptom.id)).count < diseases.length),
    })),
    limitations:
      "Comparison reflects reviewed knowledge records only. Shared or distinguishing symptoms do not establish or exclude a diagnosis.",
  };
}

module.exports = { compareDiseases };
