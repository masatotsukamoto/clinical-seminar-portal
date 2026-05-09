import { AUDIENCE_COLORS } from '../utils/constants'

export default function SummaryBar({ seminars, onFilter }) {
  const counts = {
    '若手': seminars.filter(s => s.targetAudience.includes('若手')).length,
    '中堅': seminars.filter(s => s.targetAudience.includes('中堅')).length,
    '管理職': seminars.filter(s => s.targetAudience.includes('管理職')).length,
    '無料': seminars.filter(s => s.cost === '無料').length,
    '夕方': seminars.filter(s => s.timeSlot === '夕方').length,
    'Web': seminars.filter(s => s.format === 'Web').length,
  }

  const items = [
    { label: '若手向け', value: counts['若手'], filter: { audience: '若手' }, color: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
    { label: '中堅向け', value: counts['中堅'], filter: { audience: '中堅' }, color: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' },
    { label: '管理職向け', value: counts['管理職'], filter: { audience: '管理職' }, color: 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100' },
    { label: '無料', value: counts['無料'], filter: { cost: '無料' }, color: 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' },
    { label: '夕方開催', value: counts['夕方'], filter: {}, color: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' },
    { label: 'Web開催', value: counts['Web'], filter: { format: 'Web' }, color: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' },
  ]

  return (
    <div className="max-w-5xl mx-auto px-6 py-6">
      <p className="text-xs font-medium text-slate-400 uppercase tracking-widest mb-3">クリックで絞り込み</p>
      <div className="flex flex-wrap gap-2">
        {items.map(item => (
          <button
            key={item.label}
            onClick={() => onFilter(item.filter)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium transition-all duration-150 cursor-pointer ${item.color}`}
          >
            <span className="text-lg font-bold">{item.value}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
