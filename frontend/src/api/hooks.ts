import api from './client'
import type { HookEvent } from '../hooks/useWebSocket'

export interface HookSession {
  session_id: string
  source_app: string
  event_count: number
  first_event: string | null
  last_event: string | null
}

export const getHookEvents = (params?: {
  limit?: number
  session_id?: string
  event_type?: string
}) => api.get<HookEvent[]>('/hooks/events', { params }).then((r) => r.data)

export const getHookSessions = () =>
  api.get<HookSession[]>('/hooks/sessions').then((r) => r.data)
