import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getAgentHealth, getProjects } from '../api/analytics'
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts'

export default function AgentHealthPage() {
  const [project, setProject] = useState<string | undefined>()

  const { data: health, isLoading } = useQuery({
    queryKey: ['agent-health', project],
    queryFn: () => getAgentHealth(project),
  })

  const { data: projects } = useQuery({
    queryKey: ['projects'],
    queryFn: getProjects,
  })

  const radarData = health ? [
    { dimension: 'Code Success', value: health.code_success_rate * 100, fullMark: 100 },
    { dimension: 'Plan Completion', value: health.plan_completion * 100, fullMark: 100 },
    { dimension: 'LLM Efficiency', value: health.llm_efficiency * 100, fullMark: 100 },
    { dimension: 'Error Recovery', value: health.error_recovery_rate * 100, fullMark: 100 },
    { dimension: 'Artifacts', value: health.artifact_production * 100, fullMark: 100 },
    { dimension: 'Answer Quality', value: health.answer_quality * 100, fullMark: 100 },
  ] : []

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Agent Health</h1>
        <select
          value={project || ''}
          onChange={(e) => setProject(e.target.value || undefined)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300"
        >
          <option value="">All Projects</option>
          {projects?.map((p) => (
            <option key={p.id} value={p.name}>{p.name}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="text-gray-400">Loading health metrics...</div>
      ) : health ? (
        <>
          {/* Overall Score */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-8 text-center">
            <div className="text-6xl font-bold" style={{
              color: health.overall_health >= 70 ? '#10b981' : health.overall_health >= 40 ? '#f59e0b' : '#ef4444'
            }}>
              {health.overall_health}%
            </div>
            <div className="text-gray-500 mt-2">Overall Health Score</div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Radar Chart */}
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
              <h2 className="text-lg font-semibold mb-4">Health Dimensions</h2>
              <ResponsiveContainer width="100%" height={350}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#374151" />
                  <PolarAngleAxis dataKey="dimension" tick={{ fill: '#9ca3af', fontSize: 12 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#6b7280', fontSize: 10 }} />
                  <Radar name="Health" dataKey="value" stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* Dimension Details */}
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-semibold mb-4">Dimension Breakdown</h2>
              {[
                { label: 'Code Success Rate', value: health.code_success_rate, weight: '25%', color: 'bg-green-500' },
                { label: 'Plan Completion', value: health.plan_completion, weight: '20%', color: 'bg-purple-500' },
                { label: 'LLM Efficiency', value: health.llm_efficiency, weight: '15%', color: 'bg-orange-500' },
                { label: 'Error Recovery', value: health.error_recovery_rate, weight: '15%', color: 'bg-red-500' },
                { label: 'Artifact Production', value: health.artifact_production, weight: '15%', color: 'bg-yellow-500' },
                { label: 'Answer Quality', value: health.answer_quality, weight: '10%', color: 'bg-blue-500' },
              ].map((dim) => (
                <div key={dim.label}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-400">{dim.label}</span>
                    <span className="text-gray-300">{(dim.value * 100).toFixed(1)}% <span className="text-gray-600">({dim.weight})</span></span>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-2">
                    <div className={`${dim.color} h-2 rounded-full transition-all`} style={{ width: `${dim.value * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 text-center">
              <div className="text-2xl font-bold text-indigo-400">{health.total_runs}</div>
              <div className="text-gray-500 text-sm">Total Runs</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 text-center">
              <div className="text-2xl font-bold text-green-400">{health.total_executions}</div>
              <div className="text-gray-500 text-sm">Code Executions</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 text-center">
              <div className="text-2xl font-bold text-red-400">{health.total_errors}</div>
              <div className="text-gray-500 text-sm">Total Errors</div>
            </div>
          </div>
        </>
      ) : (
        <div className="text-gray-500 text-center py-12">No health data available. Upload some runs first.</div>
      )}
    </div>
  )
}
