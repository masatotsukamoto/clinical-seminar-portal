import { AUDIENCE_COLORS } from '../utils/constants'

function getMonthDays(year, month) {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const days = []
  for (let i = 0; i < first.getDay(); i++) days.push(null)
  for (let d = 1; d <= last.getDate(); d++) days.push(d)
  return days
}

export default function Calendar({ seminars, onDateClick, highlightDate }) {
  const today = new Date()
  const months = [
    { year: today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear(), month: (today.getMonth() + 1) % 12 },
    { year: today.getMonth() >= 10 ? today.getFullYear() + 1 : today.getFullYear(), month: (today.getMonth() + 2) % 12 },
  ]

  const seminarsByDate = {}
  seminars.forEach(s => {
    if (!seminarsByDate[s.date]) seminarsByDate[s.date] = []
    seminarsByDate[s.date].push(s)
  })

  return (
    <div className="max-w-5xl mx-auto px-6 pb-8">
      <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">月間カレンダー</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {months.map(({ year, month }) => {
          const days = getMonthDays(year, month)
          const monthName = `${year}年${month + 1}月`
          return (
            <div key={monthName} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-700 mb-3 text-center">{monthName}</h3>
              <div className="grid grid-cols-7 gap-1 mb-1">
                {['日', '月', '火', '水', '木', '金', '土'].map((w, i) => (
                  <div key={w} className={`text-center text-xs font-medium py-1 ${i === 0 ? 'text-rose-400' : i === 6 ? 'text-blue-400' : 'text-slate-400'}`}>{w}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {days.map((day, i) => {
                  if (!day) return <div key={`empty-${i}`} />
                  const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                  const daySeminars = seminarsByDate[dateStr] || []
                  const isHighlighted = highlightDate === dateStr
                  const weekday = i % 7
                  return (
                    <button
                      key={day}
                      onClick={() => daySeminars.length > 0 && onDateClick(dateStr)}
                      className={`relative flex flex-col items-center rounded-xl py-1.5 transition-all duration-150
                        ${daySeminars.length > 0 ? 'cursor-pointer' : 'cursor-default'}
                        ${isHighlighted ? 'bg-indigo-100 ring-2 ring-indigo-300' : daySeminars.length > 0 ? 'hover:bg-slate-50' : ''}
                      `}
                    >
                      <span className={`text-xs font-medium ${weekday === 0 ? 'text-rose-500' : weekday === 6 ? 'text-blue-500' : 'text-slate-700'}`}>
                        {day}
                      </span>
                      {daySeminars.length > 0 && (
                        <div className="flex gap-0.5 mt-0.5 flex-wrap justify-center">
                          {daySeminars.slice(0, 3).map((s, j) => (
                            <span
                              key={j}
                              className={`w-1.5 h-1.5 rounded-full ${AUDIENCE_COLORS[s.targetAudience[0]]?.dot || 'bg-slate-400'}`}
                            />
                          ))}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-slate-400 mt-2 text-center">● のある日付をクリックするとセミナーをハイライト表示します</p>
    </div>
  )
}
