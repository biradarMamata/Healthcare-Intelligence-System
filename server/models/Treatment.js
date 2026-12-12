const mongoose = require("mongoose");
const { referenceSchema } = require("./sharedSchemas");

const treatmentSchema = new mongoose.Schema(
  {
    disease: { type: mongoose.Schema.Types.ObjectId, ref: "Disease", required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: {
      type: String,
      enum: ["self_care", "clinical_management", "supportive_care", "other"],
      required: true,
    },
    safetyNotes: { type: String, trim: true, maxlength: 3000 },
    references: [referenceSchema],
    reviewStatus: {
      type: String,
      enum: ["draft", "reviewed"],
      default: "draft",
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    lastMedicallyReviewedAt: Date,
  },
  { timestamps: true }
);

treatmentSchema.index({ disease: 1, reviewStatus: 1 });

module.exports = mongoose.model("Treatment", treatmentSchema);
