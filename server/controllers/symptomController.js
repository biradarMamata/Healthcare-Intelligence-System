const mongoose = require("mongoose");
const Symptom = require("../models/Symptom");
const DiseaseSymptom = require("../models/DiseaseSymptom");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { getPagination, paginationMeta } = require("../utils/pagination");

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

exports.listSymptoms = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { reviewStatus: "published" };
  if (req.query.search) filter.name = new RegExp(escapeRegex(req.query.search), "i");
  if (req.query.category) filter.categories = req.query.category.toLowerCase();
  const sortFields = { name: "name", createdAt: "createdAt" };
  const sortField = sortFields[req.query.sort] || "name";
  const direction = req.query.order === "desc" ? -1 : 1;
  const [symptoms, total] = await Promise.all([
    Symptom.find(filter).select("name slug description categories references").sort({ [sortField]: direction }).skip(skip).limit(limit).lean(),
    Symptom.countDocuments(filter),
  ]);
  res.json(new ApiResponse("Symptoms retrieved", symptoms, paginationMeta(page, limit, total)));
});

exports.getSymptom = asyncHandler(async (req, res) => {
  const { identifier } = req.params;
  const filter = mongoose.Types.ObjectId.isValid(identifier)
    ? { _id: identifier, reviewStatus: "published" }
    : { slug: identifier.toLowerCase(), reviewStatus: "published" };
  const symptom = await Symptom.findOne(filter).lean();
  if (!symptom) throw new ApiError(404, "Published symptom not found");

  const associations = await DiseaseSymptom.find({ symptom: symptom._id, reviewStatus: "reviewed" })
    .populate({ path: "disease", match: { reviewStatus: "published" }, select: "name slug description" })
    .select("disease classification evidence references")
    .lean();
  const diseases = associations
    .filter((association) => association.disease)
    .map((association) => ({
      ...association.disease,
      association: association.classification,
      evidence: association.evidence,
      references: association.references,
    }));
  res.json(new ApiResponse("Symptom retrieved", { symptom, diseases }));
});
