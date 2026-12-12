const { requestJson } = require("./httpClient");

const BASE_URL = process.env.OPENTARGETS_API_BASE_URL || "https://api.platform.opentargets.org/graphql";
const SOURCE = "Open Targets Platform";

function validateDiseasePayload(payload) {
  return payload && typeof payload === "object";
}

async function getDisease(identifier) {
  const efoId = String(identifier || "").trim().replace(/^MONDO:/, "MONDO_");
  if (!/^MONDO_[0-9]{7}$/.test(efoId)) return null;

  const query = `
    query diseaseInfo($efoId: String!) {
      disease(efoId: $efoId) {
        id
        name
        description
      }
    }
  `;
  const payload = await requestJson({
    provider: SOURCE,
    baseUrl: BASE_URL,
    path: "",
    method: "POST",
    body: { query, variables: { efoId } },
    validateResponse: validateDiseasePayload,
  });
  return payload?.data?.disease
    ? { ...payload.data.disease, source: SOURCE, sourceUrl: `https://platform.opentargets.org/disease/${encodeURIComponent(efoId)}` }
    : null;
}

module.exports = { SOURCE, getDisease };
