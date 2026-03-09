import api from './client'

export interface Overview {
  total_runs: number
  total_tokens: number
  total_executions: number
  total_errors: number
  total_artifacts: number
  avg_health: number
}

export interface TimelineEntry {
  week: string
  run_count: number
  token_count: number
  error_count: number
}

export interface AgentHealth {
  code_success_rate: number
  plan_completion: number
  llm_efficiency: number
  error_recovery_rate: number
  artifact_production: number
  answer_quality: number
  overall_health: number
  total_runs: number
  total_executions: number
  total_errors: number
}

export interface ProjectInfo {
  id: string
  name: string
  run_count: number
  health_score: number
  top_concepts: string[]
}

export interface Trends {
  concept_usage: { concept: string; category: string; run_count: number }[]
  model_usage: { model: string; count: number; avg_tokens: number; avg_rounds: number }[]
  error_types: { error_type: string; count: number; resolution_rate: number }[]
}

export interface ConceptNetwork {
  nodes: { name: string; category: string; frequency: number; run_count: number }[]
  edges: { source: string; target: string; weight: number }[]
}

export interface ProjectComparison {
  project: string
  runs: number
  total_tokens: number
  avg_tokens_per_run: number
  total_errors: number
  total_executions: number
  code_success_rate: number
}

export const getOverview = () =>
  api.get<Overview>('/analytics/overview').then((r) => r.data)

export const getTimeline = () =>
  api.get<TimelineEntry[]>('/analytics/timeline').then((r) => r.data)

export const getAgentHealth = (project?: string) =>
  api.get<AgentHealth>('/analytics/agent-health', { params: { project } }).then((r) => r.data)

export const getProjects = () =>
  api.get<ProjectInfo[]>('/analytics/projects').then((r) => r.data)

export const getTrends = () =>
  api.get<Trends>('/analytics/trends').then((r) => r.data)

export const getConceptNetwork = () =>
  api.get<ConceptNetwork>('/analytics/concepts/network').then((r) => r.data)

export const compareProjects = () =>
  api.get<ProjectComparison[]>('/analytics/projects/compare').then((r) => r.data)
