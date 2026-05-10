import { useEffect, useMemo, useRef, useState } from 'react'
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
    cx: 22, cy: 36,
    centerR: 92,
    nodeR: 62,
    orbit: 185,
    // 正三角形（点が上）
    angles: [-90, 30, 150],
  },
  {
    audience: '中堅',
    label: '中堅向け',
    countLabel: '5選',
    cx: 66, cy: 36,
    centerR: 100,
    nodeR: 62,
    orbit: 200,
    // 正五角形（点が上）: -90° から 72°ずつ
    angles: [-90, -18, 54, 126, 198],
  },
  {
    audience: '管理職',
    label: '管理職向け',
    countLabel: '3件',
    cx: 22, cy: 75,
    centerR: 92,
    nodeR: 62,
    orbit: 185,
    angles: [-90, 30, 150],
  },
  {
    audience: '全員',
    label: '全員向け',
    countLabel: '1件',
    cx: 70, cy: 75,
    centerR: 84,
    nodeR: 62,
    orbit: 155,
    angles: [0],
  },
]

const LAYOUT_MARGIN = 12
const MIN_CANVAS_WIDTH = 1180
const MOBILE_BREAKPOINT = 700
const MOBILE_CANVAS_HEIGHT = 1120
const OUTER_RING_GAP = 34
const RELAXATION_FRAMES = 110

function responsiveClusters(width) {
  if (!width || width >= MOBILE_BREAKPOINT) return CLUSTERS

  const scale = clamp(width / 390, 0.82, 1) * 0.62
  const mobilePositions = {
    '若手': { cx: 50, cy: 16 },
    '中堅': { cx: 50, cy: 40 },
    '管理職': { cx: 50, cy: 64 },
    '全員': { cx: 50, cy: 86 },
  }

  return CLUSTERS.map(cluster => ({
    ...cluster,
    cx: mobilePositions[cluster.audience].cx,
    cy: mobilePositions[cluster.audience].cy,
    centerR: Math.round(cluster.centerR * scale),
    nodeR: Math.round(cluster.nodeR * scale),
    orbit: Math.round(cluster.orbit * scale),
  }))
}

function clamp(value, min, max) {
  if (min > max) return (min + max) / 2
  return Math.max(min, Math.min(value, max))
}

function clusterBodies(cluster, includeOuterRing = false) {
  const bodies = [
    { dx: 0, dy: 0, r: cluster.centerR + 18 },
    ...cluster.angles.map(angle => {
      const rad = (angle * Math.PI) / 180
      return {
        dx: Math.cos(rad) * cluster.orbit,
        dy: Math.sin(rad) * cluster.orbit,
        r: cluster.nodeR + 18,
      }
    }),
  ]

  if (includeOuterRing) {
    bodies.push({ dx: 0, dy: 0, r: cluster.orbit + cluster.nodeR + OUTER_RING_GAP })
  }

  return bodies
}

function keepClusterInBounds(pos, bodies, width, height) {
  const minDx = Math.min(...bodies.map(b => b.dx - b.r))
  const maxDx = Math.max(...bodies.map(b => b.dx + b.r))
  const minDy = Math.min(...bodies.map(b => b.dy - b.r))
  const maxDy = Math.max(...bodies.map(b => b.dy + b.r))

  pos.x = clamp(pos.x, LAYOUT_MARGIN - minDx, width - LAYOUT_MARGIN - maxDx)
  pos.y = clamp(pos.y, LAYOUT_MARGIN - minDy, height - LAYOUT_MARGIN - maxDy)
}

