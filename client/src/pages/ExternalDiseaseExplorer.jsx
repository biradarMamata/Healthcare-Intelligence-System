import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, ExternalLink, Search } from "lucide-react";
import { apiRequest, cachedApiRequest, recordRecentlyViewed } from "../api/client";
import { useAuth } from "../context/useAuth";
import {
  Button,
  Card,
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
  Loading,
  MedicalDisclaimer,
} from "../components/UI";

const PAGE_SIZE = 12;

export function DiseaseExplorer() {
  const [search, setSearch] = useState(() => sessionStorage.getItem("hcis_disease_search") || "");
  const [offset, setOffset] = useState(() => Number(sessionStorage.getItem("hcis_disease_offset")) || 0);
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    sessionStorage.setItem("hcis_disease_search", search);
  }, [search]);

  useEffect(() => {
    sessionStorage.setItem("hcis_disease_offset", String(offset));
  }, [offset]);

  const load = useCallback(
    async (signal) => {
      if (search.trim().length < 2) {
        setPayload(null);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ search: search.trim(), limit: PAGE_SIZE, offset });
      try {
        setPayload(await cachedApiRequest(`/external/diseases?${params}`, { auth: false, signal }));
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
          <span className="eyebrow">Monarch Initiative · Disease Ontology</span>
          <h1>Disease explorer</h1>
          <p>Search live biomedical sources. Disease definitions and identifiers retain their source attribution.</p>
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
          placeholder="Search a disease (e.g. asthma)"
          aria-label="Search external diseases"
        />
      </label>

      {search.trim().length < 2 ? (
        <EmptyState
          icon={Search}
          title="Search external disease sources"
          text="Enter at least two characters to search Monarch Initiative and enrich matches with Disease Ontology metadata."
        />
      ) : loading ? (
        <CardSkeletonGrid count={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => load()} />
      ) : !payload?.data?.length ? (
        <EmptyState
          icon={Search}
          title="No external disease terms found"
          text="Neither source returned a matching term. Try a different name or identifier."
        />
      ) : (
        <>
          <div className="record-grid">
            {payload.data.map((disease) => (
              <Card className="record-card external-record-card" key={`${disease.source}-${disease.id}`}>
                <span className="record-kind">{disease.source}</span>
                <h2>{disease.name}</h2>
                <code className="external-id">{disease.id}</code>
                <p>{disease.definition || "No definition was provided by the source."}</p>
                {disease.diseaseOntology?.id && (
                  <p className="muted-small">
                    Disease Ontology: {disease.diseaseOntology.id}
                    {disease.diseaseOntology.license ? ` · ${disease.diseaseOntology.license}` : ""}
                  </p>
                )}
                <div className="card-footer-link">
                  <Link className="text-link" to={`/app/diseases/${encodeURIComponent(disease.id)}`}>
                    View external record <ArrowRight size={14} />
                  </Link>
                  {disease.sourceUrl && (
                    <a className="text-link" href={disease.sourceUrl} target="_blank" rel="noreferrer">
                      Source <ExternalLink size={13} />
                    </a>
                  )}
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
            <span>
              {payload.meta?.total ?? 0} matching {payload.meta?.providers?.monarch?.status === "available" ? "Monarch" : "external"} terms
            </span>
            <Button
              variant="secondary"
              disabled={!payload.meta?.hasMore || loading}
              onClick={() => setOffset((current) => current + PAGE_SIZE)}
            >
              Next
            </Button>
          </div>
        </>
      )}
      {payload?.meta?.providers?.diseaseOntology?.status === "unavailable" && (
        <p className="muted-small" role="status">
          Disease Ontology enrichment is temporarily unavailable; Monarch results are shown without it.
        </p>
      )}
      <MedicalDisclaimer />
    </div>
  );
}

export function DiseaseDetail() {
  const { identifier } = useParams();
  const { user } = useAuth();
  const userId = user?.id;
  const [disease, setDisease] = useState(null);
  const [associations, setAssociations] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [phenotypeError, setPhenotypeError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPhenotypeError(null);
    try {
      const encodedId = encodeURIComponent(identifier);
      const result = await apiRequest(`/external/diseases/${encodedId}`, { auth: false });
      setDisease(result.data);
      recordRecentlyViewed(userId, { kind: "disease", slug: result.data.id, name: result.data.name });
      try {
        const phenotypeResult = await apiRequest(`/external/diseases/${encodedId}/phenotypes`, { auth: false });
        setAssociations(phenotypeResult.data);
      } catch (requestError) {
        setPhenotypeError(requestError);
      }
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, [identifier, userId]);

  useEffect(() => {
    let active = true;
    const encodedId = encodeURIComponent(identifier);
    apiRequest(`/external/diseases/${encodedId}`, { auth: false })
      .then(async (result) => {
        if (!active) return;
        setDisease(result.data);
        recordRecentlyViewed(userId, { kind: "disease", slug: result.data.id, name: result.data.name });
        try {
          const phenotypeResult = await apiRequest(`/external/diseases/${encodedId}/phenotypes`, { auth: false });
          if (active) setAssociations(phenotypeResult.data);
        } catch (requestError) {
          if (active) setPhenotypeError(requestError);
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

  if (loading) return <Loading label="Loading disease data from external sources..." />;
  if (error) return <ErrorState error={error} onRetry={load} />;

  return (
    <div className="page-stack detail-page">
      <Link to="/app/diseases" className="text-link">
        ← Back to disease search
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{disease.source}</span>
          <h1>{disease.name}</h1>
          <code className="external-id">{disease.id}</code>
          <p>{disease.definition || "The source does not provide a definition for this term."}</p>
          <div className="meta-inline">
            {disease.sourceUrl && (
              <a href={disease.sourceUrl} target="_blank" rel="noreferrer" className="text-link">
                Open source record <ExternalLink size={14} />
              </a>
            )}
            {disease.diseaseOntology?.id && (
              <span className="meta-chip">
                Disease Ontology {disease.diseaseOntology.id} · {disease.diseaseOntology.license}
              </span>
            )}
          </div>
        </div>
        <Link to={`/app/compare?disease=${encodeURIComponent(disease.id)}`}>
          <Button variant="secondary">Compare phenotypes</Button>
        </Link>
      </div>

      {disease.diseaseOntology && (
        <Card>
          <h2>Disease Ontology metadata</h2>
          {disease.diseaseOntology.definition && <p>{disease.diseaseOntology.definition}</p>}
          <p className="muted-small">
            ID: {disease.diseaseOntology.id} · License: {disease.diseaseOntology.license}
          </p>
          {disease.diseaseOntology.parents?.length > 0 && (
            <p>Parent terms: {disease.diseaseOntology.parents.join(", ")}</p>
          )}
          {disease.diseaseOntology.children?.length > 0 && (
            <p>Child terms: {disease.diseaseOntology.children.join(", ")}</p>
          )}
          {disease.diseaseOntology.references?.length > 0 && (
            <div className="source-list">
              {disease.diseaseOntology.references.map((reference) => (
                <a key={reference} href={reference} target="_blank" rel="noreferrer">
                  <ExternalLink size={13} /> {reference}
                </a>
              ))}
            </div>
          )}
        </Card>
      )}

      {disease.openTargets && (
        <Card>
          <h2>Open Targets Platform metadata</h2>
          <p>{disease.openTargets.description || "No description was provided by Open Targets."}</p>
          <p className="muted-small">Identifier: {disease.openTargets.id}</p>
          {disease.openTargets.sourceUrl && (
            <a className="text-link" href={disease.openTargets.sourceUrl} target="_blank" rel="noreferrer">
              Open source record <ExternalLink size={13} />
            </a>
          )}
        </Card>
      )}

      <Card>
        <h2>Direct Monarch phenotype associations</h2>
        {phenotypeError ? (
          <ErrorState
            error={phenotypeError}
            onRetry={async () => {
              setPhenotypeError(null);
              try {
                const result = await apiRequest(`/external/diseases/${encodeURIComponent(identifier)}/phenotypes`, {
                  auth: false,
                });
                setAssociations(result.data);
              } catch (requestError) {
                setPhenotypeError(requestError);
              }
            }}
          />
        ) : associations?.status === "unavailable" ? (
          <p className="muted">{associations.message}</p>
        ) : associations?.associations?.length ? (
          <div className="external-association-list">
            {associations.associations.map((association) => (
              <details key={association.id} className="external-evidence">
                <summary>
                  <strong>{association.object_label || association.object}</strong>
                  <code>{association.object}</code>
                </summary>
                <EvidenceDetails association={association} />
              </details>
            ))}
          </div>
        ) : associations ? (
          <p className="muted">
            No direct phenotype associations were returned. This is not evidence that no associations exist.
          </p>
        ) : (
          <Loading label="Loading direct phenotype evidence..." />
        )}
      </Card>
      <MedicalDisclaimer />
    </div>
  );
}

export function EvidenceDetails({ association }) {
  const sources = [
    ...(association.has_evidence_links || []),
    ...(association.publications_links || []),
  ];
  return (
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
      {association.has_evidence?.length > 0 && (
        <p>Evidence codes: {association.has_evidence.join(", ")}</p>
      )}
      {association.publications?.length > 0 && (
        <p>Publications: {association.publications.join(", ")}</p>
      )}
      {sources.length > 0 && (
        <div className="source-list">
          {sources.map((source) => (
            <a key={`${source.id}-${source.url}`} href={source.url} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> {source.id}
            </a>
          ))}
        </div>
      )}
      {association.provided_by_link?.url && (
        <a href={association.provided_by_link.url} target="_blank" rel="noreferrer" className="text-link">
          Knowledge source details <ExternalLink size={13} />
        </a>
      )}
      {!association.supporting_text?.length &&
        !association.has_evidence?.length &&
        !association.publications?.length &&
        !sources.length && (
          <p className="muted">The source provided no additional evidence details for this association.</p>
        )}
    </div>
  );
}
