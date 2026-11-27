import type {
  Analytics,
  AuthSession,
  BudgetList,
  RecurringTransaction,
  TransactionPage,
} from './types'

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')
const SESSION_KEY = 'finance-tracker-session'

function storedToken() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    return parsed.token || null
  } catch {
    return null
  }
}

function requestHeaders(init?: RequestInit) {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = storedToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  return headers
}

async function handleError(response: Response) {
  let message = `Request failed (${response.status})`
  try {
    const body = (await response.json()) as { message?: string }
    if (body.message) message = body.message
  } catch {
    // Keep the HTTP status message when the response is not JSON.
  }

  if (response.status === 401 && storedToken()) {
    window.dispatchEvent(new Event('finance-session-expired'))
  }
  throw new Error(message)
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: requestHeaders(init),
  })

  if (!response.ok) {
    await handleError(response)
  }
  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export function getAnalytics(query = new URLSearchParams()) {
  const suffix = query.toString()
  return apiRequest<Analytics>(`/transactions/analytics${suffix ? `?${suffix}` : ''}`)
}

export function getTransactions(query: URLSearchParams) {
  return apiRequest<TransactionPage>(`/transactions?${query.toString()}`)
}

export function getBudgets(month: string) {
  return apiRequest<BudgetList>(`/budgets?month=${encodeURIComponent(month)}`)
}

export function getRecurringTransactions() {
  return apiRequest<RecurringTransaction[]>('/recurring')
}

export async function downloadTransactions(query: URLSearchParams) {
  const response = await fetch(`${API_BASE}/transactions/export.csv?${query.toString()}`, {
    headers: requestHeaders(),
  })
  if (!response.ok) {
    await handleError(response)
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'transactions.csv'
  anchor.click()
  URL.revokeObjectURL(url)
}

export { SESSION_KEY }
