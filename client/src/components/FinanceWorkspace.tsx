import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleDollarSign,
  Clock3,
  Download,
  LayoutDashboard,
  LogOut,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  Repeat2,
  Search,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  apiRequest,
  downloadTransactions,
  getAnalytics,
  getBudgets,
  getRecurringTransactions,
  getTransactions,
} from '../api'
import type {
  Analytics,
  AuthSession,
  Budget,
  BudgetList,
  Frequency,
  RecurringTransaction,
  Transaction,
  TransactionPage,
  TransactionType,
} from '../types'

const CashflowChart = lazy(() => import('./OverviewCharts').then((module) => ({ default: module.CashflowChart })))
const CategoryChart = lazy(() => import('./OverviewCharts').then((module) => ({ default: module.CategoryChart })))

type View = 'overview' | 'transactions' | 'budgets' | 'recurring'
type TransactionFilter = 'all' | TransactionType
type ModalState =
  | { kind: 'transaction'; item?: Transaction }
  | { kind: 'budget'; item?: Budget }
  | { kind: 'recurring' }
  | null

interface FinanceWorkspaceProps {
  session: AuthSession
  onSignOut: () => void
}

interface TransactionPayload {
  amount: number
  type: TransactionType
  category: string
  description: string
  date: string
}

const navigation: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'budgets', label: 'Budgets', icon: Target },
  { id: 'recurring', label: 'Recurring', icon: Repeat2 },
]

const chartColors = ['#28745f', '#99bd68', '#e3b15b', '#a8a2d0', '#e68e70', '#6f9da3']

const currency = import.meta.env.VITE_CURRENCY || 'USD'

function formatMoney(value: number) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(
    new Date(value),
  )
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7)
}

function localDateTimeInput(value?: string) {
  const date = value ? new Date(value) : new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function titleForView(view: View) {
  return {
    overview: 'Your overview',
    transactions: 'Transactions',
    budgets: 'Monthly budgets',
    recurring: 'Recurring payments',
  }[view]
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function sixMonthTrend(monthly: Analytics['monthly'], now = new Date()) {
  const byMonth = new Map(monthly.map((item) => [item.month, item]))
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1))
    const month = date.toISOString().slice(0, 7)
    return byMonth.get(month) ?? { month, income: 0, expenses: 0, balance: 0 }
  })
}

function AppModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-modal="true" className="modal-card" role="dialog" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">FINOVA WORKSPACE</span>
            <h2 id="modal-title">{title}</h2>
          </div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button">
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}

function TransactionModal({
  item,
  onClose,
  onSave,
}: {
  item?: Transaction
  onClose: () => void
  onSave: (payload: TransactionPayload) => Promise<void>
}) {
  const [amount, setAmount] = useState(item ? String(item.amount) : '')
  const [type, setType] = useState<TransactionType>(item?.type ?? 'expense')
  const [category, setCategory] = useState(item?.category ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [date, setDate] = useState(localDateTimeInput(item?.date))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave({
        amount: Number(amount),
        type,
        category: category.trim(),
        description: description.trim(),
        date: new Date(date).toISOString(),
      })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not save this transaction')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppModal title={item ? 'Edit transaction' : 'Add a transaction'} onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <div className="segmented-control" aria-label="Transaction type">
          <button
            className={type === 'expense' ? 'selected expense-choice' : ''}
            onClick={() => setType('expense')}
            type="button"
          >
            <ArrowUpRight size={16} /> Expense
          </button>
          <button
            className={type === 'income' ? 'selected income-choice' : ''}
            onClick={() => setType('income')}
            type="button"
          >
            <ArrowDownLeft size={16} /> Income
          </button>
        </div>
        <label className="field">
          <span>Amount</span>
          <div className="input-with-prefix">
            <span>{new Intl.NumberFormat(undefined, { style: 'currency', currency }).formatToParts(0).find((part) => part.type === 'currency')?.value}</span>
            <input
              min="0.01"
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              required
              step="0.01"
              type="number"
              value={amount}
            />
          </div>
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Category</span>
            <input
              maxLength={80}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="e.g. Groceries"
              required
              value={category}
            />
          </label>
          <label className="field">
            <span>Date and time</span>
            <input onChange={(event) => setDate(event.target.value)} required type="datetime-local" value={date} />
          </label>
        </div>
        <label className="field">
          <span>Note <small>Optional</small></span>
          <input
            maxLength={500}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Add a note"
            value={description}
          />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-actions">
          <button className="button button-quiet" onClick={onClose} type="button">Cancel</button>
          <button className="button button-primary" disabled={saving} type="submit">
            {saving ? 'Saving…' : item ? 'Save changes' : 'Save transaction'}
            {!saving && <Check size={16} />}
          </button>
        </div>
      </form>
    </AppModal>
  )
}

