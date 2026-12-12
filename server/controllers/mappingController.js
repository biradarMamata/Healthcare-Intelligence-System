const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { mapSymptoms } = require("../services/diseaseMappingService");

exports.mapSymptoms = asyncHandler(async (req, res) => {
  const result = await mapSymptoms(req.body.symptoms);
  res.json(new ApiResponse("Reviewed symptom associations retrieved", result));
});
