const mongoose = require("mongoose");
const Research = require("../models/Research");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");

exports.listResearch = asyncHandler(async (req, res) => {
  const records = await Research.find({ user: req.user._id })
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();
  res.json(new ApiResponse("Saved research retrieved", records));
});

exports.saveResearch = asyncHandler(async (req, res) => {
  const record = await Research.create({
    user: req.user._id,
    title: req.body.title,
    type: req.body.type,
    query: req.body.query || {},
    snapshot: req.body.snapshot,
  });
  res.status(201).json(new ApiResponse("Research saved", record));
});

exports.deleteResearch = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new ApiError(404, "Saved research not found");
  const record = await Research.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!record) throw new ApiError(404, "Saved research not found");
  res.json(new ApiResponse("Saved research deleted", {}));
});
