import { useState } from 'react'
import { AUDIENCE_COLORS, COST_STYLES, THEME_SHORT } from '../utils/constants'
import { ThemeIcon } from '../utils/themeIcons'

// ──────────────────────────────────────────────
// クラスター配置（モック完全再現）
// cx, cy: クラスター中心座標（% of canvas）
// r: 中心ノード半径(px) / sr: 周辺ノード半径(px) / orbit: 周辺ノードまでの距離(px)
// offsets: 中心からの周辺ノードの相対位置 (角度 deg, または dx/dy 直接指定)
// ──────────────────────────────────────────────

const CLUSTERS = [
  {
    audience: '若手',
    label: '若手向け',
    countLabel: '3選',
    cx: 24, cy: 36,
    centerR: 78,
    nodeR: 56,
    orbit: 165,
    // 上 / 左下 / 右下
    angles: [-90, 215, 325],
  },
  {
    audience: '中堅',
    label: '中堅向け',
    countLabel: '5選',
    cx: 56, cy: 36,
    centerR: 86,
    nodeR: 56,
    orbit: 175,
    // 上 / 右上 / 右 / 左下 / 右下
    angles: [-90, -30, 30, 215, 145],
  },
  {
    audience: '管理職',
    label: '管理職向け',
    countLabel: '3件',
    cx: 26, cy: 78,
    centerR: 78,
    nodeR: 56,
    orbit: 160,
    angles: [-90, 215, 325],
  },
  {
    audience: '全員',
    label: '全員向け',
    countLabel: '1件',
    cx: 70, cy: 78,
    centerR: 70,
    nodeR: 56,
    orbit: 145,
    angles: [0],
  },
]

// 短いノードラベル（テーマよりも具体的なものを優先）
function nodeLabel(seminar) {
  const map = {
    'sem-001': 'CRC入門',
    'sem-002': 'RBM実践\nワークショップ',
    'sem-003': 'GCP省令改正の\nポイントと対応',
    'sem-004': '統計・試験設計',
    'sem-005': 'AI活用と\n臨床開発の変革',
    'sem-006': 'CROマネジメントと\n委受託管理',
    'sem-007': 'CRA実務スキル',
    'sem-008': 'DCTの設計と運用',
  }
  return map[seminar.id] || THEME_SHORT[seminar.theme] || seminar.theme
}

// 短いノードラベル（管理職向けには別バリアント）
function nodeLabelFor(seminar, audience) {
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
  return nodeLabel(seminar)
}

function dateLabel(dateStr) {
  const d = new Date(dateStr)
  const w = ['日','月','火','水','木','金','土'][d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）`
}

// ──────────────────────────────────────────────
// 周辺ノード（円形 / hover対応）
// ──────────────────────────────────────────────
function SeminarNode({ seminar, color, size, x, y, audience, isSelected, onHover, onClick }) {
  const isFree = seminar.cost === '無料'
  return (
    <button
      onClick={() => onClick?.(seminar)}
      onMouseEnter={() => onHover?.(seminar, audience)}
      onFocus={() => onHover?.(seminar, audience)}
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
          background: `radial-gradient(circle at 50% 40%, ${color.softBg} 0%, ${color.light} 70%, white 100%)`,
          boxShadow: isSelected
            ? `0 8px 28px ${color.hex}50, 0 0 0 3px ${color.hex}`
            : `0 6px 18px ${color.hex}25, 0 0 0 1px ${color.border}`,
        }}
      />

      {/* 内側コンテンツ */}
      <div className="relative w-full h-full rounded-full flex flex-col items-center justify-center px-2 py-2">
        {/* 上：日付 */}
        <span className="text-[10px] font-semibold leading-none mb-0.5" style={{ color: color.deep }}>
          {dateLabel(seminar.date)}
        </span>

        {/* 中：アイコン */}
        <div
          className="my-0.5 flex items-center justify-center rounded-full"
          style={{ width: 32, height: 32 }}
        >
          <ThemeIcon theme={seminar.theme} size={26} color={color.deep} strokeWidth={1.5} />
        </div>

        {/* 下：ラベル */}
        <span className="text-[9px] font-semibold text-slate-700 leading-tight text-center whitespace-pre-line line-clamp-2">
          {nodeLabelFor(seminar, audience)}
        </span>

        {/* 下端：バッジ */}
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
function CenterNode({ cluster, x, y }) {
  const color = AUDIENCE_COLORS[cluster.audience]
  const size = cluster.centerR
  return (
    <div
      className="absolute flex items-center justify-center rounded-full select-none z-10"
      style={{
        left: x,
        top: y,
        width: size * 2,
        height: size * 2,
        transform: 'translate(-50%, -50%)',
        background: `radial-gradient(circle at 50% 35%, ${color.soft} 0%, ${color.hex} 70%, ${color.deep} 100%)`,
        boxShadow: `0 14px 38px ${color.hex}60, inset 0 -8px 18px ${color.deep}30, inset 0 6px 18px #ffffff40`,
      }}
    >
      <div className="text-center text-white" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.18)' }}>
        <div className="text-[13px] font-bold opacity-95">{cluster.label}</div>
        <div className="text-[26px] font-black leading-tight">{cluster.countLabel}</div>
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────
// 接続曲線（中心 → 周辺）
// 有機的なカーブ（quadratic bezier）
// ──────────────────────────────────────────────
function ConnectionCurves({ cluster, centerXY, nodes }) {
  const color = AUDIENCE_COLORS[cluster.audience]
  return (
    <>
      {nodes.map((n, i) => {
        const dx = n.x - centerXY.x
        const dy = n.y - centerXY.y
        // 制御点をやや横にずらして曲げる
        const mx = centerXY.x + dx * 0.5 - dy * 0.12
        const my = centerXY.y + dy * 0.5 + dx * 0.12
        return (
          <path
            key={i}
            d={`M ${centerXY.x} ${centerXY.y} Q ${mx} ${my} ${n.x} ${n.y}`}
            stroke={color.hex}
            strokeWidth="2"
            strokeOpacity="0.28"
            fill="none"
            strokeDasharray="2 4"
            strokeLinecap="round"
          />
        )
      })}

      {/* クラスターを囲むサークルガイド（点線） */}
      <circle
        cx={centerXY.x}
        cy={centerXY.y}
        r={cluster.orbit + 8}
        fill="none"
        stroke={color.hex}
        strokeOpacity="0.15"
        strokeWidth="1"
        strokeDasharray="3 5"
      />
    </>
  )
}