function resolveClusterLayout(clusters, width, height) {
  const bodies = clusters.map(cluster => clusterBodies(cluster, true))
  const boundaryBodies = clusters.map(cluster => clusterBodies(cluster))
  const positions = clusters.map(cluster => ({
    audience: cluster.audience,
    desiredX: width * (cluster.cx / 100),
    desiredY: height * (cluster.cy / 100),
    x: width * (cluster.cx / 100),
    y: height * (cluster.cy / 100),
  }))

  positions.forEach((pos, i) => keepClusterInBounds(pos, boundaryBodies[i], width, height))

  for (let iteration = 0; iteration < 90; iteration += 1) {
    for (let i = 0; i < positions.length; i += 1) {
      for (let j = i + 1; j < positions.length; j += 1) {
        let strongest = null

        for (const a of bodies[i]) {
          for (const b of bodies[j]) {
            const ax = positions[i].x + a.dx
            const ay = positions[i].y + a.dy
            const bx = positions[j].x + b.dx
            const by = positions[j].y + b.dy
            const dx = bx - ax
            const dy = by - ay
            const dist = Math.hypot(dx, dy) || 0.001
            const minDist = a.r + b.r + 18
            const overlap = minDist - dist

            if (overlap > 0 && (!strongest || overlap > strongest.overlap)) {
              strongest = { dx, dy, dist, overlap }
            }
          }
        }

        if (strongest) {
          const sameColumn = Math.abs(positions[j].desiredX - positions[i].desiredX) < 120
          const lateralEscape = sameColumn && Math.abs(strongest.dx) < 120
            ? (i % 2 === 0 ? -strongest.dist * 0.95 : strongest.dist * 0.95)
            : 0
          const pushDx = strongest.dx + lateralEscape
          const pushDist = Math.hypot(pushDx, strongest.dy) || 0.001
          const nx = pushDx / pushDist
          const ny = strongest.dy / pushDist
          const push = strongest.overlap * 0.72
          positions[i].x -= nx * push
          positions[i].y -= ny * push
          positions[j].x += nx * push
          positions[j].y += ny * push
        }
      }
    }

    positions.forEach((pos, i) => {
      pos.x += (pos.desiredX - pos.x) * 0.02
      pos.y += (pos.desiredY - pos.y) * 0.02
      keepClusterInBounds(pos, boundaryBodies[i], width, height)
    })
  }

  return positions.reduce((acc, pos) => {
    acc[pos.audience] = { x: pos.x, y: pos.y }
    return acc
  }, {})
}

