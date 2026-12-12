import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bookmark,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Search,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiRequest, cachedApiRequest, downloadPdfReport, getRecentlyViewed } from "../api/client";
import { useToast } from "../components/toastContext";
import { Button, Card, EmptyState, ErrorState, Loading, MedicalDisclaimer } from "../components/UI";

const KnowledgeGraph = lazy(() => import("../components/KnowledgeGraph"));

export default function Dashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const userId = user?.id;
  const [metrics, setMetrics] = useState({ reports: [], research: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyReportId, setBusyReportId] = useState("");
  const [recentItems, setRecentItems] = useState(() => getRecentlyViewed(userId));
  const [graphPreview, setGraphPreview] = useState(null);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState(null);

  function handleGlobalSearch(event) {
    const query = event.currentTarget.value.trim();
    if (!query) return;
    if (event.key !== "Enter" && event.type !== "click") return;
    
    const hpoMatch = query.match(/^HPO:(\d+)$/i);
    const doidMatch = query.match(/^DOID:(\d+)$/i);
    const mondoMatch = query.match(/^MONDO:(\d+)$/i);
    
    if (hpoMatch) {
      navigate(`/app/symptoms/${encodeURIComponent(`HPO:${hpoMatch[1]}`)}`);
    } else if (doidMatch) {
      navigate(`/app/diseases/${encodeURIComponent(`DOID:${doidMatch[1]}`)}`);
    } else if (mondoMatch) {
      navigate(`/app/diseases/${encodeURIComponent(`MONDO:${mondoMatch[1]}`)}`);
    } else if (query.toLowerCase().includes("phenotype") || query.toLowerCase().includes("hpo")) {
      navigate(`/app/symptoms?search=${encodeURIComponent(query)}`);
    } else {
      navigate(`/app/diseases?search=${encodeURIComponent(query)}`);
    }
    
    if (searchInputRef.current) {
      searchInputRef.current.value = "";
    }
  }

  const fetchDashboard = useCallback(async () => {
    const [reportsPayload, researchPayload] = await Promise.all([
      apiRequest("/reports/saved"),
      apiRequest("/research"),
    ]);
    return {
      reports: reportsPayload.data || [],
      research: researchPayload.data || [],
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMetrics(await fetchDashboard());
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, [fetchDashboard]);

  const fetchGraphPreview = useCallback(async () => {
    setGraphLoading(true);
    setGraphError(null);
    try {
      const payload = await cachedApiRequest("/external/diseases?search=asthma&limit=1", { auth: false });
      const disease = payload.data?.[0];
      if (disease) {
        const phenotypePayload = await cachedApiRequest(
          `/external/diseases/${encodeURIComponent(disease.id)}/phenotypes?limit=12`,
          { auth: false }
        );
        const associations = phenotypePayload.data?.associations || [];
        setGraphPreview({
          results: [{
            disease,
            associations,
          }],
        });
      }
    } catch (requestError) {
      setGraphError(requestError);
    } finally {
      setGraphLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((data) => {
        if (active) {
          setMetrics(data);
          setRecentItems(getRecentlyViewed(userId));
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
  }, [fetchDashboard, userId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchGraphPreview();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchGraphPreview]);

  async function handleDownloadReport(report) {
    setBusyReportId(report._id);
    try {
      const filename = await downloadPdfReport(`/reports/saved/${report._id}/pdf`, {
        fallbackFilename: `${report.type}-report.pdf`,
      });
      showToast({ type: "success", title: "Report downloaded", message: filename });
    } catch (requestError) {
      showToast({ type: "error", title: "Download failed", message: requestError.message });
    } finally {
      setBusyReportId("");
    }
  }

  const quickActions = [
    ["Map phenotypes", "Resolve HPO terms and inspect Monarch disease similarity", "/app/map", Search],
    ["Browse diseases", "Search Monarch and Disease Ontology terms", "/app/diseases", Stethoscope],
    ["Browse phenotypes", "Search standardized Human Phenotype Ontology terms", "/app/symptoms", Activity],
    ["Compare diseases", "Contrast returned direct phenotype associations", "/app/compare", ClipboardCheck],
    ["Explore evidence", "Review provider coverage and association provenance", "/app/evidence", BookOpen],
    ["Saved research", "Reuse search configurations and source snapshots", "/app/research", Bookmark],
  ];

  const researchMetrics = [
    {
      label: "Saved reports",
      value: metrics.reports?.length || 0,
      sub: "Private PDF snapshots",
      icon: FileText,
      teal: true,
    },
    {
      label: "Saved research",
      value: metrics.research?.length || 0,
      sub: "Mapping & comparison snapshots",
      icon: Bookmark,
      teal: false,
    },
  ];

  return (
    <div className="page-stack">
      <header className="workspace-header">
        <div>
          <span className="workspace-eyebrow">Healthcare Intelligence Workspace</span>
          <h1 className="workspace-title">Welcome, {user?.name?.split(" ")[0] || "Researcher"}</h1>
          <p className="workspace-subtitle">
            Explore published healthcare knowledge, phenotype–disease associations, and private educational reports.
          </p>
        </div>
        <div className="workspace-actions">
          <Link to="/app/map">
            <Button>
              <Search size={16} /> Start symptom mapping
            </Button>
          </Link>
          {user?.role === "admin" && (
            <Link to="/admin">
              <Button variant="secondary">
                <ShieldCheck size={16} /> Admin curation
              </Button>
            </Link>
          )}
        </div>
      </header>

      <div className="global-search-wrap" role="search" aria-label="Global biomedical search">
        <div className="global-search-label">
          <Search size={14} /> Search diseases, phenotypes, HPO IDs, or Disease Ontology IDs
        </div>
        <div className="global-search-field">
          <Search size={18} />
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Enter a disease name, phenotype, HPO:0001250, or DOID:1234..."
            aria-label="Biomedical search"
            autoComplete="off"
            onKeyDown={handleGlobalSearch}
          />
          <button
            type="button"
            className="clear-inline"
            aria-label="Submit search"
            onClick={handleGlobalSearch}
          >
            <ArrowRight size={16} />
          </button>
        </div>
        <p className="global-search-hint">
          Press Enter or click the arrow. Supports HPO:0001250, DOID:1234, MONDO:0005148, or free text.
        </p>
      </div>

      {error && <ErrorState error={error} onRetry={loadDashboard} />}

      <section className="research-overview" aria-labelledby="research-overview-heading">
        <h2 id="research-overview-heading" style={{ display: "none" }}>Research overview</h2>
        <div className="research-metrics">
          {researchMetrics.map((metric) => (
            <Card className="research-metric" key={metric.label}>
              <div className="metric-head">
                <div>
                  <span className="metric-label">{metric.label}</span>
                  <strong className="metric-value">{metric.value}</strong>
                  <span className="metric-sub">{metric.sub}</span>
                </div>
                <div className={`metric-icon ${metric.teal ? "teal" : ""}`}>
                  <metric.icon size={16} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="graph-preview-heading">
        <div className="graph-section-heading" style={{ marginBottom: 12 }}>
          <div>
            <span className="record-kind">Knowledge graph preview</span>
            <h2 id="graph-preview-heading">Sample disease–phenotype associations</h2>
          </div>
          <p>Direct Monarch associations for a sample disease. Expand nodes in the full mapping workspace.</p>
        </div>
        <Card className="mapping-graph-card dashboard-graph-card">
          {graphLoading ? (
            <Loading label="Loading knowledge graph preview…" />
          ) : graphError ? (
            <EmptyState
              icon={Activity}
              title="Graph preview unavailable"
              text="The sample association data could not be loaded. The full mapping workspace remains functional."
            />
          ) : graphPreview ? (
            <Suspense fallback={<Loading label="Preparing knowledge graph…" />}>
              <KnowledgeGraph
                result={graphPreview}
                selectedPhenotypes={
                  graphPreview.results[0]?.associations
                    ? graphPreview.results[0].associations
                        .filter((a, i, arr) => arr.findIndex((x) => x.object === a.object) === i)
                        .slice(0, 6)
                        .map((a) => ({ id: a.object, name: a.object_label || a.object }))
                    : []
                }
              />
            </Suspense>
          ) : (
            <EmptyState
              icon={Activity}
              title="No graph data available"
              text="Open the symptom mapping workspace to explore live disease–phenotype associations."
              action={<Link to="/app/map"><Button>Open mapping workspace</Button></Link>}
            />
          )}
        </Card>
      </section>

      <section aria-labelledby="quick-actions-heading">
        <div className="toolbar" style={{ marginBottom: 12 }}>
          <h2 id="quick-actions-heading" style={{ fontSize: "var(--text-heading-md)", fontWeight: 800, color: "var(--navy)" }}>
            Exploration entry points
          </h2>
        </div>
        <div className="quick-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
          {quickActions.map(([title, text, to, Icon]) => (
            <Link key={title} to={to} className="quick-card">
              <span>
                <Icon size={21} />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
              <ArrowRight size={18} />
            </Link>
          ))}
        </div>
      </section>

      <section className="detail-grid" aria-labelledby="detail-heading">
        <h2 id="detail-heading" style={{ display: "none" }}>Recent activity</h2>
        <Card>
          <div className="card-head-row">
            <h2>Recent saved reports</h2>
            <Link className="text-link" to="/app/reports">
              View all →
            </Link>
          </div>
          {loading ? (
            <Loading label="Loading saved reports..." />
          ) : metrics.reports?.length ? (
            <div className="compact-list">
              {metrics.reports.slice(0, 4).map((report) => {
                const names = (report.selectedDiseases || []).map((d) => d.name).filter(Boolean);
                return (
                  <div className="compact-row" key={report._id}>
                    <div>
                      <strong>
                        {names.length
                          ? names.join(" vs ")
                          : report.type === "comparison"
                            ? "Disease comparison report"
                            : "Disease summary report"}
                      </strong>
                      <small>
                        {report.type === "comparison" ? "Comparison" : "Summary"} ·{" "}
                        {new Date(report.createdAt).toLocaleDateString()}
                      </small>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busyReportId === report._id}
                      onClick={() => handleDownloadReport(report)}
                    >
                      <Download size={14} /> PDF
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={FileText}
              title="No saved reports yet"
              text="Generate a PDF from any disease record or comparison to save a private copy here."
              action={<Link to="/app/diseases"><Button>Browse diseases</Button></Link>}
            />
          )}
        </Card>

        <Card>
          <div className="card-head-row">
            <h2>Recently viewed</h2>
            <span className="muted-badge">This browser</span>
          </div>
          {recentItems.length ? (
            <div className="compact-list">
              {recentItems.map((item) => (
                <Link
                  key={`${item.kind}-${item.slug}`}
                  className="compact-row compact-link"
                  to={`/app/${item.kind === "disease" ? "diseases" : "symptoms"}/${item.slug}`}
                >
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      <Clock size={11} /> {item.kind === "disease" ? "Disease" : "Symptom"} · viewed{" "}
                      {new Date(item.viewedAt).toLocaleDateString()}
                    </small>
                  </div>
                  <ArrowRight size={15} />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Clock}
              title="Nothing viewed yet"
              text="Open any published disease or symptom record to build your quick return list."
              action={<Link to="/app/diseases"><Button>Browse diseases</Button></Link>}
            />
          )}
        </Card>
      </section>

      <MedicalDisclaimer />
    </div>
  );
}