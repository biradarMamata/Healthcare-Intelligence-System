import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { apiRequest, cachedApiRequest, recordRecentlyViewed } from "../api/client";
import { useAuth } from "../context/useAuth";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  MedicalDisclaimer,
} from "../components/UI";

const PAGE_SIZE = 12;

export function SymptomExplorer() {
  const [search, setSearch] = useState(() => sessionStorage.getItem("hcis_phenotype_search") || "");
  const [offset, setOffset] = useState(() => Number(sessionStorage.getItem("hcis_phenotype_offset")) || 0);
  const [terms, setTerms] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    sessionStorage.setItem("hcis_phenotype_search", search);
  }, [search]);

  useEffect(() => {
    sessionStorage.setItem("hcis_phenotype_offset", String(offset));
  }, [offset]);

  const load = useCallback(
    async (signal) => {
      if (search.trim().length < 2) {
        setTerms([]);
        setTotal(0);
        setLoading(false);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ search: search.trim(), limit: PAGE_SIZE, offset });
      try {
        const result = await cachedApiRequest(`/external/symptoms?${params}`, { auth: false, signal });
        setTerms(result.data || []);
        setTotal(result.meta?.total || 0);
      } catch (requestError) {
        if (!requestError.aborted) setError(requestError);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [search, offset]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => load(controller.signal), 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Monarch Initiative · Human Phenotype Ontology</span>
          <h1>Phenotype explorer</h1>
          <p>Search standardized HPO terms. Everyday-language searches may have no exact supported phenotype.</p>
        </div>
      </div>
      <label className="search-field">
        <Search size={18} />
        <input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setOffset(0);
          }}
          placeholder="Search a phenotype (e.g. seizure)"
          aria-label="Search HPO phenotypes"
        />
      </label>

      {search.trim().length < 2 ? (
        <EmptyState
          icon={Search}
          title="Search supported phenotype terms"
          text="Enter at least two characters. Results include the HPO identifier, source label, synonyms, and definitions when available."
        />
      ) : loading ? (
        <div className="record-grid" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Card className="record-card" key={index}>
              <div className="skeleton skeleton-pill" />
              <div className="skeleton skeleton-title" />
              <div className="skeleton skeleton-line" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => load()} />
      ) : terms.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No supported phenotype term found"
          text={`“${search.trim()}” was not resolved to a returned Human Phenotype Ontology term. Try a standardized clinical description; unsupported everyday terms are not guessed or mapped.`}
        />
      ) : (
        <>
          <div className="record-grid">
            {terms.map((term) => (
              <Card className="record-card external-record-card" key={term.id}>
                <span className="record-kind">{term.source} · phenotype</span>
                <h2>{term.name}</h2>
                <code className="external-id">{term.id}</code>
                <p>{term.definition || "No definition was provided by the source."}</p>
                {term.synonyms?.length > 0 && (
                  <p className="muted-small">Synonyms: {term.synonyms.slice(0, 4).join(", ")}</p>
                )}
                <div className="card-footer-link">
                  <Link className="text-link" to={`/app/symptoms/${encodeURIComponent(term.id)}`}>
                    Inspect term <ArrowRight size={14} />
                  </Link>
                  <Link className="text-link" to={`/app/map?symptom=${encodeURIComponent(term.id)}`}>
                    Add to mapping <ArrowRight size={14} />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
          <div className="button-row pagination">
            <Button
              variant="secondary"
              disabled={offset === 0 || loading}
              onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
            >
              Previous
            </Button>
            <span>{total} source-matched terms</span>
            <Button
              variant="secondary"
              disabled={offset + terms.length >= total || loading}
              onClick={() => setOffset((current) => current + PAGE_SIZE)}
            >
              Next
            </Button>
          </div>
        </>
      )}
      <MedicalDisclaimer />
    </div>
  );
}

