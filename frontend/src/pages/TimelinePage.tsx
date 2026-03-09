import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ── Types ──────────────────────────────────────────────────────────────────

interface RunRow {
  run_id: string;
  project: string | null;
  model: string | null;
  status: string | null;
  rounds: number | null;
  tokens: number | null;
  intent: string | null;
  user_message: string | null;
  started_at: string | null;
  ended_at: string | null;
  health_score: number | null;
  error_count: number;
  artifact_count: number;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  completed: "bg-green-900/40 text-green-400 border-green-800",
  success: "bg-green-900/40 text-green-400 border-green-800",
  failed: "bg-red-900/40 text-red-400 border-red-800",
  error: "bg-red-900/40 text-red-400 border-red-800",
  running: "bg-blue-900/40 text-blue-400 border-blue-800",
  in_progress: "bg-blue-900/40 text-blue-400 border-blue-800",
  timeout: "bg-yellow-900/40 text-yellow-400 border-yellow-800",
  cancelled: "bg-gray-700/40 text-gray-400 border-gray-600",
};

function getStatusStyle(status: string | null): string {
  if (!status) return "bg-gray-700/40 text-gray-400 border-gray-600";
  const key = status.toLowerCase();
  return STATUS_STYLES[key] ?? "bg-gray-700/40 text-gray-400 border-gray-600";
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "--";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

// ── Fetch ──────────────────────────────────────────────────────────────────

const fetchRuns = async (): Promise<RunRow[]> => {
  const { data } = await axios.get(`${API}/ingest/runs`, {
    headers: authHeaders(),
  });
  return data;
};

// ── Component ──────────────────────────────────────────────────────────────

export default function TimelinePage() {
  const navigate = useNavigate();
  const { data: runs, isLoading, error } = useQuery({
    queryKey: ["runs"],
    queryFn: fetchRuns,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-gray-400 text-lg animate-pulse">
          Loading runs...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-red-400 text-lg">
          Failed to load runs. Please check your connection.
        </div>
      </div>
    );
  }

  const runList = runs ?? [];

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6 lg:p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">
            <span className="text-indigo-400">Agent</span>{" "}
            <span className="text-gray-300">Runs</span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {runList.length} run{runList.length !== 1 ? "s" : ""} ingested
          </p>
        </div>
        <button
          onClick={() => navigate("/upload")}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition"
        >
          Upload Logs
        </button>
      </div>

      {/* Run cards */}
      {runList.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-12 text-center">
          <p className="text-gray-500 text-lg mb-2">No runs found</p>
          <p className="text-gray-600 text-sm">
            Upload DSAgent events.jsonl files to see your runs here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {runList.map((run) => (
            <div
              key={run.run_id}
              onClick={() => navigate(`/runs/${run.run_id}`)}
              className="bg-gray-900 border border-gray-800 rounded-xl p-6 hover:border-gray-700 hover:bg-gray-900/80 transition cursor-pointer group"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                {/* Left: main info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-mono text-indigo-300 truncate group-hover:text-indigo-200 transition">
                      {run.run_id}
                    </h3>
                    {/* Status badge */}
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full border ${getStatusStyle(
                        run.status
                      )}`}
                    >
                      {run.status ?? "unknown"}
                    </span>
                  </div>

                  {/* Intent / message */}
                  {(run.intent || run.user_message) && (
                    <p className="text-sm text-gray-400 truncate max-w-xl">
                      {run.intent ?? run.user_message}
                    </p>
                  )}

                  {/* Meta row */}
                  <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-gray-500">
                    {run.model && (
                      <span className="flex items-center gap-1">
                        <svg
                          className="w-3.5 h-3.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                          />
                        </svg>
                        {run.model}
                      </span>
                    )}

                    {run.project && (
                      <span className="flex items-center gap-1">
                        <svg
                          className="w-3.5 h-3.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
                          />
                        </svg>
                        {run.project}
                      </span>
                    )}

                    {run.started_at && (
                      <span>{formatDate(run.started_at)}</span>
                    )}
                  </div>
                </div>

                {/* Right: stats */}
                <div className="flex items-center gap-6 text-center shrink-0">
                  <div>
                    <p className="text-lg font-semibold text-gray-200">
                      {run.rounds ?? "--"}
                    </p>
                    <p className="text-xs text-gray-500">Rounds</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-gray-200">
                      {run.tokens != null ? formatNumber(run.tokens) : "--"}
                    </p>
                    <p className="text-xs text-gray-500">Tokens</p>
                  </div>
                  <div>
                    <p
                      className={`text-lg font-semibold ${
                        run.error_count > 0 ? "text-red-400" : "text-gray-200"
                      }`}
                    >
                      {run.error_count}
                    </p>
                    <p className="text-xs text-gray-500">Errors</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-cyan-400">
                      {run.artifact_count}
                    </p>
                    <p className="text-xs text-gray-500">Artifacts</p>
                  </div>
                  {run.health_score != null && (
                    <div>
                      <p
                        className={`text-lg font-semibold ${
                          run.health_score >= 70
                            ? "text-green-400"
                            : run.health_score >= 40
                            ? "text-yellow-400"
                            : "text-red-400"
                        }`}
                      >
                        {run.health_score}%
                      </p>
                      <p className="text-xs text-gray-500">Health</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
