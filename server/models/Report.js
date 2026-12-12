const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["disease_summary", "comparison"], required: true },
    selectedDiseases: [{ type: mongoose.Schema.Types.ObjectId, ref: "Disease" }],
    selectedSymptoms: [{ type: mongoose.Schema.Types.ObjectId, ref: "Symptom" }],
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true, select: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

reportSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Report", reportSchema);
