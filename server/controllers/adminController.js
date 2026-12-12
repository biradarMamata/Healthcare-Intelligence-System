const mongoose = require("mongoose");
const Disease = require("../models/Disease");
const Symptom = require("../models/Symptom");
const DiseaseSymptom = require("../models/DiseaseSymptom");
const Treatment = require("../models/Treatment");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");

function pick(source, keys) {
  return Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));
}

function requireId(id, resource) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, `${resource} not found`);
}

async function findById(Model, id, resource) {
  requireId(id, resource);
  const record = await Model.findById(id);
  if (!record) throw new ApiError(404, `${resource} not found`);
  return record;
}

function addReviewFields(record, status, user) {
  const reviewable = ["reviewed", "published"].includes(status);
  if (!["draft", "under_review", "reviewed", "published"].includes(status)) {
    throw new ApiError(400, "Invalid review status");
  }
  if (reviewable && (!record.references || record.references.length === 0)) {
    throw new ApiError(400, "At least one source reference is required before review or publication");
  }
  if (status === "published" && !record.lastMedicallyReviewedAt) {
    throw new ApiError(400, "A medical review date is required before publication");
  }
  record.reviewStatus = status;
  record.reviewedBy = reviewable ? user._id : undefined;
  if (status === "published" && record.schema.path("lastMedicallyReviewedAt")) {
    record.lastMedicallyReviewedAt = record.lastMedicallyReviewedAt || new Date();
  }
}

exports.listKnowledge = (Model, label) =>
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.reviewStatus) filter.reviewStatus = req.query.reviewStatus;
    if (req.query.search && (Model.modelName === "Disease" || Model.modelName === "Symptom")) {
      const escaped = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (escaped) {
        const rx = new RegExp(escaped, "i");
        filter.$or = [{ name: rx }, { slug: rx }];
      }
    }
    let query = Model.find(filter).sort({ updatedAt: -1 }).limit(100);
    if (Model.modelName === "DiseaseSymptom") {
      query = query
        .populate("disease", "name slug reviewStatus")
        .populate("symptom", "name slug reviewStatus");
    } else if (Model.modelName === "Treatment") {
      query = query.populate("disease", "name slug reviewStatus");
    }
    const records = await query.lean();
    res.json(new ApiResponse(`${label} retrieved`, records));
  });

exports.createDisease = asyncHandler(async (req, res) => {
  const disease = await Disease.create(
    pick(req.body, [
      "name", "slug", "description", "overview", "causes", "riskFactors", "complications",
      "prevention", "categories", "references",
    ])
  );
  res.status(201).json(new ApiResponse("Disease created as a draft", disease));
});

exports.updateDisease = asyncHandler(async (req, res) => {
  const disease = await findById(Disease, req.params.id, "Disease");
  Object.assign(
    disease,
    pick(req.body, [
      "name", "slug", "description", "overview", "causes", "riskFactors", "complications",
      "prevention", "categories", "references", "lastMedicallyReviewedAt",
    ])
  );
  await disease.save();
  res.json(new ApiResponse("Disease updated", disease));
});

exports.reviewDisease = asyncHandler(async (req, res) => {
  const disease = await findById(Disease, req.params.id, "Disease");
  addReviewFields(disease, req.body.reviewStatus, req.user);
  await disease.save();
  res.json(new ApiResponse("Disease review status updated", disease));
});

exports.createSymptom = asyncHandler(async (req, res) => {
  const symptom = await Symptom.create(
    pick(req.body, [
      "name", "slug", "description", "categories", "severityContext", "references",
      "lastMedicallyReviewedAt",
    ])
  );
  res.status(201).json(new ApiResponse("Symptom created as a draft", symptom));
});

