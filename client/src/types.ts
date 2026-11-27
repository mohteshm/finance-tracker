export interface User {
  id: string
  name: string
  email: string
}

export interface AuthSession {
  token: string
  user: User
}

export type TransactionType = 'income' | 'expense'

export interface Transaction {
  _id: string
  amount: number
  type: TransactionType
  category: string
  description: string
  date: string
}

export interface TransactionPage {
  items: Transaction[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface Analytics {
  period: { from: string | null; to: string | null }
  totals: {
    income: number
    expenses: number
    balance: number
    transactionCount: number
  }
  expensesByCategory: { category: string; amount: number; count: number }[]
  monthly: { month: string; income: number; expenses: number; balance: number }[]
}

export interface Budget {
  id: string
  category: string
  amount: number
  spent: number
  remaining: number
  percentUsed: number
  overBudget: boolean
}

export interface BudgetList {
  month: string
  budgets: Budget[]
}

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly'

export interface RecurringTransaction {
  _id: string
  amount: number
  type: TransactionType
  category: string
  description: string
  frequency: Frequency
  startDate: string
  endDate: string | null
  nextRunAt: string
  isActive: boolean
}
