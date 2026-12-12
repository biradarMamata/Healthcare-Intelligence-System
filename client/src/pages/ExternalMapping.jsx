import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Bookmark, ExternalLink, Search, X } from "lucide-react";
import { apiRequest, cachedApiRequest } from "../api/client";
import { useToast } from "../components/toastContext";
import { EvidenceDetails } from "./ExternalDiseaseExplorer";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  MedicalDisclaimer,
} from "../components/UI";

const KnowledgeGraph = lazy(() => import("../components/KnowledgeGraph"));
const MappingScoreChart = lazy(() => import("../components/MappingScoreChart"));

export default function Mapping() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionError, setSuggestionError] = useState(null);
  const [selected, setSelected] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("hcis_mapping_selected") || "[]");
      return Array.isArray(saved) ? saved.slice(0, 20) : [];
    } catch {
      return [];
    }
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(null);
  const submitControllerRef = useRef(null);

  useEffect(() => {
    sessionStorage.setItem("hcis_mapping_selected", JSON.stringify(selected));
  }, [selected]);

  useEffect(() => {
    const initialId = searchParams.get("symptom");
    if (!initialId) return undefined;
    let active = true;
    const params = new URLSearchParams({ search: initialId, limit: 10 });
    apiRequest(`/external/symptoms?${params}`, { auth: false })
      .then((payload) => {
        const exact = payload.data?.find((term) => term.id === initialId);
        if (active && exact) {
          setSelected((current) =>
            current.some((term) => term.id === exact.id) ? current : [...current, exact]
          );
        }
      })
      .catch((requestError) => {
        if (active) setSuggestionError(requestError);
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  useEffect(() => {
    if (query.trim().length < 2) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSuggestionError(null);
      const params = new URLSearchParams({ search: query.trim(), limit: 8 });
      try {
        const payload = await cachedApiRequest(`/external/symptoms?${params}`, {
          auth: false,
          signal: controller.signal,
        });
        setSuggestions(payload.data || []);
      } catch (requestError) {
        if (!requestError.aborted) {
          setSuggestions([]);
          setSuggestionError(requestError);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function addTerm(term) {
    setSelected((current) =>
      current.some((item) => item.id === term.id) || current.length >= 20
        ? current
        : [...current, term]
    );
    setQuery("");
    setSuggestions([]);
    setResult(null);
    setError(null);
  }

  async function submit() {
    if (!selected.length) return;
    submitControllerRef.current?.abort();
    const controller = new AbortController();
    submitControllerRef.current = controller;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const payload = await apiRequest("/external/disease-mapping", {
        method: "POST",
        auth: false,
        signal: controller.signal,
        body: { phenotypeIds: selected.map((term) => term.id), limit: 10 },
      });
      setResult(payload.data);
    } catch (requestError) {
      if (!requestError.aborted) setError(requestError);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function reset() {
    submitControllerRef.current?.abort();
    setLoading(false);
    setSelected([]);
    setSuggestions([]);
    setResult(null);
    setError(null);
    setSuggestionError(null);
    setQuery("");
  }

  async function saveResearch() {
    if (!result) return;
    const title =
      result.resolvedPhenotypes?.length === 1
        ? `Mapping: ${result.resolvedPhenotypes[0].name}`
        : `Mapping: ${result.resolvedPhenotypes?.map((term) => term.name).slice(0, 3).join(", ")}`;
    try {
      await apiRequest("/research", {
        method: "POST",
        body: {
          title,
          type: "phenotype_mapping",
          query: { phenotypeIds: result.resolvedPhenotypes?.map((term) => term.id) || [] },
          snapshot: result,
        },
      });
      showToast({ type: "success", title: "Research saved", message: "The mapping snapshot is in your private library." });
    } catch (requestError) {
      showToast({ type: "error", title: "Could not save research", message: requestError.message });
    }
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Monarch Initiative · Human Phenotype Ontology</span>
          <h1>Phenotype-based disease mapping</h1>
          <p>
            Resolve terms to supported HPO identifiers, confirm your selection, then review live semantic similarity
            results and any direct association evidence.
          </p>
        </div>
        {(selected.length > 0 || result) && (
          <div className="button-row">
            {result && (
              <Button variant="secondary" onClick={saveResearch}>
                <Bookmark size={16} /> Save research
              </Button>
            )}
            <Button variant="secondary" onClick={reset}>Reset</Button>
          </div>
        )}
      </div>

      <div className="mapping-layout">
        <Card className="mapping-builder">
          <h2>1. Search and select HPO terms</h2>
          <label className="suggest-search">
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (event.target.value.trim().length < 2) {
                  setSuggestions([]);
                  setSuggestionError(null);
                  setSearching(false);
                }
              }}
              placeholder="Search a phenotype (e.g. seizure)"
              aria-label="Search HPO phenotype terms"
              aria-autocomplete="list"
            />
            {searching && <span className="muted-small">Searching...</span>}
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                <X size={16} />
              </button>
            )}
          </label>

          {suggestionError && <ErrorState error={suggestionError} />}
          {!suggestionError && query.trim().length >= 2 && !searching && suggestions.length === 0 && (
            <p className="medical-notice" role="status">
              “{query.trim()}” did not resolve to a returned supported HPO term. Try a standardized phenotype;
              unsupported everyday terms are not guessed.
            </p>
          )}
          {suggestions.length > 0 && (
            <div className="suggestions" role="listbox" aria-label="HPO search results">
              {suggestions.map((term) => (
                <button type="button" key={term.id} onClick={() => addTerm(term)}>
                  <strong>{term.name}</strong>
                  <span>{term.id}{term.definition ? ` · ${term.definition}` : ""}</span>
                </button>
              ))}
            </div>
          )}

          <h3>2. Confirm selected phenotypes ({selected.length}/20)</h3>
          <div className="selected-symptoms" aria-label="Selected standardized phenotypes">
            {selected.length ? selected.map((term) => (
              <span key={term.id}>
                {term.name} <code>{term.id}</code>
                <button
                  type="button"
                  aria-label={`Remove ${term.name}`}
                  onClick={() => {
                    setSelected((current) => current.filter((item) => item.id !== term.id));
                    setResult(null);
                  }}
                >
                  <X size={14} />
                </button>
              </span>
            )) : <p className="muted">Select one or more standardized terms to continue.</p>}
          </div>
          <Button className="full-width" disabled={!selected.length} loading={loading} onClick={submit}>
            Confirm terms and find matches
          </Button>
        </Card>

        <div className="mapping-results">
          {error ? (
            <ErrorState error={error} onRetry={submit} />
          ) : loading ? (
            <Loading label="Resolving HPO terms and querying Monarch semantic similarity..." />
          ) : result ? (
            <>
              <Card>
                <h2>Similarity results from {result.source}</h2>
                <p>{result.interpretation}</p>
                <p className="muted-small">
                  Confirmed terms: {result.resolvedPhenotypes?.map((term) => `${term.name} (${term.id})`).join("; ")}
                </p>
              </Card>
              {result.results?.length ? (
                <>
                  <Card className="mapping-graph-card">
                    <div className="graph-section-heading">
                      <div>
                        <span className="record-kind">Interactive knowledge graph</span>
                        <h2>Confirmed phenotypes to disease matches</h2>
                      </div>
                      <p>Edges are direct Monarch associations only. The visual is limited to 8 ranked matches.</p>
                    </div>
                    <Suspense fallback={<Loading label="Preparing the knowledge graph..." />}>
                      <KnowledgeGraph result={result} selectedPhenotypes={result.resolvedPhenotypes || selected} />
                    </Suspense>
                  </Card>
                  <Suspense fallback={<Loading label="Preparing source score visualization..." />}>
                    <MappingScoreChart results={result.results} />
                  </Suspense>
                  <div className="mapping-cards">
                  {result.results.map((match) => (
                    <Card className="mapping-result external-match-card" key={match.disease.id}>
                      <div className="mapping-card-body">
                        <div className="card-head-row">
                          <span className="record-kind">Semantic similarity · Monarch</span>
                          <span className="external-id">Score: {match.score} · {match.metric || "metric not provided"}</span>
                        </div>
                        <h2>{match.disease.name}</h2>
                        <code className="external-id">{match.disease.id}</code>
                        <p>{match.disease.definition || "No definition was provided by Monarch."}</p>
                        <p className="muted-small">
                          Direction: {match.directionality}. This source score is not a probability.
                        </p>
                        <div className="mapping-detail-block">
                          <span className="field-label">Phenotype terms used in the similarity result</span>
                          <div className="tag-row">
                            {Object.values(match.similarity?.object_termset || {}).map((term) => (
                              <span key={term.id}>{term.label} · {term.id}</span>
                            ))}
                          </div>
                        </div>
                        <div className="mapping-detail-block">
                          <span className="field-label">Direct disease–phenotype association evidence</span>
                          {match.associationEvidence.status === "unavailable" ? (
                            <p className="muted">{match.associationEvidence.message}</p>
                          ) : match.associations?.length ? (
                            <div className="external-association-list">
                              {match.associations.map((association) => (
                                <details className="external-evidence" key={association.id}>
                                  <summary>
                                    <strong>{association.object_label || association.object}</strong>
                                    <code>{association.object}</code>
                                    <span>Direct association</span>
                                  </summary>
                                  <EvidenceDetails association={association} />
                                </details>
                              ))}
                            </div>
                          ) : (
                            <p className="muted">
                              {match.associationEvidence.message || "No direct association was returned. This is not evidence that no relationship exists."}
                            </p>
                          )}
                        </div>
                        <details className="external-evidence">
                          <summary>Inspect Monarch similarity evidence</summary>
                          <div className="external-evidence-body">
                            <p>Source: {result.source}. Score and metric are shown as returned; no probability conversion is applied.</p>
                            <pre className="similarity-json">{JSON.stringify(match.similarity, null, 2)}</pre>
                          </div>
                        </details>
                        <div className="card-footer-link">
                          <Link className="text-link" to={`/app/diseases/${encodeURIComponent(match.disease.id)}`}>
                            Open disease details <ArrowRight size={14} />
                          </Link>
                          {match.disease.sourceUrl && (
                            <a className="text-link" href={match.disease.sourceUrl} target="_blank" rel="noreferrer">
                              Source <ExternalLink size={13} />
                            </a>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={Search}
                  title="No semantic matches returned"
                  text="Monarch returned no matching diseases for these confirmed HPO terms. This does not establish that no disease association exists."
                />
              )}
            </>
          ) : (
            <EmptyState
              icon={Search}
              title="Ready to map phenotypes"
              text="Choose standardized terms, review their names and HPO identifiers, and explicitly confirm before searching."
            />
          )}
        </div>
      </div>
      <MedicalDisclaimer
        title="Research and education only"
        text="Phenotype similarity and source associations cannot diagnose a person, indicate the chance of disease, or replace assessment by a qualified clinician."
      />
    </div>
  );
}
