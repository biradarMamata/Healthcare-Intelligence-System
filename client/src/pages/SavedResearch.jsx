import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import { useToast } from "../components/toastContext";
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, Loading } from "../components/UI";

export default function SavedResearch() {
  const { showToast } = useToast();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest("/research");
      setRecords(payload.data || []);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/research")
      .then((payload) => {
        if (active) {
          setRecords(payload.data || []);
          setError(null);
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
  }, []);

  async function remove(record) {
    try {
      await apiRequest(`/research/${record._id}`, { method: "DELETE" });
      setConfirm(null);
      showToast({ type: "success", title: "Research removed", message: "Saved workspace deleted." });
      await load();
    } catch (requestError) {
      setConfirm(null);
      showToast({ type: "error", title: "Delete failed", message: requestError.message });
    }
  }

  function restoreLink(record) {
    if (record.type === "phenotype_mapping") {
      const ids = record.query?.phenotypeIds || [];
      return `/app/map${ids.length ? `?symptom=${encodeURIComponent(ids[0])}` : ""}`;
    }
    if (record.type === "disease_comparison") {
      const ids = record.query?.diseaseIds || [];
      return `/app/compare${ids.length ? `?disease=${encodeURIComponent(ids[0])}` : ""}`;
    }
    return record.type === "phenotype_search" ? "/app/symptoms" : "/app/diseases";
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Private research library</span>
          <h1>Saved research</h1>
          <p>Reusable search configurations and source snapshots owned by your authenticated account.</p>
        </div>
      </div>

      {loading ? (
        <Loading label="Loading saved research..." />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !records.length ? (
        <EmptyState
          icon={Bookmark}
          title="No saved research"
          text="Save a phenotype mapping or disease comparison to keep its configuration and retrieved snapshot."
          action={<Link to="/app/map"><Button>Open mapping workspace</Button></Link>}
        />
      ) : (
        <div className="record-grid">
          {records.map((record) => (
            <Card className="record-card" key={record._id}>
              <span className="record-kind">{record.type.replaceAll("_", " ")}</span>
              <h2>{record.title}</h2>
              <p className="muted-small">
                Updated {new Date(record.updatedAt).toLocaleString()}
              </p>
              <div className="card-footer-link">
                <Link className="text-link" to={restoreLink(record)}>Restore workspace →</Link>
                <button type="button" className="text-link text-link-danger" onClick={() => setConfirm(record)}>
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title="Delete saved research?"
          message={`Remove "${confirm.title}" from your private library?`}
          confirmLabel="Delete"
          onCancel={() => setConfirm(null)}
          onConfirm={() => remove(confirm)}
        />
      )}
    </div>
  );
}
