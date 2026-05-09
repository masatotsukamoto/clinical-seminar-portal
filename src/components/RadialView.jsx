import { THEME_ICONS, COST_STYLES, FORMAT_ICONS } from '../utils/constants'

const AUDIENCE_COLOR = {
  '若手':   { hex: '#10b981', light: '#ecfdf5', border: '#6ee7b7' },
  '中堅':   { hex: '#3b82f6', light: '#eff6ff', border: '#93c5fd' },
  '管理職': { hex: '#8b5cf6', light: '#f5f3ff', border: '#c4b5fd' },
  '全員':   { hex: '#f59e0b', light: '#fffbeb', border: '#fcd34d' },
}

// 各クラスターの中心座標と、各カードのオフセット（単位：%）
// cx/cy = コンテナ幅・高さに対する %
// dx/dy = 中心からのオフセット（同じく %）
const CLUSTER_LAYOUT = [
  {
    audience: '若手',
    cx: 21, cy: 38,
    offsets: [
      { dx:  0,   dy: -19 },   // 上
      { dx: -12,  dy:  13 },   // 左下
      { dx:  12,  dy:  13 },   // 右下
    ],
  },
  {
    audience: '中堅',
    cx: 70, cy: 31,
    offsets: [
      { dx:  0,   dy: -19 },   // 上
      { dx:  13,  dy:  -8 },   // 右上
      { dx:  14,  dy:   9 },   // 右
      { dx:   1,  dy:  20 },   // 下
      { dx: -14,  dy:   6 },   // 左
    ],
  },
  {
    audience: '管理職',
    cx: 21, cy: 74,
    offsets: [
      { dx:  0,   dy: -18 },   // 上
      { dx: -12,  dy:  11 },   // 左下
      { dx:  12,  dy:  11 },   // 右下
    ],
  },
  {
    audience: '全員',
    cx: 69, cy: 72,
    offsets: [
      { dx:  14,  dy:  0 },    // 右
    ],
  },
]

