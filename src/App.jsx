import { useState, useMemo } from 'react'
import { Calendar as CalendarIcon, FlaskConical } from 'lucide-react'
import seminarsData from './data/seminars.json'
import RadialView from './components/RadialView'
import DetailPanel from './components/DetailPanel'
import FilterPanel from './components/FilterPanel'
import SeminarCard from './components/SeminarCard'
import DetailModal from './components/DetailModal'
import Calendar from './components/Calendar'
import { AUDIENCE_COLORS } from './utils/constants'

const DEFAULT_FILTERS = { audience: null, theme: null, cost: null, format: null }

// 初期表示で右側パネルに出すセミナー（モック完全再現：CRO管理）
const INITIAL_HOVERED_ID = 'sem-006'

export default function App() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [selected, setSelected] = useState(null)
  const [highlightDate, setHighlightDate] = useState(null)
  const [hovered, setHovered] = useState(
    seminarsData.find(s => s.id === INITIAL_HOVERED_ID) || seminarsData[0]
  )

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
      <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200/60 sticky top-0 z-50">
        <div className="px-8 h-[60px] flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* ロゴ：青ベース + 暖色アクセント */}
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, #5779A9 0%, #C99419 100%)' }}>
                <FlaskConical size={20} color="white" strokeWidth={1.8} />
              </div>
              <span className="text-lg font-extrabold tracking-tight" style={{ color: '#1F3556' }}>
                ClinSeminar
              </span>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <span className="text-sm font-medium text-slate-600">
              来月・再来月の臨床試験セミナー
            </span>
          </div>

          {/* 右上ステータスバッジ */}
          <span
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold border"
            style={{
              background: '#EFF3F9',
              color: '#3F5C85',
              borderColor: '#C4D2E5',
            }}
          >
            <CalendarIcon size={14} strokeWidth={2} />
            {seminarsData.length}件掲載中
          </span>
        </div>
      </header>

      {/* ─────────────── メインエリア（インフォグラフィック） ─────────────── */}
      <div className="relative">
        <RadialView
          seminars={seminarsData}
          onCardClick={setSelected}
          onHoverChange={setHovered}
          selectedId={hovered?.id}
        />

        {/* 右側ホバー詳細パネル */}
        <DetailPanel
          seminar={hovered}
          onClose={() => setHovered(null)}
          onOpenDetail={() => setSelected(hovered)}
        />
      </div>

      {/* ─────────────── 下部：凡例 + CTA ─────────────── */}
      <div className="relative px-8 pb-6 pt-3" style={{ background: '#FAF7F0' }}>
        {/* 凡例バー */}
        <div className="flex items-center justify-center mb-4">
          <div className="bg-white/80 backdrop-blur-sm rounded-full shadow-sm border border-slate-200/60 px-6 py-2.5 flex items-center gap-5 text-xs">
            {/* グループ色 */}
            <div className="flex items-center gap-3">
              {['若手', '中堅', '管理職', '全員'].map(a => (
                <span key={a} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: AUDIENCE_COLORS[a].hex }} />
                  <span className="text-slate-600 font-medium">{AUDIENCE_COLORS[a].name}</span>
                </span>
              ))}
            </div>
            <div className="h-4 w-px bg-slate-200" />
            {/* 種別 */}
            <div className="flex items-center gap-3">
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

        {/* メインCTA */}
        <div className="flex justify-center">
          <button
            onClick={() => {
              document.getElementById('card-grid')?.scrollIntoView({ behavior: 'smooth' })
            }}
            className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full text-white font-semibold text-sm shadow-lg transition-all hover:shadow-xl hover:-translate-y-0.5"
            style={{
              background: 'linear-gradient(135deg, #1F3556 0%, #2C4970 100%)',
            }}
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
