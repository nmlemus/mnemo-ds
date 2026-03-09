import React from "react";

export interface RunSidebarProps {
  /** Core run metadata */
  model: string;
  status: string;
  intent: string;
  totalTokens: number;
  totalRounds: number;

  /** Aggregate counts */
  roundCount: number;
  executionStats: {
    totalExecutions: number;
    successCount: number;
    failureCount: number;
    avgExecutionTime?: number;
  };
  errorCount: number;
  artifactCount: number;

  /** Optional plan progress (0-100) */
  planProgress?: number;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const statusColor = (status: string): string => {
  switch (status.toLowerCase()) {
    case "completed":
    case "success":
      return "text-green-400";
    case "running":
    case "in_progress":
      return "text-blue-400";
    case "failed":
    case "error":
      return "text-red-400";
    default:
      return "text-gray-400";
  }
};

const statusBadgeBg = (status: string): string => {
  switch (status.toLowerCase()) {
    case "completed":
    case "success":
      return "bg-green-900/40 border-green-700";
    case "running":
    case "in_progress":
      return "bg-blue-900/40 border-blue-700";
    case "failed":
    case "error":
      return "bg-red-900/40 border-red-700";
    default:
      return "bg-gray-800 border-gray-700";
  }
};

const SidebarStat: React.FC<{
  label: string;
  value: React.ReactNode;
  className?: string;
}> = ({ label, value, className }) => (
  <div className={className}>
    <p className="text-gray-500 text-xs uppercase tracking-wider">{label}</p>
    <p className="text-gray-200 text-sm font-medium mt-0.5">{value}</p>
  </div>
);

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const RunSidebar: React.FC<RunSidebarProps> = ({
  model,
  status,
  intent,
  totalTokens,
  totalRounds,
  roundCount,
  executionStats,
  errorCount,
  artifactCount,
  planProgress,
}) => {
  return (
    <aside className="w-72 shrink-0 bg-gray-900 border-r border-gray-800 h-full overflow-y-auto p-5 flex flex-col gap-5">
      {/* Status badge */}
      <div
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold ${statusBadgeBg(status)} ${statusColor(status)} self-start`}
      >
        <span className="relative flex h-2 w-2">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              status.toLowerCase() === "running" ||
              status.toLowerCase() === "in_progress"
                ? "bg-blue-400"
                : "bg-transparent"
            }`}
          />
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              status.toLowerCase() === "completed" ||
              status.toLowerCase() === "success"
                ? "bg-green-400"
                : status.toLowerCase() === "running" ||
                    status.toLowerCase() === "in_progress"
                  ? "bg-blue-400"
                  : status.toLowerCase() === "failed" ||
                      status.toLowerCase() === "error"
                    ? "bg-red-400"
                    : "bg-gray-400"
            }`}
          />
        </span>
        {status}
      </div>

      {/* Intent */}
      <div>
        <p className="text-gray-500 text-xs uppercase tracking-wider">Intent</p>
        <p className="text-gray-200 text-sm mt-0.5 leading-snug">{intent}</p>
      </div>

      <hr className="border-gray-800" />

      {/* Run info */}
      <SidebarStat label="Model" value={model} />
      <SidebarStat
        label="Total Tokens"
        value={totalTokens.toLocaleString()}
      />
      <SidebarStat label="Total Rounds" value={totalRounds} />
      <SidebarStat label="Round Count" value={roundCount} />

      <hr className="border-gray-800" />

      {/* Execution stats */}
      <div>
        <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
          Executions
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-gray-400 text-xs">Total</p>
            <p className="text-gray-200 font-medium">
              {executionStats.totalExecutions}
            </p>
          </div>
          <div>
            <p className="text-gray-400 text-xs">Success</p>
            <p className="text-green-400 font-medium">
              {executionStats.successCount}
            </p>
          </div>
          <div>
            <p className="text-gray-400 text-xs">Failed</p>
            <p className="text-red-400 font-medium">
              {executionStats.failureCount}
            </p>
          </div>
          {executionStats.avgExecutionTime !== undefined && (
            <div>
              <p className="text-gray-400 text-xs">Avg Time</p>
              <p className="text-gray-200 font-medium">
                {executionStats.avgExecutionTime.toFixed(1)}s
              </p>
            </div>
          )}
        </div>
      </div>

      <hr className="border-gray-800" />

      {/* Errors & artifacts */}
      <SidebarStat
        label="Errors"
        value={
          <span className={errorCount > 0 ? "text-red-400" : "text-gray-200"}>
            {errorCount}
          </span>
        }
      />
      <SidebarStat label="Artifacts" value={artifactCount} />

      {/* Plan progress */}
      {planProgress !== undefined && (
        <>
          <hr className="border-gray-800" />
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-gray-500 text-xs uppercase tracking-wider">
                Plan Progress
              </p>
              <p className="text-gray-300 text-xs font-medium">
                {planProgress}%
              </p>
            </div>
            <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${Math.min(100, Math.max(0, planProgress))}%`,
                  background:
                    planProgress >= 100
                      ? "#22c55e"
                      : "linear-gradient(90deg, #6366f1, #8b5cf6)",
                }}
              />
            </div>
          </div>
        </>
      )}
    </aside>
  );
};

export default RunSidebar;