// ──────────────────────────────────────────────
// 矢印（選択ノードから詳細パネルへ）
// ──────────────────────────────────────────────
function SelectionArrow({ from, panelLeft }) {
  if (!from) return null
  const startX = from.x
  const startY = from.y
  const endX = panelLeft - 6
  const endY = startY
  const midX = (startX + endX) / 2
  return (
    <g>
      <path
        d={`M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`}
        stroke="#5779A9"
        strokeWidth="1.6"
        fill="none"
        strokeDasharray="4 3"
        opacity="0.55"
      />
      <polygon
        points={`${endX},${endY} ${endX - 6},${endY - 4} ${endX - 6},${endY + 4}`}
        fill="#5779A9"
        opacity="0.7"
      />
    </g>
  )
}

// ──────────────────────────────────────────────
// 背景の抽象装飾
// ──────────────────────────────────────────────
function BackgroundDecor() {
  return (
    <>
      {/* やわらかな円のレイヤー */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
        <defs>
          <radialGradient id="bgBlob1" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F2D88A" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#F2D88A" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bgBlob2" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#9FB7D9" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#9FB7D9" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bgBlob3" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E8B5AD" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#E8B5AD" stopOpacity="0" />
          </radialGradient>
          <pattern id="dotGrid" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.1" fill="#C9B58C" fillOpacity="0.18" />
          </pattern>
        </defs>

        {/* ドットパターン全面 */}
        <rect width="100%" height="100%" fill="url(#dotGrid)" opacity="0.5" />

        {/* やわらかな円のブロブ */}
        <ellipse cx="6%" cy="20%" rx="120" ry="120" fill="url(#bgBlob1)" />
        <ellipse cx="94%" cy="14%" rx="160" ry="160" fill="url(#bgBlob1)" />
        <ellipse cx="2%" cy="92%" rx="140" ry="140" fill="url(#bgBlob3)" />
        <ellipse cx="98%" cy="96%" rx="160" ry="160" fill="url(#bgBlob2)" />

        {/* 半透明の弧 */}
        <path d="M -50 120 Q 200 60 460 140" stroke="#C9B58C" strokeOpacity="0.18" strokeWidth="1.2" fill="none" />
        <path d="M 1280 80 Q 1100 200 920 100" stroke="#9FB7D9" strokeOpacity="0.18" strokeWidth="1.2" fill="none" />
      </svg>
    </>
  )
}

// ──────────────────────────────────────────────
// メインビュー
// ──────────────────────────────────────────────
export default function RadialView({ seminars, onCardClick, onHoverChange }) {
  const [hoveredId, setHoveredId] = useState(null)

  // クラスターごとに配置
  const groupedClusters = CLUSTERS.map(cluster => {
    const sems = seminars.filter(s => s.targetAudience.includes(cluster.audience))
    return { cluster, sems }
  })

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height: 'calc(100vh - 60px - 76px)',
        minHeight: 600,
        background: 'linear-gradient(180deg, #FAF7F0 0%, #F5F1E8 100%)',
      }}
    >
      <BackgroundDecor />

      {/* SVG レイヤー：接続曲線 + ガイドサークル */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {groupedClusters.map(({ cluster, sems }, gi) => {
          const cxPx = `${cluster.cx}%`
          const cyPx = `${cluster.cy}%`
          // パーセント基準のSVG座標
          // クラスターごとにグループ化
          return (
            <g key={cluster.audience}>
              {/* ガイドサークル：パーセントだと曲線が描けないので、cxとcyをsvgのpx換算する代わりに use coordinates */}
            </g>
          )
        })}
      </svg>

      {/* HTML レイヤー：中心ノード + 周辺ノード */}
      {groupedClusters.map(({ cluster, sems }) => {
        const sliced = sems.slice(0, cluster.angles.length)
        return (
          <Cluster
            key={cluster.audience}
            cluster={cluster}
            seminars={sliced}
            hoveredId={hoveredId}
            onHover={(seminar) => {
              setHoveredId(seminar.id)
              onHoverChange?.(seminar)
            }}
            onClick={onCardClick}
          />
        )
      })}
    </div>
  )
}

