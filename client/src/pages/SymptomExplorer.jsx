import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Calendar, ExternalLink, Search, X } from "lucide-react";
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
  Pagination,
  Select,
  StatusBadge,
} from "../components/UI";

export function SymptomExplorer() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("name:asc");
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const [sortField, order] = sort.split(":");
        const params = new URLSearchParams({ page, limit: 12, sort: sortField, order });
        if (search.trim()) params.set("search", search.trim());
        if (category.trim()) params.set("category", category.trim());
        setPayload(await cachedApiRequest(`/symptoms?${params}`, { auth: false, signal }));
      } catch (requestError) {
        if (!requestError.aborted) setError(requestError);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [search, category, sort, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => load(controller.signal), search || category ? 300 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, category, sort, page, load]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Knowledge explorer</span>
          <h1>Symptoms</h1>
          <p>Browse published symptom definitions and their reviewed disease relationships.</p>
        </div>
      </div>

      <div className="toolbar toolbar-wrap">
        <label className="search-field">
          <Search size={18} />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search published symptoms..."
          />
          {search && (
            <button
              type="button"
              className="clear-inline"
              aria-label="Clear search"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
            >
              <X size={15} />
            </button>
          )}
        </label>

        <div className="toolbar-controls">
          <input
            className="input filter-input"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            placeholder="Filter category..."
            aria-label="Filter by category"
          />
          <Select
            aria-label="Sort symptoms"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="name:asc">Name (A–Z)</option>
            <option value="name:desc">Name (Z–A)</option>
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
          </Select>
        </div>
      </div>

      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => load()} />
      ) : !payload?.data?.length ? (
        <EmptyState
          icon={Search}
          title="No published symptoms match"
          text="Try a different search term or clear filters. Draft symptoms are never exposed."
          action={
            (search || category) && (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setCategory("");
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="record-grid">
            {payload.data.map((symptom) => (
              <Card key={symptom._id} className="record-card">
                <span className="record-kind">Published symptom</span>
                <h2>{symptom.name}</h2>
                <p>{symptom.description || "Published symptom knowledge."}</p>
                {symptom.categories?.length > 0 && (
                  <div className="tag-row">
                    {symptom.categories.slice(0, 3).map((cat) => (
                      <span key={cat}>{cat}</span>
                    ))}
                  </div>
                )}
                <div className="card-footer-link">
                  <Link className="text-link" to={`/app/symptoms/${symptom.slug}`}>
                    Open record <ArrowRight size={14} />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
          <Pagination
            page={payload.meta?.page}
            pages={payload.meta?.pages}
            total={payload.meta?.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}

export function SymptomDetail() {
  const { identifier } = useParams();
  const { user } = useAuth();
  const userId = user?.id;
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/symptoms/${encodeURIComponent(identifier)}`, { auth: false });
      setPayload(data);
      if (data?.data?.symptom) {
        recordRecentlyViewed(userId, {
          kind: "symptom",
          slug: data.data.symptom.slug,
          name: data.data.symptom.name,
        });
      }
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, [identifier, userId]);

  useEffect(() => {
    let active = true;
    apiRequest(`/symptoms/${encodeURIComponent(identifier)}`, { auth: false })
      .then((data) => {
        if (!active) return;
        setPayload(data);
        setError(null);
        if (data?.data?.symptom) {
          recordRecentlyViewed(userId, {
            kind: "symptom",
            slug: data.data.symptom.slug,
            name: data.data.symptom.name,
          });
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

  if (loading) return <Loading label="Loading symptom record..." />;
  if (error) return <ErrorState error={error} onRetry={load} />;

  const { symptom, diseases } = payload.data;

  return (
    <div className="page-stack detail-page">
      <div className="breadcrumb">
        <Link to="/app/symptoms">Symptoms</Link>
        <span>/</span>
        <span>{symptom.name}</span>
      </div>

      <div className="page-heading">
        <div>
          <span className="eyebrow">Published symptom record</span>
          <h1>{symptom.name}</h1>
          {symptom.description && <p>{symptom.description}</p>}
          <div className="meta-inline">
            <StatusBadge status={symptom.reviewStatus || "published"} />
            {symptom.lastMedicallyReviewedAt && (
              <span className="meta-chip">
                <Calendar size={14} /> Medically reviewed{" "}
                {new Date(symptom.lastMedicallyReviewedAt).toLocaleDateString()}
              </span>
            )}
            {symptom.categories?.map((cat) => (
              <span className="meta-chip" key={cat}>
                {cat}
              </span>
            ))}
          </div>
        </div>
        <Link to={`/app/map?symptom=${encodeURIComponent(symptom.slug)}`}>
          <Button>
            <Search size={16} /> Map this symptom
          </Button>
        </Link>
      </div>

      {symptom.severityContext && (
        <Card>
          <h2>Severity &amp; clinical context</h2>
          <p>{symptom.severityContext}</p>
        </Card>
      )}

      <Card>
        <h2>Associated published diseases</h2>
        {diseases?.length ? (
          <div className="link-grid">
            {diseases.map((disease) => (
              <Link key={disease._id} to={`/app/diseases/${disease.slug}`}>
                <div className="link-grid-head">
                  <strong>{disease.name}</strong>
                  <StatusBadge status={disease.association} />
                </div>
                {disease.evidence && <small>{disease.evidence}</small>}
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">No reviewed disease associations are currently published for this symptom.</p>
        )}
      </Card>

      {symptom.references?.length > 0 && (
        <Card>
          <h2>Source references</h2>
          <div className="source-list">
            {symptom.references.map((reference) => (
              <a key={reference.url} href={reference.url} target="_blank" rel="noreferrer">
                <ExternalLink size={13} /> {reference.title}
                {reference.organization ? ` — ${reference.organization}` : ""}
              </a>
            ))}
          </div>
        </Card>
      )}

      <MedicalDisclaimer
        title="Educational association only"
        text="Symptom-disease relationships reflect curated medical literature and do not diagnose or determine the cause of personal symptoms. Seek prompt medical care for severe or worsening symptoms."
      />
    </div>
  );
}
