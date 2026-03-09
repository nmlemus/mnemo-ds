import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ── Types ──────────────────────────────────────────────────────────────────

interface Overview {
  total_runs: number;
  total_tokens: number;
  total_executions: number;
  total_errors: number;
  total_artifacts: number;
  avg_health: number;
}

interface TimelineRow {
  week: string;
  run_count: number;
  token_count: number;
  error_count: number;
}

interface Trends {
  concept_usage: { concept: string; category: string; run_count: number }[];
  model_usage: {
    model: string;
    count: number;
    avg_tokens: number;
    avg_rounds: number;
  }[];
  error_types: {
    error_type: string;
    count: number;
    resolution_rate: number;
  }[];
}

interface ProjectRow {
  name: string;
  id: string;
  run_count: number;
  health_score: number | null;
  top_concepts: string[];
}

// ── Fetch helpers ──────────────────────────────────────────────────────────

const fetchOverview = async (): Promise<Overview> => {
  const { data } = await axios.get(`${API}/analytics/overview`, {
    headers: authHeaders(),
  });
  return data;
};

const fetchTimeline = async (): Promise<TimelineRow[]> => {
  const { data } = await axios.get(`${API}/analytics/timeline`, {
    headers: authHeaders(),
  });
  return data;
};

const fetchTrends = async (): Promise<Trends> => {
  const { data } = await axios.get(`${API}/analytics/trends`, {
    headers: authHeaders(),
  });
  return data;
};

const fetchProjects = async (): Promise<ProjectRow[]> => {
  const { data } = await axios.get(`${API}/analytics/projects`, {
    headers: authHeaders(),
  });
  return data;
};

// ── Helpers ────────────────────────────────────────────────────────────────

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const MODEL_COLORS = [
  "#6366f1",
  "#10b981",
  "#f97316",
  "#3b82f6",
  "#ec4899",
  "#eab308",
  "#14b8a6",
  "#d946ef",
];

const LIBRARY_COLORS = [
  "#10b981",
  "#06b6d4",
  "#8b5cf6",
  "#f97316",
  "#3b82f6",
  "#ec4899",
  "#eab308",
  "#14b8a6",
  "#d946ef",
  "#6366f1",
];

