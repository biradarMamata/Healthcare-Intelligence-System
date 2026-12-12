const { requestJson } = require("./httpClient");

const BASE_URL = process.env.MONARCH_API_BASE_URL || "https://api-v3.monarchinitiative.org/";
const MONARCH_SOURCE = "Monarch Initiative";
const DISEASE_PHENOTYPE_CATEGORY = "biolink:DiseaseToPhenotypicFeatureAssociation";

function isSearchResults(payload) {
  return (
    payload &&
    Number.isInteger(payload.total) &&
    Number.isInteger(payload.limit) &&
    Number.isInteger(payload.offset) &&
    Array.isArray(payload.items) &&
    payload.items.every((item) => item && typeof item.id === "string")
  );
}

function isNode(payload) {
  return payload && typeof payload.id === "string" && Array.isArray(payload.association_counts);
}

function isAssociationResults(payload) {
  return (
    payload &&
    Number.isInteger(payload.total) &&
    Number.isInteger(payload.limit) &&
    Number.isInteger(payload.offset) &&
    Array.isArray(payload.items) &&
    payload.items.every(
      (item) => item && typeof item.subject === "string" && typeof item.object === "string"
    )
  );
}

function isSimilarityResults(payload) {
  return (
    Array.isArray(payload) &&
    payload.every(
      (item) =>
        item &&
        item.subject &&
        typeof item.subject.id === "string" &&
        typeof item.score === "number" &&
        item.similarity &&
        typeof item.similarity === "object"
    )
  );
}

function searchDiseases(search, limit, offset) {
  return requestJson({
    provider: MONARCH_SOURCE,
    baseUrl: BASE_URL,
    path: "v3/api/search",
    query: { q: search, scope: "human_disease", limit, offset },
    validateResponse: isSearchResults,
  });
}

function searchPhenotypes(search, limit, offset) {
  return requestJson({
    provider: MONARCH_SOURCE,
    baseUrl: BASE_URL,
    path: "v3/api/search",
    query: { q: search, namespace: "HP", limit, offset },
    validateResponse: isSearchResults,
  });
}

function getEntity(identifier) {
  return requestJson({
    provider: MONARCH_SOURCE,
    baseUrl: BASE_URL,
    path: `v3/api/entity/${encodeURIComponent(identifier)}`,
    validateResponse: isNode,
  });
}

function getDiseasePhenotypes(identifier, limit = 100, offset = 0) {
  return requestJson({
    provider: MONARCH_SOURCE,
    baseUrl: BASE_URL,
    path: `v3/api/entity/${encodeURIComponent(identifier)}/${encodeURIComponent(DISEASE_PHENOTYPE_CATEGORY)}`,
    query: { direct: true, limit, offset },
    validateResponse: isAssociationResults,
  });
}

function getPhenotypeDiseases(identifier, limit = 100, offset = 0) {
  return requestJson({
    provider: MONARCH_SOURCE,
    baseUrl: BASE_URL,
    path: `v3/api/entity/${encodeURIComponent(identifier)}/${encodeURIComponent(DISEASE_PHENOTYPE_CATEGORY)}`,
    query: { direct: true, limit, offset },
    validateResponse: isAssociationResults,
  });
}

function searchByPhenotypes(phenotypeIds, limit) {
  return requestJson({
    provider: MONARCH_SOURCE,
    baseUrl: BASE_URL,
    path: "v3/api/semsim/search",
    method: "POST",
    body: {
      termset: phenotypeIds,
      group: "Human Diseases",
      directionality: "object_to_subject",
      limit,
    },
    validateResponse: isSimilarityResults,
  });
}

module.exports = {
  MONARCH_SOURCE,
  searchDiseases,
  searchPhenotypes,
  getEntity,
  getDiseasePhenotypes,
  getPhenotypeDiseases,
  searchByPhenotypes,
};
