import { useState } from 'react'
import { chatHelp, type HelpMessage } from '../api/help'

export default function HelpPage() {
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState<HelpMessage[]>([])
  const [loading, setLoading] = useState(false)

  const handleSend = async () => {
    if (!message.trim() || loading) return
    const userMsg: HelpMessage = { role: 'user', content: message }
    const newHistory = [...history, userMsg]
    setHistory(newHistory)
    setMessage('')
    setLoading(true)

    try {
      const res = await chatHelp({ message, history })
      setHistory([...newHistory, { role: 'assistant', content: res.answer }])
    } catch {
      setHistory([...newHistory, { role: 'assistant', content: 'Sorry, an error occurred.' }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Help</h1>

      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        {/* Chat messages */}
        <div className="h-[500px] overflow-y-auto p-4 space-y-4">
          {history.length === 0 && (
            <div className="text-center text-gray-500 py-12">
              <p className="text-lg mb-2">Ask anything about MnemoDS</p>
              <p className="text-sm">How to upload runs, interpret health metrics, use the graph explorer, etc.</p>
            </div>
          )}
          {history.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-lg p-3 text-sm ${
                msg.role === 'user'
                  ? 'bg-indigo-600/20 border border-indigo-800/50 text-gray-200'
                  : 'bg-gray-800 border border-gray-700 text-gray-300'
              }`}>
                <div className="whitespace-pre-wrap">{msg.content}</div>
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-gray-800 border border-gray-700 rounded-lg p-3 text-gray-500 text-sm">
                Thinking...
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="border-t border-gray-800 p-4 flex gap-2">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask a question..."
            className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-gray-200 placeholder-gray-500"
          />
          <button
            onClick={handleSend}
            disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  )
}
