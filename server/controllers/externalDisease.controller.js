const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const externalDiseaseService = require("../services/external/externalDisease.service");
const monarch = require("../services/external/monarch.service");

exports.listDiseases = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 12;
  const offset = Number(req.query.offset) || 0;
  const result = await externalDiseaseService.searchDiseases(req.query.search.trim(), limit, offset);
  res.json(new ApiResponse("External diseases retrieved", result.data, result.meta));
});

exports.getDisease = asyncHandler(async (req, res) => {
  const result = await externalDiseaseService.getDisease(req.params.id);
  res.json(new ApiResponse("External disease retrieved", result.disease, { providers: result.providers }));
});

exports.getProviderStatus = asyncHandler(async (req, res) => {
  const providers = await externalDiseaseService.getProviderStatus();
  res.json(new ApiResponse("External biomedical provider status retrieved", providers));
});

exports.searchPhenotypes = asyncHandler(async (req, res) => {
  const search = req.query.search.trim();
  const limit = Number(req.query.limit) || 12;
  const offset = Number(req.query.offset) || 0;
  const result = await monarch.searchPhenotypes(search, limit, offset);
  res.json(
    new ApiResponse(
      "Human phenotype terms retrieved",
      result.items.map((item) => ({
        id: item.id,
        name: item.name,
        definition: item.description || null,
        synonyms: item.synonym || [],
        source: monarch.MONARCH_SOURCE,
        sourceUrl: new URL(
          `v3/api/entity/${encodeURIComponent(item.id)}`,
          process.env.MONARCH_API_BASE_URL || "https://api-v3.monarchinitiative.org/"
        ).href,
      })),
      { total: result.total, limit: result.limit, offset: result.offset }
    )
  );
});

exports.getDiseasePhenotypes = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 100;
  const offset = Number(req.query.offset) || 0;
  const result = await externalDiseaseService.getPhenotypes(req.params.id, limit, offset);
  res.json(new ApiResponse("Disease phenotype associations retrieved", result, result.meta || {}));
});

exports.getPhenotypeDiseases = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 100;
  const offset = Number(req.query.offset) || 0;
  const result = await externalDiseaseService.getDiseasesForPhenotype(req.params.id, limit, offset);
  res.json(new ApiResponse("Phenotype disease associations retrieved", result, result.meta || {}));
});

exports.mapPhenotypes = asyncHandler(async (req, res) => {
  const limit = Number(req.body.limit) || 10;
  const result = await externalDiseaseService.mapPhenotypes(req.body.phenotypeIds, limit);
  res.json(new ApiResponse("Phenotype similarity results retrieved", result));
});
