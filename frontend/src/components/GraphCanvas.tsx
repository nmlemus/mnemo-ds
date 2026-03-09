import { useEffect, useRef } from 'react'
import Graph from 'graphology'
import Sigma from 'sigma'

export interface GraphNode {
  id: string
  label: string
  type: string
  color: string
  size: number
  [key: string]: unknown
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  type: string
  label: string
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

interface GraphCanvasProps {
  data: GraphData | undefined
  onNodeClick: (node: GraphNode) => void
}

const NODE_TYPE_COLORS: Record<string, string> = {
  Run: '#6366f1',
  Round: '#8b5cf6',
  Message: '#3b82f6',
  LLMCall: '#f97316',
  CodeExecution: '#10b981',
  ToolCall: '#14b8a6',
  Plan: '#ec4899',
  PlanStep: '#ec4899',
  Artifact: '#eab308',
  Error: '#ef4444',
  Dataset: '#06b6d4',
  Model: '#d946ef',
  Concept: '#8b5cf6',
  Project: '#06b6d4',
}

export default function GraphCanvas({ data, onNodeClick }: GraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sigmaRef = useRef<Sigma | null>(null)

  useEffect(() => {
    if (!containerRef.current || !data) return

    // Clean up previous instance
    if (sigmaRef.current) {
      sigmaRef.current.kill()
      sigmaRef.current = null
    }

    const graph = new Graph()

    // Add nodes with circular layout
    const nodeCount = data.nodes.length
    data.nodes.forEach((node, i) => {
      const angle = (2 * Math.PI * i) / nodeCount
      const radius = Math.min(nodeCount * 2, 100)
      try {
        graph.addNode(node.id, {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
          size: node.size || 8,
          color: NODE_TYPE_COLORS[node.type] || node.color || '#94a3b8',
          label: node.label,
          nodeType: node.type,
        })
      } catch {
        // Node already exists
      }
    })

    // Add edges
    data.edges.forEach((edge) => {
      try {
        if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) {
          graph.addEdge(edge.source, edge.target, {
            type: 'arrow',
            size: 1,
            color: '#374151',
            label: edge.label,
          })
        }
      } catch {
        // Edge already exists
      }
    })

    const sigma = new Sigma(graph, containerRef.current, {
      renderLabels: true,
      labelRenderedSizeThreshold: 6,
      labelColor: { color: '#d1d5db' },
      defaultEdgeColor: '#374151',
      labelFont: 'Inter, system-ui, sans-serif',
      labelSize: 12,
    })

    sigma.on('clickNode', ({ node }) => {
      const attrs = graph.getNodeAttributes(node) as unknown as GraphNode
      onNodeClick({ ...attrs, id: node })
    })

    sigmaRef.current = sigma

    return () => {
      sigma.kill()
    }
  }, [data, onNodeClick])

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full bg-gray-950 rounded-lg" />
      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-gray-900/90 rounded-lg p-3 border border-gray-800">
        <p className="text-xs text-gray-500 mb-2 font-medium">Node Types</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {Object.entries(NODE_TYPE_COLORS).map(([type, color]) => (
            <div key={type} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
              <span className="text-xs text-gray-400">{type}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
