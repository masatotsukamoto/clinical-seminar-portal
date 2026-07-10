import { AUDIENCE_COLORS, THEME_ICONS, COST_STYLES, FORMAT_ICONS } from '../utils/constants'
import { generateIcs } from '../utils/ics'

function Badge({ children, className }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${className}`}>
      {children}
    </span>
  )
}

function formatDate(dateStr) {
  const d = new Date(dateStr)
  const month = d.getMonth() + 1
  const day = d.getDate()
  const weekdays = ['日', '月', '火', '水', '木', '金', '土']
  return { month, day, weekday: weekdays[d.getDay()] }
}

export default function SeminarCard({ seminar, onClick, highlighted, index = 0 }) {
  const { month, day, weekday } = formatDate(seminar.date)
  const isWeekend = weekday === '土' || weekday === '日'

  return (
    <div
      onClick={() => onClick(seminar)}
      style={{ animationDelay: `${index * 45}ms` }}
      className={`animate-fade-in-up group relative bg-white rounded-2xl border transition-all duration-300 cursor-pointer overflow-hidden
        ${highlighted
          ? 'border-indigo-400 ring-2 ring-indigo-100 shadow-lg'
          : 'border-slate-100 shadow-sm hover:border-indigo-200 hover:-translate-y-1 hover:shadow-xl'
        }
      `}
    >
      {/* Gradient top accent bar */}
      <div className={`h-1.5 w-full ${AUDIENCE_COLORS[seminar.targetAudience[0]]?.dot || 'bg-slate-300'}`} />

      <div className="p-5">
        {/* Header badges */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {seminar.targetAudience.map(a => (
            <Badge key={a} className={`${AUDIENCE_COLORS[a].bg} ${AUDIENCE_COLORS[a].text}`}>{a}</Badge>
          ))}
          <Badge className="bg-slate-100 text-slate-600">
            {THEME_ICONS[seminar.theme]} {seminar.theme}
          </Badge>
        </div>

        {/* Date + time + title row */}
        <div className="flex items-start gap-4 mb-4">
          {/* Date tile */}
          <div className={`flex-shrink-0 text-center rounded-xl px-3 py-2.5 min-w-[56px] shadow-sm
            ${isWeekend
              ? 'bg-rose-50 text-rose-600 border border-rose-100'
              : 'bg-indigo-50 text-indigo-700 border border-indigo-100'
            }`}>
            <div className="text-xs font-medium">{month}月</div>
            <div className="text-2xl font-bold leading-none">{day}</div>
            <div className="text-xs font-medium">{weekday}</div>
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-800 text-sm leading-snug line-clamp-2 tracking-tight group-hover:text-indigo-600 transition-colors duration-200">
              {seminar.title}
            </h3>
            <div className="flex flex-wrap gap-2 mt-2">
              <span className="flex items-center gap-1 text-xs text-slate-500">
                🕐 {seminar.startTime && seminar.endTime ? `${seminar.startTime}〜${seminar.endTime}` : '時刻未定'}
              </span>
              <span className="flex items-center gap-1 text-xs text-slate-500">
                {FORMAT_ICONS[seminar.format]} {seminar.format}
              </span>
            </div>
          </div>
        </div>

        {/* Cost + timeslot + attendee pills */}
        <div className="flex flex-wrap gap-2 mb-4">
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${COST_STYLES[seminar.cost]?.color || 'bg-gray-100 text-gray-600'}`}>
            {COST_STYLES[seminar.cost]?.label}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            {seminar.timeSlot}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
            {seminar.attendeeImage.slice(0, 2).join(' / ')}
          </span>
        </div>

        {/* Why candidate */}
        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-4">
          {seminar.whyCandidate}
        </p>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={e => { e.stopPropagation(); generateIcs(seminar) }}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-all duration-200 cursor-pointer"
          >
            📅 Outlook追加
          </button>
          <button
            onClick={e => { e.stopPropagation(); onClick(seminar) }}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition-all duration-200 cursor-pointer shadow-sm"
          >
            詳細を見る →
          </button>
        </div>
      </div>
    </div>
  )
}