exports.updateSymptom = asyncHandler(async (req, res) => {
  const symptom = await findById(Symptom, req.params.id, "Symptom");
  Object.assign(
    symptom,
    pick(req.body, [
      "name", "slug", "description", "categories", "severityContext", "references",
      "lastMedicallyReviewedAt",
    ])
  );
  await symptom.save();
  res.json(new ApiResponse("Symptom updated", symptom));
});

exports.reviewSymptom = asyncHandler(async (req, res) => {
  const symptom = await findById(Symptom, req.params.id, "Symptom");
  addReviewFields(symptom, req.body.reviewStatus, req.user);
  await symptom.save();
  res.json(new ApiResponse("Symptom review status updated", symptom));
});

exports.createAssociation = asyncHandler(async (req, res) => {
  const { disease, symptom } = req.body;
  if (!mongoose.Types.ObjectId.isValid(disease) || !mongoose.Types.ObjectId.isValid(symptom)) {
    throw new ApiError(400, "Disease and symptom must be valid record IDs");
  }
  const [diseaseExists, symptomExists] = await Promise.all([
    Disease.exists({ _id: disease }),
    Symptom.exists({ _id: symptom }),
  ]);
  if (!diseaseExists || !symptomExists) throw new ApiError(404, "Disease or symptom not found");

  const association = await DiseaseSymptom.create({
    disease,
    symptom,
    classification: req.body.classification,
    evidence: req.body.evidence,
    references: req.body.references || [],
  });
  res.status(201).json(new ApiResponse("Disease-symptom association created as a draft", association));
});

exports.updateAssociation = asyncHandler(async (req, res) => {
  const association = await findById(DiseaseSymptom, req.params.id, "Association");
  Object.assign(association, pick(req.body, ["classification", "evidence", "references"]));
  await association.save();
  res.json(new ApiResponse("Association updated", association));
});

exports.reviewAssociation = asyncHandler(async (req, res) => {
  const association = await findById(DiseaseSymptom, req.params.id, "Association");
  if (!["draft", "reviewed"].includes(req.body.reviewStatus)) {
    throw new ApiError(400, "Invalid association review status");
  }
  if (req.body.reviewStatus === "reviewed" && (!association.evidence || !association.references.length)) {
    throw new ApiError(400, "Evidence text and at least one source reference are required for review");
  }
  association.reviewStatus = req.body.reviewStatus;
  association.reviewedBy = req.body.reviewStatus === "reviewed" ? req.user._id : undefined;
  await association.save();
  res.json(new ApiResponse("Association review status updated", association));
});

exports.createTreatment = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.body.disease) || !(await Disease.exists({ _id: req.body.disease }))) {
    throw new ApiError(404, "Disease not found");
  }
  const treatment = await Treatment.create(
    pick(req.body, ["disease", "description", "category", "safetyNotes", "references"])
  );
  res.status(201).json(new ApiResponse("Management information created as a draft", treatment));
});

exports.updateTreatment = asyncHandler(async (req, res) => {
  const treatment = await findById(Treatment, req.params.id, "Management information");
  Object.assign(treatment, pick(req.body, ["description", "category", "safetyNotes", "references"]));
  await treatment.save();
  res.json(new ApiResponse("Management information updated", treatment));
});

exports.reviewTreatment = asyncHandler(async (req, res) => {
  const treatment = await findById(Treatment, req.params.id, "Management information");
  if (!["draft", "reviewed"].includes(req.body.reviewStatus)) {
    throw new ApiError(400, "Invalid management review status");
  }
  if (req.body.reviewStatus === "reviewed" && !treatment.references.length) {
    throw new ApiError(400, "At least one source reference is required for review");
  }
  treatment.reviewStatus = req.body.reviewStatus;
  treatment.reviewedBy = req.body.reviewStatus === "reviewed" ? req.user._id : undefined;
  treatment.lastMedicallyReviewedAt =
    req.body.reviewStatus === "reviewed" ? new Date() : treatment.lastMedicallyReviewedAt;
  await treatment.save();
  res.json(new ApiResponse("Management review status updated", treatment));
});