// ── KPI Card ───────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  sub,
  accent = "text-indigo-400",
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
      <p className="text-sm text-gray-400 mb-1">{label}</p>
      <p className={`text-3xl font-bold ${accent}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

// ── Chart tooltip ──────────────────────────────────────────────────────────

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm shadow-lg">
      <p className="text-gray-300 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>
          {p.name}: {formatNumber(p.value)}
        </p>
      ))}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate();

  const overview = useQuery({ queryKey: ["overview"], queryFn: fetchOverview });
  const timeline = useQuery({ queryKey: ["timeline"], queryFn: fetchTimeline });
  const trends = useQuery({ queryKey: ["trends"], queryFn: fetchTrends });
  const projects = useQuery({ queryKey: ["projects"], queryFn: fetchProjects });

  const o = overview.data;
  const tl = timeline.data ?? [];
  const tr = trends.data;
  const pj = projects.data ?? [];

  // Compute code success rate per week from timeline data
  const successRateData = tl.map((row) => ({
    week: row.week,
    success_rate:
      row.run_count > 0
        ? Math.round(
            ((row.run_count - row.error_count) / row.run_count) * 100
          )
        : 100,
  }));

  // Top libraries from concept_usage (filter category = library if available)
  const topLibraries = (tr?.concept_usage ?? []).slice(0, 10);

  // Model token usage
  const modelTokenData = (tr?.model_usage ?? []).map((m) => ({
    model: m.model.length > 20 ? m.model.slice(0, 18) + "..." : m.model,
    avg_tokens: Math.round(m.avg_tokens ?? 0),
    runs: m.count,
  }));

  const isLoading =
    overview.isLoading ||
    timeline.isLoading ||
    trends.isLoading ||
    projects.isLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-gray-400 text-lg animate-pulse">
          Loading dashboard...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6 lg:p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">
            <span className="text-indigo-400">Mnemo</span>
            <span className="text-green-400">DS</span>{" "}
            <span className="text-gray-300">Dashboard</span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Data Science agent analytics at a glance
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <KpiCard
          label="Total Runs"
          value={formatNumber(o?.total_runs ?? 0)}
          accent="text-indigo-400"
        />
        <KpiCard
          label="Code Executions"
          value={formatNumber(o?.total_executions ?? 0)}
          sub={`${formatNumber(o?.total_errors ?? 0)} errors`}
          accent="text-green-400"
        />
        <KpiCard
          label="Models / Artifacts"
          value={`${formatNumber(o?.total_artifacts ?? 0)}`}
          sub={`${formatNumber(o?.total_tokens ?? 0)} total tokens`}
          accent="text-cyan-400"
        />
        <KpiCard
          label="Avg Health"
          value={`${o?.avg_health ?? 0}%`}
          sub="across all runs"
          accent={
            (o?.avg_health ?? 0) >= 70
              ? "text-green-400"
              : (o?.avg_health ?? 0) >= 40
              ? "text-yellow-400"
              : "text-red-400"
          }
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* LLM Token Usage by Model */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
          <h3 className="text-sm font-medium text-gray-400 mb-4">
            LLM Token Usage by Model
          </h3>
          {modelTokenData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={modelTokenData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis
                  dataKey="model"
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  angle={-20}
                  textAnchor="end"
                  height={60}
                />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="avg_tokens" name="Avg Tokens" radius={[4, 4, 0, 0]}>
                  {modelTokenData.map((_, i) => (
                    <Cell
                      key={i}
                      fill={MODEL_COLORS[i % MODEL_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-gray-600">
              No model data yet
            </div>
          )}
        </div>

        {/* Code Success Rate over Time */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
          <h3 className="text-sm font-medium text-gray-400 mb-4">
            Code Success Rate Over Time
          </h3>
          {successRateData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={successRateData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis
                  dataKey="week"
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  angle={-20}
                  textAnchor="end"
                  height={60}
                />
                <YAxis
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  domain={[0, 100]}
                  unit="%"
                />
                <Tooltip content={<CustomTooltip />} />
                <Line
                  type="monotone"
                  dataKey="success_rate"
                  name="Success Rate"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "#10b981" }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-gray-600">
              No timeline data yet
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Top Libraries / Concepts */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
          <h3 className="text-sm font-medium text-gray-400 mb-4">
            Top Libraries & Concepts
          </h3>
          {topLibraries.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={topLibraries}
                layout="vertical"
                margin={{ left: 80 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis
                  type="number"
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="concept"
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  width={75}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar
                  dataKey="run_count"
                  name="Runs"
                  radius={[0, 4, 4, 0]}
                >
                  {topLibraries.map((_, i) => (
                    <Cell
                      key={i}
                      fill={LIBRARY_COLORS[i % LIBRARY_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-gray-600">
              No concept data yet
            </div>
          )}
        </div>

        {/* Recent Runs */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-gray-400">Recent Runs</h3>
            <button
              onClick={() => navigate("/runs")}
              className="text-xs text-indigo-400 hover:text-indigo-300 transition"
            >
              View all
            </button>
          </div>
          <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
            {pj.length > 0 ? (
              pj.slice(0, 8).map((p) => (
                <div
                  key={p.id ?? p.name}
                  className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg hover:bg-gray-800 transition cursor-pointer"
                  onClick={() => navigate(`/graph?project=${p.name}`)}
                >
                  <div>
                    <p className="text-sm font-medium text-gray-200">
                      {p.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {p.run_count} run{p.run_count !== 1 ? "s" : ""}
                      {p.top_concepts?.length
                        ? ` · ${p.top_concepts.slice(0, 3).join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    {p.health_score != null && (
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          p.health_score >= 70
                            ? "bg-green-900/40 text-green-400"
                            : p.health_score >= 40
                            ? "bg-yellow-900/40 text-yellow-400"
                            : "bg-red-900/40 text-red-400"
                        }`}
                      >
                        {p.health_score}%
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="h-[200px] flex items-center justify-center text-gray-600">
                No projects yet. Upload a run to get started.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
