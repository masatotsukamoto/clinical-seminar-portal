import { AUDIENCE_COLORS, THEME_ICONS, COST_STYLES, FORMAT_ICONS } from '../utils/constants'

function formatDateShort(dateStr) {
  const d = new Date(dateStr)
  const weekdays = ['日', '月', '火', '水', '木', '金', '土']
  return `${d.getMonth() + 1}/${d.getDate()}（${weekdays[d.getDay()]}）`
}

function MiniCard({ seminar, onClick, small }) {
  const color = AUDIENCE_COLORS[seminar.targetAudience[0]]
  return (
    <div
      onClick={e => { e.stopPropagation(); onClick(seminar) }}
      className={`bg-white rounded-2xl border-2 shadow-md cursor-pointer
        hover:scale-110 hover:shadow-xl hover:-translate-y-1
        transition-all duration-200 p-3
        ${color.border} ${small ? 'w-28' : 'w-36'}`}
    >
      <div className="flex items-center gap-1 mb-1.5">
        <span className={`px-1.5 py-px rounded-full font-bold ${small ? 'text-[8px]' : 'text-[9px]'} ${COST_STYLES[seminar.cost]?.color}`}>
          {COST_STYLES[seminar.cost]?.label}
        </span>
        <span className={`text-slate-400 ${small ? 'text-[8px]' : 'text-[9px]'}`}>{FORMAT_ICONS[seminar.format]}</span>
      </div>
      <p className={`font-bold mb-1 ${color.text} ${small ? 'text-[9px]' : 'text-[10px]'}`}>
        {formatDateShort(seminar.date)}
      </p>
      <p className={`font-semibold text-slate-700 leading-tight line-clamp-3 ${small ? 'text-[9px]' : 'text-[10px]'}`}>
        {seminar.title}
      </p>
      <p className={`mt-1.5 text-slate-400 ${small ? 'text-[8px]' : 'text-[9px]'}`}>
        {THEME_ICONS[seminar.theme]} {seminar.theme}
      </p>
    </div>
  )
}

// Draw spoke line from center to card using absolutely-positioned rotated div
function Spoke({ dx, dy, color }) {
  const len = Math.sqrt(dx * dx + dy * dy)
  const angle = Math.atan2(dy, dx) * (180 / Math.PI)
  return (
    <div
      className="absolute pointer-events-none origin-left"
      style={{
        left: '50%',
        top: '50%',
        width: `${len}px`,
        height: '1.5px',
        background: `linear-gradient(to right, ${color}80, ${color}20)`,
        transform: `translateY(-50%) rotate(${angle}deg)`,
      }}
    />
  )
}

const SPOKE_COLORS = {
  '若手': '#10b981',
  '中堅': '#3b82f6',
  '管理職': '#8b5cf6',
  '全員': '#f59e0b',
}

function Cluster({ audience, seminars, onCardClick, radiusPx }) {
  const color = AUDIENCE_COLORS[audience]
  const n = seminars.length
  if (n === 0) return null

  const small = n >= 5

  // Spread angles evenly starting from top (-90°)
  const positions = Array.from({ length: n }, (_, i) => {
    const deg = -90 + (360 / n) * i
    const rad = (deg * Math.PI) / 180
    return {
      dx: Math.round(radiusPx * Math.cos(rad)),
      dy: Math.round(radiusPx * Math.sin(rad)),
    }
  })

  return (
    <div className="relative" style={{ width: 0, height: 0 }}>
      {/* Spokes */}
      {positions.map((pos, i) => (
        <Spoke key={`spoke-${i}`} dx={pos.dx} dy={pos.dy} color={SPOKE_COLORS[audience]} />
      ))}

      {/* Halo */}
      <div
        className="absolute rounded-full blur-2xl pointer-events-none"
        style={{
          width: radiusPx * 0.7,
          height: radiusPx * 0.7,
          left: -radiusPx * 0.35,
          top: -radiusPx * 0.35,
          background: SPOKE_COLORS[audience] + '18',
        }}
      />

      {/* Center label */}
      <div
        className={`absolute z-20 -translate-x-1/2 -translate-y-1/2
          text-center px-4 py-3 rounded-2xl shadow-lg border-2
          ${color.bg} ${color.text} ${color.border}`}
        style={{ minWidth: '80px' }}
      >
        <div className="text-[10px] font-semibold opacity-70">{audience}向け</div>
        <div className="text-3xl font-black leading-none">{n}</div>
        <div className="text-[10px] font-semibold">選</div>
      </div>

      {/* Cards */}
      {positions.map((pos, i) => (
        <div
          key={seminars[i].id}
          className="absolute z-10"
          style={{
            left: pos.dx,
            top: pos.dy,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div
            className="animate-fade-in-up"
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <MiniCard seminar={seminars[i]} onClick={onCardClick} small={small} />
          </div>
        </div>
      ))}
    </div>
  )
}

// Cluster center positions as % of viewport (x, y)
const POSITIONS = [
  { audience: '若手',   cx: 22, cy: 38 },
  { audience: '中堅',   cx: 65, cy: 38 },
  { audience: '管理職', cx: 22, cy: 78 },
  { audience: '全員',   cx: 72, cy: 72 },
]

export default function RadialView({ seminars, onCardClick }) {
  const groups = POSITIONS.map(p => ({
    ...p,
    seminars: seminars.filter(s => s.targetAudience.includes(p.audience)),
  })).filter(g => g.seminars.length > 0)

  // radius: larger for fewer items so cards don't overlap
  function radius(n) {
    if (n <= 2) return 150
    if (n === 3) return 160
    if (n === 4) return 155
    return 170
  }

  return (
    <div
      className="relative overflow-hidden w-full"
      style={{ height: 'calc(100vh - 56px)' }}
    >
      {/* Subtle grid lines as background decoration */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.04]">
        <defs>
          <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#6366f1" strokeWidth="1"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
      </svg>

      {/* Cluster centers as % of viewport */}
      {groups.map(({ audience, cx, cy, seminars: grpSems }) => (
        <div
          key={audience}
          className="absolute"
          style={{ left: `${cx}%`, top: `${cy}%` }}
        >
          <Cluster
            audience={audience}
            seminars={grpSems}
            onCardClick={onCardClick}
            radiusPx={radius(grpSems.length)}
          />
        </div>
      ))}

      {/* Scroll hint */}
      <div className="absolute bottom-5 right-6 flex items-center gap-1.5 text-slate-400 text-xs animate-bounce">
        <span>スクロールでカレンダー・一覧</span>
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  )
}