// 1クラスター = 中心ノード + 接続曲線 + 周辺ノード群
function Cluster({ cluster, seminars, hoveredId, onHover, onClick }) {
  const color = AUDIENCE_COLORS[cluster.audience]

  // 周辺ノードの座標を計算
  const nodes = seminars.map((s, i) => {
    const ang = (cluster.angles[i] * Math.PI) / 180
    const dx = Math.cos(ang) * cluster.orbit
    const dy = Math.sin(ang) * cluster.orbit
    return { seminar: s, dx, dy }
  })

  return (
    <div
      className="absolute"
      style={{
        left: `${cluster.cx}%`,
        top: `${cluster.cy}%`,
        width: 0,
        height: 0,
      }}
    >
      {/* 局所SVG（クラスター中心起点で描画） */}
      <svg
        className="absolute pointer-events-none"
        style={{
          left: -cluster.orbit - 80,
          top: -cluster.orbit - 80,
          width: (cluster.orbit + 80) * 2,
          height: (cluster.orbit + 80) * 2,
          overflow: 'visible',
        }}
      >
        {/* ガイドサークル */}
        <circle
          cx={cluster.orbit + 80}
          cy={cluster.orbit + 80}
          r={cluster.orbit + 24}
          fill="none"
          stroke={color.hex}
          strokeOpacity="0.18"
          strokeWidth="1"
          strokeDasharray="3 5"
        />
        <circle
          cx={cluster.orbit + 80}
          cy={cluster.orbit + 80}
          r={cluster.orbit - 30}
          fill="none"
          stroke={color.hex}
          strokeOpacity="0.10"
          strokeWidth="1"
        />

        {/* 中心 → 周辺の有機的曲線 */}
        {nodes.map((n, i) => {
          const cx = cluster.orbit + 80
          const cy = cluster.orbit + 80
          const ex = cx + n.dx
          const ey = cy + n.dy
          // 制御点を中点から法線方向にややオフセット
          const mx = cx + n.dx * 0.5 - n.dy * 0.18
          const my = cy + n.dy * 0.5 + n.dx * 0.18
          return (
            <g key={i}>
              {/* 太めの薄い帯（有機的なブリッジ） */}
              <path
                d={`M ${cx} ${cy} Q ${mx} ${my} ${ex} ${ey}`}
                stroke={color.hex}
                strokeOpacity="0.18"
                strokeWidth="14"
                strokeLinecap="round"
                fill="none"
              />
              {/* 細い点線 */}
              <path
                d={`M ${cx} ${cy} Q ${mx} ${my} ${ex} ${ey}`}
                stroke={color.hex}
                strokeOpacity="0.55"
                strokeWidth="1"
                strokeDasharray="2 4"
                fill="none"
              />
            </g>
          )
        })}
      </svg>

      {/* 中心ノード */}
      <CenterNode cluster={cluster} x={0} y={0} />

      {/* 周辺ノード */}
      {nodes.map(({ seminar, dx, dy }, i) => (
        <SeminarNode
          key={seminar.id}
          seminar={seminar}
          color={color}
          size={cluster.nodeR}
          x={dx}
          y={dy}
          audience={cluster.audience}
          isSelected={hoveredId === seminar.id}
          onHover={onHover}
          onClick={onClick}
        />
      ))}
    </div>
  )
}
