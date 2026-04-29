import { createContext, useContext, useState, type ReactNode } from 'react'

export interface User {
  name: string
  email: string
}

interface AuthCtx {
  user: User | null
  login: (email: string, password: string) => string | null
  signup: (name: string, email: string, password: string) => string | null
  logout: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

type StoredUsers = Record<string, { name: string; password: string }>

const USERS_KEY = 'tl_users'
const SESSION_KEY = 'tl_session'

function getUsers(): StoredUsers {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) ?? '{}') } catch { return {} }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') } catch { return null }
  })

  function login(email: string, password: string): string | null {
    const stored = getUsers()[email.toLowerCase()]
    if (!stored) return 'No account found with that email.'
    if (stored.password !== password) return 'Incorrect password.'
    const u: User = { name: stored.name, email: email.toLowerCase() }
    localStorage.setItem(SESSION_KEY, JSON.stringify(u))
    setUser(u)
    return null
  }

  function signup(name: string, email: string, password: string): string | null {
    const users = getUsers()
    const key = email.toLowerCase()
    if (users[key]) return 'An account with that email already exists.'
    users[key] = { name, password }
    localStorage.setItem(USERS_KEY, JSON.stringify(users))
    const u: User = { name, email: key }
    localStorage.setItem(SESSION_KEY, JSON.stringify(u))
    setUser(u)
    return null
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY)
    setUser(null)
  }

  return <Ctx.Provider value={{ user, login, signup, logout }}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
