import api from './client'

export interface HelpMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface HelpResponse {
  answer: string
}

export const chatHelp = (data: { message: string; history: HelpMessage[] }) =>
  api.post<HelpResponse>('/help/chat', data).then((r) => r.data)
