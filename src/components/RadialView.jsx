import { useState, useRef } from 'react'
import { AUDIENCE_COLORS, COST_STYLES } from '../utils/constants'
import { ThemeIcon } from '../utils/themeIcons'

// ──────────────────────────────────────────────
// クラスター配置（モック完全準拠 + 全画面活用）
// ・ノード数に応じた幾何学的配置（三角形 / 五角形 / 単点）
// ・ホバーパネルがマウス追従なので、画面全体を使える
// ──────────────────────────────────────────────

const CLUSTERS = [
  {
    audience: '若手',
    label: '若手向け',
    countLabel: '3選',
    cx: 22, cy: 32,
    centerR: 92,
    nodeR: 64,
    orbit: 200,
    // 正三角形（点が上）
    angles: [-90, 30, 150],
  },
  {
    audience: '中堅',
    label: '中堅向け',
    countLabel: '5選',
    cx: 66, cy: 32,
    centerR: 100,
    nodeR: 64,
    orbit: 220,
    // 正五角形（点が上）: -90° から 72°ずつ
    angles: [-90, -18, 54, 126, 198],
  },
  {
    audience: '管理職',
    label: '管理職向け',
    countLabel: '3件',
    cx: 22, cy: 73,
    centerR: 92,
    nodeR: 64,
    orbit: 200,
    angles: [-90, 30, 150],
  },
  {
    audience: '全員',
    label: '全員向け',
    countLabel: '1件',
    cx: 70, cy: 73,
    centerR: 84,
    nodeR: 64,
    orbit: 165,
    angles: [0],
  },
]

function nodeLabelFor(seminar, audience) {
  const common = {
    'sem-001': 'CRC入門',
    'sem-007': 'CRA実務スキル',
    'sem-004': '統計・試験設計',
  }
  if (audience === '管理職') {
    const m = {
      'sem-005': 'AIを活用した\n臨床開発',
      'sem-006': 'CRO戦略と\nパートナーシップ',
      'sem-008': 'DCT戦略と移行',
    }
    if (m[seminar.id]) return m[seminar.id]
  }
  if (audience === '中堅') {
    const m = {
      'sem-002': 'RBM実践\nワークショップ',
      'sem-004': '統計・試験設計の\n基礎理解',
      'sem-005': 'AI活用と\n臨床開発の変革',
      'sem-006': 'CROマネジメントと\n委受託管理',
      'sem-008': 'DCTの設計と運用',
    }
    if (m[seminar.id]) return m[seminar.id]
  }
  if (audience === '若手') {
    if (seminar.id === 'sem-004') return '統計・試験設計\n入門'
  }
  if (audience === '全員') {
    if (seminar.id === 'sem-003') return 'GCP省令改正の\nポイントと対応'
  }
  return common[seminar.id] || seminar.theme
}

function dateLabel(dateStr) {
  const d = new Date(dateStr)
  const w = ['日','月','火','水','木','金','土'][d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）`
}

// ──────────────────────────────────────────────
// 周辺ノード（円形 / hover対応）
// ──────────────────────────────────────────────
function SeminarNode({ seminar, color, size, x, y, audience, isSelected, onEnter, onLeave, onMove, onClick }) {
  return (
    <button
      onClick={() => onClick?.(seminar)}
      onMouseEnter={(e) => onEnter?.(seminar, e)}
      onMouseLeave={() => onLeave?.()}
      onMouseMove={(e) => onMove?.(e)}
      className="absolute group focus:outline-none transition-transform duration-300"
      style={{
        left: x,
        top: y,
        width: size * 2,
        height: size * 2,
        transform: 'translate(-50%, -50%)',
      }}
    >
      {/* 外側のソフトリング */}
      <div
        className="absolute inset-0 rounded-full transition-all duration-300 group-hover:scale-110"
        style={{
          background: `radial-gradient(circle at 50% 35%, #ffffff 0%, ${color.light} 65%, ${color.softBg} 100%)`,
          boxShadow: isSelected
            ? `0 12px 36px ${color.hex}60, 0 0 0 3px ${color.hex}`
            : `0 8px 22px ${color.hex}30, 0 0 0 1.5px ${color.border}`,
        }}
      />

      {/* 内側コンテンツ */}
      <div className="relative w-full h-full rounded-full flex flex-col items-center justify-center px-3 py-2">
        <span className="text-[11px] font-bold leading-none mb-1" style={{ color: color.deep }}>
          {dateLabel(seminar.date)}
        </span>

        <div className="flex items-center justify-center" style={{ width: 38, height: 38 }}>
          <ThemeIcon theme={seminar.theme} size={32} color={color.deep} strokeWidth={1.5} />
        </div>

        <span className="text-[10px] font-semibold text-slate-700 leading-tight text-center whitespace-pre-line line-clamp-3 mt-0.5 px-1">
          {nodeLabelFor(seminar, audience)}
        </span>

        <div className="flex gap-1 mt-1">
          <span className={`px-1.5 py-px rounded-full text-[8px] font-bold leading-none ${COST_STYLES[seminar.cost]?.color}`}>
            {seminar.cost}
          </span>
          <span className="px-1.5 py-px rounded-full text-[8px] font-bold leading-none bg-slate-50 text-slate-600 border border-slate-200">
            {seminar.format}
          </span>
        </div>
      </div>
    </button>
  )
}

