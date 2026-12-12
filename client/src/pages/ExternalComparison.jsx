import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bookmark, Search, X } from "lucide-react";
import { apiRequest, cachedApiRequest } from "../api/client";
import { useToast } from "../components/toastContext";
import { Button, Card, EmptyState, ErrorState, Loading, MedicalDisclaimer } from "../components/UI";

const ComparisonOverlapChart = lazy(() => import("../components/ComparisonOverlapChart"));
const KnowledgeGraph = lazy(() => import("../components/KnowledgeGraph"));

export default function Comparison() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [selected, setSelected] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("hcis_comparison_selected") || "[]");
      return Array.isArray(saved) ? saved.slice(0, 4) : [];
    } catch {
      return [];
    }
  });
  const [phenotypes, setPhenotypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(null);
  const compareControllerRef = useRef(null);

  useEffect(() => {
    sessionStorage.setItem("hcis_comparison_selected", JSON.stringify(selected));
  }, [selected]);

  useEffect(() => {
    const initialId = searchParams.get("disease");
    if (!initialId) return undefined;
    let active = true;
    apiRequest(`/external/diseases/${encodeURIComponent(initialId)}`, { auth: false })
      .then((payload) => {
        if (active) {
          setSelected((current) =>
            current.some((item) => item.id === payload.data.id) || current.length >= 4
              ? current
              : [...current, payload.data]
          );
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError);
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
      const params = new URLSearchParams({ search: query.trim(), limit: 8 });
      try {
        const payload = await cachedApiRequest(`/external/diseases?${params}`, {
          auth: false,
          signal: controller.signal,
        });
        setSuggestions(payload.data || []);
      } catch (requestError) {
        if (!requestError.aborted) {
          setSuggestions([]);
          setError(requestError);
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

  async function compare() {
    if (selected.length < 2) return;
    compareControllerRef.current?.abort();
    const controller = new AbortController();
    compareControllerRef.current = controller;
    setLoading(true);
    setError(null);
    setPhenotypes([]);
    try {
      const results = await Promise.all(
        selected.map(async (disease) => {
          const response = await apiRequest(
            `/external/diseases/${encodeURIComponent(disease.id)}/phenotypes?limit=100`,
            { auth: false, signal: controller.signal }
          );
          return { disease, ...response.data };
        })
      );
      setPhenotypes(results);
    } catch (requestError) {
      if (!requestError.aborted) setError(requestError);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function choose(disease) {
    if (selected.length >= 4 || selected.some((item) => item.id === disease.id)) return;
    setSelected((current) => [...current, disease]);
    setQuery("");
    setSuggestions([]);
    setPhenotypes([]);
  }

  async function saveResearch() {
    if (!phenotypes.length) return;
    const title = `Comparison: ${phenotypes.map((item) => item.disease.name).slice(0, 4).join(" vs. ")}`;
    try {
      await apiRequest("/research", {
        method: "POST",
        body: {
          title,
          type: "disease_comparison",
          query: { diseaseIds: phenotypes.map((item) => item.disease.id) },
          snapshot: { phenotypes },
        },
      });
      showToast({ type: "success", title: "Research saved", message: "The comparison snapshot is in your private library." });
    } catch (requestError) {
      showToast({ type: "error", title: "Could not save research", message: requestError.message });
    }
  }

  const comparison = useMemo(() => {
    if (phenotypes.length < 2 || phenotypes.some((item) => item.status !== "available")) return null;
    const byDisease = phenotypes.map((item) => new Set((item.associations || []).map((association) => association.object)));
    const allIds = new Set(byDisease.flatMap((set) => [...set]));
    const shared = [...allIds].filter((id) => byDisease.every((set) => set.has(id)));
    const distinguishing = new Map(
      phenotypes.map((item, index) => [
        item.disease.id,
        [...allIds].filter((id) => byDisease[index].has(id) && byDisease.some((set, other) => other !== index && !set.has(id))),
      ])
    );
    return { shared, distinguishing };
  }, [phenotypes]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Monarch direct associations</span>
          <h1>Disease phenotype comparison</h1>
          <p>Compare available direct phenotype associations and source evidence for 2–4 externally sourced diseases.</p>
        </div>
        {phenotypes.length > 0 && (
          <Button variant="secondary" onClick={saveResearch}>
            <Bookmark size={16} /> Save research
          </Button>
        )}
      </div>
      <Card>
        <h2>Select 2–4 supported diseases</h2>
        <label className="suggest-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (event.target.value.trim().length < 2) {
                setSuggestions([]);
                setSearching(false);
              }
            }}
            placeholder="Search a disease (e.g. asthma)"
            aria-label="Search external diseases to compare"
          />
          {searching && <span className="muted-small">Searching...</span>}
        </label>
        {suggestions.length > 0 && (
          <div className="suggestions" role="listbox" aria-label="External disease results">
            {suggestions.map((disease) => (
              <button type="button" key={disease.id} onClick={() => choose(disease)}>
                <strong>{disease.name}</strong>
                <span>{disease.id} · {disease.source}</span>
              </button>
            ))}
          </div>
        )}
        {error && !phenotypes.length && <ErrorState error={error} />}
        <div className="selected-symptoms">
          {selected.length ? selected.map((disease) => (
            <span key={disease.id}>
              {disease.name} <code>{disease.id}</code>
              <button
                type="button"
                aria-label={`Remove ${disease.name}`}
                onClick={() => {
                  setSelected((current) => current.filter((item) => item.id !== disease.id));
                  setPhenotypes([]);
                }}
              >
                <X size={14} />
              </button>
            </span>
          )) : <p className="muted">Choose at least two diseases from external search.</p>}
        </div>
        <Button disabled={selected.length < 2} loading={loading} onClick={compare}>
          Compare direct phenotypes
        </Button>
      </Card>

      {error && phenotypes.length > 0 ? (
        <ErrorState error={error} onRetry={compare} />
      ) : loading ? (
        <Loading label="Loading direct phenotype associations from Monarch..." />
      ) : phenotypes.length > 0 ? (
        <>
          {phenotypes.some((item) => item.status !== "available") ? (
            <Card>
              <h2>Comparison unavailable</h2>
              <p>{phenotypes.find((item) => item.status !== "available")?.message}</p>
              <p className="muted">Unavailable source data is not interpreted as a negative or empty phenotype profile.</p>
            </Card>
          ) : (
            <>
              <div className="detail-grid">
                <Card>
                  <h2>Shared phenotypes ({comparison?.shared.length || 0})</h2>
                  {comparison?.shared.length ? (
                    <div className="tag-row">
                      {comparison.shared.map((id) => (
                        <span key={id}>{phenotypes[0].associations.find((item) => item.object === id)?.object_label || id} · {id}</span>
                      ))}
                    </div>
                  ) : <p className="muted">No phenotype identifiers were shared across every selected disease in the returned direct associations.</p>}
                </Card>
                <Card>
                  <h2>Distinguishing phenotypes</h2>
                  {comparison?.distinguishing.size ? (
                    [...comparison.distinguishing].map(([diseaseId, ids]) => (
                      <p key={diseaseId}>
                        <strong>{phenotypes.find((item) => item.disease.id === diseaseId)?.disease.name}:</strong>{" "}
                        {ids.length
                          ? ids.map((id) => `${phenotypes.find((item) => item.disease.id === diseaseId)?.associations.find((association) => association.object === id)?.object_label || id} (${id})`).join(", ")
                          : "No phenotype unique within the selected set."}
                      </p>
                    ))
                  ) : <p className="muted">No distinguishing associations were returned.</p>}
                </Card>
              </div>
              <Suspense fallback={<Loading label="Preparing coverage visualization..." />}>
                <ComparisonOverlapChart phenotypes={phenotypes} />
              </Suspense>
              <Card>
                <div className="graph-section-heading">
                  <div>
                    <span className="record-kind">Comparative knowledge graph</span>
                    <h2>Selected diseases and returned phenotypes</h2>
                  </div>
                  <p>Edges use direct returned Monarch associations; the graph is limited to available records.</p>
                </div>
                <Suspense fallback={<Loading label="Preparing comparison graph..." />}>
                  <KnowledgeGraph
                    selectedPhenotypes={comparison?.shared
                      ? phenotypes
                          .flatMap((item) => item.associations || [])
                          .filter((association, index, list) =>
                            list.findIndex((candidate) => candidate.object === association.object) === index
                          )
                          .map((association) => ({
                            id: association.object,
                            name: association.object_label || association.object,
                          }))
                      : []}
                    result={{
                      results: phenotypes.map((item) => ({
                        disease: item.disease,
                        associations: item.associations || [],
                      })),
                    }}
                  />
                </Suspense>
              </Card>
              <div className="record-grid">
                {phenotypes.map((item) => (
                  <Card className="record-card" key={item.disease.id}>
                    <span className="record-kind">Monarch direct associations</span>
                    <h2>{item.disease.name}</h2>
                    <code className="external-id">{item.disease.id}</code>
                    <p>{item.meta?.total ?? item.associations.length} returned association records</p>
                    <Link className="text-link" to={`/app/diseases/${encodeURIComponent(item.disease.id)}`}>
                      Disease details →
                    </Link>
                    {item.associations.length ? (
                      <div className="external-association-list">
                        {item.associations.map((association) => (
                          <details className="external-evidence" key={association.id}>
                            <summary>
                              <strong>{association.object_label || association.object}</strong>
                              <code>{association.object}</code>
                            </summary>
                            <p>
                              Predicate: {association.predicate} · Primary source:{" "}
                              {association.primary_knowledge_source || "Not provided"}
                            </p>
                            {association.publications_links?.map((reference) => (
                              <a key={`${reference.id}-${reference.url}`} href={reference.url} target="_blank" rel="noreferrer">
                                {reference.id}
                              </a>
                            ))}
                            {association.has_evidence_links?.map((reference) => (
                              <a key={`${reference.id}-${reference.url}`} href={reference.url} target="_blank" rel="noreferrer">
                                Evidence: {reference.id}
                              </a>
                            ))}
                            {association.supporting_text?.length
                              ? association.supporting_text.map((text, index) => <p key={`${index}-${text}`}>{text}</p>)
                              : <p className="muted">No supporting text was provided for this association.</p>}
                          </details>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">The source returned no direct phenotype association records for this disease.</p>
                    )}
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <EmptyState
          icon={Search}
          title="Ready to compare"
          text="Select supported diseases to compare their actual returned direct phenotype associations. Similarity scores are not used in this comparison."
        />
      )}
      <MedicalDisclaimer />
    </div>
  );
}
