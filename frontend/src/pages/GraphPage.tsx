import { useEffect, useMemo, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import Graph from "graphology";
import {
  SigmaContainer,
  useLoadGraph,
  useRegisterEvents,
  useSigma,
} from "@react-sigma/core";
import "@react-sigma/core/lib/style.css";
import circular from "graphology-layout/circular";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ── DS-specific node colors (matching backend graph/router.py) ─────────────

const NODE_COLORS: Record<string, string> = {
  Run: "#6366f1",
  Round: "#8b5cf6",
  Message: "#3b82f6",
  LLMCall: "#f97316",
  CodeExecution: "#10b981",
  ToolCall: "#14b8a6",
  Plan: "#ec4899",
  PlanStep: "#ec4899",
  Artifact: "#eab308",
  Error: "#ef4444",
  Dataset: "#06b6d4",
  Model: "#d946ef",
  Concept: "#8b5cf6",
  Project: "#06b6d4",
};

// ── Types ──────────────────────────────────────────────────────────────────

interface SigmaNode {
  id: string;
  label: string;
  type: string;
  color: string;
  size: number;
  [key: string]: unknown;
}

interface SigmaEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  label: string;
}

interface GraphData {
  nodes: SigmaNode[];
  edges: SigmaEdge[];
}

interface RunOption {
  run_id: string;
  project: string | null;
  model: string | null;
  status: string | null;
}

interface ProjectOption {
  name: string;
  id: string;
  run_count: number;
}

// ── Fetch helpers ──────────────────────────────────────────────────────────

const fetchRunGraph = async (runId: string): Promise<GraphData> => {
  const { data } = await axios.get(`${API}/graph/run/${runId}`, {
    headers: authHeaders(),
  });
  return data;
};

const fetchProjectGraph = async (projectName: string): Promise<GraphData> => {
  const { data } = await axios.get(
    `${API}/graph/project/${encodeURIComponent(projectName)}`,
    { headers: authHeaders() }
  );
  return data;
};

const fetchRuns = async (): Promise<RunOption[]> => {
  const { data } = await axios.get(`${API}/ingest/runs`, {
    headers: authHeaders(),
  });
  return data;
};

const fetchProjects = async (): Promise<ProjectOption[]> => {
  const { data } = await axios.get(`${API}/analytics/projects`, {
    headers: authHeaders(),
  });
  return data;
};

// ── Graph Loader sub-component ─────────────────────────────────────────────

function GraphLoader({ graphData }: { graphData: GraphData }) {
  const loadGraph = useLoadGraph();

  useEffect(() => {
    const g = new Graph();

    for (const node of graphData.nodes) {
      if (!g.hasNode(node.id)) {
        g.addNode(node.id, {
          label: node.label,
          color: node.color || NODE_COLORS[node.type] || "#94a3b8",
          size: node.size || 6,
          nodeType: node.type,
        });
      }
    }

    for (const edge of graphData.edges) {
      if (
        g.hasNode(edge.source) &&
        g.hasNode(edge.target) &&
        !g.hasEdge(edge.id)
      ) {
        g.addEdge(edge.source, edge.target, {
          label: edge.label || edge.type,
          color: "#4b5563",
          size: 1,
          edgeType: edge.type,
        });
      }
    }

    // Apply circular layout
    circular.assign(g);

    loadGraph(g);
  }, [graphData, loadGraph]);

  return null;
}

// ── Events sub-component ───────────────────────────────────────────────────

function GraphEvents({
  onNodeClick,
}: {
  onNodeClick: (nodeId: string, attrs: Record<string, unknown>) => void;
}) {
  const registerEvents = useRegisterEvents();
  const sigma = useSigma();

  useEffect(() => {
    registerEvents({
      clickNode: (event) => {
        const nodeId = event.node;
        const attrs = sigma.getGraph().getNodeAttributes(nodeId);
        onNodeClick(nodeId, attrs);
      },
    });
  }, [registerEvents, sigma, onNodeClick]);

  return null;
}

// ── Node detail panel ──────────────────────────────────────────────────────

