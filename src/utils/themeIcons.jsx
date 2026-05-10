import {
  Stethoscope,
  ClipboardList,
  Network,
  Building2,
  Cpu,
  ShieldCheck,
  BarChart3,
  Microscope,
} from 'lucide-react'

export const THEME_ICON_COMPONENTS = {
  'CRC・施設現場': Stethoscope,
  'CRA実務': ClipboardList,
  'RBM/DCT': Network,
  'CRO管理': Building2,
  'AI/DX': Cpu,
  'GCP・規制': ShieldCheck,
  '統計・試験設計': BarChart3,
  '臨床研究基礎': Microscope,
}

export function ThemeIcon({ theme, size = 28, color = 'currentColor', strokeWidth = 1.6 }) {
  const Icon = THEME_ICON_COMPONENTS[theme] || BarChart3
  return <Icon size={size} color={color} strokeWidth={strokeWidth} />
}
