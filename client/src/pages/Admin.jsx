import { useCallback, useEffect, useMemo, useState } from "react";
import { Info, Plus, RefreshCcw, Search, ShieldCheck, Trash2, X } from "lucide-react";
import { apiRequest } from "../api/client";
import { useToast } from "../components/toastContext";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from "../components/UI";

const tabs = ["diseases", "symptoms", "associations", "treatments"];

export default function Admin() {
  const { showToast } = useToast();
  const [tab, setTab] = useState("diseases");
  const [records, setRecords] = useState([]);
  const [diseaseOptions, setDiseaseOptions] = useState([]);
  const [symptomOptions, setSymptomOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [draftConfirm, setDraftConfirm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filter) params.set("reviewStatus", filter);
      if (search.trim() && (tab === "diseases" || tab === "symptoms")) {
        params.set("search", search.trim());
      }
      const query = params.toString() ? `?${params}` : "";
      const payload = await apiRequest(`/admin/${tab}${query}`);
      setRecords(payload.data || []);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, [tab, filter, search]);

  const loadReferenceCatalogs = useCallback(async () => {
    try {
      const [diseasesRes, symptomsRes] = await Promise.all([
        apiRequest("/admin/diseases"),
        apiRequest("/admin/symptoms"),
      ]);
      setDiseaseOptions(diseasesRes.data || []);
      setSymptomOptions(symptomsRes.data || []);
    } catch {
      // Non-fatal; selects fall back to available options
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 280 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  useEffect(() => {
    let active = true;
    Promise.all([apiRequest("/admin/diseases"), apiRequest("/admin/symptoms")])
      .then(([diseasesRes, symptomsRes]) => {
        if (!active) return;
        setDiseaseOptions(diseasesRes.data || []);
        setSymptomOptions(symptomsRes.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const visibleRecords = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term || tab === "diseases" || tab === "symptoms") return records;
    return records.filter((record) => {
      const text = [
        record.disease?.name,
        record.symptom?.name,
        record.description,
        record.evidence,
        record.category,
        record.classification,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(term);
    });
  }, [records, search, tab]);

  async function saveReview(id, reviewStatus) {
    setError(null);
    try {
      await apiRequest(`/admin/${tab}/${id}/review`, { method: "PATCH", body: { reviewStatus } });
      showToast({
        type: "success",
        title: "Review status updated",
        message: `Record marked as ${reviewStatus.replaceAll("_", " ")}.`,
      });
      setDraftConfirm(null);
      await load();
      if (tab === "diseases" || tab === "symptoms") loadReferenceCatalogs();
    } catch (requestError) {
      setDraftConfirm(null);
      showToast({ type: "error", title: "Review transition blocked", message: requestError.message });
      setError(requestError);
    }
  }

  function blankRecord() {
    const emptyRef = { title: "", url: "", organization: "" };
    if (tab === "associations") {
      return {
        disease: diseaseOptions[0]?._id || "",
        symptom: symptomOptions[0]?._id || "",
        classification: "associated",
        evidence: "",
        references: [emptyRef],
      };
    }
    if (tab === "treatments") {
      return {
        disease: diseaseOptions[0]?._id || "",
        description: "",
        category: "other",
        safetyNotes: "",
        references: [emptyRef],
      };
    }
    if (tab === "diseases") {
      return {
        name: "",
        slug: "",
        description: "",
        overview: "",
        causes: "",
        riskFactors: "",
        complications: "",
        prevention: "",
        categories: "",
        lastMedicallyReviewedAt: "",
        references: [emptyRef],
      };
    }
    return {
      name: "",
      slug: "",
      description: "",
      categories: "",
      severityContext: "",
      lastMedicallyReviewedAt: "",
      references: [emptyRef],
    };
  }

  function create() {
    setModalError(null);
    setEditing({ mode: "create", record: blankRecord() });
  }

  function edit(record) {
    setModalError(null);
    const normalized = {
      ...record,
      disease: record.disease?._id || record.disease || "",
      symptom: record.symptom?._id || record.symptom || "",
      references: record.references?.length ? record.references : [{ title: "", url: "", organization: "" }],
    };
    setEditing({ mode: "edit", record: normalized });
  }

  function normalizeList(value) {
    return String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  async function save(event) {
    event.preventDefault();
    setModalError(null);
    const form = new FormData(event.currentTarget);
    const record = {};
    for (const [key, value] of form.entries()) {
      if (value !== "") record[key] = value;
    }

    if (tab === "diseases") {
      record.causes = normalizeList(form.get("causes"));
      record.riskFactors = normalizeList(form.get("riskFactors"));
      record.complications = normalizeList(form.get("complications"));
      record.prevention = normalizeList(form.get("prevention"));
      record.categories = normalizeList(form.get("categories"));
    } else if (tab === "symptoms") {
      record.categories = normalizeList(form.get("categories"));
    }

    record.references = (editing.record.references || [])
      .map((item) => ({
        title: item.title?.trim() || "",
        url: item.url?.trim() || "",
        organization: item.organization?.trim() || undefined,
      }))
      .filter((item) => item.title && item.url);

    try {
      setSaving(true);
      if (editing.mode === "create") {
        await apiRequest(`/admin/${tab}`, { method: "POST", body: record });
        showToast({ type: "success", title: "Draft created", message: "New record saved in draft state." });
      } else {
        await apiRequest(`/admin/${tab}/${editing.record._id}`, { method: "PATCH", body: record });
        showToast({ type: "success", title: "Record updated", message: "Changes saved." });
      }
      setEditing(null);
      await load();
      if (tab === "diseases" || tab === "symptoms") loadReferenceCatalogs();
    } catch (requestError) {
      setModalError(requestError);
    } finally {
      setSaving(false);
    }
  }

  function updateReference(index, key, value) {
    setEditing((current) => ({
      ...current,
      record: {
        ...current.record,
        references: current.record.references.map((reference, referenceIndex) =>
          referenceIndex === index ? { ...reference, [key]: value } : reference
        ),
      },
    }));
  }

  function addReference() {
    setEditing((current) => ({
      ...current,
      record: {
        ...current.record,
        references: [...(current.record.references || []), { title: "", url: "", organization: "" }],
      },
    }));
  }

  function removeReference(index) {
    setEditing((current) => {
      const next = current.record.references.filter((_, i) => i !== index);
      return {
        ...current,
        record: {
          ...current.record,
          references: next.length ? next : [{ title: "", url: "", organization: "" }],
        },
      };
    });
  }

  function renderFields() {
    if (tab === "diseases") {
      return (
        <div className="form-grid">
          <Input label="Name" name="name" defaultValue={editing.record.name || ""} required />
          <Input
            label="Slug"
            name="slug"
            defaultValue={editing.record.slug || ""}
            hint="Lowercase letters, numbers, and hyphens"
            required
          />
          <Textarea
            className="span-2"
            label="Short description"
            name="description"
            defaultValue={editing.record.description || ""}
          />
          <Textarea
            className="span-2"
            label="Clinical overview"
            name="overview"
            rows={4}
            defaultValue={editing.record.overview || ""}
          />
          <Input
            label="Causes (comma separated)"
            name="causes"
            defaultValue={(editing.record.causes || []).join(", ")}
          />
          <Input
            label="Risk factors (comma separated)"
            name="riskFactors"
            defaultValue={(editing.record.riskFactors || []).join(", ")}
          />
          <Input
            label="Complications (comma separated)"
            name="complications"
            defaultValue={(editing.record.complications || []).join(", ")}
          />
          <Input
            label="Prevention (comma separated)"
            name="prevention"
            defaultValue={(editing.record.prevention || []).join(", ")}
          />
          <Input
            label="Categories (comma separated)"
            name="categories"
            defaultValue={(editing.record.categories || []).join(", ")}
          />
          <Input
            label="Medical review date"
            name="lastMedicallyReviewedAt"
            type="date"
            defaultValue={editing.record.lastMedicallyReviewedAt ? editing.record.lastMedicallyReviewedAt.slice(0, 10) : ""}
          />
        </div>
      );
    }

    if (tab === "symptoms") {
      return (
        <div className="form-grid">
          <Input label="Name" name="name" defaultValue={editing.record.name || ""} required />
          <Input
            label="Slug"
            name="slug"
            defaultValue={editing.record.slug || ""}
            hint="Lowercase letters, numbers, and hyphens"
            required
          />
          <Textarea
            className="span-2"
            label="Description"
            name="description"
            defaultValue={editing.record.description || ""}
          />
          <Textarea
            className="span-2"
            label="Severity context"
            name="severityContext"
            defaultValue={editing.record.severityContext || ""}
          />
          <Input
            label="Categories (comma separated)"
            name="categories"
            defaultValue={(editing.record.categories || []).join(", ")}
          />
          <Input
            label="Medical review date"
            name="lastMedicallyReviewedAt"
            type="date"
            defaultValue={editing.record.lastMedicallyReviewedAt ? editing.record.lastMedicallyReviewedAt.slice(0, 10) : ""}
          />
        </div>
      );
    }

    if (tab === "associations") {
      return (
        <div className="form-grid">
          <Select
            label="Disease"
            name="disease"
            defaultValue={editing.record.disease || ""}
            disabled={editing.mode === "edit"}
            required
          >
            <option value="">Select a disease...</option>
            {diseaseOptions.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name} ({d.reviewStatus})
              </option>
            ))}
          </Select>
          <Select
            label="Symptom"
            name="symptom"
            defaultValue={editing.record.symptom || ""}
            disabled={editing.mode === "edit"}
            required
          >
            <option value="">Select a symptom...</option>
            {symptomOptions.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.reviewStatus})
              </option>
            ))}
          </Select>
          <Select label="Classification" name="classification" defaultValue={editing.record.classification || "associated"}>
            <option value="common">Common</option>
            <option value="less_common">Less common</option>
            <option value="associated">Associated</option>
          </Select>
          <div />
          <Textarea
            className="span-2"
            label="Evidence summary (required before review)"
            name="evidence"
            defaultValue={editing.record.evidence || ""}
          />
        </div>
      );
    }

    return (
      <div className="form-grid">
        <Select
          label="Disease"
          name="disease"
          defaultValue={editing.record.disease || ""}
          disabled={editing.mode === "edit"}
          required
        >
          <option value="">Select a disease...</option>
          {diseaseOptions.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name} ({d.reviewStatus})
            </option>
          ))}
        </Select>
        <Select label="Management category" name="category" defaultValue={editing.record.category || "other"}>
          <option value="self_care">Self care</option>
          <option value="clinical_management">Clinical management</option>
          <option value="supportive_care">Supportive care</option>
          <option value="other">Other</option>
        </Select>
        <Textarea
          className="span-2"
          label="Description"
          name="description"
          defaultValue={editing.record.description || ""}
          required
        />
        <Textarea
          className="span-2"
          label="Safety notes"
          name="safetyNotes"
          defaultValue={editing.record.safetyNotes || ""}
        />
      </div>
    );
  }

  const statusOptions =
    tab === "associations" || tab === "treatments"
      ? [
          ["draft", "Draft"],
          ["reviewed", "Reviewed"],
        ]
      : [
          ["draft", "Draft"],
          ["under_review", "Under review"],
          ["reviewed", "Reviewed"],
          ["published", "Published"],
        ];

  function recordPrimaryTitle(record) {
    if (tab === "associations") {
      return `${record.disease?.name || record.disease} → ${record.symptom?.name || record.symptom}`;
    }
    if (tab === "treatments") {
      return `${record.disease?.name || record.disease}: ${record.description?.slice(0, 70) || record._id}`;
    }
    return record.name || record._id;
  }

  function recordSecondaryMeta(record) {
    if (tab === "associations") return `${record.classification} · ${record.references?.length || 0} ref(s)`;
    if (tab === "treatments") return `${record.category.replaceAll("_", " ")} · ${record.references?.length || 0} ref(s)`;
    return `${record.slug} · ${record.references?.length || 0} ref(s)`;
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <ShieldCheck size={14} /> Administrator curation
          </span>
          <h1>Knowledge review &amp; publishing</h1>
          <p>Create, edit, and verify medical records before public visibility.</p>
        </div>
        <Button onClick={create}>
          <Plus size={17} /> New {tab === "treatments" ? "management record" : tab.slice(0, -1)}
        </Button>
      </div>

      <div className="info-banner">
        <Info size={16} />
        <span>
          Records follow an editorial workflow (draft → review → published) and require source references and review
          dates before publication. Hard deletion is disabled to preserve auditability; published records can be
          returned to draft.
        </span>
      </div>

      <div className="admin-toolbar">
        <div className="tabs" role="tablist" aria-label="Knowledge categories">
          {tabs.map((item) => (
            <button
              role="tab"
              aria-selected={tab === item}
              className={tab === item ? "active" : ""}
              key={item}
              onClick={() => {
                setTab(item);
                setEditing(null);
                setFilter("");
                setSearch("");
              }}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="admin-filters">
          <label className="search-field compact-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Filter ${tab}...`}
              aria-label={`Search ${tab}`}
            />
            {search && (
              <button type="button" className="clear-inline" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={14} />
              </button>
            )}
          </label>
          <Select
            aria-label="Filter by review status"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {statusOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Button variant="secondary" aria-label="Refresh records" onClick={load}>
            <RefreshCcw size={16} />
          </Button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Record</th>
                <th>Status</th>
                <th>Medical review</th>
                <th>Updated</th>
                <th>Workflow actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRecords.map((record) => (
                <tr key={record._id}>
                  <td>
                    <strong>{recordPrimaryTitle(record)}</strong>
                    <small>{recordSecondaryMeta(record)}</small>
                  </td>
                  <td>
                    <StatusBadge status={record.reviewStatus} />
                  </td>
                  <td>
                    {record.lastMedicallyReviewedAt
                      ? new Date(record.lastMedicallyReviewedAt).toLocaleDateString()
                      : "Not set"}
                  </td>
                  <td>{record.updatedAt ? new Date(record.updatedAt).toLocaleDateString() : "—"}</td>
                  <td>
                    <div className="table-actions">
                      <button type="button" onClick={() => edit(record)}>
                        Edit
                      </button>
                      {(tab === "diseases" || tab === "symptoms") && record.reviewStatus === "draft" && (
                        <button type="button" onClick={() => saveReview(record._id, "under_review")}>
                          Under review
                        </button>
                      )}
                      {(record.reviewStatus === "under_review" || record.reviewStatus === "draft") && (
                        <button type="button" onClick={() => saveReview(record._id, "reviewed")}>
                          Mark reviewed
                        </button>
                      )}
                      {(tab === "diseases" || tab === "symptoms") && record.reviewStatus === "reviewed" && (
                        <button type="button" className="publish" onClick={() => saveReview(record._id, "published")}>
                          Publish
                        </button>
                      )}
                      {record.reviewStatus !== "draft" && (
                        <button type="button" onClick={() => setDraftConfirm(record)}>
                          Return to draft
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleRecords.length && (
            <EmptyState
              title="No matching records"
              text="Create a new draft record or clear your current search/status filter."
            />
          )}
        </div>
      )}

      {editing && (
        <Modal
          wide
          title={`${editing.mode === "create" ? "Create" : "Edit"} ${
            tab === "treatments" ? "management record" : tab.slice(0, -1)
          }`}
          subtitle="All new records start as drafts and require verified references before review or publication."
          onClose={() => setEditing(null)}
        >
          <form onSubmit={save}>
            {modalError && (
              <div className="modal-alert">
                <ErrorState error={modalError} />
              </div>
            )}

            {renderFields()}

            <div className="reference-section">
              <div className="card-head-row">
                <h3>Source references</h3>
                <Button type="button" variant="secondary" size="sm" onClick={addReference}>
                  <Plus size={14} /> Add reference
                </Button>
              </div>
              {(editing.record.references || []).map((reference, index) => (
                <div className="reference-form reference-form-3" key={index}>
                  <Input
                    label="Title"
                    value={reference.title || ""}
                    placeholder="CDC Guidelines"
                    onChange={(event) => updateReference(index, "title", event.target.value)}
                  />
                  <Input
                    label="URL (https://...)"
                    value={reference.url || ""}
                    placeholder="https://www.cdc.gov/..."
                    onChange={(event) => updateReference(index, "url", event.target.value)}
                  />
                  <div className="ref-org-row">
                    <Input
                      label="Organization"
                      value={reference.organization || ""}
                      placeholder="CDC / WHO"
                      onChange={(event) => updateReference(index, "organization", event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="Remove reference"
                      onClick={() => removeReference(index)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="button-row modal-actions">
              <Button variant="secondary" type="button" onClick={() => setEditing(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing.mode === "create" ? "Create draft" : "Save changes"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {draftConfirm && (
        <ConfirmDialog
          title="Return record to draft?"
          message="Returning a record to draft removes it from public exploration, mapping, and comparison until it is reviewed and published again."
          confirmLabel="Return to draft"
          confirmVariant="danger"
          onCancel={() => setDraftConfirm(null)}
          onConfirm={() => saveReview(draftConfirm._id, "draft")}
        />
      )}
    </div>
  );
}
