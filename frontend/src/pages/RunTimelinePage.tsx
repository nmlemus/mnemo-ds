import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getRunTimeline } from '../api/graph'
import CodeBlock from '../components/CodeBlock'

export default function RunTimelinePage() {
  const { runId } = useParams<{ runId: string }>()

  const { data, isLoading, error } = useQuery({
    queryKey: ['run-timeline', runId],
    queryFn: () => getRunTimeline(runId!),
    enabled: !!runId,
  })

  if (isLoading) return <div className="text-gray-400">Loading run timeline...</div>
  if (error) return <div className="text-red-400">Error loading timeline</div>
  if (!data) return <div className="text-gray-400">No data</div>

  const { run_info, rounds } = data
  const plan = run_info.plans?.[run_info.plans.length - 1]
  const planProgress = plan ? (plan.total_steps > 0 ? (plan.completed_steps / plan.total_steps) * 100 : 0) : 0

  const totalExecs = rounds.reduce((s, r) => s + r.code_executions.filter(e => e).length, 0)
  const successExecs = rounds.reduce((s, r) => s + r.code_executions.filter(e => e?.success).length, 0)
  const totalErrors = rounds.reduce((s, r) => s + r.errors.filter(e => e).length, 0)
  const totalArtifacts = rounds.reduce((s, r) => s + r.artifacts.filter(a => a).length, 0)

  return (
    <div className="flex gap-6">
      {/* Sidebar */}
      <div className="w-72 shrink-0">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 sticky top-24 space-y-4">
          <h2 className="font-semibold text-lg">Run Details</h2>
          <div className="space-y-2 text-sm">
            <div><span className="text-gray-500">Model:</span> <span className="text-gray-200">{run_info.model || '—'}</span></div>
            <div><span className="text-gray-500">Intent:</span> <span className="text-gray-200">{run_info.intent || '—'}</span></div>
            <div><span className="text-gray-500">Status:</span>{' '}
              <span className={`px-2 py-0.5 rounded text-xs ${run_info.status === 'completed' ? 'bg-green-900/50 text-green-400' : 'bg-yellow-900/50 text-yellow-400'}`}>
                {run_info.status}
              </span>
            </div>
            <div><span className="text-gray-500">Tokens:</span> <span className="text-gray-200">{(run_info.total_tokens || 0).toLocaleString()}</span></div>
            <div><span className="text-gray-500">Rounds:</span> <span className="text-gray-200">{rounds.length}</span></div>
          </div>

          <div className="border-t border-gray-800 pt-3 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Executions</span><span>{totalExecs} ({successExecs} ok)</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Errors</span><span className="text-red-400">{totalErrors}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Artifacts</span><span className="text-yellow-400">{totalArtifacts}</span></div>
          </div>

          {plan && plan.total_steps > 0 && (
            <div className="border-t border-gray-800 pt-3">
              <div className="text-sm text-gray-500 mb-2">Plan: {plan.completed_steps}/{plan.total_steps} steps</div>
              <div className="w-full bg-gray-800 rounded-full h-2">
                <div className="bg-indigo-500 h-2 rounded-full transition-all" style={{ width: `${planProgress}%` }} />
              </div>
            </div>
          )}

          {/* Round quick jump */}
          <div className="border-t border-gray-800 pt-3">
            <div className="text-sm text-gray-500 mb-2">Rounds</div>
            <div className="flex flex-wrap gap-1">
              {rounds.map((r) => (
                <a key={r.round_number} href={`#round-${r.round_number}`}
                  className="w-8 h-8 flex items-center justify-center text-xs rounded bg-gray-800 hover:bg-gray-700 text-gray-400">
                  {r.round_number}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 space-y-4">
        {/* User message header */}
        {run_info.user_message && (
          <div className="bg-blue-950/30 border border-blue-800/50 rounded-xl p-4">
            <div className="text-xs text-blue-400 mb-1">User Request</div>
            <p className="text-gray-200">{run_info.user_message}</p>
          </div>
        )}

        {/* Rounds */}
        {rounds.map((round) => (
          <div key={round.round_number} id={`round-${round.round_number}`}
            className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <span className="bg-indigo-600/20 text-indigo-400 px-3 py-1 rounded-lg text-sm font-medium">
                Round {round.round_number}
              </span>
            </div>

            {/* LLM Calls */}
            {round.llm_calls.filter(Boolean).map((llm) => (
              <div key={llm.id} className="bg-gray-800/50 rounded-lg p-3 border-l-2 border-orange-500">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-orange-400 font-medium">LLM Call</span>
                  <span className="text-gray-500">{llm.model}</span>
                  <span className="text-gray-600">|</span>
                  <span className="text-gray-500">{llm.tokens.toLocaleString()} tokens</span>
                  <span className="text-gray-600">|</span>
                  <span className="text-gray-500">{llm.latency_ms}ms</span>
                  <div className="flex gap-1 ml-auto">
                    {llm.has_code && <span className="text-xs bg-green-900/40 text-green-400 px-1.5 py-0.5 rounded">code</span>}
                    {llm.has_plan && <span className="text-xs bg-purple-900/40 text-purple-400 px-1.5 py-0.5 rounded">plan</span>}
                    {llm.has_answer && <span className="text-xs bg-blue-900/40 text-blue-400 px-1.5 py-0.5 rounded">answer</span>}
                  </div>
                </div>
              </div>
            ))}

            {/* Code Executions */}
            {round.code_executions.filter(Boolean).map((ce) => (
              <CodeBlock
                key={ce.id}
                code={ce.code}
                success={ce.success}
                output={ce.output}
                error={ce.error}
                executionTime={ce.execution_time_ms}
              />
            ))}

            {/* Tool Calls */}
            {round.tool_calls.filter(Boolean).map((tc) => (
              <div key={tc.id} className={`rounded-lg p-3 border-l-2 text-sm ${tc.success ? 'border-teal-500 bg-teal-950/20' : 'border-red-500 bg-red-950/20'}`}>
                <span className="text-teal-400 font-medium">Tool: </span>
                <span className="text-gray-300">{tc.tool_name}</span>
                <span className={`ml-2 text-xs px-1.5 py-0.5 rounded ${tc.success ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'}`}>
                  {tc.success ? 'success' : 'failed'}
                </span>
                {tc.execution_time_ms > 0 && <span className="text-gray-500 ml-2">{tc.execution_time_ms}ms</span>}
              </div>
            ))}

            {/* Errors */}
            {round.errors.filter(Boolean).map((err) => (
              <div key={err.id} className="bg-red-950/20 border border-red-800/50 rounded-lg p-3">
                <div className="text-red-400 text-sm font-medium">{err.error_type}</div>
                <div className="text-red-300/70 text-sm mt-1">{err.message}</div>
              </div>
            ))}

            {/* Artifacts */}
            {round.artifacts.filter(Boolean).map((art) => (
              <div key={art.id} className="bg-yellow-950/20 border border-yellow-800/50 rounded-lg p-3 flex items-center gap-2">
                <span className="text-yellow-400 text-sm">Artifact:</span>
                <span className="text-gray-300 text-sm">{art.filename}</span>
                <span className="text-xs bg-yellow-900/40 text-yellow-400 px-1.5 py-0.5 rounded ml-auto">{art.artifact_type}</span>
              </div>
            ))}
          </div>
        ))}

        {rounds.length === 0 && (
          <div className="text-center text-gray-500 py-12">No round data available for this run.</div>
        )}
      </div>
    </div>
  )
}
