const mongoose = require("mongoose");
const Disease = require("../models/Disease");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { getPagination, paginationMeta } = require("../utils/pagination");
const { getReviewedManagement, getReviewedSymptoms, getRelatedPublishedDiseases } = require("../services/medicalKnowledgeService");

function safeSearch(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

exports.listDiseases = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { reviewStatus: "published" };
  if (req.query.category) filter.categories = req.query.category.toLowerCase();
  if (req.query.search) filter.name = new RegExp(safeSearch(req.query.search), "i");

  const sortFields = { name: "name", createdAt: "createdAt" };
  const sortField = sortFields[req.query.sort] || "name";
  const direction = req.query.order === "desc" ? -1 : 1;
  const [diseases, total] = await Promise.all([
    Disease.find(filter)
      .select("name slug description categories references lastMedicallyReviewedAt")
      .sort({ [sortField]: direction })
      .skip(skip)
      .limit(limit)
      .lean(),
    Disease.countDocuments(filter),
  ]);
  res.json(new ApiResponse("Diseases retrieved", diseases, paginationMeta(page, limit, total)));
});

exports.getDisease = asyncHandler(async (req, res) => {
  const { identifier } = req.params;
  const filter = mongoose.Types.ObjectId.isValid(identifier)
    ? { _id: identifier, reviewStatus: "published" }
    : { slug: identifier.toLowerCase(), reviewStatus: "published" };
  const disease = await Disease.findOne(filter).lean();
  if (!disease) throw new ApiError(404, "Published disease not found");

  const [symptoms, management, relatedDiseases] = await Promise.all([
    getReviewedSymptoms(disease._id),
    getReviewedManagement(disease._id),
    getRelatedPublishedDiseases(disease),
  ]);
  res.json(new ApiResponse("Disease retrieved", { disease, symptoms, management, relatedDiseases }));
});