// ──────────────────────────────────────────────
// 中心ノード
// ──────────────────────────────────────────────
function CenterNode({ cluster }) {
  const color = AUDIENCE_COLORS[cluster.audience]
  const size = cluster.centerR
  return (
    <div
      className="absolute flex items-center justify-center rounded-full select-none z-10"
      style={{
        left: 0,
        top: 0,
        width: size * 2,
        height: size * 2,
        transform: 'translate(-50%, -50%)',
        background: `radial-gradient(circle at 50% 32%, ${color.soft} 0%, ${color.hex} 60%, ${color.deep} 100%)`,
        boxShadow: `0 18px 44px ${color.hex}65, inset 0 -10px 22px ${color.deep}40, inset 0 8px 22px #ffffff50`,
      }}
    >
      <div className="text-center text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.22)' }}>
        <div className="text-[14px] font-bold opacity-95 mb-0.5">{cluster.label}</div>
        <div className="text-[30px] font-black leading-none">{cluster.countLabel}</div>
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────
// 背景の抽象装飾（強化版）
// ──────────────────────────────────────────────
function BackgroundDecor() {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
      <defs>
        <radialGradient id="bgY" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E8C975" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#E8C975" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bgB" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A8BCD8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#A8BCD8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bgC" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E8B5AD" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#E8B5AD" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bgG" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#D4BB8E" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#D4BB8E" stopOpacity="0" />
        </radialGradient>
        <pattern id="dotPat" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="#A37610" fillOpacity="0.18" />
        </pattern>
        <pattern id="diagLines" width="42" height="42" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="42" stroke="#3F5C85" strokeOpacity="0.05" strokeWidth="1" />
        </pattern>
      </defs>

      {/* ドットパターン全面 */}
      <rect width="100%" height="100%" fill="url(#dotPat)" opacity="0.55" />
      {/* 斜め線パターン */}
      <rect width="100%" height="100%" fill="url(#diagLines)" opacity="0.7" />

      {/* 4隅のソフトブロブ（各クラスター色のヒント） */}
      <ellipse cx="-2%" cy="-4%" rx="280" ry="220" fill="url(#bgY)" />
      <ellipse cx="100%" cy="-4%" rx="320" ry="240" fill="url(#bgB)" />
      <ellipse cx="-2%" cy="104%" rx="280" ry="220" fill="url(#bgC)" />
      <ellipse cx="100%" cy="104%" rx="280" ry="220" fill="url(#bgG)" />

      {/* 大きな半透明の弧 */}
      <path
        d="M -100 200 Q 400 60 900 220 T 1900 240"
        stroke="#A37610"
        strokeOpacity="0.18"
        strokeWidth="1.8"
        fill="none"
      />
      <path
        d="M -100 720 Q 500 880 1000 740 T 1900 760"
        stroke="#3F5C85"
        strokeOpacity="0.16"
        strokeWidth="1.8"
        fill="none"
      />

      {/* 細いアクセント円弧 */}
      <circle cx="50%" cy="50%" r="380" fill="none" stroke="#3F5C85" strokeOpacity="0.06" strokeWidth="1" strokeDasharray="6 8" />
      <circle cx="50%" cy="50%" r="520" fill="none" stroke="#A37610" strokeOpacity="0.05" strokeWidth="1" strokeDasharray="4 6" />
    </svg>
  )
}

// ──────────────────────────────────────────────
// 1クラスター（中心 + 接続曲線 + 周辺ノード）
// ──────────────────────────────────────────────
function Cluster({ cluster, seminars, hoveredId, onEnter, onLeave, onMove, onClick }) {
  const color = AUDIENCE_COLORS[cluster.audience]

  const nodes = seminars.map((s, i) => {
    const ang = (cluster.angles[i] * Math.PI) / 180
    const dx = Math.cos(ang) * cluster.orbit
    const dy = Math.sin(ang) * cluster.orbit
    return { seminar: s, dx, dy }
  })

  // 多角形のパス（ノード間を結ぶ）
  const polyPath = nodes.length >= 3
    ? nodes.map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.dx} ${n.dy}`).join(' ') + ' Z'
    : null

  const SVG_PAD = cluster.orbit + cluster.nodeR + 80
  const svgSize = SVG_PAD * 2

  return (
    <div
      className="absolute"
      style={{ left: `${cluster.cx}%`, top: `${cluster.cy}%`, width: 0, height: 0 }}
    >
      {/* ローカルSVG（クラスター中心起点） */}
      <svg
        className="absolute pointer-events-none"
        style={{ left: -SVG_PAD, top: -SVG_PAD, width: svgSize, height: svgSize, overflow: 'visible' }}
      >
        {/* クラスター領域：薄い塗り */}
        <circle
          cx={SVG_PAD} cy={SVG_PAD}
          r={cluster.orbit + cluster.nodeR + 24}
          fill={color.light}
          fillOpacity="0.55"
        />

        {/* 外周ガイド（強調） */}
        <circle
          cx={SVG_PAD} cy={SVG_PAD}
          r={cluster.orbit + cluster.nodeR + 24}
          fill="none"
          stroke={color.hex}
          strokeOpacity="0.42"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        {/* 内周ガイド */}
        <circle
          cx={SVG_PAD} cy={SVG_PAD}
          r={cluster.orbit - cluster.nodeR + 6}
          fill="none"
          stroke={color.hex}
          strokeOpacity="0.20"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {/* 多角形接続（ノード間） */}
        {polyPath && (
          <path
            d={polyPath}
            transform={`translate(${SVG_PAD}, ${SVG_PAD})`}
            fill={color.hex}
            fillOpacity="0.06"
            stroke={color.hex}
            strokeOpacity="0.30"
            strokeWidth="1.2"
            strokeDasharray="2 5"
          />
        )}

        {/* 中心 → 各ノードの有機的な帯 */}
        {nodes.map((n, i) => {
          const cx = SVG_PAD
          const cy = SVG_PAD
          const ex = cx + n.dx
          const ey = cy + n.dy
          // 制御点を法線方向にややオフセット
          const mx = cx + n.dx * 0.5 - n.dy * 0.18
          const my = cy + n.dy * 0.5 + n.dx * 0.18
          return (
            <g key={i}>
              {/* 太めの薄い帯 */}
              <path
                d={`M ${cx} ${cy} Q ${mx} ${my} ${ex} ${ey}`}
                stroke={color.hex}
                strokeOpacity="0.28"
                strokeWidth="18"
                strokeLinecap="round"
                fill="none"
              />
              {/* 細い実線 */}
              <path
                d={`M ${cx} ${cy} Q ${mx} ${my} ${ex} ${ey}`}
                stroke={color.hex}
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeDasharray="2 3"
                fill="none"
              />
            </g>
          )
        })}
      </svg>

      <CenterNode cluster={cluster} />

      {nodes.map(({ seminar, dx, dy }) => (
        <SeminarNode
          key={seminar.id}
          seminar={seminar}
          color={color}
          size={cluster.nodeR}
          x={dx}
          y={dy}
          audience={cluster.audience}
          isSelected={hoveredId === seminar.id}
          onEnter={onEnter}
          onLeave={onLeave}
          onMove={onMove}
          onClick={onClick}
        />
      ))}
    </div>
  )
}

// ──────────────────────────────────────────────
// メインビュー
// ──────────────────────────────────────────────
export default function RadialView({ seminars, onCardClick, onHoverChange, hoveredId, onMouseMove, onMouseLeave }) {
  const grouped = CLUSTERS.map(cluster => ({
    cluster,
    sems: seminars
      .filter(s => s.targetAudience.includes(cluster.audience))
      .slice(0, cluster.angles.length),
  }))

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height: 'calc(100vh - 60px - 86px)',
        minHeight: 640,
        background: 'linear-gradient(180deg, #FAF7F0 0%, #F2EBDC 100%)',
      }}
      onMouseLeave={onMouseLeave}
    >
      <BackgroundDecor />

      {grouped.map(({ cluster, sems }) => (
        <Cluster
          key={cluster.audience}
          cluster={cluster}
          seminars={sems}
          hoveredId={hoveredId}
          onEnter={(seminar, e) => {
            onHoverChange?.(seminar)
            onMouseMove?.({ x: e.clientX, y: e.clientY })
          }}
          onMove={(e) => onMouseMove?.({ x: e.clientX, y: e.clientY })}
          onLeave={() => onHoverChange?.(null)}
          onClick={onCardClick}
        />
      ))}
    </div>
  )
}
