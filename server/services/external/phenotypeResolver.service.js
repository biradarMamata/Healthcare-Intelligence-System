const ApiError = require("../../utils/ApiError");
const monarch = require("./monarch.service");

const HPO_ID = /^HP:\d{7}$/;
const MAX_PHENOTYPES = 20;
const MAX_CONCURRENT_LOOKUPS = 5;

async function resolvePhenotypeIds(inputIds) {
  if (!Array.isArray(inputIds) || inputIds.length < 1 || inputIds.length > MAX_PHENOTYPES) {
    throw new ApiError(400, `Select between 1 and ${MAX_PHENOTYPES} phenotype identifiers.`);
  }

  const ids = [...new Set(inputIds.map((id) => (typeof id === "string" ? id.trim() : "")))];
  if (ids.length !== inputIds.length || ids.some((id) => !HPO_ID.test(id))) {
    throw new ApiError(400, "Use unique, supported HPO identifiers such as HP:0001250.", [
      { field: "phenotypeIds", message: "Every identifier must be a unique HP CURIE." },
    ]);
  }

  const resolved = new Array(ids.length);
  let nextIndex = 0;
  async function resolveWorker() {
    while (nextIndex < ids.length) {
      const current = nextIndex;
      nextIndex += 1;
      const id = ids[current];
      try {
        const entity = await monarch.getEntity(id);
        resolved[current] =
          entity.id === id && entity.namespace === "HP" && entity.category === "biolink:PhenotypicFeature"
            ? {
                id: entity.id,
                name: entity.name,
                definition: entity.description || null,
                source: monarch.MONARCH_SOURCE,
              }
            : null;
      } catch (error) {
        if (error.statusCode === 404) {
          resolved[current] = null;
          continue;
        }
        throw error;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(MAX_CONCURRENT_LOOKUPS, ids.length) }, () => resolveWorker())
  );

  const unsupported = ids.filter((id, index) => !resolved[index]);
  if (unsupported.length) {
    throw new ApiError(400, "One or more identifiers are not supported Human Phenotype Ontology terms.", [
      { field: "phenotypeIds", message: unsupported.join(", ") },
    ]);
  }
  return resolved;
}

module.exports = { HPO_ID, MAX_PHENOTYPES, resolvePhenotypeIds };
