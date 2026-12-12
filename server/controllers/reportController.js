const mongoose = require("mongoose");
const Disease = require("../models/Disease");
const Report = require("../models/Report");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { getReviewedManagement } = require("../services/medicalKnowledgeService");
const { compareDiseases } = require("../services/diseaseComparisonService");
const { streamDiseaseReport, streamComparisonReport } = require("../services/reportService");

function expiryDate() {
  const configuredDays = Number.parseInt(process.env.REPORT_RETENTION_DAYS, 10) || 90;
  const days = Math.min(Math.max(configuredDays, 1), 365);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function saveReport(user, type, selectedDiseases, snapshot) {
  if (!user) return null;
  return Report.create({
    user: user._id,
    type,
    selectedDiseases,
    snapshot,
    expiresAt: expiryDate(),
  });
}

exports.diseasePdf = asyncHandler(async (req, res) => {
  const disease = await Disease.findOne({ slug: req.params.slug, reviewStatus: "published" })
    .select("name slug description overview causes riskFactors complications prevention references lastMedicallyReviewedAt")
    .lean();
  if (!disease) throw new ApiError(404, "Published disease not found");
  const management = await getReviewedManagement(disease._id);
  await saveReport(req.user, "disease_summary", [disease._id], { disease, management });
  streamDiseaseReport(res, disease, management);
});

exports.comparisonPdf = asyncHandler(async (req, res) => {
  const comparison = await compareDiseases(req.body.diseases);
  const ids = comparison.diseases.map(({ disease }) => disease.id);
  await saveReport(req.user, "comparison", ids, comparison);
  streamComparisonReport(res, comparison);
});

exports.listReports = asyncHandler(async (req, res) => {
  const reports = await Report.find({ user: req.user._id, expiresAt: { $gt: new Date() } })
    .select("type selectedDiseases createdAt expiresAt")
    .populate("selectedDiseases", "name slug")
    .sort({ createdAt: -1 })
    .lean();
  res.json(new ApiResponse("Saved reports retrieved", reports));
});

exports.downloadSavedReport = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new ApiError(404, "Saved report not found");
  const report = await Report.findOne({
    _id: req.params.id,
    user: req.user._id,
    expiresAt: { $gt: new Date() },
  }).select("+snapshot");
  if (!report) throw new ApiError(404, "Saved report not found");

  if (report.type === "disease_summary") {
    streamDiseaseReport(res, report.snapshot.disease, report.snapshot.management || []);
  } else {
    streamComparisonReport(res, report.snapshot);
  }
});

exports.deleteReport = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new ApiError(404, "Saved report not found");
  const report = await Report.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!report) throw new ApiError(404, "Saved report not found");
  res.json(new ApiResponse("Saved report deleted", {}));
});
