import { AUDIENCE_COLORS, THEME_ICONS, COST_STYLES, FORMAT_ICONS } from '../utils/constants'

function formatDateShort(dateStr) {
  const d = new Date(dateStr)
  const weekdays = ['日', '月', '火', '水', '木', '金', '土']
  return `${d.getMonth() + 1}/${d.getDate()}（${weekdays[d.getDay()]}）`
}

function Balloon({ seminar, floatIndex, onClick }) {
  const primaryAudience = seminar.targetAudience[0]
  const color = AUDIENCE_COLORS[primaryAudience]

  const floatDuration = 3.5 + (floatIndex % 3) * 0.7
  const floatDelay = floatIndex * 0.4

  return (
    <div
      className="flex flex-col items-center cursor-pointer group"
      style={{
        animationName: 'floatBalloon',
        animationDuration: `${floatDuration}s`,
        animationDelay: `${floatDelay}s`,
        animationTimingFunction: 'ease-in-out',
        animationIterationCount: 'infinite',
        animationFillMode: 'both',
      }}
      onClick={() => onClick(seminar)}
    >
      {/* Balloon body */}
      <div
        className={`relative w-44 rounded-3xl border-2 bg-white px-4 py-3
          shadow-md group-hover:shadow-xl group-hover:scale-105
          transition-all duration-300
          ${color.border}
        `}
      >
        {/* Cost + format pills */}
        <div className="flex items-center gap-1.5 mb-2">
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${COST_STYLES[seminar.cost]?.color}`}>
            {COST_STYLES[seminar.cost]?.label}
          </span>
          <span className="text-[11px] text-slate-400">{FORMAT_ICONS[seminar.format]}</span>
        </div>

        {/* Date */}
        <p className={`text-[11px] font-bold mb-1 ${color.text}`}>
          {formatDateShort(seminar.date)} {seminar.timeSlot}
        </p>

        {/* Title */}
        <p className="text-xs font-semibold text-slate-700 leading-snug line-clamp-3">
          {seminar.title}
        </p>

        {/* Theme */}
        <p className="mt-2 text-[10px] text-slate-400">
          {THEME_ICONS[seminar.theme]} {seminar.theme}
        </p>

        {/* Knot at bottom center */}
        <div className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 bg-white ${color.border}`} />
      </div>

      {/* String */}
      <div className="w-px bg-slate-300" style={{ height: '40px' }} />
    </div>
  )
}

const AUDIENCE_ORDER = ['若手', '中堅', '管理職', '全員']

export default function BubbleLanding({ seminars, onCardClick }) {
  const groups = AUDIENCE_ORDER.map(audience => ({
    audience,
    seminars: seminars.filter(s => s.targetAudience.includes(audience)),
  }))

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-end gap-6 px-6 pb-2 pt-4 min-w-max mx-auto"
        style={{ minHeight: 'calc(100vh - 80px)', alignItems: 'flex-end' }}>
        {groups.map(({ audience, seminars: groupSeminars }) => {
          const color = AUDIENCE_COLORS[audience]
          if (groupSeminars.length === 0) return null
          return (
            <div key={audience} className="flex flex-col items-center gap-4" style={{ width: '192px' }}>
              {/* Balloons (rendered top→bottom, so reversed so they "float up") */}
              <div className="flex flex-col gap-5 items-center">
                {groupSeminars.map((s, i) => (
                  <Balloon
                    key={s.id}
                    seminar={s}
                    floatIndex={i + AUDIENCE_ORDER.indexOf(audience) * 3}
                    onClick={onCardClick}
                  />
                ))}
              </div>

              {/* Ground label */}
              <div className={`mt-1 px-5 py-2 rounded-2xl text-sm font-bold border-2 ${color.bg} ${color.text} ${color.border}`}>
                {audience}向け
                <span className="ml-1.5 text-xs font-normal opacity-70">{groupSeminars.length}件</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
