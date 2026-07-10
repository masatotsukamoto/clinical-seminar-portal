import { useEffect } from 'react'
import { AUDIENCE_COLORS, THEME_ICONS, COST_STYLES, FORMAT_ICONS } from '../utils/constants'
import { generateIcs } from '../utils/ics'

function formatDateFull(dateStr, start, end) {
  const d = new Date(dateStr)
  const weekdays = ['日', '月', '火', '水', '木', '金', '土']
  const timeLabel = start && end ? `${start}〜${end}` : '時刻未定'
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${weekdays[d.getDay()]}）${timeLabel}`
}

export default function DetailModal({ seminar, onClose }) {
  useEffect(() => {
    const handler = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handler)
      document.body.style.overflow = ''
    }
  }, [onClose])

  if (!seminar) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className="relative bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header accent */}
        <div className={`h-1.5 w-full rounded-t-3xl sm:rounded-t-2xl ${AUDIENCE_COLORS[seminar.targetAudience[0]]?.dot || 'bg-slate-300'}`} />

        <div className="p-6">
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            ✕
          </button>

          {/* Badges */}
          <div className="flex flex-wrap gap-2 mb-4 pr-10">
            {seminar.targetAudience.map(a => (
              <span key={a} className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${AUDIENCE_COLORS[a].bg} ${AUDIENCE_COLORS[a].text}`}>
                {a}
              </span>
            ))}
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
              {THEME_ICONS[seminar.theme]} {seminar.theme}
            </span>
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-slate-800 leading-snug mb-5">{seminar.title}</h2>

          {/* Info grid */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            {[
              { label: '開催日時', value: formatDateFull(seminar.date, seminar.startTime, seminar.endTime) },
              { label: '形式', value: `${FORMAT_ICONS[seminar.format]} ${seminar.format}` },
              { label: '費用', value: seminar.costDetail },
              { label: '時間帯', value: seminar.timeSlot },
              { label: '主催', value: seminar.organizer },
              { label: '参加者イメージ', value: seminar.attendeeImage.join(' / ') },
            ].map(item => (
              <div key={item.label} className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-400 mb-0.5">{item.label}</p>
                <p className="text-sm font-medium text-slate-700">{item.value}</p>
              </div>
            ))}
          </div>

          {/* Why candidate */}
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">なぜ候補になるか</h3>
            <p className="text-sm text-slate-600 leading-relaxed bg-indigo-50 rounded-xl p-4">{seminar.whyCandidate}</p>
          </div>

          {/* What you learn */}
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">参加するとわかること</h3>
            <ul className="space-y-1.5">
              {seminar.whatYouLearn.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <span className="mt-0.5 w-5 h-5 flex-shrink-0 rounded-full bg-indigo-100 text-indigo-600 text-xs flex items-center justify-center font-bold">{i + 1}</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Notes */}
          {seminar.notes && (
            <div className="mb-6">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">注意点</h3>
              <p className="text-sm text-amber-700 bg-amber-50 rounded-xl p-3">⚠️ {seminar.notes}</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-2 border-t border-slate-100">
            <button
              onClick={() => generateIcs(seminar)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              📅 Outlookに追加
            </button>
            <a
              href={seminar.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
            >
              公式ページへ →
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
