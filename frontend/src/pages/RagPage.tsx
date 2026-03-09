import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryRag, type RagResponse } from '../api/rag'
import { getProjects } from '../api/analytics'

const SUGGESTED_QUERIES = [
  'What models were trained?',
  'Which runs had code execution errors?',
  'What libraries are most commonly used?',
  'Show runs with high accuracy metrics',
  'What datasets were used across runs?',
]

export default function RagPage() {
  const [query, setQuery] = useState('')
  const [projectId, setProjectId] = useState<string | undefined>()
  const [result, setResult] = useState<RagResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [showSources, setShowSources] = useState(false)

  const { data: projects } = useQuery({ queryKey: ['projects'], queryFn: getProjects })

  const handleQuery = async (q?: string) => {
    const queryText = q || query
    if (!queryText.trim()) return
    setLoading(true)
    setShowSources(false)
    try {
      const res = await queryRag({ query: queryText, project_id: projectId })
      setResult(res)
    } catch {
      setResult({ answer: 'Error querying the knowledge graph.', sources: [], cypher_used: '' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Ask about your DS Runs</h1>

      <div className="flex gap-3">
        <select
          value={projectId || ''}
          onChange={(e) => setProjectId(e.target.value || undefined)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300"
        >
          <option value="">All Projects</option>
          {projects?.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
      </div>

      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleQuery()}
          placeholder="Ask a question about your runs..."
          className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-gray-200 placeholder-gray-500"
        />
        <button
          onClick={() => handleQuery()}
          disabled={loading}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-6 py-3 rounded-lg text-sm font-medium transition-colors"
        >
          {loading ? 'Thinking...' : 'Ask'}
        </button>
      </div>

      {/* Suggested queries */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUERIES.map((sq) => (
          <button
            key={sq}
            onClick={() => { setQuery(sq); handleQuery(sq) }}
            className="text-xs bg-gray-800 hover:bg-gray-700 text-gray-400 px-3 py-1.5 rounded-lg transition-colors"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* Result */}
      {result && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
          <div className="prose prose-invert max-w-none text-gray-200 whitespace-pre-wrap">
            {result.answer}
          </div>

          {result.sources.length > 0 && (
            <div>
              <button
                onClick={() => setShowSources(!showSources)}
                className="text-sm text-indigo-400 hover:text-indigo-300"
              >
                {showSources ? 'Hide' : 'View'} Sources ({result.sources.length})
              </button>
              {showSources && (
                <div className="mt-3 space-y-2">
                  {result.sources.map((s, i) => (
                    <div key={i} className="bg-gray-800 rounded-lg p-3 text-sm">
                      <div className="flex gap-3 text-gray-500 mb-1">
                        <span>Run: {s.run_id}</span>
                        <span>Project: {s.project}</span>
                        <span>Score: {s.score.toFixed(3)}</span>
                      </div>
                      <div className="text-gray-300">{s.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