function physicsStepLayout(clusters, currentLayout, velocity, width, height, lockedAudience) {
  const next = {}
  const bodies = clusters.map(cluster => clusterBodies(cluster, true))
  const boundaryBodies = clusters.map(cluster => clusterBodies(cluster))
  let maxOverlap = 0
  let maxSpeed = 0

  clusters.forEach(cluster => {
    const pos = currentLayout[cluster.audience]
    next[cluster.audience] = pos
      ? { x: pos.x, y: pos.y }
      : { x: width * (cluster.cx / 100), y: height * (cluster.cy / 100) }
    velocity[cluster.audience] ||= { x: 0, y: 0 }
  })

  for (let i = 0; i < clusters.length; i += 1) {
    for (let j = i + 1; j < clusters.length; j += 1) {
      const aAudience = clusters[i].audience
      const bAudience = clusters[j].audience
      let strongest = null

      for (const a of bodies[i]) {
        for (const b of bodies[j]) {
          const ax = next[aAudience].x + a.dx
          const ay = next[aAudience].y + a.dy
          const bx = next[bAudience].x + b.dx
          const by = next[bAudience].y + b.dy
          const dx = bx - ax
          const dy = by - ay
          const dist = Math.hypot(dx, dy) || 0.001
          const overlap = a.r + b.r + 18 - dist

          if (overlap > 0 && (!strongest || overlap > strongest.overlap)) {
            strongest = { dx, dy, dist, overlap }
          }
        }
      }

      if (!strongest) continue

      maxOverlap = Math.max(maxOverlap, strongest.overlap)
      const nx = strongest.dx / strongest.dist
      const ny = strongest.dy / strongest.dist
      const impulse = Math.min(strongest.overlap * 0.11, 8)

      if (aAudience !== lockedAudience) {
        velocity[aAudience].x -= nx * impulse
        velocity[aAudience].y -= ny * impulse
      }
      if (bAudience !== lockedAudience) {
        velocity[bAudience].x += nx * impulse
        velocity[bAudience].y += ny * impulse
      }
    }
  }

  clusters.forEach((cluster, i) => {
    const audience = cluster.audience
    const v = velocity[audience]

    if (audience === lockedAudience) {
      v.x = 0
      v.y = 0
      return
    }

    next[audience].x += v.x
    next[audience].y += v.y
    keepClusterInBounds(next[audience], boundaryBodies[i], width, height)

    v.x *= 0.82
    v.y *= 0.82
    maxSpeed = Math.max(maxSpeed, Math.hypot(v.x, v.y))
  })

  return { next, maxOverlap, maxSpeed }
}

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
  const compact = size < 48
  const iconSize = compact ? 24 : 32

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
      <div className="relative w-full h-full rounded-full flex flex-col items-center justify-center px-2 py-2">
        <span className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-bold leading-none mb-1`} style={{ color: color.deep }}>
          {dateLabel(seminar.date)}
        </span>

        <div className="flex items-center justify-center" style={{ width: iconSize + 6, height: iconSize + 6 }}>
          <ThemeIcon theme={seminar.theme} size={iconSize} color={color.deep} strokeWidth={1.5} />
        </div>

        <span className={`${compact ? 'text-[8px]' : 'text-[10px]'} font-semibold text-slate-700 leading-tight text-center whitespace-pre-line line-clamp-3 mt-0.5 px-1`}>
          {nodeLabelFor(seminar, audience)}
        </span>

        <div className="flex gap-1 mt-1">
          <span className={`px-1 py-px rounded-full ${compact ? 'text-[7px]' : 'text-[8px]'} font-bold leading-none ${COST_STYLES[seminar.cost]?.color}`}>
            {seminar.cost}
          </span>
          <span className={`px-1 py-px rounded-full ${compact ? 'text-[7px]' : 'text-[8px]'} font-bold leading-none bg-slate-50 text-slate-600 border border-slate-200`}>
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
function CenterNode({ cluster, isDragging, onPointerDown, onPointerMove, onPointerUp }) {
  const color = AUDIENCE_COLORS[cluster.audience]
  const size = cluster.centerR
  const compact = size < 70
  return (
    <div
      className="absolute flex items-center justify-center rounded-full select-none z-10 touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        left: 0,
        top: 0,
        width: size * 2,
        height: size * 2,
        transform: 'translate(-50%, -50%)',
        background: `radial-gradient(circle at 50% 32%, ${color.soft} 0%, ${color.hex} 60%, ${color.deep} 100%)`,
        boxShadow: `0 18px 44px ${color.hex}65, inset 0 -10px 22px ${color.deep}40, inset 0 8px 22px #ffffff50`,
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
    >
      <div className="text-center text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.22)' }}>
        <div className={`${compact ? 'text-[11px]' : 'text-[14px]'} font-bold opacity-95 mb-0.5`}>{cluster.label}</div>
        <div className={`${compact ? 'text-[24px]' : 'text-[30px]'} font-black leading-none`}>{cluster.countLabel}</div>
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
function Cluster({
  cluster,
  layout,
  seminars,
  hoveredId,
  isDragging,
  onDragStart,
  onDragMove,
  onDragEnd,
  onEnter,
  onLeave,
  onMove,
  onClick,
}) {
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
      style={{
        left: layout ? `${layout.x}px` : `${cluster.cx}%`,
        top: layout ? `${layout.y}px` : `${cluster.cy}%`,
        width: 0,
        height: 0,
      }}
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

      <CenterNode
        cluster={cluster}
        isDragging={isDragging}
        onPointerDown={(e) => onDragStart?.(cluster, e)}
        onPointerMove={(e) => onDragMove?.(cluster, e)}
        onPointerUp={(e) => onDragEnd?.(cluster, e)}
      />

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
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const dragRef = useRef(null)
  const velocityRef = useRef({})
  const relaxFrameRef = useRef(0)
  const [viewportSize, setViewportSize] = useState(null)
  const [manualLayout, setManualLayout] = useState(null)
  const [draggingAudience, setDraggingAudience] = useState(null)
  const [isRelaxing, setIsRelaxing] = useState(false)

  const isMobile = Boolean(viewportSize?.width && viewportSize.width < MOBILE_BREAKPOINT)
  const clusters = useMemo(() => responsiveClusters(viewportSize?.width), [viewportSize?.width])
  const canvasHeight = isMobile ? MOBILE_CANVAS_HEIGHT : viewportSize?.height

  useEffect(() => {
    setManualLayout(null)
    setIsRelaxing(false)
    velocityRef.current = {}
    relaxFrameRef.current = 0
  }, [isMobile])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return undefined

    const updateSize = () => {
      setViewportSize({
        width: element.clientWidth,
        height: element.clientHeight,
      })
    }

    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(() => {
    if (!viewportSize?.width || !canvasHeight) return null
    const width = isMobile ? viewportSize.width : Math.max(viewportSize.width, MIN_CANVAS_WIDTH)
    return resolveClusterLayout(clusters, width, canvasHeight)
  }, [canvasHeight, clusters, isMobile, viewportSize?.width])

  const canvasWidth = viewportSize?.width
    ? (isMobile ? viewportSize.width : Math.max(viewportSize.width, MIN_CANVAS_WIDTH))
    : '100%'

  const effectiveLayout = useMemo(() => {
    if (!layout) return manualLayout
    return { ...layout, ...(manualLayout || {}) }
  }, [layout, manualLayout])

  const canvasPointFor = (event) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return null
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    }
  }

  const clampClusterPosition = (cluster, point) => {
    if (!canvasHeight) return point
    const bodies = clusterBodies(cluster)
    const pos = { ...point }
    keepClusterInBounds(pos, bodies, Number(canvasWidth), canvasHeight)
    return pos
  }

  useEffect(() => {
    if (!isRelaxing || draggingAudience || !canvasHeight) return undefined

    let frameId = null
    const width = Number(canvasWidth)
    const height = canvasHeight

    const animate = () => {
      relaxFrameRef.current += 1
      let shouldStop = false

      setManualLayout(prev => {
        const base = { ...(layout || {}), ...(prev || {}) }
        const { next, maxOverlap, maxSpeed } = physicsStepLayout(clusters, base, velocityRef.current, width, height, null)

        shouldStop =
          relaxFrameRef.current > RELAXATION_FRAMES ||
          (relaxFrameRef.current > 12 && maxOverlap < 0.6 && maxSpeed < 0.12)

        return next
      })

      if (shouldStop) {
        frameId = null
        setIsRelaxing(false)
      } else {
        frameId = requestAnimationFrame(animate)
      }
    }

    frameId = requestAnimationFrame(animate)
    return () => {
      if (frameId) cancelAnimationFrame(frameId)
    }
  }, [canvasHeight, canvasWidth, clusters, draggingAudience, isRelaxing, layout])

  const handleDragStart = (cluster, event) => {
    if (event.button !== 0 || !effectiveLayout?.[cluster.audience]) return
    const point = canvasPointFor(event)
    if (!point) return

    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture?.(event.pointerId)

    const current = effectiveLayout[cluster.audience]
    dragRef.current = {
      audience: cluster.audience,
      offsetX: point.x - current.x,
      offsetY: point.y - current.y,
      lastX: point.x,
      lastY: point.y,
      vx: 0,
      vy: 0,
    }
    setDraggingAudience(cluster.audience)
    setIsRelaxing(false)
    relaxFrameRef.current = 0
    velocityRef.current = {}
    setManualLayout(prev => ({ ...(layout || {}), ...(prev || {}) }))
    onHoverChange?.(null)
  }

  const handleDragMove = (cluster, event) => {
    const drag = dragRef.current
    if (!drag || drag.audience !== cluster.audience) return
    const point = canvasPointFor(event)
    if (!point) return

    event.preventDefault()
    drag.vx = (point.x - drag.lastX) * 0.42
    drag.vy = (point.y - drag.lastY) * 0.42
    drag.lastX = point.x
    drag.lastY = point.y

    const next = clampClusterPosition(cluster, {
      x: point.x - drag.offsetX,
      y: point.y - drag.offsetY,
    })

    setManualLayout(prev => ({
      ...(layout || {}),
      ...(prev || {}),
      [cluster.audience]: next,
    }))
  }

  const handleDragEnd = (cluster, event) => {
    if (dragRef.current?.audience !== cluster.audience) return
    const drag = dragRef.current
    event.currentTarget.releasePointerCapture?.(event.pointerId)
    dragRef.current = null
    setDraggingAudience(null)
    relaxFrameRef.current = 0
    velocityRef.current[cluster.audience] = { x: drag.vx, y: drag.vy }
    setIsRelaxing(true)
  }

  const grouped = clusters.map(cluster => ({
    cluster,
    sems: seminars
      .filter(s => s.targetAudience.includes(cluster.audience))
      .slice(0, cluster.angles.length),
  }))

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-x-auto overflow-y-hidden scrollbar-hide"
      style={{
        height: isMobile ? MOBILE_CANVAS_HEIGHT : 'clamp(620px, calc(100vh - 60px - 86px), 884px)',
        background: 'linear-gradient(180deg, #FAF7F0 0%, #F2EBDC 100%)',
      }}
      onMouseLeave={onMouseLeave}
    >
      <div
        ref={canvasRef}
        className="relative h-full"
        style={{ width: canvasWidth, minWidth: isMobile ? 0 : undefined }}
      >
        <BackgroundDecor />

        {grouped.map(({ cluster, sems }) => (
          <Cluster
            key={cluster.audience}
            cluster={cluster}
            layout={effectiveLayout?.[cluster.audience]}
            seminars={sems}
            hoveredId={hoveredId}
            isDragging={draggingAudience === cluster.audience}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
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
    </div>
  )
}
