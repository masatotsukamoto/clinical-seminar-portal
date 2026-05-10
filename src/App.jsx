import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar as CalendarIcon, FlaskConical } from 'lucide-react'
import seminarsData from './data/seminars.json'
import RadialView from './components/RadialView'
import HoverPopup from './components/HoverPopup'
import FilterPanel from './components/FilterPanel'
import SeminarCard from './components/SeminarCard'
import DetailModal from './components/DetailModal'
import Calendar from './components/Calendar'
import { AUDIENCE_COLORS } from './utils/constants'

const DEFAULT_FILTERS = { audience: null, theme: null, cost: null, format: null }

export default function App() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [selected, setSelected] = useState(null)
  const [highlightDate, setHighlightDate] = useState(null)
  const [hovered, setHovered] = useState(null)
  const [mousePos, setMousePos] = useState(null)
  const [pinned, setPinned] = useState(false)
  const leaveTimer = useRef(null)
  const pinnedRef = useRef(false)

  useEffect(() => {
    pinnedRef.current = pinned
  }, [pinned])

  const handleHoverChange = (seminar) => {
    if (seminar) {
      if (leaveTimer.current) {
        clearTimeout(leaveTimer.current)
        leaveTimer.current = null
      }
      setHovered(seminar)
    } else {
      // ノードから抜けたら少し遅延してクリア（ポップアップに乗り移れるように）
      if (leaveTimer.current) clearTimeout(leaveTimer.current)
      leaveTimer.current = setTimeout(() => {
        if (!pinnedRef.current) setHovered(null)
      }, 150)
    }
  }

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
    <div className="min-h-screen" style={{ background: '#FAF7F0' }}>

      {/* ─────────────── ヘッダー ─────────────── */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200 sticky top-0 z-40">
        <div className="px-4 sm:px-8 h-[60px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, #5779A9 0%, #C99419 100%)' }}
              >
                <FlaskConical size={20} color="white" strokeWidth={1.8} />
              </div>
              <span className="text-base sm:text-lg font-extrabold tracking-tight" style={{ color: '#1F3556' }}>
                ClinSeminar
              </span>
            </div>
            <div className="hidden sm:block h-6 w-px bg-slate-200" />
            <span className="hidden sm:inline text-sm font-medium text-slate-600">
              来月・再来月の臨床試験セミナー
            </span>
          </div>

          <span
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold border shrink-0"
            style={{ background: '#EFF3F9', color: '#3F5C85', borderColor: '#C4D2E5' }}
          >
            <CalendarIcon size={14} strokeWidth={2} />
            {seminarsData.length}件掲載中
          </span>
        </div>
      </header>

      {/* ─────────────── メインエリア（インフォグラフィック） ─────────────── */}
      <RadialView
        seminars={seminarsData}
        onCardClick={setSelected}
        onHoverChange={handleHoverChange}
        hoveredId={hovered?.id}
        onMouseMove={setMousePos}
        onMouseLeave={() => handleHoverChange(null)}
      />

      {/* マウス追従ポップアップ */}
      <HoverPopup
        seminar={hovered}
        mousePos={mousePos}
        pinned={pinned}
        onPin={(p) => {
          if (p && leaveTimer.current) {
            clearTimeout(leaveTimer.current)
            leaveTimer.current = null
          }
          setPinned(p)
          if (!p) handleHoverChange(null)
        }}
        onClose={() => { setHovered(null); setPinned(false) }}
      />

      {/* ─────────────── 下部：凡例 + CTA ─────────────── */}
      <div className="relative px-4 sm:px-8 py-5" style={{ background: '#FAF7F0' }}>
        <div className="flex items-center justify-center mb-3.5">
          <div className="bg-white/85 backdrop-blur-sm rounded-2xl sm:rounded-full shadow-sm border border-slate-200/80 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-[11px] sm:text-xs max-w-full">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {['若手', '中堅', '管理職', '全員'].map(a => (
                <span key={a} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: AUDIENCE_COLORS[a].hex }} />
                  <span className="text-slate-600 font-medium">{AUDIENCE_COLORS[a].name}</span>
                </span>
              ))}
            </div>
            <div className="hidden sm:block h-4 w-px bg-slate-200" />
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              <span className="flex items-center gap-1.5">
                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">無料</span>
                <span className="text-slate-600">無料セミナー</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">有料</span>
                <span className="text-slate-600">有料セミナー</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-slate-50 text-slate-700 border border-slate-200">Web</span>
                <span className="text-slate-600">オンライン開催</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-center">
          <button
            onClick={() => document.getElementById('card-grid')?.scrollIntoView({ behavior: 'smooth' })}
            className="inline-flex items-center justify-center gap-2.5 px-5 sm:px-8 py-3.5 rounded-full text-white font-semibold text-sm shadow-lg transition-all hover:shadow-xl hover:-translate-y-0.5 max-w-full text-center"
            style={{ background: 'linear-gradient(135deg, #1F3556 0%, #2C4970 100%)' }}
          >
            <CalendarIcon size={16} strokeWidth={2} />
            気になるセミナーは詳細確認・Outlook追加へ
          </button>
        </div>
      </div>

      {/* ─────────────── スクロール後：詳細一覧 ─────────────── */}
      <div className="max-w-5xl mx-auto px-6 pt-12 pb-2">
        <div className="h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent mb-10" />
      </div>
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
