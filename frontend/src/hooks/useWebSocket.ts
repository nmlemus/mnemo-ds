import { useEffect, useRef, useState, useCallback } from 'react'

export interface HookEvent {
  id: string
  source_app: string
  session_id: string | null
  hook_event_type: string
  tool_name: string | null
  summary: string | null
  model_name: string | null
  timestamp: string
  payload: Record<string, unknown> | null
}

interface UseWebSocketReturn {
  events: HookEvent[]
  connected: boolean
  error: string | null
  clearEvents: () => void
}

const WS_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8001')
  .replace(/^http/, 'ws')

export function useWebSocket(path: string = '/hooks/ws'): UseWebSocketReturn {
  const [events, setEvents] = useState<HookEvent[]>([])
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout>>()
  const reconnectAttempts = useRef(0)

  const clearEvents = useCallback(() => setEvents([]), [])

  useEffect(() => {
    let unmounted = false

    function connect() {
      if (unmounted) return
      const ws = new WebSocket(`${WS_URL}${path}`)
      wsRef.current = ws

      ws.onopen = () => {
        if (unmounted) return
        setConnected(true)
        setError(null)
        reconnectAttempts.current = 0
      }

      ws.onmessage = (evt) => {
        if (unmounted) return
        try {
          const data = JSON.parse(evt.data)
          if (data.type === 'initial_batch' && Array.isArray(data.events)) {
            setEvents(data.events)
          } else if (data.type === 'new_event' && data.event) {
            setEvents((prev) => [...prev, data.event])
          }
        } catch {
          // ignore
        }
      }

      ws.onclose = () => {
        if (unmounted) return
        setConnected(false)
        const delay = Math.min(1000 * 2 ** reconnectAttempts.current, 30000)
        reconnectAttempts.current++
        reconnectTimerRef.current = setTimeout(connect, delay)
      }

      ws.onerror = () => {
        if (unmounted) return
        setError('WebSocket connection error')
        ws.close()
      }
    }

    connect()
    return () => {
      unmounted = true
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
      if (wsRef.current) wsRef.current.close()
    }
  }, [path])

  return { events, connected, error, clearEvents }
}
