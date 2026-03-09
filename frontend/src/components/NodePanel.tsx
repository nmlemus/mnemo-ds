import React from "react";

export interface GraphNode {
  id: string;
  label: string;
  type?: string;
  color?: string;
  size?: number;
  [key: string]: unknown;
}

export interface NodePanelProps {
  node: GraphNode | null;
  onClose: () => void;
}

/** Keys that are rendered in a dedicated section and not repeated in properties. */
const RESERVED_KEYS = new Set(["id", "label", "type", "color", "size", "x", "y"]);

const NodePanel: React.FC<NodePanelProps> = ({ node, onClose }) => {
  if (!node) return null;

  const extraProperties = Object.entries(node).filter(
    ([key]) => !RESERVED_KEYS.has(key),
  );

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-40"
        onClick={onClose}
      />

      {/* Slide-in panel */}
      <div className="fixed top-0 right-0 h-full w-96 max-w-full z-50 bg-gray-900 border-l border-gray-800 shadow-2xl flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
          <h2 className="text-gray-200 font-semibold text-lg truncate">
            {node.label}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-300 transition-colors p-1 -mr-1"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Node type badge */}
          {node.type && (
            <div>
              <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                Type
              </p>
              <span className="inline-block bg-indigo-900/40 text-indigo-400 border border-indigo-700 text-xs font-medium px-2.5 py-1 rounded-full">
                {node.type}
              </span>
            </div>
          )}

          {/* ID */}
          <div>
            <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
              ID
            </p>
            <p className="text-gray-300 text-sm font-mono break-all">
              {node.id}
            </p>
          </div>

          {/* Label */}
          <div>
            <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
              Label
            </p>
            <p className="text-gray-200 text-sm">{node.label}</p>
          </div>

          {/* Additional properties */}
          {extraProperties.length > 0 && (
            <>
              <hr className="border-gray-800" />
              <div>
                <p className="text-gray-500 text-xs uppercase tracking-wider mb-3">
                  Properties
                </p>
                <div className="space-y-3">
                  {extraProperties.map(([key, value]) => (
                    <div key={key}>
                      <p className="text-gray-500 text-xs">{key}</p>
                      <p className="text-gray-300 text-sm font-mono break-all mt-0.5">
                        {typeof value === "object"
                          ? JSON.stringify(value, null, 2)
                          : String(value)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Inline animation keyframes (works with Tailwind's JIT) */}
      <style>{`
        @keyframes slide-in-right {
          from {
            transform: translateX(100%);
          }
          to {
            transform: translateX(0);
          }
        }
        .animate-slide-in-right {
          animation: slide-in-right 0.25s ease-out;
        }
      `}</style>
    </>
  );
};

export default NodePanel;
