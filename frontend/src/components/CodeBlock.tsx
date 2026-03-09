import React, { useState } from "react";

export interface CodeBlockProps {
  code: string;
  success: boolean;
  output?: string;
  error?: string;
  executionTime?: number;
}

const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  success,
  output,
  error,
  executionTime,
}) => {
  const [showOutput, setShowOutput] = useState(false);

  const hasExtra = !!(output || error);
  const borderColor = success ? "border-green-500" : "border-red-500";

  return (
    <div className="rounded-lg overflow-hidden">
      {/* Code section */}
      <div
        className={`bg-gray-800 rounded-lg p-4 font-mono text-sm overflow-x-auto border-l-4 ${borderColor}`}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between mb-3 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ${
              success
                ? "bg-green-900/40 text-green-400"
                : "bg-red-900/40 text-red-400"
            }`}
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                success ? "bg-green-400" : "bg-red-400"
              }`}
            />
            {success ? "Success" : "Failed"}
          </span>

          {executionTime !== undefined && (
            <span className="text-gray-500">{executionTime.toFixed(2)}s</span>
          )}
        </div>

        {/* Code content */}
        <pre className="text-gray-300 whitespace-pre-wrap break-words leading-relaxed">
          {code}
        </pre>
      </div>

      {/* Collapsible output / error */}
      {hasExtra && (
        <div className="mt-1">
          <button
            onClick={() => setShowOutput((prev) => !prev)}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors py-1.5 px-1"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`h-3.5 w-3.5 transition-transform ${showOutput ? "rotate-90" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
            {showOutput ? "Hide" : "Show"} output
          </button>

          {showOutput && (
            <div className="space-y-2 mt-1">
              {output && (
                <div className="bg-gray-850 bg-gray-900 border border-gray-800 rounded-lg p-3 font-mono text-xs">
                  <p className="text-gray-500 text-[10px] uppercase tracking-wider mb-1.5">
                    Output
                  </p>
                  <pre className="text-gray-400 whitespace-pre-wrap break-words">
                    {output}
                  </pre>
                </div>
              )}

              {error && (
                <div className="bg-red-950/30 border border-red-900/50 rounded-lg p-3 font-mono text-xs">
                  <p className="text-red-500 text-[10px] uppercase tracking-wider mb-1.5">
                    Error
                  </p>
                  <pre className="text-red-400 whitespace-pre-wrap break-words">
                    {error}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CodeBlock;
