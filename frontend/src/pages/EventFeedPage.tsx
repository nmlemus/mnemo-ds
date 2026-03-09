import { useState } from 'react'
import { useWebSocket, type HookEvent } from '../hooks/useWebSocket'

const EVENT_COLORS: Record<string, string> = {
  AGENT_STARTED: 'border-cyan-500 bg-cyan-950/20',
  AGENT_FINISHED: 'border-gray-500 bg-gray-950/20',
  AGENT_ERROR: 'border-red-500 bg-red-950/20',
  ROUND_STARTED: 'border-indigo-500 bg-indigo-950/20',
  ROUND_FINISHED: 'border-indigo-500 bg-indigo-950/20',
  LLM_CALL_STARTED: 'border-orange-500 bg-orange-950/20',
  LLM_CALL_FINISHED: 'border-amber-500 bg-amber-950/20',
  CODE_EXECUTING: 'border-green-500 bg-green-950/20',
  CODE_SUCCESS: 'border-green-500 bg-green-950/20',
  CODE_FAILED: 'border-red-500 bg-red-950/20',
  PLAN_CREATED: 'border-purple-500 bg-purple-950/20',
  PLAN_UPDATED: 'border-purple-500 bg-purple-950/20',
  PLAN_STEP_COMPLETED: 'border-purple-500 bg-purple-950/20',
  TOOL_CALLING: 'border-teal-500 bg-teal-950/20',
  TOOL_SUCCESS: 'border-teal-500 bg-teal-950/20',
  TOOL_FAILED: 'border-red-500 bg-red-950/20',
  ANSWER_ACCEPTED: 'border-emerald-500 bg-emerald-950/20',
  ANSWER_REJECTED: 'border-yellow-500 bg-yellow-950/20',
  NOTEBOOK_SAVED: 'border-blue-500 bg-blue-950/20',
  THINKING: 'border-gray-500 bg-gray-950/20',
}

function getEventStyle(eventType: string): string {
  return EVENT_COLORS[eventType] || 'border-gray-600 bg-gray-950/20'
}

export default function EventFeedPage() {
  const { events, connected, clearEvents } = useWebSocket()
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')

  const filteredEvents = events.filter((e) => {
    if (filter && e.hook_event_type !== filter) return false
    if (search && !e.summary?.toLowerCase().includes(search.toLowerCase()) &&
        !e.hook_event_type.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const eventTypes = [...new Set(events.map((e) => e.hook_event_type))]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Live Events</h1>
          <div className={`w-3 h-3 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
          <span className="text-sm text-gray-500">{connected ? 'Connected' : 'Disconnected'}</span>
        </div>
        <div className="flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events..."
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-300 placeholder-gray-500"
          />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-300"
          >
            <option value="">All Types</option>
            {eventTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button onClick={clearEvents} className="bg-gray-800 hover:bg-gray-700 px-3 py-1.5 rounded-lg text-sm text-gray-400">
            Clear
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {filteredEvents.length === 0 ? (
          <div className="text-center text-gray-500 py-12">
            {events.length === 0 ? 'No events yet. Start a DSAgent run to see live events.' : 'No events match filters.'}
          </div>
        ) : (
          [...filteredEvents].reverse().map((event) => (
            <EventCard key={event.id} event={event} />
          ))
        )}
      </div>
    </div>
  )
}

function EventCard({ event }: { event: HookEvent }) {
  const [expanded, setExpanded] = useState(false)
  const style = getEventStyle(event.hook_event_type)
  const time = event.timestamp ? new Date(event.timestamp).toLocaleTimeString() : ''

  return (
    <div className={`border-l-2 rounded-lg p-3 cursor-pointer ${style}`} onClick={() => setExpanded(!expanded)}>
      <div className="flex items-center gap-3">
        <span className="text-xs font-mono text-gray-500 w-20">{time}</span>
        <span className="text-xs font-medium bg-gray-800 px-2 py-0.5 rounded text-gray-400">
          {event.hook_event_type}
        </span>
        {event.tool_name && <span className="text-xs text-gray-500">{event.tool_name}</span>}
        <span className="text-sm text-gray-300 flex-1 truncate">{event.summary}</span>
      </div>
      {expanded && event.payload && (
        <pre className="mt-2 text-xs text-gray-500 bg-gray-800 rounded p-2 overflow-x-auto max-h-48">
          {JSON.stringify(event.payload, null, 2)}
        </pre>
      )}
    </div>
  )
}
