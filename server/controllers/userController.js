const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const Report = require("../models/Report");

exports.listSavedReports = asyncHandler(async (req, res) => {
  const reports = await Report.find({ user: req.user._id, expiresAt: { $gt: new Date() } })
    .select("type selectedDiseases createdAt expiresAt")
    .populate("selectedDiseases", "name slug")
    .sort({ createdAt: -1 })
    .lean();
  res.json(new ApiResponse("Saved reports retrieved", reports));
});
