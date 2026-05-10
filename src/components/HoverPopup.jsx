import { useEffect, useState } from 'react'
import { Calendar, JapaneseYen, Monitor, Building2, X, ExternalLink, MessageCircle, CheckCircle2 } from 'lucide-react'
import { COST_STYLES, FORMAT_STYLES, AUDIENCE_COLORS } from '../utils/constants'
import { generateIcs } from '../utils/ics'

function formatDateTime(dateStr, start, end) {
  const d = new Date(dateStr)
  const w = ['日','月','火','水','木','金','土'][d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）${start} - ${end}`
}

const COMMITTEE_COMMENTS = {
  'sem-006': '契約〜品質管理まで、実務に直結する内容で構成された実践的なセミナーです。',
  'sem-001': '若手CRAが施設対応の全体像を最初に押さえるのに向いた内容です。',
  'sem-002': 'RBM運用の現場感覚を養いたい中堅層に推奨できる構成です。',
  'sem-003': '改正GCPの要点を短時間で整理でき、業務影響を判断しやすい内容です。',
  'sem-004': '統計の前提知識が浅くても、概念理解から入れる導入として適しています。',
  'sem-005': '今後のAI/DX動向を俯瞰したい方の視点づくりに向いた内容です。',
  'sem-007': 'モニタリング報告書の質改善に直結する具体的なヒントが得られます。',
  'sem-008': 'DCT導入の戦略整理に役立つ実務寄りの内容で構成されています。',
}

const POPUP_W = 340
const POPUP_H = 460
const OFFSET = 18
const EDGE = 12

export default function HoverPopup({ seminar, mousePos, anchored, onClose, onPin, pinned }) {
  const [pos, setPos] = useState({ x: 0, y: 0, side: 'right', vside: 'bottom' })

  useEffect(() => {
    if (!seminar || !mousePos) return
    const vw = window.innerWidth
    const vh = window.innerHeight

    let x = mousePos.x + OFFSET
    let side = 'right'
    if (x + POPUP_W > vw - EDGE) {
      x = mousePos.x - POPUP_W - OFFSET
      side = 'left'
    }
    x = Math.max(EDGE, Math.min(x, vw - POPUP_W - EDGE))

    let y = mousePos.y + OFFSET
    let vside = 'bottom'
    if (y + POPUP_H > vh - EDGE) {
      y = mousePos.y - POPUP_H - OFFSET
      vside = 'top'
    }
    y = Math.max(EDGE, Math.min(y, vh - POPUP_H - EDGE))

    setPos({ x, y, side, vside })
  }, [seminar, mousePos])

  if (!seminar) return null

  const audience = seminar.targetAudience[0]
  const color = AUDIENCE_COLORS[audience]
  const committeeComment = COMMITTEE_COMMENTS[seminar.id] ||
    'キュレーションの結果、参加候補として整理されたセミナーです。'

  return (
    <div
      className="fixed z-50 transition-all duration-150 ease-out animate-fade-in-up"
      style={{
        left: pos.x,
        top: pos.y,
        width: POPUP_W,
        pointerEvents: pinned ? 'auto' : 'none',
      }}
      onMouseEnter={() => onPin?.(true)}
      onMouseLeave={() => onPin?.(false)}
    >
      <div
        className="bg-white rounded-2xl overflow-hidden"
        style={{
          border: `1.5px solid ${color.border}`,
          boxShadow: `0 22px 60px -12px ${color.hex}55, 0 0 0 1px ${color.border}`,
        }}
      >
        {/* 上部アクセントバー */}
        <div className="h-1 w-full" style={{ background: color.hex }} />

        <div className="p-4">
          {/* バッジ + 閉じる */}
          <div className="flex items-start justify-between mb-2.5">
            <div className="flex flex-wrap gap-1">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${COST_STYLES[seminar.cost]?.color}`}>
                {seminar.cost}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${FORMAT_STYLES[seminar.format]?.color}`}>
                {seminar.format}
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ background: color.light, color: color.deep, border: `1px solid ${color.border}` }}
              >
                {color.name}
              </span>
            </div>
            {pinned && (
              <button
                onClick={onClose}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors text-slate-400"
              >
                <X size={14} strokeWidth={2} />
              </button>
            )}
          </div>

          {/* タイトル */}
          <h2 className="text-[15px] font-bold leading-snug mb-3" style={{ color: '#1F3556' }}>
            {seminar.title}
          </h2>

          {/* 基本情報 */}
          <div className="space-y-1.5 mb-3.5 pb-3.5 border-b border-slate-100">
            <InfoRow icon={Calendar} label={formatDateTime(seminar.date, seminar.startTime, seminar.endTime)} color={color.hex} />
            <InfoRow icon={JapaneseYen} label={seminar.costDetail} color={color.hex} />
            <InfoRow icon={Monitor} label={seminar.format === 'Web' ? 'Web（ライブ配信）' : seminar.format} color={color.hex} />
            <InfoRow icon={Building2} label={seminar.organizer} color={color.hex} />
          </div>

          {/* 得られること */}
          <div className="mb-3.5">
            <h3 className="text-[10px] font-bold text-slate-500 mb-1.5 tracking-wider uppercase">得られること</h3>
            <ul className="space-y-1">
              {seminar.whatYouLearn.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[12px] text-slate-700 leading-snug">
                  <CheckCircle2 size={14} strokeWidth={2.4} className="shrink-0 mt-0.5" style={{ color: color.hex }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* 教育委員会コメント */}
          <div className="mb-3.5">
            <h3 className="text-[10px] font-bold text-slate-500 mb-1.5 tracking-wider uppercase">教育委員会コメント</h3>
            <div className="rounded-lg p-2.5 flex gap-1.5 items-start" style={{ background: color.light }}>
              <MessageCircle size={12} strokeWidth={2} className="shrink-0 mt-0.5" style={{ color: color.deep }} />
              <p className="text-[11px] leading-relaxed" style={{ color: color.deep }}>
                {committeeComment}
              </p>
            </div>
          </div>

          {/* ボタン */}
          <div className="flex gap-1.5">
            <button
              onClick={(e) => { e.stopPropagation(); generateIcs(seminar) }}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-full border border-slate-300 text-slate-700 text-[11px] font-semibold hover:bg-slate-50 transition-colors"
            >
              <Calendar size={12} strokeWidth={2} />
              Outlook追加
            </button>
            <a
              href={seminar.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-full text-white text-[11px] font-semibold transition-all hover:shadow-md"
              style={{ background: '#1F3556' }}
            >
              公式ページへ
              <ExternalLink size={11} strokeWidth={2} />
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}

function InfoRow({ icon: Icon, label, color }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="w-6 h-6 shrink-0 rounded-md flex items-center justify-center"
        style={{ background: `${color}14` }}
      >
        <Icon size={12} color={color} strokeWidth={2.2} />
      </span>
      <span className="text-[12px] text-slate-700 leading-snug">{label}</span>
    </div>
  )
}
