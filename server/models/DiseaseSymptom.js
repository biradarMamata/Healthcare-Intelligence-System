const mongoose = require("mongoose");
const { referenceSchema } = require("./sharedSchemas");

const diseaseSymptomSchema = new mongoose.Schema(
  {
    disease: { type: mongoose.Schema.Types.ObjectId, ref: "Disease", required: true, index: true },
    symptom: { type: mongoose.Schema.Types.ObjectId, ref: "Symptom", required: true, index: true },
    classification: {
      type: String,
      enum: ["common", "less_common", "associated"],
      default: "associated",
    },
    evidence: { type: String, trim: true, maxlength: 2000 },
    references: [referenceSchema],
    reviewStatus: {
      type: String,
      enum: ["draft", "reviewed"],
      default: "draft",
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

diseaseSymptomSchema.index({ disease: 1, symptom: 1 }, { unique: true });
diseaseSymptomSchema.index({ symptom: 1, reviewStatus: 1 });

module.exports = mongoose.model("DiseaseSymptom", diseaseSymptomSchema);
