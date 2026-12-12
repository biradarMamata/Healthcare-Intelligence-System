const ApiError = require("../../utils/ApiError");
const monarch = require("./monarch.service");
const diseaseOntology = require("./diseaseOntology.service");
const openTargets = require("./openTargets.service");
const { getExternalApiCacheStats } = require("../../utils/externalApiCache");

const MONDO_ID = /^MONDO:\d{1,7}$/;
const DOID_ID = /^DOID:\d{1,7}$/;
const MONARCH_API_URL = process.env.MONARCH_API_BASE_URL || "https://api-v3.monarchinitiative.org/";
const DISEASE_ONTOLOGY_API_URL =
  process.env.DISEASE_ONTOLOGY_API_BASE_URL || "https://api.disease-ontology.org/v1/";

function monarchEntityUrl(identifier) {
  return new URL(`v3/api/entity/${encodeURIComponent(identifier)}`, MONARCH_API_URL).href;
}

function diseaseOntologyTermUrl(identifier) {
  return new URL(`terms/${encodeURIComponent(identifier)}`, DISEASE_ONTOLOGY_API_URL).href;
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function asDisease(item, term = null) {
  const doid = item.xref?.find((xref) => DOID_ID.test(xref));
  return {
    id: item.id,
    name: item.name || term?.name || item.id,
    definition: item.description || term?.definition || null,
    source: monarch.MONARCH_SOURCE,
    sourceUrl: item.iri || monarchEntityUrl(item.id),
    crossReferences: item.xref || [],
    diseaseOntology: term
      ? {
          id: term.id,
          name: term.name,
          definition: term.definition || null,
          parents: term.parents || [],
          children: term.children || [],
          synonyms: (term.synonyms || []).map((synonym) => synonym.val),
          references: term.sources || [],
          source: diseaseOntology.SOURCE,
          sourceUrl: diseaseOntologyTermUrl(term.id),
          license: "CC0 1.0",
        }
      : doid
        ? { id: doid, source: diseaseOntology.SOURCE, available: false }
        : null,
  };
}

function matchDiseaseOntologyTerm(monarchItem, terms) {
  const doid = monarchItem.xref?.find((xref) => DOID_ID.test(xref));
  return (
    terms.find((term) => term.id === doid) ||
    terms.find((term) => normalizeText(term.name) === normalizeText(monarchItem.name)) ||
    null
  );
}

function isProviderError(error) {
  return error && Number.isInteger(error.statusCode) && typeof error.message === "string";
}

async function searchDiseases(search, limit, offset) {
  const page = Math.floor(offset / limit) + 1;
  const [monarchResult, ontologyResult] = await Promise.allSettled([
    monarch.searchDiseases(search, limit, offset),
    diseaseOntology.searchDiseaseTerms(search, page, limit),
  ]);
  const monarchItems = monarchResult.status === "fulfilled" ? monarchResult.value.items : [];
  if (ontologyResult.status === "rejected" && !isProviderError(ontologyResult.reason)) {
    throw ontologyResult.reason;
  }
  const terms = ontologyResult.status === "fulfilled" ? ontologyResult.value.results : [];
  if (monarchResult.status === "rejected" && !terms.length) throw monarchResult.reason;
  const data = monarchItems.length
    ? monarchItems.map((item) => asDisease(item, matchDiseaseOntologyTerm(item, terms)))
    : terms.map((term) => ({
        id: term.id,
        name: term.name,
        definition: term.definition || null,
        source: diseaseOntology.SOURCE,
        sourceUrl: diseaseOntologyTermUrl(term.id),
        crossReferences: term.xrefs || [],
        diseaseOntology: {
          id: term.id,
          name: term.name,
          definition: term.definition || null,
          parents: term.parents || [],
          children: term.children || [],
          synonyms: (term.synonyms || []).map((synonym) => synonym.val),
          references: term.sources || [],
          source: diseaseOntology.SOURCE,
          sourceUrl: diseaseOntologyTermUrl(term.id),
          license: "CC0 1.0",
        },
      }));

  const primaryPage = monarchItems.length || ontologyResult.status === "rejected"
    ? monarchResult.value
    : ontologyResult.value;
  return {
    data,
    meta: {
      page,
      limit,
      offset,
      total: primaryPage.total ?? primaryPage.result_count ?? data.length,
      hasMore: monarchItems.length || ontologyResult.status === "rejected"
        ? offset + monarchResult.value.items.length < monarchResult.value.total
        : page < (ontologyResult.value.page_count || 0),
      providers: {
        monarch:
          monarchResult.status === "fulfilled"
            ? { status: "available", total: monarchResult.value.total }
            : { status: "unavailable", message: monarchResult.reason.message },
        diseaseOntology:
          ontologyResult.status === "fulfilled"
            ? {
                status: "available",
                total: ontologyResult.value.result_count,
                license: "CC0 1.0",
              }
            : { status: "unavailable", message: ontologyResult.reason.message },
      },
    },
  };
}

async function findMonarchEntityForTerm(term) {
  const directCrossReference = term.xrefs?.find((xref) => MONDO_ID.test(xref));
  if (directCrossReference) {
    try {
      return await monarch.getEntity(directCrossReference);
    } catch (error) {
      if (error.statusCode !== 404) throw error;
    }
  }
  const results = await monarch.searchDiseases(term.name, 20, 0);
  return (
    results.items.find((item) => item.xref?.includes(term.id)) ||
    results.items.find((item) => normalizeText(item.name) === normalizeText(term.name)) ||
    null
  );
}

async function getDisease(identifier) {
  if (MONDO_ID.test(identifier)) {
    const entity = await monarch.getEntity(identifier);
    const doid = entity.xref?.find((xref) => DOID_ID.test(xref));
    const [ontologyResult, openTargetsResult] = await Promise.allSettled([
      doid ? diseaseOntology.getDiseaseTerm(doid) : Promise.resolve(null),
      openTargets.getDisease(identifier),
    ]);
    if (!doid) {
      const disease = asDisease(entity);
      if (openTargetsResult.status === "fulfilled" && openTargetsResult.value) {
        disease.openTargets = openTargetsResult.value;
      }
      return {
        disease,
        providers: {
          monarch: "available",
          diseaseOntology: "unmatched",
          openTargets: openTargetsResult.status === "fulfilled" && openTargetsResult.value ? "available" : "unavailable",
        },
      };
    }
    if (ontologyResult.status === "rejected") {
      if (!isProviderError(ontologyResult.reason)) throw ontologyResult.reason;
      const disease = asDisease(entity);
      if (openTargetsResult.status === "fulfilled" && openTargetsResult.value) {
        disease.openTargets = openTargetsResult.value;
      }
      return {
        disease,
        providers: {
          monarch: "available",
          diseaseOntology: "unavailable",
          openTargets: openTargetsResult.status === "fulfilled" && openTargetsResult.value ? "available" : "unavailable",
        },
      };
    }
    const disease = asDisease(entity, ontologyResult.value);
    if (openTargetsResult.status === "fulfilled" && openTargetsResult.value) {
      disease.openTargets = openTargetsResult.value;
    }
    return {
      disease,
      providers: {
        monarch: "available",
        diseaseOntology: "available",
        openTargets: openTargetsResult.status === "fulfilled" && openTargetsResult.value ? "available" : "unavailable",
      },
    };
  }

  if (DOID_ID.test(identifier)) {
    const term = await diseaseOntology.getDiseaseTerm(identifier);
    const monarchResult = await Promise.allSettled([findMonarchEntityForTerm(term)]);
    if (monarchResult[0].status === "rejected") {
      if (!isProviderError(monarchResult[0].reason)) throw monarchResult[0].reason;
      return {
        disease: {
          id: term.id,
          name: term.name,
          definition: term.definition || null,
          source: diseaseOntology.SOURCE,
          sourceUrl: diseaseOntologyTermUrl(term.id),
          crossReferences: term.xrefs || [],
          diseaseOntology: asDisease({}, term).diseaseOntology,
        },
        providers: { monarch: "unavailable", diseaseOntology: "available" },
      };
    }
    if (monarchResult[0].value) {
      return {
        disease: asDisease(monarchResult[0].value, term),
        providers: { monarch: "available", diseaseOntology: "available" },
      };
    }
    return {
      disease: {
        id: term.id,
        name: term.name,
        definition: term.definition || null,
        source: diseaseOntology.SOURCE,
        sourceUrl: diseaseOntologyTermUrl(term.id),
        crossReferences: term.xrefs || [],
        diseaseOntology: asDisease({}, term).diseaseOntology,
      },
      providers: { monarch: "unmatched", diseaseOntology: "available" },
    };
  }

  throw new ApiError(400, "Use a supported MONDO or DOID identifier.");
}

async function findMonarchDisease(identifier) {
  if (MONDO_ID.test(identifier)) return monarch.getEntity(identifier);
  if (!DOID_ID.test(identifier)) throw new ApiError(400, "Use a supported MONDO or DOID identifier.");
  const term = await diseaseOntology.getDiseaseTerm(identifier);
  const entity = await findMonarchEntityForTerm(term);
  return entity;
}

function getPhenotypes(identifier, limit, offset) {
  return findMonarchDisease(identifier).then((entity) => {
    if (!entity) {
      return {
        diseaseId: identifier,
        status: "unavailable",
        message:
          "No corresponding Monarch disease entity was found; phenotype evidence is unavailable, not evidence that no associations exist.",
        associations: null,
      };
    }
    return monarch.getDiseasePhenotypes(entity.id, limit, offset).then((result) => ({
      diseaseId: entity.id,
      status: "available",
      direct: true,
      associations: result.items,
      meta: { total: result.total, limit: result.limit, offset: result.offset },
      source: monarch.MONARCH_SOURCE,
    }));
  });
}

async function getDiseasesForPhenotype(identifier, limit, offset) {
  if (!/^HP:\d{7}$/.test(identifier)) {
    throw new ApiError(400, "Use a supported HPO identifier.");
  }
  const entity = await monarch.getEntity(identifier);
  if (!entity || entity.namespace !== "HP") {
    return {
      phenotypeId: identifier,
      status: "unavailable",
      message: "The HPO entity was not returned; disease association evidence is unavailable.",
      associations: null,
    };
  }
  const result = await monarch.getPhenotypeDiseases(identifier, limit, offset);
  return {
    phenotypeId: identifier,
    status: "available",
    direct: true,
    associations: result.items,
    meta: { total: result.total, limit: result.limit, offset: result.offset },
    source: monarch.MONARCH_SOURCE,
  };
}

async function getProviderStatus() {
  const [monarchResult, ontologyResult, openTargetsResult] = await Promise.allSettled([
    monarch.searchDiseases("asthma", 1, 0),
    diseaseOntology.getMetadata(),
    openTargets.getDisease("MONDO:0004979"),
  ]);
  return {
    monarch:
      monarchResult.status === "fulfilled"
        ? { status: "available", source: monarch.MONARCH_SOURCE }
        : { status: "unavailable", source: monarch.MONARCH_SOURCE, message: monarchResult.reason.message },
    diseaseOntology:
      ontologyResult.status === "fulfilled"
        ? {
            status: "available",
            source: diseaseOntology.SOURCE,
            version: ontologyResult.value.data.version,
            license: ontologyResult.value.data.license,
          }
        : {
            status: "unavailable",
            source: diseaseOntology.SOURCE,
            message: ontologyResult.reason.message,
          },
    openTargets:
      openTargetsResult.status === "fulfilled"
        ? { status: openTargetsResult.value ? "available" : "unavailable", source: openTargets.SOURCE }
        : { status: "unavailable", source: openTargets.SOURCE, message: openTargetsResult.reason.message },
    cache: { status: "in-memory", ...getExternalApiCacheStats() },
  };
}

async function mapPhenotypes(phenotypeIds, limit) {
  const phenotypes = await require("./phenotypeResolver.service").resolvePhenotypeIds(phenotypeIds);
  const similarityResults = await monarch.searchByPhenotypes(
    phenotypes.map((phenotype) => phenotype.id),
    limit
  );
  const evidenceResults = new Array(similarityResults.length);
  const MAX_CONCURRENT_EVIDENCE = 5;
  for (let start = 0; start < similarityResults.length; start += MAX_CONCURRENT_EVIDENCE) {
    const batch = similarityResults.slice(start, start + MAX_CONCURRENT_EVIDENCE);
    const batchResults = await Promise.allSettled(
      batch.map((result) => monarch.getDiseasePhenotypes(result.subject.id, 100, 0))
    );
    batchResults.forEach((result, offset) => {
      evidenceResults[start + offset] = result;
    });
  }
  const results = similarityResults.map((result, index) => {
    const evidence = evidenceResults[index];
    const inputIds = new Set(phenotypes.map((phenotype) => phenotype.id));
    const associations =
      evidence.status === "fulfilled"
        ? evidence.value.items.filter((association) => inputIds.has(association.object))
        : null;
    return {
      disease: {
        id: result.subject.id,
        name: result.subject.name || result.subject.id,
        definition: result.subject.description || null,
        source: monarch.MONARCH_SOURCE,
        sourceUrl: result.subject.iri || monarchEntityUrl(result.subject.id),
        crossReferences: result.subject.xref || [],
      },
      score: result.score,
      metric: result.similarity.metric || result.metric || null,
      directionality: result.search_settings?.directionality || "object_to_subject",
      similarity: result.similarity,
      associations,
      associationEvidence: {
        status:
          evidence.status === "rejected"
            ? "unavailable"
            : associations.length
              ? "available"
              : "not-returned",
        message:
          evidence.status === "rejected"
            ? evidence.reason.message
            : associations.length
              ? null
              : "No direct association for the selected terms was returned. This is not evidence that no relationship exists.",
      },
    };
  });

  return {
    resolvedPhenotypes: phenotypes,
    results,
    interpretation:
      "Scores and metric are returned by Monarch Initiative semantic similarity. They are similarity measures, not disease probabilities or diagnoses.",
    source: monarch.MONARCH_SOURCE,
  };
}

module.exports = {
  searchDiseases,
  getDisease,
  getPhenotypes,
  getDiseasesForPhenotype,
  getProviderStatus,
  mapPhenotypes,
};