export function SymptomDetail() {
  const { identifier } = useParams();
  const { user } = useAuth();
  const userId = user?.id;
  const [term, setTerm] = useState(null);
  const [associations, setAssociations] = useState(null);
  const [associationError, setAssociationError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAssociationError(null);
    try {
      const params = new URLSearchParams({ search: identifier, limit: 10 });
      const result = await apiRequest(`/external/symptoms?${params}`, { auth: false });
      const exactTerm = result.data?.find((item) => item.id === identifier);
      if (!exactTerm) throw new Error("This identifier did not resolve to a supported HPO phenotype.");
      setTerm(exactTerm);
      recordRecentlyViewed(userId, { kind: "symptom", slug: exactTerm.id, name: exactTerm.name });
      try {
        const associationResult = await apiRequest(
          `/external/symptoms/${encodeURIComponent(identifier)}/diseases?limit=100`,
          { auth: false }
        );
        setAssociations(associationResult.data);
      } catch (requestError) {
        setAssociationError(requestError);
      }
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, [identifier, userId]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ search: identifier, limit: 10 });
    apiRequest(`/external/symptoms?${params}`, { auth: false })
      .then((result) => {
        const exactTerm = result.data?.find((item) => item.id === identifier);
        if (active && exactTerm) {
          setTerm(exactTerm);
          recordRecentlyViewed(userId, { kind: "symptom", slug: exactTerm.id, name: exactTerm.name });
          apiRequest(
            `/external/symptoms/${encodeURIComponent(identifier)}/diseases?limit=100`,
            { auth: false }
          )
            .then((associationResult) => {
              if (active) setAssociations(associationResult.data);
            })
            .catch((requestError) => {
              if (active) setAssociationError(requestError);
            });
        } else if (active) {
          setError(new Error("This identifier did not resolve to a supported HPO phenotype."));
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [identifier, userId]);

  if (loading) return <Loading label="Loading the HPO phenotype..." />;
  if (error) return <ErrorState error={error} onRetry={load} />;

  return (
    <div className="page-stack detail-page">
      <Link to="/app/symptoms" className="text-link">← Back to phenotype search</Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{term.source} · Human Phenotype Ontology</span>
          <h1>{term.name}</h1>
          <code className="external-id">{term.id}</code>
          <p>{term.definition || "The source does not provide a definition for this term."}</p>
        </div>
        <Link to={`/app/map?symptom=${encodeURIComponent(term.id)}`}>
          <Button>Use in disease mapping</Button>
        </Link>
      </div>
      {term.synonyms?.length > 0 && (
        <Card>
          <h2>Source synonyms</h2>
          <div className="tag-row">{term.synonyms.map((synonym) => <span key={synonym}>{synonym}</span>)}</div>
        </Card>
      )}
      <Card>
        <h2>Associated diseases</h2>
        {associationError ? (
          <ErrorState error={associationError} onRetry={load} />
        ) : associations?.status === "unavailable" ? (
          <p className="muted">{associations.message}</p>
        ) : associations?.associations?.length ? (
          <div className="external-association-list">
            {associations.associations.map((association) => (
              <details className="external-evidence" key={association.id}>
                <summary>
                  <strong>{association.subject_label || association.subject}</strong>
                  <code>{association.subject}</code>
                </summary>
                <div className="external-evidence-body">
                  <p>
                    Relation: {association.predicate || "Not specified"} · Primary source:{" "}
                    {association.primary_knowledge_source || "Not provided"} · Evidence count:{" "}
                    {association.evidence_count ?? "Not provided"}
                  </p>
                  {association.supporting_text?.length > 0 && (
                    <ul className="content-list">
                      {association.supporting_text.map((text, index) => <li key={`${index}-${text}`}>{text}</li>)}
                    </ul>
                  )}
                  {association.subject && (
                    <Link className="text-link" to={`/app/diseases/${encodeURIComponent(association.subject)}`}>
                      Open disease record →
                    </Link>
                  )}
                  {association.publications_links?.map((reference) => (
                    <a key={`${reference.id}-${reference.url}`} href={reference.url} target="_blank" rel="noreferrer">
                      Publication: {reference.id || reference.url}
                    </a>
                  ))}
                </div>
              </details>
            ))}
          </div>
        ) : associations ? (
          <p className="muted">
            No direct disease associations were returned. This is not evidence that no associations exist.
          </p>
        ) : (
          <Loading label="Loading direct disease associations..." />
        )}
      </Card>
      <MedicalDisclaimer />
    </div>
  );
}
