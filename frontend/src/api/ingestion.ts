import api from './client'

export interface JobStatus {
  job_id: string
  file_name: string
  project_name: string
  status: string
  progress: number
  run_ids: string[]
  error_message: string | null
  created_at: string | null
  completed_at: string | null
}

export interface RunInfo {
  run_id: string
  project: string
  model: string
  status: string
  rounds: number
  tokens: number
  intent: string
  user_message: string
  started_at: string | null
  ended_at: string | null
  health_score: number
  error_count: number
  artifact_count: number
}

export const uploadFile = (file: File, projectName: string) => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('project_name', projectName)
  return api.post<{ job_id: string; status: string }>('/ingest/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((r) => r.data)
}

export const getJobStatus = (jobId: string) =>
  api.get<JobStatus>(`/ingest/jobs/${jobId}`).then((r) => r.data)

export const listRuns = () =>
  api.get<RunInfo[]>('/ingest/runs').then((r) => r.data)

export const deleteRun = (runId: string) =>
  api.delete(`/ingest/runs/${runId}`)
