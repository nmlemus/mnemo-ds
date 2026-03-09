import { useCallback, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import api from "../api/client";
import GraphCanvas, { type GraphData, type GraphNode } from "../components/GraphCanvas";

// ── Types ──────────────────────────────────────────────────────────────────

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
  const { data } = await api.get(`/graph/run/${runId}`);
  return data;
};

const fetchProjectGraph = async (projectName: string): Promise<GraphData> => {
  const { data } = await api.get(`/graph/project/${encodeURIComponent(projectName)}`);
  return data;
};

const fetchRuns = async (): Promise<RunOption[]> => {
  const { data } = await api.get(`/ingest/runs`);
  return data;
};

const fetchProjects = async (): Promise<ProjectOption[]> => {
  const { data } = await api.get(`/analytics/projects`);
  return data;
};

// ── Main Component ─────────────────────────────────────────────────────────

export default function GraphPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState<"run" | "project">(
    searchParams.get("project") ? "project" : "run"
  );
  const [selectedRun, setSelectedRun] = useState<string>(searchParams.get("run") ?? "");
  const [selectedProject, setSelectedProject] = useState<string>(searchParams.get("project") ?? "");
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);

  const { data: runs } = useQuery({ queryKey: ["runs-list"], queryFn: fetchRuns });
  const { data: projectsList } = useQuery({ queryKey: ["projects-list"], queryFn: fetchProjects });

  // Auto-select first run/project if none selected
  useEffect(() => {
    if (mode === "run" && !selectedRun && runs?.length) {
      setSelectedRun(runs[0].run_id);
    }
    if (mode === "project" && !selectedProject && projectsList?.length) {
      setSelectedProject(projectsList[0].name);
    }
  }, [mode, runs, projectsList, selectedRun, selectedProject]);

  const queryId = mode === "run" ? selectedRun : selectedProject;

  const { data: graphData, isLoading } = useQuery({
    queryKey: ["graph", mode, queryId],
    queryFn: () =>
      mode === "run" ? fetchRunGraph(queryId) : fetchProjectGraph(queryId),
    enabled: !!queryId,
  });

  const handleNodeClick = useCallback((node: GraphNode) => {
    setSelectedNode(node);
  }, []);

  // Sync URL params
  useEffect(() => {
    const params: Record<string, string> = {};
    if (mode === "run" && selectedRun) params.run = selectedRun;
    if (mode === "project" && selectedProject) params.project = selectedProject;
    setSearchParams(params, { replace: true });
  }, [mode, selectedRun, selectedProject, setSearchParams]);

  return (
    <div className="flex h-[calc(100vh-64px)]">
      {/* Left sidebar */}
      <div className="w-64 bg-gray-900 border-r border-gray-800 p-4 overflow-y-auto flex-shrink-0">
        {/* View mode */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setMode("run")}
            className={`flex-1 py-2 text-sm rounded-lg ${mode === "run" ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-400"}`}
          >
            Run
          </button>
          <button
            onClick={() => setMode("project")}
            className={`flex-1 py-2 text-sm rounded-lg ${mode === "project" ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-400"}`}
          >
            Project
          </button>
        </div>

        {/* Selector */}
        {mode === "run" ? (
          <div className="mb-4">
            <p className="text-xs text-gray-500 uppercase mb-2">Run</p>
            <select
              value={selectedRun}
              onChange={(e) => { setSelectedRun(e.target.value); setSelectedNode(null); }}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300"
            >
              <option value="">Select run...</option>
              {(runs ?? []).map((r) => (
                <option key={r.run_id} value={r.run_id}>
                  {r.run_id.slice(0, 16)}... {r.model ? `(${r.model})` : ""} {r.status ? `[${r.status}]` : ""}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="mb-4">
            <p className="text-xs text-gray-500 uppercase mb-2">Project</p>
            <select
              value={selectedProject}
              onChange={(e) => { setSelectedProject(e.target.value); setSelectedNode(null); }}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300"
            >
              <option value="">Select project...</option>
              {(projectsList ?? []).map((p) => (
                <option key={p.id ?? p.name} value={p.name}>
                  {p.name} ({p.run_count} runs)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Stats */}
        {graphData && (
          <div className="mt-4 pt-4 border-t border-gray-800">
            <p className="text-xs text-gray-500">
              {graphData.nodes.length} nodes, {graphData.edges.length} edges
            </p>
          </div>
        )}
      </div>

      {/* Graph canvas */}
      <div className="flex-1 relative">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
          </div>
        ) : graphData && graphData.nodes.length > 0 ? (
          <GraphCanvas data={graphData} onNodeClick={handleNodeClick} />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-600">
            Select a {mode} to visualize the graph
          </div>
        )}
      </div>

      {/* Right panel - node details */}
      {selectedNode && (
        <div className="w-80 bg-gray-900 border-l border-gray-800 p-4 overflow-y-auto flex-shrink-0">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-200 truncate">
              {selectedNode.label}
            </h3>
            <button
              onClick={() => setSelectedNode(null)}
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
              backgroundColor: `${selectedNode.color}20`,
              color: selectedNode.color,
            }}
          >
            {String(selectedNode.nodeType ?? selectedNode.type ?? "Unknown")}
          </span>
          <div className="space-y-2 text-xs">
            {Object.entries(selectedNode)
              .filter(([k]) => !["label", "color", "size", "x", "y", "nodeType", "type", "id"].includes(k))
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
      )}
    </div>
  );
}
