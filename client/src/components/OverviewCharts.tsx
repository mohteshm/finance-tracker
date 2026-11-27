import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Analytics } from '../types'

const currency = import.meta.env.VITE_CURRENCY || 'USD'
const categoryColors = ['#28745f', '#99bd68', '#e3b15b', '#a8a2d0', '#e68e70', '#6f9da3']

function formatMoney(value: number) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value)
}

export function CashflowChart({ monthlyData }: { monthlyData: Analytics['monthly'] }) {
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={250}>
        <AreaChart data={monthlyData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="incomeFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#2b8069" stopOpacity={0.19} />
              <stop offset="100%" stopColor="#2b8069" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="expenseFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#e39a6f" stopOpacity={0.16} />
              <stop offset="100%" stopColor="#e39a6f" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#edf0eb" strokeDasharray="3 5" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="month"
            tick={{ fill: '#8a938c', fontSize: 11 }}
            tickFormatter={(value: string) => new Date(`${value}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short' })}
            tickLine={false}
          />
          <YAxis
            axisLine={false}
            tick={{ fill: '#8a938c', fontSize: 11 }}
            tickFormatter={(value: number) => `${Math.round(value / 1000)}k`}
            tickLine={false}
          />
          <Tooltip formatter={(value) => formatMoney(Number(value))} labelFormatter={(value) => String(value)} />
          <Area dataKey="income" fill="url(#incomeFill)" stroke="#28745f" strokeWidth={2.5} type="monotone" />
          <Area dataKey="expenses" fill="url(#expenseFill)" stroke="#df956c" strokeWidth={2.5} type="monotone" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryChart({
  categories,
}: {
  categories: Analytics['expensesByCategory']
}) {
  return (
    <ResponsiveContainer width="100%" height={190}>
      <PieChart>
        <Pie data={categories} dataKey="amount" innerRadius={58} outerRadius={80} paddingAngle={3} stroke="none">
          {categories.map((item, index) => (
            <Cell fill={categoryColors[index % categoryColors.length]} key={item.category} />
          ))}
        </Pie>
        <Tooltip formatter={(value) => formatMoney(Number(value))} />
      </PieChart>
    </ResponsiveContainer>
  )
}
