import { useState, useCallback, useEffect, useRef } from "react";
import { useDropzone } from "react-dropzone";
import axios from "axios";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ── Types ──────────────────────────────────────────────────────────────────

interface JobStatus {
  job_id: string;
  file_name: string;
  project_name: string;
  status: "queued" | "processing" | "completed" | "failed";
  progress: number | null;
  run_ids: string[];
  error_message: string | null;
  created_at: string | null;
  completed_at: string | null;
}

// ── Component ──────────────────────────────────────────────────────────────

export default function UploadPage() {
  const [projectName, setProjectName] = useState("Default");
  const [uploading, setUploading] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatus | null>(null);
  const [error, setError] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Poll job status
  useEffect(() => {
    if (!jobId) return;

    const poll = async () => {
      try {
        const { data } = await axios.get<JobStatus>(
          `${API}/ingest/jobs/${jobId}`,
          { headers: authHeaders() }
        );
        setJobStatus(data);

        if (data.status === "completed" || data.status === "failed") {
          if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
          }
        }
      } catch {
        // Silently retry
      }
    };

    poll();
    pollRef.current = setInterval(poll, 2000);

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [jobId]);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      if (!file.name.endsWith(".jsonl")) {
        setError("Only .jsonl files are accepted");
        return;
      }

      setError("");
      setUploading(true);
      setJobId(null);
      setJobStatus(null);

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("project_name", projectName);

        const { data } = await axios.post(`${API}/ingest/upload`, formData, {
          headers: {
            ...authHeaders(),
            "Content-Type": "multipart/form-data",
          },
        });

        setJobId(data.job_id);
      } catch (err: unknown) {
        if (axios.isAxiosError(err) && err.response?.data?.detail) {
          setError(err.response.data.detail);
        } else {
          setError("Upload failed. Please try again.");
        }
      } finally {
        setUploading(false);
      }
    },
    [projectName]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/jsonl": [".jsonl"] },
    maxFiles: 1,
    disabled: uploading,
  });

  const statusColor: Record<string, string> = {
    queued: "text-yellow-400",
    processing: "text-blue-400",
    completed: "text-green-400",
    failed: "text-red-400",
  };

  const reset = () => {
    setJobId(null);
    setJobStatus(null);
    setError("");
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6 lg:p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">
          <span className="text-indigo-400">Upload</span>{" "}
          <span className="text-gray-300">Run Logs</span>
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Upload DSAgent run logs (events.jsonl) to build knowledge graphs
        </p>
      </div>

      <div className="max-w-2xl mx-auto">
        {/* Project name */}
        <div className="mb-6">
          <label
            htmlFor="project"
            className="block text-sm font-medium text-gray-300 mb-2"
          >
            Project Name
          </label>
          <input
            id="project"
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
            placeholder="my-ds-project"
          />
        </div>

        {/* Drop zone */}
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition ${
            isDragActive
              ? "border-indigo-400 bg-indigo-900/10"
              : uploading
              ? "border-gray-700 bg-gray-900/50 cursor-not-allowed"
              : "border-gray-700 bg-gray-900 hover:border-gray-600 hover:bg-gray-900/80"
          }`}
        >
          <input {...getInputProps()} />

          <div className="mb-4">
            <svg
              className="mx-auto h-12 w-12 text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
          </div>

          {uploading ? (
            <p className="text-gray-400 animate-pulse">Uploading...</p>
          ) : isDragActive ? (
            <p className="text-indigo-300">Drop your events.jsonl file here</p>
          ) : (
            <>
              <p className="text-gray-300 mb-2">
                Drag & drop your{" "}
                <span className="text-indigo-400 font-medium">
                  events.jsonl
                </span>{" "}
                file here
              </p>
              <p className="text-xs text-gray-500">
                or click to browse. Accepts DSAgent run log files.
              </p>
            </>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="mt-4 p-3 bg-red-900/40 border border-red-800 rounded-lg text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* Instructions */}
        <div className="mt-6 bg-gray-900 border border-gray-800 rounded-xl p-6">
          <h3 className="text-sm font-medium text-gray-300 mb-3">
            How it works
          </h3>
          <ol className="text-sm text-gray-400 space-y-2 list-decimal list-inside">
            <li>
              Export your DSAgent run logs as an{" "}
              <code className="text-indigo-400 bg-gray-800 px-1.5 py-0.5 rounded">
                events.jsonl
              </code>{" "}
              file
            </li>
            <li>Upload the file above with a project name</li>
            <li>
              MnemoDS parses events, extracts entities (runs, rounds, code
              executions, artifacts, errors)
            </li>
            <li>
              A knowledge graph is built in Neo4j linking all entities with
              relationships
            </li>
            <li>
              Explore the graph, timeline, and analytics from the dashboard
            </li>
          </ol>
        </div>

        {/* Job Status */}
        {jobStatus && (
          <div className="mt-6 bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-gray-300">
                Ingestion Job
              </h3>
              <span
                className={`text-sm font-medium ${
                  statusColor[jobStatus.status] ?? "text-gray-400"
                }`}
              >
                {jobStatus.status.charAt(0).toUpperCase() +
                  jobStatus.status.slice(1)}
              </span>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">File</span>
                <span className="text-gray-300">{jobStatus.file_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Project</span>
                <span className="text-gray-300">{jobStatus.project_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Job ID</span>
                <span className="text-gray-400 font-mono text-xs">
                  {jobStatus.job_id}
                </span>
              </div>

              {/* Progress bar */}
              {jobStatus.progress != null && (
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>Progress</span>
                    <span>{jobStatus.progress}%</span>
                  </div>
                  <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        jobStatus.status === "failed"
                          ? "bg-red-500"
                          : jobStatus.status === "completed"
                          ? "bg-green-500"
                          : "bg-indigo-500"
                      }`}
                      style={{ width: `${jobStatus.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Run IDs */}
              {jobStatus.run_ids.length > 0 && (
                <div className="mt-3">
                  <p className="text-gray-500 mb-1">Extracted Runs</p>
                  <div className="flex flex-wrap gap-2">
                    {jobStatus.run_ids.map((rid) => (
                      <span
                        key={rid}
                        className="text-xs font-mono bg-indigo-900/30 text-indigo-300 px-2 py-1 rounded"
                      >
                        {rid}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Error */}
              {jobStatus.error_message && (
                <div className="mt-3 p-3 bg-red-900/30 border border-red-800 rounded-lg text-red-300 text-xs">
                  {jobStatus.error_message}
                </div>
              )}
            </div>

            {(jobStatus.status === "completed" ||
              jobStatus.status === "failed") && (
              <button
                onClick={reset}
                className="mt-4 w-full py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-medium rounded-lg transition"
              >
                Upload Another File
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
