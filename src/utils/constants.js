export const AUDIENCE_COLORS = {
  '若手':   {
    name: '若手向け',
    hex: '#C99419',
    light: '#FCF6E6',
    softBg: '#FAEFCF',
    border: '#E8C975',
    soft: '#F5E5B6',
    deep: '#A37610',
  },
  '中堅':   {
    name: '中堅向け',
    hex: '#5779A9',
    light: '#EFF3F9',
    softBg: '#DFE7F2',
    border: '#A8BCD8',
    soft: '#C4D2E5',
    deep: '#3F5C85',
  },
  '管理職': {
    name: '管理職向け',
    hex: '#D08A82',
    light: '#FBEFEC',
    softBg: '#F8DDD7',
    border: '#E8B5AD',
    soft: '#F0C4BB',
    deep: '#A66760',
  },
  '全員':   {
    name: '全員向け',
    hex: '#B89968',
    light: '#F8F1E5',
    softBg: '#F0E2C8',
    border: '#D4BB8E',
    soft: '#E2CDA4',
    deep: '#8C7146',
  },
}

export const COST_STYLES = {
  '無料': { label: '無料', color: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  '低額': { label: '低額', color: 'bg-sky-50 text-sky-700 border border-sky-200' },
  '有料': { label: '有料', color: 'bg-orange-50 text-orange-700 border border-orange-200' },
  '高額': { label: '高額', color: 'bg-rose-50 text-rose-700 border border-rose-200' },
  '要確認': { label: '要確認', color: 'bg-gray-50 text-gray-600 border border-gray-200' },
}

export const FORMAT_STYLES = {
  'Web':    { label: 'Web', color: 'bg-slate-50 text-slate-700 border border-slate-200' },
  '現地':   { label: '現地', color: 'bg-slate-50 text-slate-700 border border-slate-200' },
  'Hybrid': { label: 'Hybrid', color: 'bg-slate-50 text-slate-700 border border-slate-200' },
}

// Theme display labels (shorter for circular nodes)
export const THEME_SHORT = {
  'CRC・施設現場': 'CRC入門',
  'CRA実務': 'CRA実務スキル',
  'RBM/DCT': 'RBM/DCT実践',
  'CRO管理': 'CRO管理',
  'AI/DX': 'AI活用と臨床開発',
  'GCP・規制': 'GCP省令改正',
  '統計・試験設計': '統計・試験設計',
  '臨床研究基礎': '臨床研究基礎',
}

export const AUDIENCES = ['若手', '中堅', '管理職', '全員']
export const THEMES = ['CRC・施設現場', 'CRA実務', 'RBM/DCT', 'CRO管理', 'AI/DX', 'GCP・規制', '統計・試験設計', '臨床研究基礎']
export const COSTS = ['無料', '低額', '有料', '高額']
export const FORMATS = ['Web', '現地', 'Hybrid']

// Legacy exports kept for backwards compat with existing components (DetailModal, SeminarCard, etc.)
export const THEME_ICONS = {
  'CRC・施設現場': '🏥',
  'CRA実務': '📋',
  'RBM/DCT': '📡',
  'CRO管理': '🤝',
  'AI/DX': '🤖',
  'GCP・規制': '⚖️',
  '統計・試験設計': '📊',
  '臨床研究基礎': '🔬',
}

export const FORMAT_ICONS = {
  'Web': '💻',
  '現地': '📍',
  'Hybrid': '🔀',
}