function formatDate(dateStr) {
  const d = new Date(dateStr)
  const w = ['日','月','火','水','木','金','土'][d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）`
}

function SeminarChip({ seminar, onClick, color }) {
  return (
    <button
      onClick={() => onClick(seminar)}
      className="w-36 text-left bg-white rounded-2xl p-3 shadow-md
        hover:scale-[1.06] hover:shadow-xl transition-all duration-200
        focus:outline-none group"
      style={{ border: `2px solid ${color.border}` }}
    >
      {/* 費用 + 形式 */}
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className={`px-1.5 py-px rounded-full text-[9px] font-bold leading-tight ${COST_STYLES[seminar.cost]?.color}`}>
          {COST_STYLES[seminar.cost]?.label}
        </span>
        <span className="text-[10px] leading-none">{FORMAT_ICONS[seminar.format]}</span>
      </div>

      {/* 日付 + 時間帯 */}
      <p className="text-[10px] font-bold mb-1 leading-tight" style={{ color: color.hex }}>
        {formatDate(seminar.date)} {seminar.timeSlot}
      </p>

      {/* タイトル */}
      <p className="text-[10px] font-semibold text-slate-700 leading-snug line-clamp-3 mb-1.5">
        {seminar.title}
      </p>

      {/* テーマ */}
      <span className="inline-block px-1.5 py-px rounded-md text-[9px] leading-tight"
        style={{ background: color.light, color: color.hex }}>
        {THEME_ICONS[seminar.theme]} {seminar.theme}
      </span>

      {/* 得られること */}
      {seminar.whatYouLearn?.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-100">
          <p className="text-[8px] font-semibold text-slate-400 mb-1 uppercase tracking-wide">得られること</p>
          <ul className="space-y-0.5">
            {seminar.whatYouLearn.slice(0, 2).map((item, i) => (
              <li key={i} className="flex items-start gap-1 text-[9px] text-slate-500 leading-tight">
                <span className="mt-px shrink-0" style={{ color: color.hex }}>›</span>
                <span className="line-clamp-1">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </button>
  )
}

function CenterNode({ audience, count, color }) {
  return (
    <div
      className="rounded-2xl px-5 py-4 text-center shadow-lg select-none"
      style={{
        background: color.light,
        border: `2px solid ${color.border}`,
        color: color.hex,
        minWidth: '88px',
      }}
    >
      <p className="text-[10px] font-semibold opacity-80 mb-0.5">{audience}向け</p>
      <p className="text-4xl font-black leading-none">{count}</p>
      <p className="text-xs font-bold opacity-75 mt-0.5">選</p>
    </div>
  )
}

export default function RadialView({ seminars, onCardClick }) {
  const grouped = {}
  for (const { audience } of CLUSTER_LAYOUT) {
    grouped[audience] = seminars.filter(s => s.targetAudience.includes(audience))
  }

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{ height: 'calc(100vh - 60px)', minHeight: 560 }}
    >
      {/* 背景：カテゴリ別のやわらかいグラデーション */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: [
            'radial-gradient(ellipse 38% 45% at 21% 38%, #10b98112 0%, transparent 100%)',
            'radial-gradient(ellipse 40% 48% at 70% 31%, #3b82f612 0%, transparent 100%)',
            'radial-gradient(ellipse 36% 42% at 21% 74%, #8b5cf610 0%, transparent 100%)',
            'radial-gradient(ellipse 28% 35% at 69% 72%, #f59e0b0e 0%, transparent 100%)',
          ].join(', '),
        }}
      />

      {/* 薄いグリッド */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" opacity="0.035">
        <defs>
          <pattern id="rg" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#6366f1" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#rg)" />
      </svg>

      {/* 接続線 */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {CLUSTER_LAYOUT.map(({ audience, cx, cy, offsets }) => {
          const color = AUDIENCE_COLOR[audience]
          const sems = grouped[audience] || []
          return offsets.slice(0, sems.length).map((off, i) => (
            <line
              key={`${audience}-line-${i}`}
              x1={`${cx}%`} y1={`${cy}%`}
              x2={`${cx + off.dx}%`} y2={`${cy + off.dy}%`}
              stroke={color.hex}
              strokeWidth="1.5"
              strokeDasharray="5 4"
              opacity="0.22"
            />
          ))
        })}
      </svg>

      {/* クラスター本体 */}
      {CLUSTER_LAYOUT.map(({ audience, cx, cy, offsets }) => {
        const color = AUDIENCE_COLOR[audience]
        const sems = grouped[audience] || []
        if (sems.length === 0) return null

        return (
          <div key={audience}>
            {/* 中央ノード */}
            <div
              className="absolute z-20"
              style={{ left: `${cx}%`, top: `${cy}%`, transform: 'translate(-50%, -50%)' }}
            >
              <CenterNode audience={audience} count={sems.length} color={color} />
            </div>

            {/* カード */}
            {offsets.slice(0, sems.length).map((off, i) => (
              <div
                key={sems[i].id}
                className="absolute z-10 animate-fade-in-up"
                style={{
                  left: `${cx + off.dx}%`,
                  top: `${cy + off.dy}%`,
                  transform: 'translate(-50%, -50%)',
                  animationDelay: `${i * 80 + 100}ms`,
                }}
              >
                <SeminarChip seminar={sems[i]} onClick={onCardClick} color={color} />
              </div>
            ))}
          </div>
        )
      })}

      {/* 凡例 + スクロール誘導 */}
      <div className="absolute bottom-3 left-0 right-0 flex items-center justify-between px-5 pointer-events-none">
        <div className="flex items-center gap-3 text-[10px] text-slate-400">
          {[
            { label: '無料', cls: 'bg-green-300' },
            { label: '低額', cls: 'bg-sky-300' },
            { label: '有料', cls: 'bg-orange-300' },
            { label: '高額', cls: 'bg-red-300' },
            { label: 'Web 💻 / 現地 📍 / Hybrid 🔀', cls: null },
          ].map(({ label, cls }) => (
            <span key={label} className="flex items-center gap-1">
              {cls && <span className={`w-1.5 h-1.5 rounded-full ${cls}`} />}
              {label}
            </span>
          ))}
        </div>
        <span className="text-[10px] text-slate-400 flex items-center gap-1">
          カードをクリックで詳細・Outlook追加
          <span>↓ スクロールでカレンダー・一覧</span>
        </span>
      </div>
    </div>
  )
}
