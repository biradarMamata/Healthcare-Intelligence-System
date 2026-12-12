import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ClipboardCheck, ExternalLink, Plus, RotateCcw, Search, Sparkles, X } from "lucide-react";
import { apiRequest, cachedApiRequest } from "../api/client";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  MedicalDisclaimer,
  StatusBadge,
} from "../components/UI";

function ScoreRing({ score }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safeScore / 100) * circumference;

  return (
    <div className="score-ring-wrap" aria-label={`Association score ${safeScore}%`}>
      <svg className="score-svg" viewBox="0 0 92 92" width="92" height="92" aria-hidden="true">
        <circle className="score-track" cx="46" cy="46" r={radius} />
        <circle
          className="score-progress"
          cx="46"
          cy="46"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="score-label">
        <strong>{safeScore}%</strong>
        <span>association</span>
      </div>
    </div>
  );
}

export default function Mapping() {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [selected, setSelected] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const initialSlug = searchParams.get("symptom");
    if (!initialSlug) return;
    let active = true;
    apiRequest(`/symptoms/${encodeURIComponent(initialSlug)}`, { auth: false })
      .then((payload) => {
        const symptom = payload?.data?.symptom;
        if (!active || !symptom) return;
        setSelected((current) =>
          current.some((item) => item.value === symptom._id || item.name.toLowerCase() === symptom.name.toLowerCase())
            ? current
            : [...current, { key: symptom._id, value: symptom._id, name: symptom.name, isCustom: false }]
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [searchParams]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSuggestLoading(true);
      try {
        const payload = await cachedApiRequest(`/symptoms?search=${encodeURIComponent(trimmed)}&limit=8`, {
          auth: false,
          signal: controller.signal,
        });
        setSuggestions(payload.data || []);
      } catch (requestError) {
        if (!requestError.aborted) setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setSuggestLoading(false);
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function selectSymptom(symptom) {
    const exists = selected.some(
      (item) => item.value === symptom._id || item.name.toLowerCase() === symptom.name.toLowerCase()
    );
    if (!exists && selected.length < 50) {
      setSelected((current) => [
        ...current,
        { key: symptom._id, value: symptom._id, name: symptom.name, isCustom: false },
      ]);
    }
    setQuery("");
    setSuggestions([]);
  }

  function addCustomTerm() {
    const trimmed = query.trim();
    if (!trimmed || selected.length >= 50) return;
    const exists = selected.some((item) => item.name.toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      setSelected((current) => [
        ...current,
        { key: `term:${trimmed.toLowerCase()}`, value: trimmed, name: trimmed, isCustom: true },
      ]);
    }
    setQuery("");
    setSuggestions([]);
  }

  async function submit() {
    if (!selected.length) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const payload = await apiRequest("/mapping/symptoms", {
        method: "POST",
        body: { symptoms: selected.map((item) => item.value) },
        auth: false,
      });
      setResult(payload);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setSelected([]);
    setResult(null);
    setError(null);
    setQuery("");
    setSuggestions([]);
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Association explorer</span>
          <h1>Symptom-to-disease mapping</h1>
          <p>
            Select published symptoms to explore curated, reviewed disease associations. Scores measure catalog overlap
            only—never diagnostic likelihood.
          </p>
        </div>
        {(selected.length > 0 || result) && (
          <Button variant="secondary" onClick={reset}>
            <RotateCcw size={16} /> Reset
          </Button>
        )}
      </div>

      <div className="mapping-layout">
        <Card className="mapping-builder">
          <h2>Build symptom query</h2>
          <p className="muted">Search published symptoms or press Enter to include an exact canonical term.</p>
          <div className="suggest-search">
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => {
                const next = event.target.value;
                setQuery(next);
                if (!next.trim()) {
                  setSuggestions([]);
                  setSuggestLoading(false);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (suggestions.length === 1) selectSymptom(suggestions[0]);
                  else addCustomTerm();
                }
              }}
              placeholder="Search published symptoms (e.g. cough)"
              aria-label="Search published symptoms"
            />
            {suggestLoading && <span className="muted-small">Searching...</span>}
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setSuggestions([]);
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {suggestions.length > 0 && (
            <div className="suggestions" role="listbox" aria-label="Published symptom suggestions">
              {suggestions.map((symptom) => (
                <button type="button" key={symptom._id} onClick={() => selectSymptom(symptom)}>
                  <strong>{symptom.name}</strong>
                  <span>{symptom.categories?.join(", ") || "Published symptom"}</span>
                </button>
              ))}
            </div>
          )}

          {query.trim() && !suggestLoading && suggestions.length === 0 && (
            <div className="suggest-fallback">
              <span>No published match in autocomplete.</span>
              <Button type="button" variant="secondary" size="sm" onClick={addCustomTerm}>
                <Plus size={14} /> Add &ldquo;{query.trim()}&rdquo;
              </Button>
            </div>
          )}

          <div className="selected-symptoms" aria-label="Selected symptoms">
            {selected.length ? (
              selected.map((item) => (
                <span key={item.key}>
                  {item.name}
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => setSelected((current) => current.filter((x) => x.key !== item.key))}
                  >
                    <X size={14} />
                  </button>
                </span>
              ))
            ) : (
              <p className="muted">No symptoms selected yet. Choose up to 50 symptoms.</p>
            )}
          </div>

          <Button className="full-width" disabled={!selected.length} loading={loading} onClick={submit}>
            Explore reviewed associations <ArrowRight size={16} />
          </Button>
        </Card>

        <div className="mapping-results">
          {error ? (
            <ErrorState error={error} onRetry={submit} />
          ) : loading ? (
            <Loading label="Calculating curated symptom associations..." />
          ) : result ? (
            <>
              {result.data.insufficientInformation && (
                <div className="medical-notice" role="status">
                  <div>
                    <strong>Insufficient information.</strong> {result.data.limitations}
                  </div>
                </div>
              )}

              <div className="mapping-summary-grid">
                <div className="unknown-box">
                  <strong>Recognized published symptoms ({result.data.matchedSymptoms?.length || 0})</strong>
                  <p>
                    {result.data.matchedSymptoms?.length
                      ? result.data.matchedSymptoms.map((s) => s.name).join(", ")
                      : "None"}
                  </p>
                </div>
                <div className="unknown-box">
                  <strong>Unknown or unpublished inputs ({result.data.unknownSymptoms?.length || 0})</strong>
                  <p>
                    {result.data.unknownSymptoms?.length
                      ? `${result.data.unknownSymptoms.join(", ")} (not matched; only exact published symptoms are used)`
                      : "None"}
                  </p>
                </div>
              </div>

              {result.data.results?.length ? (
                <div className="mapping-cards">
                  {result.data.results.map((item) => (
                    <Card key={item.disease.id} className="mapping-result">
                      <ScoreRing score={item.associationScore} />
                      <div className="mapping-card-body">
                        <div className="card-head-row">
                          <span className="record-kind">Matched published disease</span>
                          <Link
                            className="text-link inline-icon-link"
                            to={`/app/compare?disease=${encodeURIComponent(item.disease.slug)}`}
                          >
                            <ClipboardCheck size={14} /> Compare
                          </Link>
                        </div>
                        <h2>{item.disease.name}</h2>
                        <p>{item.disease.description || "Published disease knowledge record."}</p>

                        <div className="mapping-detail-block">
                          <span className="field-label">Matched symptoms</span>
                          <div className="tag-row">
                            {item.matchedSymptoms.map((symptom) => (
                              <span key={symptom.id} className="matched-pill">
                                {symptom.name} · <StatusBadge status={symptom.classification} />
                              </span>
                            ))}
                          </div>
                        </div>

                        {item.inputSymptomsWithoutAssociation?.length > 0 && (
                          <p className="muted-small">
                            <strong>Submitted without reviewed link to this disease:</strong>{" "}
                            {item.inputSymptomsWithoutAssociation.join(", ")}
                          </p>
                        )}

                        {item.additionalSymptoms?.length > 0 && (
                          <div className="mapping-detail-block">
                            <span className="field-label">
                              <Sparkles size={13} /> Other published symptoms linked to {item.disease.name}
                            </span>
                            <div className="tag-row">
                              {item.additionalSymptoms.map((extra) => (
                                <Link
                                  key={extra.id}
                                  to={`/app/symptoms/${extra.slug || extra.id}`}
                                  className={`extra-symptom-link ${extra.distinguishing ? "is-distinguishing" : ""}`}
                                >
                                  {extra.name}
                                  {extra.distinguishing ? " · distinguishing" : ""}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}

                        <p className="score-explanation">{item.scoreMeaning}</p>

                        {item.references?.length > 0 && (
                          <div className="source-list compact-sources">
                            {item.references.slice(0, 3).map((ref, idx) => (
                              <a key={`${ref.url}-${idx}`} href={ref.url} target="_blank" rel="noreferrer">
                                <ExternalLink size={12} /> {ref.title}
                              </a>
                            ))}
                          </div>
                        )}

                        <div className="card-footer-link">
                          <Link className="text-link" to={`/app/diseases/${item.disease.slug}`}>
                            View full disease record <ArrowRight size={14} />
                          </Link>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Search}
                  title="No matching published associations"
                  text="Only exact, recognized published symptoms with reviewed disease links produce associations."
                />
              )}
            </>
          ) : (
            <EmptyState
              icon={Search}
              title="Ready to explore"
              text="Select one or more published symptoms on the left to inspect curated disease associations."
            />
          )}
        </div>
      </div>

      <MedicalDisclaimer
        title="Not a diagnostic tool"
        text="Association scores represent the percentage of recognized submitted symptoms that have a reviewed link to each disease. They are not probabilities, cannot rule conditions in or out, and do not replace clinical evaluation."
      />
    </div>
  );
}
