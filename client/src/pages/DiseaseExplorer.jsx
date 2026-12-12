import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Calendar, ClipboardCheck, Download, ExternalLink, Search, X } from "lucide-react";
import { apiRequest, cachedApiRequest, downloadPdfReport, recordRecentlyViewed } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useToast } from "../components/toastContext";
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

export function DiseaseExplorer() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("name:asc");
  const [page, setPage] = useState(1);
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const [sortField, order] = sort.split(":");
        const params = new URLSearchParams({ page, limit: 12, sort: sortField, order });
        if (search.trim()) params.set("search", search.trim());
        if (category.trim()) params.set("category", category.trim());
        const result = await cachedApiRequest(`/diseases?${params}`, { auth: false, signal });
        setPayload(result);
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
          <h1>Diseases</h1>
          <p>Browse published, MongoDB-backed disease records with reviewed associations and references.</p>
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
            placeholder="Search published diseases by name..."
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
            placeholder="Filter category (e.g. respiratory)"
            aria-label="Filter by category"
          />
          <Select
            aria-label="Sort diseases"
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
          title="No published diseases match"
          text="Try adjusting your search or category filter. Draft and unpublished records are hidden."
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
            {payload.data.map((disease) => (
              <Card key={disease._id} className="record-card">
                <div className="card-head-row">
                  <span className="record-kind">Published disease</span>
                  {disease.lastMedicallyReviewedAt && (
                    <span className="muted-small">
                      Reviewed {new Date(disease.lastMedicallyReviewedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <h2>{disease.name}</h2>
                <p>{disease.description || "Published educational disease information."}</p>
                {disease.categories?.length > 0 && (
                  <div className="tag-row">
                    {disease.categories.slice(0, 3).map((cat) => (
                      <span key={cat}>{cat}</span>
                    ))}
                  </div>
                )}
                <div className="card-footer-link">
                  <Link className="text-link" to={`/app/diseases/${disease.slug}`}>
                    Open knowledge record <ArrowRight size={14} />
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

export function DiseaseDetail() {
  const { identifier } = useParams();
  const { user } = useAuth();
  const userId = user?.id;
  const { showToast } = useToast();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/diseases/${encodeURIComponent(identifier)}`, { auth: false });
      setPayload(data);
      if (data?.data?.disease) {
        recordRecentlyViewed(userId, {
          kind: "disease",
          slug: data.data.disease.slug,
          name: data.data.disease.name,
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
    apiRequest(`/diseases/${encodeURIComponent(identifier)}`, { auth: false })
      .then((data) => {
        if (!active) return;
        setPayload(data);
        setError(null);
        if (data?.data?.disease) {
          recordRecentlyViewed(userId, {
            kind: "disease",
            slug: data.data.disease.slug,
            name: data.data.disease.name,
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

  async function download() {
    if (!payload?.data?.disease) return;
    setDownloading(true);
    try {
      const filename = await downloadPdfReport(`/reports/disease/${payload.data.disease.slug}/pdf`, {
        method: "POST",
        fallbackFilename: `${payload.data.disease.slug}-educational-summary.pdf`,
      });
      showToast({
        type: "success",
        title: "Disease PDF downloaded",
        message: `${filename} was saved to your private reports.`,
      });
    } catch (requestError) {
      showToast({ type: "error", title: "PDF download failed", message: requestError.message });
    } finally {
      setDownloading(false);
    }
  }

  if (loading) return <Loading label="Loading disease record..." />;
  if (error) return <ErrorState error={error} onRetry={load} />;

  const { disease, symptoms, management, relatedDiseases } = payload.data;

  return (
    <div className="page-stack detail-page">
      <div className="breadcrumb">
        <Link to="/app/diseases">Diseases</Link>
        <span>/</span>
        <span>{disease.name}</span>
      </div>

      <div className="page-heading">
        <div>
          <span className="eyebrow">Published disease record</span>
          <h1>{disease.name}</h1>
          {disease.description && <p>{disease.description}</p>}
          <div className="meta-inline">
            <StatusBadge status={disease.reviewStatus || "published"} />
            {disease.lastMedicallyReviewedAt && (
              <span className="meta-chip">
                <Calendar size={14} /> Medically reviewed{" "}
                {new Date(disease.lastMedicallyReviewedAt).toLocaleDateString()}
              </span>
            )}
            {disease.categories?.map((cat) => (
              <span className="meta-chip" key={cat}>
                {cat}
              </span>
            ))}
          </div>
        </div>
        <div className="button-row">
          <Link to={`/app/compare?disease=${encodeURIComponent(disease.slug)}`}>
            <Button variant="secondary">
              <ClipboardCheck size={16} /> Compare
            </Button>
          </Link>
          <Button onClick={download} loading={downloading}>
            <Download size={16} /> Download PDF
          </Button>
        </div>
      </div>

      {disease.overview && (
        <Card>
          <h2>Overview</h2>
          <p>{disease.overview}</p>
        </Card>
      )}

      <div className="detail-grid">
        {[
          ["Causes", disease.causes],
          ["Risk factors", disease.riskFactors],
          ["Complications", disease.complications],
          ["Prevention", disease.prevention],
        ].map(([title, values]) =>
          values?.length ? (
            <Card key={title}>
              <h2>{title}</h2>
              <ul className="content-list">
                {values.map((value) => (
                  <li key={value}>{value}</li>
                ))}
              </ul>
            </Card>
          ) : null
        )}
      </div>

      <Card>
        <h2>Reviewed symptom associations</h2>
        {symptoms?.length ? (
          <div className="link-grid">
            {symptoms.map((symptom) => (
              <Link key={symptom._id} to={`/app/symptoms/${symptom.slug}`}>
                <div className="link-grid-head">
                  <strong>{symptom.name}</strong>
                  <StatusBadge status={symptom.association} />
                </div>
                {symptom.evidence && <small>{symptom.evidence}</small>}
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">No reviewed symptom associations are currently published for this condition.</p>
        )}
      </Card>

      <Card>
        <h2>Reviewed management information</h2>
        {management?.length ? (
          management.map((item) => (
            <article className="reference-item" key={item._id}>
              <div className="card-head-row">
                <h3>{item.category.replaceAll("_", " ")}</h3>
                {item.lastMedicallyReviewedAt && (
                  <span className="muted-small">
                    Reviewed {new Date(item.lastMedicallyReviewedAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              <p>{item.description}</p>
              {item.safetyNotes && (
                <p className="safety-callout">
                  <strong>Safety context:</strong> {item.safetyNotes}
                </p>
              )}
              {item.references?.length > 0 && (
                <div className="source-list">
                  {item.references.map((reference) => (
                    <a key={reference.url} href={reference.url} target="_blank" rel="noreferrer">
                      <ExternalLink size={13} /> {reference.title}
                      {reference.organization ? ` — ${reference.organization}` : ""}
                    </a>
                  ))}
                </div>
              )}
            </article>
          ))
        ) : (
          <p className="muted">No reviewed management information is currently published.</p>
        )}
      </Card>

      {relatedDiseases?.length > 0 && (
        <Card>
          <h2>Related published conditions</h2>
          <div className="link-grid">
            {relatedDiseases.map((rel) => (
              <Link key={rel._id} to={`/app/diseases/${rel.slug}`}>
                <strong>{rel.name}</strong>
                {rel.categories?.length > 0 && <span>{rel.categories.join(", ")}</span>}
                {rel.description && <small>{rel.description}</small>}
              </Link>
            ))}
          </div>
        </Card>
      )}

      {disease.references?.length > 0 && (
        <Card>
          <h2>Evidence references</h2>
          <div className="source-list">
            {disease.references.map((reference) => (
              <a key={reference.url} href={reference.url} target="_blank" rel="noreferrer">
                <ExternalLink size={13} /> {reference.title}
                {reference.organization ? ` — ${reference.organization}` : ""}
              </a>
            ))}
          </div>
        </Card>
      )}

      <MedicalDisclaimer />
    </div>
  );
}
