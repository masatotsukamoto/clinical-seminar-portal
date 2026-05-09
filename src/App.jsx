import { useState, useMemo } from 'react'
import seminarsData from './data/seminars.json'
import RadialView from './components/RadialView'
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

  const displayedSeminars = highlightDate
    ? filtered.filter(s => s.date === highlightDate)
    : filtered

  const handleDateClick = (dateStr) => {
    setHighlightDate(prev => prev === dateStr ? null : dateStr)
    setFilters(DEFAULT_FILTERS)
    setTimeout(() => {
      document.getElementById('card-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
  }

  return (
    <div className="min-h-screen" style={{ background: '#F8F8FC' }}>

      {/* ── ヘッダー ── */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-100 shadow-sm">
        <div className="px-6 h-[60px] flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-base font-extrabold tracking-tight text-indigo-600">🔬 ClinSeminar</span>
            <span className="hidden sm:block text-sm font-medium text-slate-500">
              来月・再来月の臨床試験セミナー
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-600 text-xs font-semibold px-3 py-1.5 rounded-full">
              <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-pulse" />
              {seminarsData.length}件掲載中
            </span>
          </div>
        </div>
      </header>

      {/* ── 1画面目：放射状ビュー ── */}
      <RadialView seminars={seminarsData} onCardClick={setSelected} />

      {/* ── スクロール後：カレンダー ── */}
      <div className="max-w-5xl mx-auto px-6 pt-12 pb-2">
        <div className="h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent mb-10" />
      </div>
      <Calendar
        seminars={seminarsData}
        onDateClick={handleDateClick}
        highlightDate={highlightDate}
      />

      {/* ── 絞り込み + カード一覧 ── */}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedSeminars.map((s, i) => (
              <SeminarCard
                key={s.id}
                seminar={s}
                onClick={setSelected}
                highlighted={highlightDate === s.date}
                index={i}
              />
            ))}
          </div>
        )}
      </div>

      {selected && <DetailModal seminar={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
