const { requestJson } = require("./httpClient");

const BASE_URL = process.env.DISEASE_ONTOLOGY_API_BASE_URL || "https://api.disease-ontology.org/v1/";
const SOURCE = "Disease Ontology";

function isTerm(term) {
  return term && typeof term.id === "string" && typeof term.name === "string";
}

function isSearchResponse(payload) {
  return (
    payload &&
    Number.isInteger(payload.page) &&
    Array.isArray(payload.results) &&
    payload.results.every(isTerm)
  );
}

function getMetadata() {
  return requestJson({
    provider: SOURCE,
    baseUrl: BASE_URL,
    path: "info",
    validateResponse: (payload) =>
      payload?.api?.version && payload?.data?.license && payload?.data?.version,
  });
}

function searchDiseaseTerms(search, page, pageSize) {
  return requestJson({
    provider: SOURCE,
    baseUrl: BASE_URL,
    path: "terms/search",
    method: "POST",
    query: { page, page_size: pageSize, sort: "name" },
    body: { data: { names: [search] } },
    validateResponse: isSearchResponse,
  });
}

function getDiseaseTerm(identifier) {
  return requestJson({
    provider: SOURCE,
    baseUrl: BASE_URL,
    path: `terms/${encodeURIComponent(identifier)}`,
    validateResponse: isTerm,
  });
}

module.exports = { SOURCE, getMetadata, searchDiseaseTerms, getDiseaseTerm };
