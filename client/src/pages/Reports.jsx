import { useCallback, useEffect, useState } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import { apiRequest, downloadPdfReport } from "../api/client";
import { useToast } from "../components/toastContext";
import { Button, ConfirmDialog, EmptyState, ErrorState, Loading, StatusBadge } from "../components/UI";

export default function Reports() {
  const { showToast } = useToast();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest("/reports/saved");
      setReports(payload.data || []);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/reports/saved")
      .then((payload) => {
        if (active) {
          setReports(payload.data || []);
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

  async function download(report) {
    setBusy(report._id);
    try {
      const filename = await downloadPdfReport(`/reports/saved/${report._id}/pdf`, {
        fallbackFilename: `${report.type}-report.pdf`,
      });
      showToast({ type: "success", title: "Report downloaded", message: filename });
    } catch (requestError) {
      setError(requestError);
      showToast({ type: "error", title: "Download failed", message: requestError.message });
    } finally {
      setBusy("");
    }
  }

  async function remove(id) {
    setBusy(id);
    try {
      await apiRequest(`/reports/saved/${id}`, { method: "DELETE" });
      setConfirm(null);
      await load();
      showToast({ type: "success", title: "Report deleted", message: "Removed from your private library." });
    } catch (requestError) {
      setError(requestError);
      setConfirm(null);
      showToast({ type: "error", title: "Delete failed", message: requestError.message });
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Private library</span>
          <h1>Saved reports</h1>
          <p>Only unexpired educational report snapshots owned by your authenticated account appear here.</p>
        </div>
      </div>

      {loading ? (
        <Loading label="Loading saved reports..." />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !reports.length ? (
        <EmptyState
          icon={FileText}
          title="No saved reports"
          text="Disease summaries and comparisons you export as PDFs while signed in will appear here until they expire."
        />
      ) : (
        <div className="report-list">
          {reports.map((report) => {
            const diseaseNames = (report.selectedDiseases || []).map((item) => item.name).filter(Boolean);
            const title = diseaseNames.length
              ? diseaseNames.join(" vs ")
              : report.type === "comparison"
                ? "Disease comparison report"
                : "Disease summary report";
            return (
              <article className="report-row" key={report._id}>
                <div className="report-icon">
                  <FileText size={20} />
                </div>
                <div>
                  <div className="report-title-row">
                    <h3>{title}</h3>
                    <StatusBadge status={report.type === "comparison" ? "reviewed" : "published"} />
                  </div>
                  <p>
                    {report.type === "comparison" ? "Comparison snapshot" : "Disease summary"} · Created{" "}
                    {new Date(report.createdAt).toLocaleString()} · Expires{" "}
                    {new Date(report.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="button-row">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busy === report._id}
                    onClick={() => download(report)}
                  >
                    <Download size={16} /> Download PDF
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => setConfirm(report)}>
                    <Trash2 size={16} /> Delete
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title="Delete saved report?"
          message="This removes the snapshot from your private report library immediately. This cannot be undone."
          confirmLabel="Delete report"
          confirmVariant="danger"
          loading={busy === confirm._id}
          onCancel={() => setConfirm(null)}
          onConfirm={() => remove(confirm._id)}
        />
      )}
    </div>
  );
}
