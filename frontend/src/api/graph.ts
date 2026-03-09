import api from './client'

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

export const getRunGraph = (runId: string, types?: string) =>
  api.get<GraphData>(`/graph/run/${runId}`, { params: { types } }).then((r) => r.data)

export const getProjectGraph = (projectName: string) =>
  api.get<GraphData>(`/graph/project/${projectName}`).then((r) => r.data)

export const getConceptSubgraph = (conceptName: string) =>
  api.get<GraphData>(`/graph/concept/${conceptName}`).then((r) => r.data)

export interface RoundTimeline {
  round_number: number
  round_id: string
  llm_calls: {
    id: string; model: string; tokens: number; latency_ms: number
    has_code: boolean; has_plan: boolean; has_answer: boolean
  }[]
  code_executions: {
    id: string; success: boolean; code: string; output: string
    error: string; images_count: number; execution_time_ms: number; code_lines: number
  }[]
  tool_calls: {
    id: string; tool_name: string; success: boolean; execution_time_ms: number
  }[]
  errors: { id: string; error_type: string; message: string }[]
  artifacts: { id: string; artifact_type: string; filename: string }[]
}

export interface RunTimelineData {
  run_id: string
  run_info: {
    user_message: string
    model: string
    intent: string
    status: string
    total_tokens: number
    plans: { id: string; total_steps: number; completed_steps: number; raw_text: string }[]
  }
  rounds: RoundTimeline[]
}

export const getRunTimeline = (runId: string) =>
  api.get<RunTimelineData>(`/graph/run/${runId}/timeline`).then((r) => r.data)
