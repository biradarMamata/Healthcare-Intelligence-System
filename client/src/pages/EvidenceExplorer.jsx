import { useEffect, useState } from "react";
import { ExternalLink, RefreshCcw, ShieldCheck } from "lucide-react";
import { apiRequest } from "../api/client";
import { Button, Card, ErrorState, Loading, MedicalDisclaimer } from "../components/UI";

const providers = [
  {
    name: "Monarch Initiative",
    purpose: "HPO phenotype search, disease entities, disease–phenotype associations, and semantic similarity.",
    url: "https://monarch-initiative.github.io/monarch-documentation/",
  },
  {
    name: "Human Phenotype Ontology",
    purpose: "Canonical HPO identifiers, standardized phenotype labels, synonyms, definitions, and ontology metadata.",
    url: "https://hpo.jax.org/",
  },
  {
    name: "Disease Ontology",
    purpose: "DOID disease identifiers, cross-references, definitions, classification metadata, and CC0 data.",
    url: "https://disease-ontology.org/",
  },
  {
    name: "Open Targets Platform",
    purpose: "Disease metadata and external platform identifiers from an official GraphQL API.",
    url: "https://platform-docs.opentargets.org/data-access/graphql-api",
  },
];

export default function EvidenceExplorer() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest("/external/status", { auth: false });
      setStatus(payload.data);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest("/external/status", { auth: false })
      .then((payload) => {
        if (active) {
          setStatus(payload.data);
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

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Provenance and retrieval</span>
          <h1>Evidence explorer</h1>
          <p>Understand provider coverage, source-native scores, direct associations, and the limits of retrieved evidence.</p>
        </div>
        <Button variant="secondary" onClick={load}>
          <RefreshCcw size={16} /> Refresh provider status
        </Button>
      </div>

      {loading ? (
        <Loading label="Checking biomedical provider status..." />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : (
        <div className="provider-status-row">
          {Object.entries(status || {}).map(([key, provider]) => (
            <span className={`provider-status provider-${provider.status}`} key={key}>
              {provider.source}: {provider.status}
              {provider.version ? ` · ${provider.version}` : ""}
              {provider.license ? ` · ${provider.license}` : ""}
            </span>
          ))}
        </div>
      )}

      <div className="record-grid">
        {providers.map((provider) => (
          <Card className="record-card" key={provider.name}>
            <span className="record-kind">Biomedical source</span>
            <h2>{provider.name}</h2>
            <p>{provider.purpose}</p>
            <a className="text-link" href={provider.url} target="_blank" rel="noreferrer">
              Official documentation <ExternalLink size={13} />
            </a>
          </Card>
        ))}
      </div>

      <Card>
        <h2>How association evidence is represented</h2>
        <div className="evidence-rules">
          <p><ShieldCheck size={17} /> <strong>Direct association:</strong> returned as an explicit disease–phenotype relationship by the provider.</p>
          <p><ShieldCheck size={17} /> <strong>Semantic similarity:</strong> a source-native score returned by Monarch; it is not a probability or diagnosis.</p>
          <p><ShieldCheck size={17} /> <strong>Not returned:</strong> absence of a record is uncertainty, not proof that no relationship exists.</p>
          <p><ShieldCheck size={17} /> <strong>Computed overlap:</strong> visible comparison counts use only returned phenotype identifiers; they are not clinical frequencies.</p>
        </div>
      </Card>

      <MedicalDisclaimer
        title="Evidence is for research context"
        text="Source availability, identifiers, citations, and metadata support biomedical research. They do not establish a diagnosis or treatment recommendation."
      />
    </div>
  );
}
