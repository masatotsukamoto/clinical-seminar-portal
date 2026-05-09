import { useState, useMemo } from 'react'
import seminarsData from './data/seminars.json'
import Hero from './components/Hero'
import SummaryBar from './components/SummaryBar'
import FilterPanel from './components/FilterPanel'
import SeminarCard from './components/SeminarCard'
import DetailModal from './components/DetailModal'
import Calendar from './components/Calendar'

const DEFAULT_FILTERS = { audience: null, theme: null, cost: null, format: null }

export default function App() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [selected, setSelected] = useState(null)
  const [highlightDate, setHighlightDate] = useState(null)

  const filtered = useMemo(() => {
    return seminarsData.filter(s => {
      if (filters.audience && !s.targetAudience.includes(filters.audience)) return false
      if (filters.theme && s.theme !== filters.theme) return false
      if (filters.cost && s.cost !== filters.cost) return false
      if (filters.format && s.format !== filters.format) return false
      return true
    })
  }, [filters])

  const handleSummaryFilter = ({ audience, cost, format }) => {
    setFilters(prev => ({
      ...DEFAULT_FILTERS,
      ...(audience ? { audience } : {}),
      ...(cost ? { cost } : {}),
      ...(format ? { format } : {}),
    }))
    setHighlightDate(null)
  }

  const handleDateClick = (dateStr) => {
    setHighlightDate(prev => prev === dateStr ? null : dateStr)
    setFilters(DEFAULT_FILTERS)
    setTimeout(() => {
      document.getElementById('card-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
  }

  const displayedSeminars = highlightDate
    ? filtered.filter(s => s.date === highlightDate)
    : filtered

  return (
    <div className="min-h-screen bg-slate-50">
      <Hero total={seminarsData.length} />

      <SummaryBar seminars={seminarsData} onFilter={handleSummaryFilter} />

      <Calendar
        seminars={seminarsData}
        onDateClick={handleDateClick}
        highlightDate={highlightDate}
      />

      <FilterPanel filters={filters} onChange={f => { setFilters(f); setHighlightDate(null) }} />

      <div id="card-grid" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-slate-500">
            {highlightDate ? (
              <span>
                <button onClick={() => setHighlightDate(null)} className="text-indigo-500 hover:underline cursor-pointer mr-2">← 全件</button>
                {highlightDate} のセミナー
              </span>
            ) : (
              `${displayedSeminars.length}件を表示`
            )}
          </p>
        </div>

        {displayedSeminars.length === 0 ? (
          <div className="text-center py-20 text-slate-400">
            <div className="text-5xl mb-4">🔍</div>
            <p className="text-sm">条件に合うセミナーが見つかりません</p>
            <button
              onClick={() => { setFilters(DEFAULT_FILTERS); setHighlightDate(null) }}
              className="mt-3 text-indigo-500 text-sm hover:underline cursor-pointer"
            >
              絞り込みをリセット
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedSeminars.map(s => (
              <SeminarCard
                key={s.id}
                seminar={s}
                onClick={setSelected}
                highlighted={highlightDate === s.date}
              />
            ))}
          </div>
        )}
      </div>

      {selected && <DetailModal seminar={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
