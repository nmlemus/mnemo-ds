import { create } from 'zustand'
import type { User } from '../api/auth'
import type { GraphNode } from '../api/graph'

interface AppState {
  user: User | null
  token: string | null
  setAuth: (user: User, token: string) => void
  logout: () => void

  activeProject: string | null
  setActiveProject: (project: string | null) => void

  selectedNode: GraphNode | null
  setSelectedNode: (node: GraphNode | null) => void

  activeRun: string | null
  setActiveRun: (runId: string | null) => void
}

export const useStore = create<AppState>((set) => ({
  user: null,
  token: localStorage.getItem('token'),
  setAuth: (user, token) => {
    localStorage.setItem('token', token)
    set({ user, token })
  },
  logout: () => {
    localStorage.removeItem('token')
    set({ user: null, token: null })
  },

  activeProject: null,
  setActiveProject: (project) => set({ activeProject: project }),

  selectedNode: null,
  setSelectedNode: (node) => set({ selectedNode: node }),

  activeRun: null,
  setActiveRun: (runId) => set({ activeRun: runId }),
}))
