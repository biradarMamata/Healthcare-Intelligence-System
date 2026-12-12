const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { compareDiseases } = require("../services/diseaseComparisonService");

exports.compareDiseases = asyncHandler(async (req, res) => {
  const result = await compareDiseases(req.body.diseases);
  res.json(new ApiResponse("Disease comparison retrieved", result));
});
