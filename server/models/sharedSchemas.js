const mongoose = require("mongoose");

const referenceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 250 },
    url: { type: String, required: true, match: /^https?:\/\/\S+$/i, maxlength: 2048 },
    organization: { type: String, trim: true, maxlength: 150 },
    accessedAt: Date,
  },
  { _id: false }
);

module.exports = { referenceSchema };