function BudgetModal({
  item,
  month,
  onClose,
  onSave,
}: {
  item?: Budget
  month: string
  onClose: () => void
  onSave: (payload: { category: string; amount: number; month: string }) => Promise<void>
}) {
  const [category, setCategory] = useState(item?.category ?? '')
  const [amount, setAmount] = useState(item ? String(item.amount) : '')
  const [period, setPeriod] = useState(month)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave({ category: category.trim(), amount: Number(amount), month: period })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not save this budget')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppModal title={item ? 'Edit monthly budget' : 'Set a monthly budget'} onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <label className="field">
          <span>Category</span>
          <input
            maxLength={80}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="e.g. Dining"
            required
            value={category}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Monthly limit</span>
            <input
              min="0.01"
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              required
              step="0.01"
              type="number"
              value={amount}
            />
          </label>
          <label className="field">
            <span>Month</span>
            <input onChange={(event) => setPeriod(event.target.value)} required type="month" value={period} />
          </label>
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-actions">
          <button className="button button-quiet" onClick={onClose} type="button">Cancel</button>
          <button className="button button-primary" disabled={saving} type="submit">
            {saving ? 'Saving…' : item ? 'Save changes' : 'Create budget'}
            {!saving && <Check size={16} />}
          </button>
        </div>
      </form>
    </AppModal>
  )
}

function RecurringModal({
  onClose,
  onSave,
}: {
  onClose: () => void
  onSave: (payload: {
    amount: number
    type: TransactionType
    category: string
    description: string
    frequency: Frequency
    startDate: string
    endDate: string | null
  }) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<TransactionType>('expense')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave({
        amount: Number(amount),
        type,
        category: category.trim(),
        description: description.trim(),
        frequency,
        startDate,
        endDate: endDate || null,
      })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not save this schedule')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppModal title="Create a recurring payment" onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <div className="segmented-control" aria-label="Recurring transaction type">
          <button className={type === 'expense' ? 'selected expense-choice' : ''} onClick={() => setType('expense')} type="button">
            <ArrowUpRight size={16} /> Expense
          </button>
          <button className={type === 'income' ? 'selected income-choice' : ''} onClick={() => setType('income')} type="button">
            <ArrowDownLeft size={16} /> Income
          </button>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Amount</span>
            <input min="0.01" onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required step="0.01" type="number" value={amount} />
          </label>
          <label className="field">
            <span>Category</span>
            <input maxLength={80} onChange={(event) => setCategory(event.target.value)} placeholder="e.g. Rent" required value={category} />
          </label>
        </div>
        <div className="form-grid form-grid-three">
          <label className="field">
            <span>Repeat</span>
            <select onChange={(event) => setFrequency(event.target.value as Frequency)} value={frequency}>
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
              <option value="yearly">Every year</option>
            </select>
          </label>
          <label className="field">
            <span>Starts</span>
            <input onChange={(event) => setStartDate(event.target.value)} required type="date" value={startDate} />
          </label>
          <label className="field">
            <span>Ends <small>Optional</small></span>
            <input onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
          </label>
        </div>
        <label className="field">
          <span>Note <small>Optional</small></span>
          <input maxLength={500} onChange={(event) => setDescription(event.target.value)} placeholder="Add a note" value={description} />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-actions">
          <button className="button button-quiet" onClick={onClose} type="button">Cancel</button>
          <button className="button button-primary" disabled={saving} type="submit">
            {saving ? 'Saving…' : 'Create schedule'}
            {!saving && <Check size={16} />}
          </button>
        </div>
      </form>
    </AppModal>
  )
}

