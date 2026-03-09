import api from './client'

export interface RagSource {
  run_id: string
  project: string
  turn: number
  text: string
  score: number
}

export interface RagResponse {
  answer: string
  sources: RagSource[]
  cypher_used: string
}

export const queryRag = (data: { query: string; project_id?: string; top_k?: number }) =>
  api.post<RagResponse>('/rag/query', data).then((r) => r.data)
