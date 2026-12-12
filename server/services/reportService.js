const PDFDocument = require("pdfkit");

function writeLines(document, title, values = []) {
  if (!values.length) return;
  document.font("Helvetica-Bold").fontSize(11).text(title);
  document.font("Helvetica").fontSize(10).list(values);
  document.moveDown();
}

function formatReference(reference) {
  const org = reference.organization ? ` (${reference.organization})` : "";
  return `${reference.title}${org}: ${reference.url}`;
}

function streamDiseaseReport(res, disease, management = []) {
  const fileName = `${disease.slug}-educational-summary.pdf`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

  const document = new PDFDocument({ margin: 48, size: "A4" });
  const generatedAt = new Date();
  document.pipe(res);
  document.fontSize(20).font("Helvetica-Bold").text(disease.name);
  document.fontSize(10).font("Helvetica").text("Educational medical information; not personalized medical advice.");
  if (disease.lastMedicallyReviewedAt) {
    document.text(`Last medically reviewed: ${new Date(disease.lastMedicallyReviewedAt).toISOString().slice(0, 10)}`);
  }
  document.moveDown();
  if (disease.description) document.fontSize(11).text(disease.description);
  if (disease.overview) document.moveDown().fontSize(10).text(disease.overview);
  document.moveDown();
  writeLines(document, "Causes", disease.causes);
  writeLines(document, "Risk factors", disease.riskFactors);
  writeLines(document, "Complications", disease.complications);
  writeLines(document, "Prevention", disease.prevention);
  writeLines(
    document,
    "Reviewed management information",
    management.map((item) =>
      item.safetyNotes ? `${item.description} (Safety note: ${item.safetyNotes})` : item.description
    )
  );
  writeLines(
    document,
    "Management references",
    management.flatMap((item) => (item.references || []).map(formatReference))
  );
  writeLines(
    document,
    "References",
    (disease.references || []).map(formatReference)
  );
  document.moveDown().fontSize(9).text(`Generated: ${generatedAt.toISOString()}`);
  document.text("For personal health concerns, contact a qualified healthcare professional.");
  document.end();
  return { fileName, generatedAt };
}

function streamComparisonReport(res, comparison) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", 'attachment; filename="disease-comparison.pdf"');
  const document = new PDFDocument({ margin: 48, size: "A4" });
  const generatedAt = new Date();
  document.pipe(res);
  document.fontSize(20).font("Helvetica-Bold").text("Educational disease comparison");
  document.fontSize(10).font("Helvetica").text(comparison.limitations);
  document.moveDown();
  document.fontSize(9).text(`Generated: ${generatedAt.toISOString()}`);
  document.moveDown();
  writeLines(
    document,
    "Shared symptoms in reviewed mappings",
    (comparison.sharedSymptoms || []).map((symptom) => symptom.name)
  );
  (comparison.distinguishingSymptoms || []).forEach((group) => {
    if (group.symptoms?.length) {
      writeLines(
        document,
        `Distinguishing symptoms — ${group.diseaseName}`,
        group.symptoms.map((symptom) => symptom.name)
      );
    }
  });

  (comparison.diseases || []).forEach(({ disease, symptoms, management }) => {
    document.addPage();
    document.fontSize(16).font("Helvetica-Bold").text(disease.name);
    document.fontSize(10).font("Helvetica");
    if (disease.lastMedicallyReviewedAt) {
      document.text(`Last medically reviewed: ${new Date(disease.lastMedicallyReviewedAt).toISOString().slice(0, 10)}`);
    }
    if (disease.description) document.moveDown(0.4).text(disease.description);
    document.moveDown();
    writeLines(document, "Symptoms in reviewed associations", (symptoms || []).map((item) => item.name));
    writeLines(document, "Causes", disease.causes);
    writeLines(document, "Risk factors", disease.riskFactors);
    writeLines(document, "Complications", disease.complications);
    writeLines(
      document,
      "Reviewed management",
      (management || []).map((item) =>
        item.safetyNotes ? `${item.description} (Safety note: ${item.safetyNotes})` : item.description
      )
    );
    writeLines(
      document,
      "Management references",
      (management || []).flatMap((item) => (item.references || []).map(formatReference))
    );
    writeLines(
      document,
      "References",
      (disease.references || []).map(formatReference)
    );
    document.fontSize(9).text(`Generated: ${generatedAt.toISOString()}`);
  });
  document.end();
  return { fileName: "disease-comparison.pdf", generatedAt };
}

module.exports = { streamDiseaseReport, streamComparisonReport };
