import { AUDIENCES, THEMES, COSTS, FORMATS, THEME_ICONS, AUDIENCE_COLORS } from '../utils/constants'

function FilterChip({ label, active, onClick, colorClass }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-all duration-150 cursor-pointer ${
        active
          ? `${colorClass || 'bg-indigo-600 text-white border-indigo-600'} shadow-sm`
          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      {label}
    </button>
  )
}

export default function FilterPanel({ filters, onChange }) {
  const toggle = (key, value) => {
    const current = filters[key]
    onChange({ ...filters, [key]: current === value ? null : value })
  }

  const hasFilters = Object.values(filters).some(v => v !== null)

  return (
    <div className="max-w-5xl mx-auto px-6 pb-6">
      <div className="bg-white rounded-2xl border border-slate-100 p-5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-widest">絞り込み</h2>
          {hasFilters && (
            <button
              onClick={() => onChange({ audience: null, theme: null, cost: null, format: null })}
              className="text-xs text-indigo-500 hover:text-indigo-700 font-medium cursor-pointer"
            >
              リセット
            </button>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <p className="text-xs text-slate-400 mb-2 font-medium">対象者</p>
            <div className="flex flex-wrap gap-2">
              {AUDIENCES.map(a => (
                <FilterChip
                  key={a}
                  label={a}
                  active={filters.audience === a}
                  onClick={() => toggle('audience', a)}
                  colorClass={`${AUDIENCE_COLORS[a].bg} ${AUDIENCE_COLORS[a].text} ${AUDIENCE_COLORS[a].border} border`}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-400 mb-2 font-medium">テーマ</p>
            <div className="flex flex-wrap gap-2">
              {THEMES.map(t => (
                <FilterChip
                  key={t}
                  label={`${THEME_ICONS[t]} ${t}`}
                  active={filters.theme === t}
                  onClick={() => toggle('theme', t)}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-8">
            <div>
              <p className="text-xs text-slate-400 mb-2 font-medium">費用</p>
              <div className="flex flex-wrap gap-2">
                {COSTS.map(c => (
                  <FilterChip key={c} label={c} active={filters.cost === c} onClick={() => toggle('cost', c)} />
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-2 font-medium">形式</p>
              <div className="flex flex-wrap gap-2">
                {FORMATS.map(f => (
                  <FilterChip key={f} label={f} active={filters.format === f} onClick={() => toggle('format', f)} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
