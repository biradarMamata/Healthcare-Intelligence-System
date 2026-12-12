require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Disease = require("../models/Disease");
const Symptom = require("../models/Symptom");
const DiseaseSymptom = require("../models/DiseaseSymptom");

const coldReference = {
  title: "CDC: About Common Cold",
  url: "https://www.cdc.gov/common-cold/about/index.html",
  organization: "Centers for Disease Control and Prevention",
};
const influenzaReference = {
  title: "CDC: Signs and Symptoms of Flu",
  url: "https://www.cdc.gov/flu/signs-symptoms/index.html",
  organization: "Centers for Disease Control and Prevention",
};

const diseases = [
  {
    name: "Common cold (sample)",
    slug: "sample-common-cold",
    description: "Draft educational example. Verify and review all content before publication.",
    overview: "A sample record for local development; not medical advice.",
    categories: ["respiratory"],
    references: [coldReference],
    reviewStatus: "draft",
  },
  {
    name: "Influenza (sample)",
    slug: "sample-influenza",
    description: "Draft educational example. Verify and review all content before publication.",
    overview: "A sample record for local development; not medical advice.",
    categories: ["respiratory"],
    references: [influenzaReference],
    reviewStatus: "draft",
  },
];

const symptoms = [
  { name: "Cough (sample)", slug: "sample-cough", references: [coldReference, influenzaReference] },
  { name: "Sore throat (sample)", slug: "sample-sore-throat", references: [coldReference] },
  { name: "Runny nose (sample)", slug: "sample-runny-nose", references: [coldReference] },
  { name: "Fever (sample)", slug: "sample-fever", references: [influenzaReference] },
];

async function seed() {
  if (process.env.NODE_ENV === "production" || process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error("Seeding is disabled; set ALLOW_DEMO_SEED=true in a non-production environment to continue");
  }

  await connectDB();
  const diseaseRecords = [];
  for (const disease of diseases) {
    diseaseRecords.push(
      await Disease.findOneAndUpdate({ slug: disease.slug }, disease, { upsert: true, new: true, setDefaultsOnInsert: true })
    );
  }

  const symptomRecords = [];
  for (const symptom of symptoms) {
    symptomRecords.push(
      await Symptom.findOneAndUpdate(
        { slug: symptom.slug },
        { ...symptom, description: "Draft sample symptom record for local development.", reviewStatus: "draft" },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      )
    );
  }

  const associations = [
    [diseaseRecords[0], symptomRecords[0], coldReference],
    [diseaseRecords[0], symptomRecords[1], coldReference],
    [diseaseRecords[0], symptomRecords[2], coldReference],
    [diseaseRecords[1], symptomRecords[0], influenzaReference],
    [diseaseRecords[1], symptomRecords[3], influenzaReference],
  ];
  for (const [disease, symptom, source] of associations) {
    await DiseaseSymptom.findOneAndUpdate(
      { disease: disease._id, symptom: symptom._id },
      {
        disease: disease._id,
        symptom: symptom._id,
        classification: "associated",
        evidence: "Draft sample association; review against the cited source before use.",
        references: [source],
        reviewStatus: "draft",
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  console.log("Created/updated draft-only sample knowledge; no records were published.");
}

seed()
  .catch((error) => {
    console.error(`Seed failed: ${error.name || "database or configuration error"}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
