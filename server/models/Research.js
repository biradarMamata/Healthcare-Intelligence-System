const mongoose = require("mongoose");

const researchSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    type: {
      type: String,
      required: true,
      enum: ["phenotype_mapping", "disease_comparison", "disease_search", "phenotype_search"],
    },
    query: { type: mongoose.Schema.Types.Mixed, default: {} },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

researchSchema.index({ user: 1, updatedAt: -1 });

module.exports = mongoose.model("Research", researchSchema);