export default function FinanceWorkspace({ session, onSignOut }: FinanceWorkspaceProps) {
  const [activeView, setActiveView] = useState<View>('overview')
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([])
  const [transactions, setTransactions] = useState<TransactionPage | null>(null)
  const [budgets, setBudgets] = useState<BudgetList | null>(null)
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([])
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [modal, setModal] = useState<ModalState>(null)
  const [transactionType, setTransactionType] = useState<TransactionFilter>('all')
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [budgetMonth, setBudgetMonth] = useState(currentMonth)

  const transactionQuery = useMemo(() => {
    const query = new URLSearchParams({ page: String(page), limit: '8' })
    if (search) query.set('search', search)
    if (transactionType !== 'all') query.set('type', transactionType)
    if (dateFrom) query.set('from', dateFrom)
    if (dateTo) query.set('to', dateTo)
    return query
  }, [dateFrom, dateTo, page, search, transactionType])

  const exportQuery = useMemo(() => {
    const query = new URLSearchParams()
    if (search) query.set('search', search)
    if (transactionType !== 'all') query.set('type', transactionType)
    if (dateFrom) query.set('from', dateFrom)
    if (dateTo) query.set('to', dateTo)
    return query
  }, [dateFrom, dateTo, search, transactionType])

  const requestKey = `${activeView}|${budgetMonth}|${transactionQuery.toString()}|${refreshKey}`
  const loading = loadedKey !== requestKey
  const [todayLabel] = useState(() => new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date()))

  useEffect(() => {
    let active = true

    async function loadView() {
      try {
        if (activeView === 'overview') {
          const now = new Date()
          const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1))
            .toISOString()
            .slice(0, 10)
          const trendQuery = new URLSearchParams({
            from,
            to: now.toISOString().slice(0, 10),
          })
          const [nextAnalytics, trend, latest] = await Promise.all([
            getAnalytics(),
            getAnalytics(trendQuery),
            getTransactions(new URLSearchParams({ page: '1', limit: '5' })),
          ])
          if (active) {
            setError('')
            setAnalytics({ ...nextAnalytics, monthly: sixMonthTrend(trend.monthly, now) })
            setRecentTransactions(latest.items)
          }
        } else if (activeView === 'transactions') {
          const result = await getTransactions(transactionQuery)
          if (active) {
            setError('')
            setTransactions(result)
          }
        } else if (activeView === 'budgets') {
          const result = await getBudgets(budgetMonth)
          if (active) {
            setError('')
            setBudgets(result)
          }
        } else {
          const result = await getRecurringTransactions()
          if (active) {
            setError('')
            setRecurring(result)
          }
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load your data')
      } finally {
        if (active) setLoadedKey(requestKey)
      }
    }

    void loadView()
    return () => { active = false }
  }, [activeView, budgetMonth, refreshKey, requestKey, transactionQuery])

  function openCreateModal() {
    if (activeView === 'budgets') setModal({ kind: 'budget' })
    else if (activeView === 'recurring') setModal({ kind: 'recurring' })
    else setModal({ kind: 'transaction' })
  }

  function showNotice(message: string) {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3500)
  }

  async function saveTransaction(payload: TransactionPayload, item?: Transaction) {
    await apiRequest<Transaction>(item ? `/transactions/${item._id}` : '/transactions', {
      method: item ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    })
    setModal(null)
    setRefreshKey((value) => value + 1)
    showNotice(item ? 'Transaction updated' : 'Transaction added')
  }

  async function removeTransaction(item: Transaction) {
    if (!window.confirm(`Delete the ${item.category} transaction?`)) return
    try {
      await apiRequest<void>(`/transactions/${item._id}`, { method: 'DELETE' })
      setRefreshKey((value) => value + 1)
      showNotice('Transaction deleted')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not delete transaction')
    }
  }

  async function saveBudget(payload: { category: string; amount: number; month: string }, item?: Budget) {
    await apiRequest<Budget>(item ? `/budgets/${item.id}` : '/budgets', {
      method: item ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    })
    setBudgetMonth(payload.month)
    setModal(null)
    setRefreshKey((value) => value + 1)
    showNotice(item ? 'Budget updated' : 'Budget created')
  }

  async function removeBudget(item: Budget) {
    if (!window.confirm(`Delete the ${item.category} budget?`)) return
    try {
      await apiRequest<void>(`/budgets/${item.id}`, { method: 'DELETE' })
      setRefreshKey((value) => value + 1)
      showNotice('Budget deleted')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not delete budget')
    }
  }

  async function saveRecurring(payload: {
    amount: number
    type: TransactionType
    category: string
    description: string
    frequency: Frequency
    startDate: string
    endDate: string | null
  }) {
    await apiRequest<RecurringTransaction>('/recurring', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setModal(null)
    setRefreshKey((value) => value + 1)
    showNotice('Recurring schedule created')
  }

  async function toggleRecurring(item: RecurringTransaction) {
    try {
      await apiRequest<RecurringTransaction>(`/recurring/${item._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !item.isActive }),
      })
      setRefreshKey((value) => value + 1)
      showNotice(item.isActive ? 'Schedule paused' : 'Schedule resumed')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update schedule')
    }
  }

  async function removeRecurring(item: RecurringTransaction) {
    if (!window.confirm(`Delete the ${item.category} recurring schedule?`)) return
    try {
      await apiRequest<void>(`/recurring/${item._id}`, { method: 'DELETE' })
      setRefreshKey((value) => value + 1)
      showNotice('Recurring schedule deleted')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not delete schedule')
    }
  }

  async function exportCsv() {
    try {
      await downloadTransactions(exportQuery)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not export transactions')
    }
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setSearch(searchText.trim())
  }

  const pageActionLabel = activeView === 'budgets'
    ? 'New budget'
    : activeView === 'recurring'
      ? 'New schedule'
      : 'Add transaction'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a aria-label="Finova home" className="brand-lockup sidebar-brand" href="#" onClick={(event) => {
          event.preventDefault()
          setActiveView('overview')
        }}>
          <span className="brand-symbol"><WalletCardsIcon /></span>
          <span>Finova</span>
        </a>

        <div className="sidebar-section-label">MENU</div>
        <nav aria-label="Main navigation" className="sidebar-nav">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              aria-current={activeView === id ? 'page' : undefined}
              aria-label={label}
              className={activeView === id ? 'nav-item active' : 'nav-item'}
              key={id}
              onClick={() => { setActiveView(id); setError('') }}
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'recurring' && recurring.some((item) => item.isActive) && (
                <span className="nav-indicator" aria-label="Active schedules" />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-icon"><BarChart3 size={17} /></div>
            <strong>Small steps add up</strong>
            <p>A little clarity today goes a long way.</p>
          </div>
          <div className="profile-row">
            <span className="avatar">{initials(session.user.name)}</span>
            <span className="profile-copy">
              <strong>{session.user.name}</strong>
              <small>Personal account</small>
            </span>
            <button aria-label="Sign out" className="sidebar-logout" onClick={onSignOut} title="Sign out" type="button">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{titleForView(activeView)}</strong></div>
          <div className="topbar-actions">
            <div className="today-pill"><CalendarDays size={15} />{todayLabel}</div>
            <span className="avatar avatar-small">{initials(session.user.name)}</span>
          </div>
        </header>

        <section className="page-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">{activeView === 'overview' ? greeting().toUpperCase() : 'YOUR MONEY, ORGANIZED'}</span>
              <h1>{activeView === 'overview' ? `${greeting()}, ${session.user.name.split(' ')[0]}` : titleForView(activeView)}</h1>
              <p>{activeView === 'overview'
                ? 'Here’s what’s happening with your finances.'
                : activeView === 'transactions'
                  ? 'Every in and out, in one clear timeline.'
                  : activeView === 'budgets'
                    ? 'Set a pace that feels right for your spending.'
                    : 'Keep the regular things on autopilot.'}</p>
            </div>
            <button className="button button-primary heading-action" onClick={openCreateModal} type="button">
              <Plus size={17} /> {pageActionLabel}
            </button>
          </div>

          {error && (
            <div className="inline-alert" role="alert">
              <CircleAlert size={18} />
              <span>{error}</span>
              <button aria-label="Dismiss error" onClick={() => setError('')} type="button"><X size={16} /></button>
            </div>
          )}
          {notice && <div className="toast-message"><Check size={16} />{notice}</div>}

          {loading && <div className="loading-line"><span /> Updating your workspace…</div>}

          {activeView === 'overview' && (
            <Overview
              analytics={analytics}
              onAddTransaction={() => setModal({ kind: 'transaction' })}
              recentTransactions={recentTransactions}
              setActiveView={setActiveView}
            />
          )}
          {activeView === 'transactions' && (
            <TransactionsView
              dateFrom={dateFrom}
              dateTo={dateTo}
              exportCsv={exportCsv}
              onAdd={() => setModal({ kind: 'transaction' })}
              onDelete={removeTransaction}
              onEdit={(item) => setModal({ kind: 'transaction', item })}
              onSearch={applySearch}
              page={page}
              searchText={searchText}
              setDateFrom={(value) => { setDateFrom(value); setPage(1) }}
              setDateTo={(value) => { setDateTo(value); setPage(1) }}
              setPage={setPage}
              setSearchText={setSearchText}
              setType={(value) => { setTransactionType(value); setPage(1) }}
              type={transactionType}
              transactions={transactions}
            />
          )}
          {activeView === 'budgets' && (
            <BudgetsView
              budgets={budgets}
              month={budgetMonth}
              onDelete={removeBudget}
              onEdit={(item) => setModal({ kind: 'budget', item })}
              onMonthChange={setBudgetMonth}
              onNew={() => setModal({ kind: 'budget' })}
            />
          )}
          {activeView === 'recurring' && (
            <RecurringView
              onDelete={removeRecurring}
              onNew={() => setModal({ kind: 'recurring' })}
              onToggle={toggleRecurring}
              recurring={recurring}
            />
          )}
        </section>
      </main>

      {modal?.kind === 'transaction' && (
        <TransactionModal
          item={modal.item}
          key={modal.item?._id ?? 'new-transaction'}
          onClose={() => setModal(null)}
          onSave={(payload) => saveTransaction(payload, modal.item)}
        />
      )}
      {modal?.kind === 'budget' && (
        <BudgetModal
          item={modal.item}
          key={modal.item?.id ?? 'new-budget'}
          month={budgetMonth}
          onClose={() => setModal(null)}
          onSave={(payload) => saveBudget(payload, modal.item)}
        />
      )}
      {modal?.kind === 'recurring' && (
        <RecurringModal onClose={() => setModal(null)} onSave={saveRecurring} />
      )}
    </div>
  )
}

function WalletCardsIcon() {
  return <Wallet size={21} strokeWidth={1.8} />
}

function MetricCard({
  label,
  amount,
  icon: Icon,
  accent,
  detail,
}: {
  label: string
  amount: number
  icon: LucideIcon
  accent: 'green' | 'orange' | 'sage' | 'blue'
  detail: string
}) {
  return (
    <article className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon ${accent}`}><Icon size={18} strokeWidth={1.8} /></span>
      </div>
      <strong className="metric-value">{formatMoney(amount)}</strong>
      <span className="metric-detail">{detail}</span>
    </article>
  )
}

function Overview({
  analytics,
  recentTransactions,
  onAddTransaction,
  setActiveView,
}: {
  analytics: Analytics | null
  recentTransactions: Transaction[]
  onAddTransaction: () => void
  setActiveView: (view: View) => void
}) {
  const summary = analytics?.totals
  const savingsRate = summary && summary.income > 0
    ? Math.round(((summary.income - summary.expenses) / summary.income) * 100)
    : 0
  const monthlyData = analytics?.monthly ?? []
  const categoryData = analytics?.expensesByCategory ?? []

  return (
    <div className="view-stack">
      <div className="metrics-grid">
        <MetricCard
          accent="green"
          amount={summary?.balance ?? 0}
          detail={`${summary?.transactionCount ?? 0} transactions this period`}
          icon={Wallet}
          label="Net balance"
        />
        <MetricCard
          accent="sage"
          amount={summary?.income ?? 0}
          detail="Money received this period"
          icon={TrendingUp}
          label="Total income"
        />
        <MetricCard
          accent="orange"
          amount={summary?.expenses ?? 0}
          detail="Money spent this period"
          icon={TrendingDown}
          label="Total spending"
        />
        <article className="metric-card savings-card">
          <div className="metric-top">
            <span>Savings rate</span>
            <span className="metric-icon blue"><PieChartIcon size={18} strokeWidth={1.8} /></span>
          </div>
          <strong className="metric-value">{savingsRate}%</strong>
          <div className="savings-track"><span style={{ width: `${Math.max(0, Math.min(savingsRate, 100))}%` }} /></div>
          <span className="metric-detail">Of this month’s income saved</span>
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">YOUR MONEY FLOW</span>
              <h2>Income & spending</h2>
            </div>
            <span className="panel-period"><CalendarDays size={14} /> Recent months</span>
          </div>
          {monthlyData.length > 0 ? (
            <Suspense fallback={<div className="chart-loading" />}>
              <CashflowChart monthlyData={monthlyData} />
            </Suspense>
          ) : (
            <ChartEmpty text="Add a transaction to start seeing your money flow." />
          )}
          <div className="chart-legend">
            <span><i className="legend-dot income-dot" />Income</span>
            <span><i className="legend-dot expense-dot" />Spending</span>
          </div>
        </section>

        <section className="panel category-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">WHERE IT GOES</span>
              <h2>Spending by category</h2>
            </div>
            <button aria-label="View all transactions" className="icon-button" onClick={() => setActiveView('transactions')} type="button">
              <ArrowRight size={17} />
            </button>
          </div>
          {categoryData.length > 0 ? (
            <>
              <div className="donut-wrap">
                <Suspense fallback={<div className="chart-loading chart-loading-donut" />}>
                  <CategoryChart categories={categoryData} />
                </Suspense>
                <div className="donut-center">
                  <span>Total spent</span>
                  <strong>{formatMoney(summary?.expenses ?? 0)}</strong>
                </div>
              </div>
              <div className="category-legend">
                {categoryData.slice(0, 4).map((item, index) => (
                  <div className="category-legend-row" key={item.category}>
                    <span><i className="legend-dot" style={{ backgroundColor: chartColors[index % chartColors.length] }} />{item.category}</span>
                    <strong>{formatMoney(item.amount)}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <ChartEmpty text="Your expense categories will show up here." compact />
          )}
        </section>
      </div>

      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">THE LATEST</span>
            <h2>Recent transactions</h2>
          </div>
          <button className="text-button" onClick={() => setActiveView('transactions')} type="button">
            See all <ArrowRight size={15} />
          </button>
        </div>
        {recentTransactions.length > 0 ? (
          <TransactionRows items={recentTransactions} compact />
        ) : (
          <EmptyState
            action="Add your first transaction"
            description="Once you add a transaction, it’ll appear here."
            onAction={onAddTransaction}
            title="A fresh start"
          />
        )}
      </section>
    </div>
  )
}

function ChartEmpty({ text, compact = false }: { text: string; compact?: boolean }) {
  return (
    <div className={compact ? 'chart-empty compact' : 'chart-empty'}>
      <span className="chart-empty-icon"><BarChart3 size={20} /></span>
      <p>{text}</p>
    </div>
  )
}

function EmptyState({
  title,
  description,
  action,
  onAction,
}: {
  title: string
  description: string
  action: string
  onAction: () => void
}) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon"><CircleDollarSign size={23} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      <button className="button button-secondary" onClick={onAction} type="button"><Plus size={16} />{action}</button>
    </div>
  )
}

function TransactionRows({ items, compact = false }: { items: Transaction[]; compact?: boolean }) {
  return (
    <div className={compact ? 'table-wrap compact-table' : 'table-wrap'}>
      <table className="data-table">
        <thead>
          <tr>
            <th>Transaction</th>
            <th>Date</th>
            <th>Type</th>
            <th className="align-right">Amount</th>
            {!compact && <th className="actions-column">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item._id}>
              <td>
                <div className="transaction-cell">
                  <span className={item.type === 'income' ? 'transaction-symbol income-symbol' : 'transaction-symbol expense-symbol'}>
                    {item.type === 'income' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                  </span>
                  <span className="transaction-copy">
                    <strong>{item.category}</strong>
                    <small>{item.description || (item.type === 'income' ? 'Income' : 'Expense')}</small>
                  </span>
                </div>
              </td>
              <td className="muted-cell">{formatDate(item.date)}</td>
              <td><span className={item.type === 'income' ? 'type-pill type-income' : 'type-pill type-expense'}>{item.type}</span></td>
              <td className={item.type === 'income' ? 'amount-cell positive align-right' : 'amount-cell align-right'}>
                {item.type === 'income' ? '+' : '−'}{formatMoney(item.amount)}
              </td>
              {!compact && <td className="actions-column"><span className="muted-cell">Manage from row</span></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TransactionsView({
  transactions,
  searchText,
  setSearchText,
  onSearch,
  type,
  setType,
  dateFrom,
  dateTo,
  setDateFrom,
  setDateTo,
  page,
  setPage,
  onEdit,
  onDelete,
  onAdd,
  exportCsv,
}: {
  transactions: TransactionPage | null
  searchText: string
  setSearchText: (value: string) => void
  onSearch: (event: FormEvent<HTMLFormElement>) => void
  type: TransactionFilter
  setType: (value: TransactionFilter) => void
  dateFrom: string
  dateTo: string
  setDateFrom: (value: string) => void
  setDateTo: (value: string) => void
  page: number
  setPage: (value: number) => void
  onEdit: (item: Transaction) => void
  onDelete: (item: Transaction) => void
  onAdd: () => void
  exportCsv: () => void
}) {
  return (
    <section className="panel transactions-panel">
      <div className="toolbar">
        <form className="search-form" onSubmit={onSearch}>
          <Search size={17} />
          <input aria-label="Search transactions" onChange={(event) => setSearchText(event.target.value)} placeholder="Search category or note" value={searchText} />
          <button aria-label="Apply search" type="submit"><ArrowRight size={16} /></button>
        </form>
        <div className="toolbar-filters">
          <label className="filter-select">
            <span className="sr-only">Filter by transaction type</span>
            <select onChange={(event) => setType(event.target.value as TransactionFilter)} value={type}>
              <option value="all">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expenses</option>
            </select>
          </label>
          <label className="date-filter">
            <span className="sr-only">From date</span>
            <input aria-label="From date" onChange={(event) => setDateFrom(event.target.value)} type="date" value={dateFrom} />
          </label>
          <label className="date-filter">
            <span className="sr-only">To date</span>
            <input aria-label="To date" onChange={(event) => setDateTo(event.target.value)} type="date" value={dateTo} />
          </label>
          <button className="button button-quiet export-button" onClick={exportCsv} type="button"><Download size={16} /> Export</button>
        </div>
      </div>

      {transactions?.items.length ? (
        <>
          <div className="table-wrap">
            <table className="data-table transactions-table">
              <thead>
                <tr>
                  <th>Transaction</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th className="align-right">Amount</th>
                  <th className="actions-column">Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <div className="transaction-cell">
                        <span className={item.type === 'income' ? 'transaction-symbol income-symbol' : 'transaction-symbol expense-symbol'}>
                          {item.type === 'income' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                        </span>
                        <span className="transaction-copy">
                          <strong>{item.category}</strong>
                          <small>{item.description || (item.type === 'income' ? 'Income' : 'Expense')}</small>
                        </span>
                      </div>
                    </td>
                    <td className="muted-cell">{formatDate(item.date)}</td>
                    <td><span className={item.type === 'income' ? 'type-pill type-income' : 'type-pill type-expense'}>{item.type}</span></td>
                    <td className={item.type === 'income' ? 'amount-cell positive align-right' : 'amount-cell align-right'}>
                      {item.type === 'income' ? '+' : '−'}{formatMoney(item.amount)}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button aria-label={`Edit ${item.category}`} className="icon-button" onClick={() => onEdit(item)} type="button"><Pencil size={15} /></button>
                        <button aria-label={`Delete ${item.category}`} className="icon-button danger-hover" onClick={() => onDelete(item)} type="button"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span>
              {transactions.pagination.total === 0
                ? 'No transactions'
                : `Showing ${(page - 1) * transactions.pagination.limit + 1}–${Math.min(page * transactions.pagination.limit, transactions.pagination.total)} of ${transactions.pagination.total}`}
            </span>
            <div className="pagination-actions">
              <button aria-label="Previous page" className="icon-button" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button"><ChevronLeft size={17} /></button>
              <span>Page {page} of {Math.max(1, transactions.pagination.totalPages)}</span>
              <button aria-label="Next page" className="icon-button" disabled={page >= transactions.pagination.totalPages} onClick={() => setPage(page + 1)} type="button"><ChevronRight size={17} /></button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          action="Add transaction"
          description="Try changing your filters or add a new transaction."
          onAction={onAdd}
          title="Nothing to show yet"
        />
      )}
    </section>
  )
}

function BudgetsView({
  budgets,
  month,
  onMonthChange,
  onEdit,
  onDelete,
  onNew,
}: {
  budgets: BudgetList | null
  month: string
  onMonthChange: (month: string) => void
  onEdit: (item: Budget) => void
  onDelete: (item: Budget) => void
  onNew: () => void
}) {
  return (
    <div className="view-stack">
      <div className="budget-summary-row">
        <div className="budget-period-copy">
          <span className="eyebrow">BUDGET PERIOD</span>
          <strong>{new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <span>Progress is based on your recorded expenses.</span>
        </div>
        <label className="month-picker">
          <CalendarDays size={16} />
          <span className="sr-only">Select budget month</span>
          <input onChange={(event) => onMonthChange(event.target.value)} type="month" value={month} />
        </label>
      </div>

      {budgets?.budgets.length ? (
        <div className="budget-grid">
          {budgets.budgets.map((budget, index) => {
            const progress = Math.min(Math.max(budget.percentUsed, 0), 100)
            return (
              <article className="panel budget-card" key={budget.id}>
                <div className="budget-card-top">
                  <span className={`budget-category-icon category-color-${index % 4}`}><Target size={18} /></span>
                  <div className="row-actions">
                    <button aria-label={`Edit ${budget.category} budget`} className="icon-button" onClick={() => onEdit(budget)} type="button"><Pencil size={15} /></button>
                    <button aria-label={`Delete ${budget.category} budget`} className="icon-button danger-hover" onClick={() => onDelete(budget)} type="button"><Trash2 size={15} /></button>
                  </div>
                </div>
                <h3>{budget.category}</h3>
                <div className="budget-values">
                  <strong>{formatMoney(budget.spent)}</strong>
                  <span>of {formatMoney(budget.amount)}</span>
                </div>
                <div aria-label={`${Math.round(budget.percentUsed)} percent used`} className={`progress-track ${budget.overBudget ? 'progress-over' : ''}`} role="progressbar" aria-valuenow={Math.min(Math.max(Math.round(budget.percentUsed), 0), 100)} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <div className="budget-card-bottom">
                  <span className={budget.overBudget ? 'over-budget-label' : ''}>
                    {budget.overBudget ? 'Over budget' : `${formatMoney(Math.max(0, budget.remaining))} left`}
                  </span>
                  <span>{Math.round(budget.percentUsed)}%</span>
                </div>
              </article>
            )
          })}
          <button className="budget-add-card" onClick={onNew} type="button">
            <span><Plus size={20} /></span>
            <strong>Add another category</strong>
            <small>Give your spending a little direction</small>
          </button>
        </div>
      ) : (
        <EmptyState
          action="Create a budget"
          description="Choose a category and monthly limit to keep spending on track."
          onAction={onNew}
          title="A plan that feels right"
        />
      )}
    </div>
  )
}

function RecurringView({
  recurring,
  onNew,
  onToggle,
  onDelete,
}: {
  recurring: RecurringTransaction[]
  onNew: () => void
  onToggle: (item: RecurringTransaction) => void
  onDelete: (item: RecurringTransaction) => void
}) {
  const activeItems = recurring.filter((item) => item.isActive)
  const monthlyTotal = activeItems.reduce((sum, item) => {
    if (item.type !== 'expense') return sum
    const multiplier = item.frequency === 'daily' ? 30 : item.frequency === 'weekly' ? 4.33 : item.frequency === 'yearly' ? 1 / 12 : 1
    return sum + item.amount * multiplier
  }, 0)

  return (
    <div className="view-stack">
      <section className="recurring-callout">
        <div className="recurring-callout-icon"><Repeat2 size={21} /></div>
        <div>
          <span className="eyebrow">ON AUTOPILOT</span>
          <h2>{activeItems.length} active {activeItems.length === 1 ? 'schedule' : 'schedules'}</h2>
          <p>About {formatMoney(monthlyTotal)} in recurring expenses each month</p>
        </div>
        <button className="button button-light" onClick={onNew} type="button"><Plus size={16} /> Add schedule</button>
      </section>

      {recurring.length > 0 ? (
        <section className="panel recurring-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">YOUR ROUTINE</span>
              <h2>Scheduled transactions</h2>
            </div>
            <span className="count-pill">{recurring.length} total</span>
          </div>
          <div className="recurring-list">
            {recurring.map((item) => (
              <article className="recurring-row" key={item._id}>
                <span className={item.type === 'income' ? 'transaction-symbol income-symbol' : 'transaction-symbol expense-symbol'}>
                  {item.type === 'income' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                </span>
                <div className="recurring-main">
                  <strong>{item.category}</strong>
                  <span>{item.description || `${item.frequency[0].toUpperCase()}${item.frequency.slice(1)} ${item.type}`}</span>
                </div>
                <div className="recurring-next">
                  <span><Clock3 size={14} /> Next run</span>
                  <strong>{formatDate(item.nextRunAt)}</strong>
                </div>
                <div className="recurring-amount">
                  <strong className={item.type === 'income' ? 'positive' : ''}>{item.type === 'income' ? '+' : '−'}{formatMoney(item.amount)}</strong>
                  <span>{item.frequency}</span>
                </div>
                <span className={item.isActive ? 'status-pill status-active' : 'status-pill status-paused'}>
                  <i />{item.isActive ? 'Active' : 'Paused'}
                </span>
                <div className="row-actions">
                  <button className="button button-small button-quiet" onClick={() => onToggle(item)} type="button">
                    {item.isActive ? 'Pause' : 'Resume'}
                  </button>
                  <button aria-label={`Delete ${item.category} schedule`} className="icon-button danger-hover" onClick={() => onDelete(item)} type="button"><Trash2 size={15} /></button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <EmptyState
          action="Create a schedule"
          description="Add a repeating expense or income and Finova will record each occurrence for you."
          onAction={onNew}
          title="Keep the regular things simple"
        />
      )}
    </div>
  )
}
