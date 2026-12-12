import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Calendar, Check, Download, ExternalLink, Minus, RotateCcw, Search, X } from "lucide-react";
import { apiRequest, cachedApiRequest, downloadPdfReport } from "../api/client";
import { useToast } from "../components/toastContext";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  MedicalDisclaimer,
} from "../components/UI";

export default function Comparison() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [selected, setSelected] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const initialDisease = searchParams.get("disease");
    if (!initialDisease) return;
    let active = true;
    apiRequest(`/diseases/${encodeURIComponent(initialDisease)}`, { auth: false })
      .then((payload) => {
        const disease = payload?.data?.disease;
        if (!active || !disease) return;
        setSelected((current) =>
          current.some((item) => item._id === disease._id) || current.length >= 5 ? current : [...current, disease]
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
        const payload = await cachedApiRequest(`/diseases?search=${encodeURIComponent(trimmed)}&limit=8`, {
          auth: false,
          signal: controller.signal,
        });
        setSuggestions(payload.data || []);
      } catch (requestError) {
        if (!requestError.aborted) setError(requestError);
      } finally {
        if (!controller.signal.aborted) setSuggestLoading(false);
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function submit() {
    if (selected.length < 2 || selected.length > 5) return;
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest("/comparisons", {
        method: "POST",
        body: { diseases: selected.map((disease) => disease.slug) },
        auth: false,
      });
      setResult(payload);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    setDownloading(true);
    try {
      const filename = await downloadPdfReport("/reports/comparison/pdf", {
        method: "POST",
        body: { diseases: selected.map((disease) => disease.slug) },
        fallbackFilename: "disease-comparison.pdf",
      });
      showToast({
        type: "success",
        title: "Comparison PDF downloaded",
        message: `${filename} was saved to your private reports.`,
      });
    } catch (requestError) {
      setError(requestError);
      showToast({ type: "error", title: "PDF export failed", message: requestError.message });
    } finally {
      setDownloading(false);
    }
  }

  function chooseDisease(disease) {
    if (selected.some((item) => item._id === disease._id) || selected.length >= 5) return;
    setSelected((current) => [...current, disease]);
    setQuery("");
    setSuggestions([]);
  }

  function reset() {
    setSelected([]);
    setResult(null);
    setError(null);
    setQuery("");
    setSuggestions([]);
  }

  const matrixRows = useMemo(() => {
    if (!result?.data?.diseases?.length) return [];
    const sharedIds = new Set((result.data.sharedSymptoms || []).map((s) => String(s.id)));
    const symptomMap = new Map();
    result.data.diseases.forEach((row) => {
      row.symptoms.forEach((symptom) => {
        const key = String(symptom.id);
        if (!symptomMap.has(key)) {
          symptomMap.set(key, {
            id: symptom.id,
            name: symptom.name,
            slug: symptom.slug,
            shared: sharedIds.has(key),
            diseaseIds: new Set(),
          });
        }
        symptomMap.get(key).diseaseIds.add(String(row.disease.id));
      });
    });
    return [...symptomMap.values()].sort((a, b) => Number(b.shared) - Number(a.shared) || a.name.localeCompare(b.name));
  }, [result]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Side-by-side knowledge</span>
          <h1>Disease comparison</h1>
          <p>Compare 2–5 published diseases across reviewed symptoms, management information, and evidence sources.</p>
        </div>
        {(selected.length > 0 || result) && (
          <Button variant="secondary" onClick={reset}>
            <RotateCcw size={16} /> Reset
          </Button>
        )}
      </div>

      <Card>
        <h2>Select 2–5 published diseases</h2>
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
            placeholder="Search published diseases to add..."
            aria-label="Search published diseases"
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
          <div className="suggestions" role="listbox" aria-label="Published disease suggestions">
            {suggestions.map((disease) => (
              <button type="button" key={disease._id} onClick={() => chooseDisease(disease)}>
                <strong>{disease.name}</strong>
                <span>{disease.categories?.join(", ") || "Published disease"}</span>
              </button>
            ))}
          </div>
        )}

        <div className="selected-symptoms">
          {selected.length ? (
            selected.map((disease) => (
              <span key={disease._id}>
                {disease.name}
                <button
                  type="button"
                  aria-label={`Remove ${disease.name}`}
                  onClick={() => setSelected((current) => current.filter((item) => item._id !== disease._id))}
                >
                  <X size={14} />
                </button>
              </span>
            ))
          ) : (
            <p className="muted">Choose at least two published diseases to compare.</p>
          )}
        </div>

        <div className="button-row">
          <Button disabled={selected.length < 2 || selected.length > 5} loading={loading} onClick={submit}>
            Compare diseases ({selected.length}/5)
          </Button>
          {result && (
            <Button variant="secondary" loading={downloading} onClick={download}>
              <Download size={16} /> Download comparison PDF
            </Button>
          )}
        </div>
      </Card>

      {error ? (
        <ErrorState error={error} onRetry={submit} />
      ) : loading ? (
        <Loading label="Comparing published disease knowledge..." />
      ) : result ? (
        <div className="comparison-results">
          <div className="detail-grid">
            <Card>
              <h2>Shared symptoms ({result.data.sharedSymptoms?.length || 0})</h2>
              {result.data.sharedSymptoms?.length ? (
                <div className="tag-row">
                  {result.data.sharedSymptoms.map((symptom) => (
                    <Link
                      key={symptom.id}
                      to={`/app/symptoms/${symptom.slug || symptom.id}`}
                      className="extra-symptom-link"
                    >
                      {symptom.name}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="muted">No symptoms are shared across all selected diseases in reviewed mappings.</p>
              )}
            </Card>

            <Card>
              <h2>Distinguishing symptoms</h2>
              {result.data.distinguishingSymptoms?.some((group) => group.symptoms?.length) ? (
                <div className="distinguishing-list">
                  {result.data.distinguishingSymptoms.map((group) => (
                    <div key={group.diseaseId} className="distinguishing-group">
                      <strong>{group.diseaseName}</strong>
                      {group.symptoms?.length ? (
                        <div className="tag-row">
                          {group.symptoms.map((symptom) => (
                            <Link
                              key={symptom.id}
                              to={`/app/symptoms/${symptom.slug || symptom.id}`}
                              className="extra-symptom-link is-distinguishing"
                            >
                              {symptom.name}
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <p className="muted-small">No unique symptoms in this comparison set.</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">All reviewed symptoms in this comparison are shared across the selected diseases.</p>
              )}
            </Card>
          </div>

          {matrixRows.length > 0 && (
            <Card>
              <h2>Symptom overlap matrix</h2>
              <div className="admin-table-wrap">
                <table className="admin-table matrix-table">
                  <thead>
                    <tr>
                      <th>Reviewed symptom</th>
                      <th>Overlap</th>
                      {result.data.diseases.map((row) => (
                        <th key={row.disease.id}>{row.disease.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixRows.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <Link className="text-link" to={`/app/symptoms/${row.slug || row.id}`}>
                            {row.name}
                          </Link>
                        </td>
                        <td>
                          <span className={`badge ${row.shared ? "badge-published" : "badge-reviewed"}`}>
                            {row.shared ? "Shared" : "Distinguishing"}
                          </span>
                        </td>
                        {result.data.diseases.map((dRow) => {
                          const present = row.diseaseIds.has(String(dRow.disease.id));
                          return (
                            <td key={dRow.disease.id} className="matrix-cell">
                              {present ? (
                                <span className="matrix-yes" aria-label="Associated">
                                  <Check size={15} />
                                </span>
                              ) : (
                                <span className="matrix-no" aria-label="Not associated">
                                  <Minus size={14} />
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <div className="comparison-grid">
            {result.data.diseases.map((row) => (
              <Card key={row.disease.id}>
                <div className="card-head-row">
                  <span className="record-kind">{row.disease.name}</span>
                  {row.disease.lastMedicallyReviewedAt && (
                    <span className="muted-small">
                      <Calendar size={12} /> {new Date(row.disease.lastMedicallyReviewedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <h2>
                  <Link className="text-link" to={`/app/diseases/${row.disease.slug}`}>
                    {row.disease.name}
                  </Link>
                </h2>
                <p>{row.disease.description || row.disease.overview || "Published disease record."}</p>

                <h3>Reviewed symptoms ({row.symptoms.length})</h3>
                {row.symptoms.length ? (
                  <div className="tag-row">
                    {row.symptoms.map((symptom) => (
                      <span key={symptom.id}>{symptom.name}</span>
                    ))}
                  </div>
                ) : (
                  <p className="muted">No reviewed symptom associations published.</p>
                )}

                <h3>Reviewed management</h3>
                {row.management?.length ? (
                  <ul className="content-list">
                    {row.management.map((item, index) => (
                      <li key={index}>
                        <strong>{item.category.replaceAll("_", " ")}</strong>
                        <p>{item.description}</p>
                        {item.safetyNotes && <small className="safety-callout">Safety: {item.safetyNotes}</small>}
                        {item.references?.length > 0 && (
                          <div className="source-list compact-sources">
                            {item.references.map((ref, refIdx) => (
                              <a key={`${ref.url}-${refIdx}`} href={ref.url} target="_blank" rel="noreferrer">
                                <ExternalLink size={12} /> {ref.title}
                              </a>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No reviewed management information is published.</p>
                )}

                {row.disease.references?.length > 0 && (
                  <>
                    <h3>Disease references</h3>
                    <div className="source-list compact-sources">
                      {row.disease.references.map((ref, idx) => (
                        <a key={`${ref.url}-${idx}`} href={ref.url} target="_blank" rel="noreferrer">
                          <ExternalLink size={12} /> {ref.title}
                        </a>
                      ))}
                    </div>
                  </>
                )}
              </Card>
            ))}
          </div>

          <MedicalDisclaimer title="Comparison limitations" text={result.data.limitations} />
        </div>
      ) : (
        <EmptyState
          icon={Search}
          title="No comparison yet"
          text="Choose at least two published diseases above to inspect overlapping symptoms, distinguishing features, and reviewed management."
        />
      )}
    </div>
  );
}