function NodeDetailPanel({
  nodeId,
  attrs,
  onClose,
}: {
  nodeId: string;
  attrs: Record<string, unknown>;
  onClose: () => void;
}) {
  return (
    <div className="absolute top-4 right-4 w-80 bg-gray-900 border border-gray-800 rounded-xl p-4 shadow-2xl z-20 max-h-[80vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-200 truncate">
          {String(attrs.label ?? nodeId)}
        </h3>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-gray-300 transition"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <span
        className="inline-block text-xs font-medium px-2 py-0.5 rounded-full mb-3"
        style={{
          backgroundColor: `${String(attrs.color ?? "#94a3b8")}20`,
          color: String(attrs.color ?? "#94a3b8"),
        }}
      >
        {String(attrs.nodeType ?? "Unknown")}
      </span>

      <div className="space-y-2 text-xs">
        {Object.entries(attrs)
          .filter(
            ([k]) =>
              !["label", "color", "size", "x", "y", "nodeType", "highlighted", "forceLabel"].includes(k)
          )
          .map(([key, val]) => (
            <div key={key} className="flex justify-between">
              <span className="text-gray-500 shrink-0 mr-2">{key}</span>
              <span className="text-gray-300 truncate text-right">
                {val == null ? "--" : String(val)}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}

// ── Legend ──────────────────────────────────────────────────────────────────

function Legend({ nodeTypes }: { nodeTypes: string[] }) {
  return (
    <div className="absolute bottom-4 left-4 bg-gray-900/90 border border-gray-800 rounded-lg p-3 z-20">
      <p className="text-xs font-medium text-gray-400 mb-2">Node Types</p>
      <div className="flex flex-wrap gap-2">
        {nodeTypes.map((t) => (
          <div key={t} className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: NODE_COLORS[t] ?? "#94a3b8" }}
            />
            <span className="text-xs text-gray-400">{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Type filter ────────────────────────────────────────────────────────────

function TypeFilter({
  allTypes,
  activeTypes,
  onToggle,
}: {
  allTypes: string[];
  activeTypes: Set<string>;
  onToggle: (t: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {allTypes.map((t) => (
        <button
          key={t}
          onClick={() => onToggle(t)}
          className={`text-xs px-2.5 py-1 rounded-full border transition ${
            activeTypes.has(t)
              ? "border-gray-600 text-gray-200 bg-gray-800"
              : "border-gray-800 text-gray-600 bg-gray-900/50"
          }`}
          style={
            activeTypes.has(t)
              ? { borderColor: NODE_COLORS[t] ?? "#6b7280" }
              : undefined
          }
        >
          <span
            className="inline-block w-2 h-2 rounded-full mr-1.5"
            style={{
              backgroundColor: activeTypes.has(t)
                ? NODE_COLORS[t] ?? "#94a3b8"
                : "#4b5563",
            }}
          />
          {t}
        </button>
      ))}
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────

export default function GraphPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [mode, setMode] = useState<"run" | "project">(
    searchParams.get("project") ? "project" : "run"
  );
  const [selectedRun, setSelectedRun] = useState<string>(
    searchParams.get("run") ?? ""
  );
  const [selectedProject, setSelectedProject] = useState<string>(
    searchParams.get("project") ?? ""
  );
  const [selectedNode, setSelectedNode] = useState<{
    id: string;
    attrs: Record<string, unknown>;
  } | null>(null);
  const [activeTypes, setActiveTypes] = useState<Set<string>>(new Set());

  // Load run/project lists
  const { data: runs } = useQuery({
    queryKey: ["runs-list"],
    queryFn: fetchRuns,
  });

  const { data: projectsList } = useQuery({
    queryKey: ["projects-list"],
    queryFn: fetchProjects,
  });

  // Auto-select first run/project if none selected
  useEffect(() => {
    if (mode === "run" && !selectedRun && runs?.length) {
      setSelectedRun(runs[0].run_id);
    }
    if (mode === "project" && !selectedProject && projectsList?.length) {
      setSelectedProject(projectsList[0].name);
    }
  }, [mode, runs, projectsList, selectedRun, selectedProject]);

  // Fetch graph data
  const queryId = mode === "run" ? selectedRun : selectedProject;

  const {
    data: graphData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["graph", mode, queryId],
    queryFn: () =>
      mode === "run"
        ? fetchRunGraph(queryId)
        : fetchProjectGraph(queryId),
    enabled: !!queryId,
  });

  // Compute available node types
  const allNodeTypes = useMemo(() => {
    if (!graphData?.nodes) return [];
    const types = new Set(graphData.nodes.map((n) => n.type));
    return Array.from(types).sort();
  }, [graphData]);

  // Initialize active types to all when graph loads
  useEffect(() => {
    if (allNodeTypes.length > 0 && activeTypes.size === 0) {
      setActiveTypes(new Set(allNodeTypes));
    }
  }, [allNodeTypes, activeTypes.size]);

  // Filter graph data by active types
  const filteredGraph = useMemo<GraphData>(() => {
    if (!graphData) return { nodes: [], edges: [] };
    if (activeTypes.size === 0 || activeTypes.size === allNodeTypes.length) {
      return graphData;
    }

    const nodeIds = new Set(
      graphData.nodes.filter((n) => activeTypes.has(n.type)).map((n) => n.id)
    );

    return {
      nodes: graphData.nodes.filter((n) => nodeIds.has(n.id)),
      edges: graphData.edges.filter(
        (e) => nodeIds.has(e.source) && nodeIds.has(e.target)
      ),
    };
  }, [graphData, activeTypes, allNodeTypes.length]);

  const handleTypeToggle = useCallback((t: string) => {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }, []);

  const handleNodeClick = useCallback(
    (nodeId: string, attrs: Record<string, unknown>) => {
      setSelectedNode({ id: nodeId, attrs });
    },
    []
  );

  // Sync URL params
  useEffect(() => {
    const params: Record<string, string> = {};
    if (mode === "run" && selectedRun) params.run = selectedRun;
    if (mode === "project" && selectedProject) params.project = selectedProject;
    setSearchParams(params, { replace: true });
  }, [mode, selectedRun, selectedProject, setSearchParams]);

  // Visible node types for legend
  const visibleTypes = useMemo(() => {
    const types = new Set(filteredGraph.nodes.map((n) => n.type));
    return Array.from(types).sort();
  }, [filteredGraph]);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      {/* Toolbar */}
      <div className="bg-gray-900 border-b border-gray-800 px-6 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4">
          <div>
            <h1 className="text-lg font-bold">
              <span className="text-indigo-400">Knowledge</span>{" "}
              <span className="text-gray-300">Graph</span>
            </h1>
          </div>

          {/* Mode toggle */}
          <div className="flex items-center gap-2 bg-gray-800 rounded-lg p-1">
            <button
              onClick={() => setMode("run")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${
                mode === "run"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              By Run
            </button>
            <button
              onClick={() => setMode("project")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${
                mode === "project"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              By Project
            </button>
          </div>

          {/* Selector */}
          {mode === "run" ? (
            <select
              value={selectedRun}
              onChange={(e) => {
                setSelectedRun(e.target.value);
                setSelectedNode(null);
                setActiveTypes(new Set());
              }}
              className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 max-w-xs"
            >
              <option value="">Select a run...</option>
              {(runs ?? []).map((r) => (
                <option key={r.run_id} value={r.run_id}>
                  {r.run_id.slice(0, 12)}...{" "}
                  {r.model ? `(${r.model})` : ""}{" "}
                  {r.status ? `[${r.status}]` : ""}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={selectedProject}
              onChange={(e) => {
                setSelectedProject(e.target.value);
                setSelectedNode(null);
                setActiveTypes(new Set());
              }}
              className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 max-w-xs"
            >
              <option value="">Select a project...</option>
              {(projectsList ?? []).map((p) => (
                <option key={p.id ?? p.name} value={p.name}>
                  {p.name} ({p.run_count} runs)
                </option>
              ))}
            </select>
          )}

          {/* Stats */}
          {graphData && (
            <div className="flex items-center gap-4 text-xs text-gray-500 ml-auto">
              <span>{filteredGraph.nodes.length} nodes</span>
              <span>{filteredGraph.edges.length} edges</span>
            </div>
          )}
        </div>

        {/* Type filters */}
        {allNodeTypes.length > 0 && (
          <div className="mt-3">
            <TypeFilter
              allTypes={allNodeTypes}
              activeTypes={activeTypes}
              onToggle={handleTypeToggle}
            />
          </div>
        )}
      </div>

      {/* Graph area */}
      <div className="flex-1 relative" style={{ minHeight: "calc(100vh - 180px)" }}>
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-gray-950/80">
            <p className="text-gray-400 animate-pulse">Loading graph...</p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <p className="text-red-400">
              Failed to load graph. The run or project may not exist.
            </p>
          </div>
        )}

        {!queryId && !isLoading && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="text-center">
              <p className="text-gray-500 text-lg mb-2">
                Select a {mode} to visualize
              </p>
              <p className="text-gray-600 text-sm">
                Choose from the dropdown above to load a knowledge graph
              </p>
            </div>
          </div>
        )}

        {filteredGraph.nodes.length > 0 && (
          <SigmaContainer
            style={{ height: "100%", width: "100%", background: "#030712" }}
            settings={{
              defaultNodeColor: "#94a3b8",
              defaultEdgeColor: "#374151",
              labelColor: { color: "#d1d5db" },
              labelFont: "Inter, system-ui, sans-serif",
              labelSize: 11,
              edgeLabelSize: 9,
              renderEdgeLabels: true,
              labelRenderedSizeThreshold: 8,
              nodeProgramClasses: {},
              defaultEdgeType: "arrow",
            }}
          >
            <GraphLoader graphData={filteredGraph} />
            <GraphEvents onNodeClick={handleNodeClick} />
          </SigmaContainer>
        )}

        {/* Legend */}
        {visibleTypes.length > 0 && <Legend nodeTypes={visibleTypes} />}

        {/* Node detail panel */}
        {selectedNode && (
          <NodeDetailPanel
            nodeId={selectedNode.id}
            attrs={selectedNode.attrs}
            onClose={() => setSelectedNode(null)}
          />
        )}
      </div>
    </div>
  );
}
