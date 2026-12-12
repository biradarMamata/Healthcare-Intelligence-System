const mongoose = require("mongoose");
const { referenceSchema } = require("./sharedSchemas");

const symptomSchema = new mongoose.Schema(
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
    categories: [{ type: String, trim: true, lowercase: true, maxlength: 80 }],
    severityContext: { type: String, trim: true, maxlength: 1500 },
    references: [referenceSchema],
    lastMedicallyReviewedAt: Date,
    reviewStatus: {
      type: String,
      enum: ["draft", "under_review", "reviewed", "published"],
      default: "draft",
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

symptomSchema.index({ name: 1 });
symptomSchema.index({ categories: 1, reviewStatus: 1 });

module.exports = mongoose.model("Symptom", symptomSchema);
