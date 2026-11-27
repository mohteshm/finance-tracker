import { useEffect, useState } from 'react'
import './App.css'
import AuthScreen from './components/AuthScreen'
import FinanceWorkspace from './components/FinanceWorkspace'
import { SESSION_KEY } from './api'
import type { AuthSession } from './types'

function readSession(): AuthSession | null {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY)
    if (!saved) return null
    const session = JSON.parse(saved) as AuthSession
    return session.token && session.user ? session : null
  } catch {
    return null
  }
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(readSession)

  useEffect(() => {
    function expireSession() {
      sessionStorage.removeItem(SESSION_KEY)
      setSession(null)
    }

    window.addEventListener('finance-session-expired', expireSession)
    return () => window.removeEventListener('finance-session-expired', expireSession)
  }, [])

  function signIn(nextSession: AuthSession) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
    setSession(nextSession)
  }

  function signOut() {
    sessionStorage.removeItem(SESSION_KEY)
    setSession(null)
  }

  if (!session) {
    return <AuthScreen onAuthenticated={signIn} />
  }

  return <FinanceWorkspace session={session} onSignOut={signOut} />
}
