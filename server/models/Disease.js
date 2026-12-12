const mongoose = require("mongoose");

const referenceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 250 },
    url: {
      type: String,
      required: true,
      match: /^https?:\/\/\S+$/i,
      maxlength: 2048,
    },
    organization: { type: String, trim: true, maxlength: 150 },
    accessedAt: Date,
  },
  { _id: false }
);

const diseaseSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    description: { type: String, trim: true, maxlength: 2000 },
    overview: { type: String, trim: true, maxlength: 10000 },
    causes: [{ type: String, trim: true, maxlength: 500 }],
    riskFactors: [{ type: String, trim: true, maxlength: 500 }],
    complications: [{ type: String, trim: true, maxlength: 500 }],
    prevention: [{ type: String, trim: true, maxlength: 500 }],
    categories: [{ type: String, trim: true, lowercase: true, maxlength: 80 }],
    references: [referenceSchema],
    reviewStatus: {
      type: String,
      enum: ["draft", "under_review", "reviewed", "published"],
      default: "draft",
      index: true,
    },
    lastMedicallyReviewedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

diseaseSchema.index({ name: 1 });
diseaseSchema.index({ categories: 1, reviewStatus: 1 });

module.exports = mongoose.model("Disease", diseaseSchema);
