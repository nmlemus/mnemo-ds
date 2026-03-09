import api from './client'

export interface User {
  id: string
  username: string
  email: string
}

export interface AuthResponse {
  token: string
  user: User
}

export const register = (data: { username: string; email: string; password: string }) =>
  api.post<AuthResponse>('/auth/register', data).then((r) => r.data)

export const login = (data: { email: string; password: string }) =>
  api.post<AuthResponse>('/auth/login', data).then((r) => r.data)

export const getMe = () =>
  api.get<User>('/auth/me').then((r) => r.data)
