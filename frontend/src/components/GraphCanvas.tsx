import React, { useEffect, useCallback, useState, useRef } from "react";
import {
  SigmaContainer,
  useLoadGraph,
  useRegisterEvents,
  useSigma,
} from "@react-sigma/core";
import "@react-sigma/core/lib/style.css";
import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import { Attributes } from "graphology-types";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface GraphNode {
  id: string;
  label: string;
  type?: string;
  color?: string;
  size?: number;
  x?: number;
  y?: number;
  [key: string]: unknown;
}

export interface GraphEdge {
  source: string;
  target: string;
  label?: string;
  color?: string;
  size?: number;
  [key: string]: unknown;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphCanvasProps {
  graphData: GraphData;
  onNodeClick?: (node: GraphNode) => void;
}

/* ------------------------------------------------------------------ */
/*  Internal: load graph data into graphology                          */
/* ------------------------------------------------------------------ */

const LoadGraph: React.FC<{ graphData: GraphData }> = ({ graphData }) => {
  const loadGraph = useLoadGraph();

  useEffect(() => {
    const graph = new Graph({ multi: true, type: "directed" });

    graphData.nodes.forEach((n) => {
      const { id, label, type, color, size, ...rest } = n;
      graph.addNode(id, {
        label: label ?? id,
        color: color ?? "#6366f1",
        size: size ?? 8,
        x: n.x ?? Math.random() * 100,
        y: n.y ?? Math.random() * 100,
        nodeType: type,
        ...rest,
      });
    });

    graphData.edges.forEach((e, idx) => {
      const key = `edge-${idx}`;
      if (graph.hasNode(e.source) && graph.hasNode(e.target)) {
        graph.addEdgeWithKey(key, e.source, e.target, {
          label: e.label ?? "",
          color: e.color ?? "#4b5563",
          size: e.size ?? 1,
        });
      }
    });

    loadGraph(graph);
  }, [graphData, loadGraph]);

  return null;
};

/* ------------------------------------------------------------------ */
/*  Internal: ForceAtlas2 layout runner                                */
/* ------------------------------------------------------------------ */

const ForceLayout: React.FC = () => {
  const sigma = useSigma();

  useEffect(() => {
    const graph = sigma.getGraph();
    if (graph.order === 0) return;

    const settings = forceAtlas2.inferSettings(graph);
    forceAtlas2.assign(graph, { settings, iterations: 100 });

    sigma.refresh();
  }, [sigma]);

  return null;
};

/* ------------------------------------------------------------------ */
/*  Internal: event wiring                                             */
/* ------------------------------------------------------------------ */

interface EventHandlerProps {
  graphData: GraphData;
  onNodeClick?: (node: GraphNode) => void;
}

const EventHandler: React.FC<EventHandlerProps> = ({
  graphData,
  onNodeClick,
}) => {
  const registerEvents = useRegisterEvents();
  const sigma = useSigma();

  useEffect(() => {
    registerEvents({
      clickNode: (event) => {
        if (!onNodeClick) return;
        const nodeId = event.node;
        const match = graphData.nodes.find((n) => n.id === nodeId);
        if (match) onNodeClick(match);
      },
      enterNode: () => {
        const container = sigma.getContainer();
        if (container) container.style.cursor = "pointer";
      },
      leaveNode: () => {
        const container = sigma.getContainer();
        if (container) container.style.cursor = "default";
      },
    });
  }, [registerEvents, sigma, graphData, onNodeClick]);

  return null;
};

/* ------------------------------------------------------------------ */
/*  Public component                                                   */
/* ------------------------------------------------------------------ */

const GraphCanvas: React.FC<GraphCanvasProps> = ({ graphData, onNodeClick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  }, []);

  useEffect(() => {
    const handler = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[500px] bg-gray-950 rounded-xl border border-gray-800 overflow-hidden"
    >
      <SigmaContainer
        style={{ width: "100%", height: "100%" }}
        settings={{
          defaultNodeColor: "#6366f1",
          defaultEdgeColor: "#4b5563",
          labelColor: { color: "#e5e7eb" },
          labelRenderedSizeThreshold: 6,
          renderEdgeLabels: true,
        }}
      >
        <LoadGraph graphData={graphData} />
        <ForceLayout />
        <EventHandler graphData={graphData} onNodeClick={onNodeClick} />
      </SigmaContainer>

      {/* Fullscreen toggle */}
      <button
        onClick={toggleFullscreen}
        className="absolute top-3 right-3 z-10 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg p-2 transition-colors"
        title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
      >
        {isFullscreen ? (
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
        ) : (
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
              d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 4h-4m4 0l-5-5"
            />
          </svg>
        )}
      </button>
    </div>
  );
};

export default GraphCanvas;
