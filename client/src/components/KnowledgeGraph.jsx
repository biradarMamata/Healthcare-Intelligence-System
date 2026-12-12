import { useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  useReactFlow,
  ReactFlowProvider,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client";

function nodeStyle(type, selected) {
  if (type === "phenotype") {
    return {
      background: selected ? "#dff4f1" : "#f1faf8",
      border: `2px solid ${selected ? "#0f766e" : "#91bdb5"}`,
      borderRadius: 12,
      color: "#17324d",
      width: 190,
      padding: 10,
      boxShadow: selected ? "0 8px 24px rgba(15, 118, 110, .16)" : "none",
      fontSize: 12,
      fontWeight: 700,
    };
  }
  return {
    background: selected ? "#17324d" : "#eef3f7",
    border: `2px solid ${selected ? "#17324d" : "#91a3b2"}`,
    borderRadius: 12,
    color: selected ? "#ffffff" : "#17324d",
    width: 210,
    padding: 12,
    boxShadow: selected ? "0 8px 24px rgba(23, 50, 77, .18)" : "none",
    fontSize: 12,
    fontWeight: 800,
  };
}

function GraphCanvas({ result, selectedPhenotypes }) {
  const [selectedId, setSelectedId] = useState(null);
  const [selectedEdge, setSelectedEdge] = useState(null);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedPhenotypes, setExpandedPhenotypes] = useState([]);
  const [expandedDiseases, setExpandedDiseases] = useState([]);
  const [expandingNode, setExpandingNode] = useState(null);
  const [expansionError, setExpansionError] = useState(null);
  const [nodePositions, setNodePositions] = useState({});
  const expansionRequestRef = useRef(null);
  const { fitView, setCenter } = useReactFlow();

  const graph = useMemo(() => {
    const matches = (result?.results || []).slice(0, 8);
    const allPhenotypes = [...selectedPhenotypes, ...expandedPhenotypes].filter(
      (term, index, list) => term?.id && list.findIndex((item) => item.id === term.id) === index
    );
    const allDiseases = [
      ...matches.map((match) => match.disease),
      ...expandedDiseases,
    ].filter(
      (disease, index, list) => disease?.id && list.findIndex((item) => item.id === disease.id) === index
    );
    const maxNodes = 28;
    const limitedPhenotypes = allPhenotypes.slice(0, maxNodes - allDiseases.length);
    const limitedDiseases = allDiseases.slice(0, Math.max(1, maxNodes - limitedPhenotypes.length));
    const phenotypeColumnX = 40;
    const diseaseColumnX = 430;
    const phenotypes = limitedPhenotypes.map((term, index) => ({
      id: `phenotype-${term.id}`,
      type: "default",
      position: nodePositions[`phenotype-${term.id}`] || { x: phenotypeColumnX, y: 70 + index * 118 },
      data: {
        label: `${term.name}\n${term.id}`,
        title: term.name,
        identifier: term.id,
        kind: "phenotype",
        definition: term.definition || null,
      },
      style: {
        ...nodeStyle("phenotype", selectedId === `phenotype-${term.id}`),
        opacity: selectedId ? (selectedId === `phenotype-${term.id}` ? 1 : 0.35) : 1,
      },
    }));
    const diseases = limitedDiseases.map((disease, index) => {
      const id = `disease-${disease.id}`;
      return {
        id,
        type: "default",
        position: nodePositions[id] || { x: diseaseColumnX, y: 50 + index * 118 },
        data: {
          label: `${disease.name}\n${disease.id}`,
          title: disease.name,
          identifier: disease.id,
          kind: "disease",
          definition: disease.definition || null,
        },
        style: {
          ...nodeStyle("disease", selectedId === id),
          opacity: selectedId ? (selectedId === id ? 1 : 0.35) : 1,
        },
      };
    });
    const nodes = [...phenotypes, ...diseases];
    const edgeMap = new Map();
    function addEdge(association, phenotypeId, diseaseId) {
      if (!phenotypeId || !diseaseId) return;
      if (!nodes.some((node) => node.id === `phenotype-${phenotypeId}`)) return;
      if (!nodes.some((node) => node.id === `disease-${diseaseId}`)) return;
      const key = `${phenotypeId}:${diseaseId}`;
      if (edgeMap.has(key)) return;
      edgeMap.set(key, {
        id: `association-${phenotypeId}-${diseaseId}`,
        source: `phenotype-${phenotypeId}`,
        target: `disease-${diseaseId}`,
        data: {
          source: "Monarch Initiative",
          relation: "Direct disease–phenotype association",
          association,
        },
        label: "Direct association",
        markerEnd: { type: MarkerType.ArrowClosed },
        style: {
          stroke: "#0f766e",
          strokeWidth: 2,
          opacity: selectedId
            ? (selectedId === `phenotype-${phenotypeId}` || selectedId === `disease-${diseaseId}` ? 1 : 0.2)
            : 1,
        },
        labelStyle: { fill: "#115e59", fontSize: 10, fontWeight: 700 },
      });
    }

    for (const match of matches) {
      for (const phenotype of allPhenotypes) {
        const association = match.associations?.find(
          (item) => item.object === phenotype.id
        );
        if (association) addEdge(association, phenotype.id, match.disease.id);
      }
    }

    for (const disease of expandedDiseases) {
      const association = disease.association;
      if (association?.object) {
        addEdge(association, association.object, disease.id);
      }
    }

    for (const phenotype of expandedPhenotypes) {
      for (const diseaseId of phenotype.expandedFromDiseaseIds || []) {
        addEdge(phenotype.association, phenotype.id, diseaseId);
      }
    }

    const edges = [...edgeMap.values()];
    let renderedNodes = nodes;
    if (selectedId) {
      const neighborIds = new Set([selectedId]);
      edges.forEach((edge) => {
        if (edge.source === selectedId) neighborIds.add(edge.target);
        if (edge.target === selectedId) neighborIds.add(edge.source);
      });
      renderedNodes = nodes.map((node) => ({
        ...node,
        style: {
          ...node.style,
          opacity: neighborIds.has(node.id) ? 1 : 0.25,
        },
      }));
    }

    return { nodes: renderedNodes, edges };
  }, [result, selectedPhenotypes, selectedId, expandedPhenotypes, expandedDiseases, nodePositions]);

  const visibleNodes = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return graph.nodes;
    return graph.nodes.map((node) =>
      node.data.label.toLowerCase().includes(query)
        ? node
        : { ...node, style: { ...node.style, opacity: 0.25 } }
    );
  }, [graph.nodes, search]);

  function handleSearchChange(value) {
    setSearch(value);
    const query = value.trim().toLowerCase();
    if (!query) {
      setSelectedId(null);
      setSelectedEdge(null);
      return;
    }
    const exact = graph.nodes.find((node) =>
      node.data.title?.toLowerCase() === query ||
      node.data.identifier?.toLowerCase() === query
    );
    const match = exact || graph.nodes.find((node) =>
      node.data.title?.toLowerCase().includes(query) ||
      node.data.identifier?.toLowerCase().includes(query)
    );
    if (!match) return;
    setSelectedId(match.id);
    setCenter(match.position.x + 105, match.position.y + 32, 1.15, { duration: 280 });
  }


  function clearSelection() {
    setSelectedId(null);
    setSelectedEdge(null);
  }

  function resetLayout() {
    setSelectedId(null);
    setSelectedEdge(null);
    setSearch("");
    setSourceFilter("all");
    setExpandedPhenotypes([]);
    setExpandedDiseases([]);
    setNodePositions({});
    setExpansionError(null);
    fitView({ padding: 0.2, duration: 300 });
  }

  function collapseSelected() {
    if (!selectedId) return;
    if (selectedId.startsWith("disease-")) {
      const diseaseId = selectedId.replace("disease-", "");
      setExpandedPhenotypes((current) =>
        current
          .map((term) => ({
            ...term,
            expandedFromDiseaseIds: (term.expandedFromDiseaseIds || []).filter((id) => id !== diseaseId),
          }))
          .filter((term) =>
            (term.expandedFromDiseaseIds || []).length > 0 ||
            selectedPhenotypes.some((selected) => selected.id === term.id)
          )
      );
    } else if (selectedId.startsWith("phenotype-")) {
      const phenotypeId = selectedId.replace("phenotype-", "");
      setExpandedDiseases((current) =>
        current
          .map((disease) => ({
            ...disease,
            expandedFromPhenotypeIds: (disease.expandedFromPhenotypeIds || []).filter((id) => id !== phenotypeId),
          }))
          .filter((disease) => (disease.expandedFromPhenotypeIds || []).length > 0)
      );
    }
  }

  async function expandSelected() {
    if (!selectedId) return;
    expansionRequestRef.current?.abort();
    const controller = new AbortController();
    expansionRequestRef.current = controller;
    setExpandingNode(selectedId);
    setExpansionError(null);
    try {
      if (selectedId.startsWith("disease-")) {
        const diseaseId = selectedId.replace("disease-", "");
        const payload = await apiRequest(
          `/external/diseases/${encodeURIComponent(diseaseId)}/phenotypes?limit=20&offset=0`,
          { auth: false, signal: controller.signal }
        );
        const associations = payload.data?.associations || [];
        setExpandedPhenotypes((current) => {
          let next = [...current];
          associations.forEach((association) => {
            const existingIndex = next.findIndex((item) => item.id === association.object);
            if (existingIndex >= 0) {
              next = next.map((item, index) =>
                index === existingIndex
                  ? {
                      ...item,
                      expandedFromDiseaseIds: [
                        ...new Set([...(item.expandedFromDiseaseIds || []), diseaseId]),
                      ],
                    }
                  : item
              );
            } else {
              next = [...next, {
                id: association.object,
                name: association.object_label || association.object,
                association,
                expandedFromDiseaseIds: [diseaseId],
              }];
            }
          });
          return next;
        });
      } else if (selectedId.startsWith("phenotype-")) {
        const phenotypeId = selectedId.replace("phenotype-", "");
        const payload = await apiRequest(
          `/external/symptoms/${encodeURIComponent(phenotypeId)}/diseases?limit=8&offset=0`,
          { auth: false, signal: controller.signal }
        );
        const associations = payload.data?.associations || [];
        setExpandedDiseases((current) => {
          let next = [...current];
          associations.forEach((association) => {
            const existingIndex = next.findIndex((item) => item.id === association.subject);
            if (existingIndex >= 0) {
              next = next.map((item, index) =>
                index === existingIndex
                  ? {
                      ...item,
                      expandedFromPhenotypeIds: [
                        ...new Set([...(item.expandedFromPhenotypeIds || []), phenotypeId]),
                      ],
                    }
                  : item
              );
            } else {
              next = [...next, {
                id: association.subject,
                name: association.subject_label || association.subject,
                association,
                expandedFromPhenotypeIds: [phenotypeId],
              }];
            }
          });
          return next;
        });
      }
    } catch (requestError) {
      if (!requestError.aborted) setExpansionError(requestError);
    } finally {
      setExpandingNode(null);
    }
  }

  const visibleEdges = sourceFilter === "all"
    ? graph.edges
    : graph.edges.filter((edge) => edge.data?.source === sourceFilter);

  function escapeXml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function exportSvg() {
    const nodeWidth = 210;
    const nodeHeight = 64;
    const width = 680;
    const height = Math.max(500, graph.nodes.length * 82);
    const nodeMarkup = graph.nodes.map((node) => {
      const isDisease = node.id.startsWith("disease-");
      const fill = isDisease ? "#17324d" : "#eff8f6";
      const text = isDisease ? "#ffffff" : "#17324d";
      const stroke = isDisease ? "#17324d" : "#91bdb5";
      const lines = node.data.label.split("\n");
      return `<g><rect x="${node.position.x}" y="${node.position.y}" width="${nodeWidth}" height="${nodeHeight}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2"/><text x="${node.position.x + 12}" y="${node.position.y + 25}" fill="${text}" font-family="Inter,Arial,sans-serif" font-size="11" font-weight="700">${escapeXml(lines[0])}</text><text x="${node.position.x + 12}" y="${node.position.y + 46}" fill="${text}" font-family="Inter,Arial,sans-serif" font-size="9">${escapeXml(lines[1] || "")}</text></g>`;
    }).join("");
    const edgeMarkup = visibleEdges.map((edge) => {
      const source = graph.nodes.find((node) => node.id === edge.source);
      const target = graph.nodes.find((node) => node.id === edge.target);
      if (!source || !target) return "";
      return `<line x1="${source.position.x + nodeWidth}" y1="${source.position.y + nodeHeight / 2}" x2="${target.position.x}" y2="${target.position.y + nodeHeight / 2}" stroke="#0f766e" stroke-width="2"/>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fbfdfc"/>${edgeMarkup}${nodeMarkup}</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "biomedical-knowledge-graph.svg";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportPng() {
    const width = 680;
    const height = Math.max(500, graph.nodes.length * 82);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#fbfdfc";
    context.fillRect(0, 0, width, height);
    visibleEdges.forEach((edge) => {
      const source = graph.nodes.find((node) => node.id === edge.source);
      const target = graph.nodes.find((node) => node.id === edge.target);
      if (!source || !target) return;
      context.beginPath();
      context.moveTo(source.position.x + 210, source.position.y + 32);
      context.lineTo(target.position.x, target.position.y + 32);
      context.strokeStyle = "#0f766e";
      context.lineWidth = 2;
      context.stroke();
    });
    graph.nodes.forEach((node) => {
      const disease = node.id.startsWith("disease-");
      context.fillStyle = disease ? "#17324d" : "#eff8f6";
      context.strokeStyle = disease ? "#17324d" : "#91bdb5";
      context.lineWidth = 2;
      context.beginPath();
      context.roundRect(node.position.x, node.position.y, 210, 64, 12);
      context.fill();
      context.stroke();
      context.fillStyle = disease ? "#ffffff" : "#17324d";
      context.font = "700 11px Arial";
      const lines = node.data.label.split("\n");
      context.fillText(lines[0].slice(0, 28), node.position.x + 12, node.position.y + 25);
      context.font = "9px Arial";
      context.fillText((lines[1] || "").slice(0, 34), node.position.x + 12, node.position.y + 46);
    });
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "biomedical-knowledge-graph.png";
      anchor.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  return (
    <div className="knowledge-graph">
      <div className="graph-toolbar">
        <label className="graph-search">
          <span>Find node</span>
          <input
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder="Disease or HPO term"
          />
        </label>
        <label className="graph-source-filter">
          <span>Evidence</span>
          <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
            <option value="all">All sources</option>
            <option value="Monarch Initiative">Monarch Initiative</option>
          </select>
        </label>
        <button type="button" onClick={() => fitView({ padding: 0.2, duration: 300 })}>
          Fit view
        </button>
        <button type="button" onClick={resetLayout}>Reset layout</button>
        <button
          type="button"
          onClick={expandSelected}
          disabled={!selectedId || expandingNode === selectedId}
        >
          {expandingNode === selectedId ? "Expanding..." : "Expand selected"}
        </button>
        <button
          type="button"
          onClick={collapseSelected}
          disabled={!selectedId}
        >
          Collapse selected
        </button>
        <button type="button" onClick={clearSelection} disabled={!selectedId}>
          Clear selection
        </button>
        <button type="button" onClick={exportSvg}>Export SVG</button>
        <button type="button" onClick={exportPng}>Export PNG</button>
      </div>
      <div className="graph-canvas" aria-label="Interactive biomedical association graph">
        <ReactFlow
          nodes={visibleNodes}
          edges={visibleEdges}
          onInit={(instance) => instance.fitView({ padding: 0.18, duration: 280 })}
          onNodeClick={(_, node) => setSelectedId(node.id)}
          onNodeDragStop={(_, node) =>
            setNodePositions((current) => ({
              ...current,
              [node.id]: node.position,
            }))
          }
          onEdgeClick={(_, edge) => setSelectedEdge(edge)}
          onEdgeMouseEnter={(_, edge) => setSelectedEdge(edge)}
          onPaneClick={clearSelection}
          fitView
          minZoom={0.35}
          maxZoom={1.8}
          nodesConnectable={false}
          nodesDraggable
        >
          <Background color="#dce6e3" gap={18} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {(selectedEdge || selectedId) && (
        <div className="graph-selection-panel" role="status">
          {selectedEdge ? (
            <>
              <strong>{selectedEdge.data?.relation}</strong>
              <span>
                Source: {selectedEdge.data?.source}
                {selectedEdge.data?.association?.predicate
                  ? ` · Predicate: ${selectedEdge.data.association.predicate}`
                  : ""}
              </span>
              {selectedEdge.data?.association?.primary_knowledge_source && (
                <span>
                  Primary knowledge source: {selectedEdge.data.association.primary_knowledge_source}
                </span>
              )}
            </>
          ) : (
            <>
              {(() => {
                const node = graph.nodes.find((item) => item.id === selectedId);
                if (!node) return null;
                return (
                  <>
                    <strong>{node.data.title}</strong>
                    <code>{node.data.identifier}</code>
                    {node.data.definition && <span>{node.data.definition}</span>}
                    {node.data.kind === "disease" ? (
                      <Link className="text-link" to={`/app/diseases/${encodeURIComponent(node.data.identifier)}`}>
                        Open disease details →
                      </Link>
                    ) : (
                      <Link className="text-link" to={`/app/symptoms/${encodeURIComponent(node.data.identifier)}`}>
                        Open phenotype details →
                      </Link>
                    )}
                  </>
                );
              })()}
            </>
          )}
        </div>
      )}
      {expansionError && (
        <div className="graph-selection-panel" role="alert">
          <strong>Could not expand this node</strong>
          <span>{expansionError.message || "The provider did not return expansion data."}</span>
        </div>
      )}
      <div className="graph-footer">
        <span><i className="legend-node legend-phenotype" /> Phenotype / HPO term</span>
        <span><i className="legend-node legend-disease" /> Disease / Monarch result</span>
        <span><i className="legend-edge" /> Direct returned association</span>
      </div>
    </div>
  );
}

export default function KnowledgeGraph(props) {
  return (
    <ReactFlowProvider>
      <GraphCanvas {...props} />
    </ReactFlowProvider>
  );
}
