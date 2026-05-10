import { Calendar, JapaneseYen, Monitor, Building2, X, ExternalLink, MessageCircle, CheckCircle2 } from 'lucide-react'
import { COST_STYLES, FORMAT_STYLES, AUDIENCE_COLORS } from '../utils/constants'
import { generateIcs } from '../utils/ics'

function formatDateTime(dateStr, start, end) {
  const d = new Date(dateStr)
  const w = ['日','月','火','水','木','金','土'][d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）${start} - ${end}`
}

// セミナー固有の "教育委員会コメント"（モック完全再現）
const COMMITTEE_COMMENTS = {
  'sem-006': '契約〜品質管理まで、実務に直結する内容で構成された実践的なセミナーです。',
  'sem-001': '若手CRAが施設対応の全体像を最初に押さえるのに向いた内容です。',
  'sem-002': 'RBM運用の現場感覚を養いたい中堅層に特に推奨できる構成です。',
  'sem-003': '改正GCPの要点が短時間で整理でき、業務影響を判断しやすい内容です。',
  'sem-004': '統計の前提知識が浅くても、概念理解から入れる導入として適しています。',
  'sem-005': '今後のAI/DX動向を俯瞰したい方の視点づくりに向いた内容です。',
  'sem-007': 'モニタリング報告書の質改善に直結する具体的なヒントが得られます。',
  'sem-008': 'DCT導入の戦略整理に役立つ実務寄りの内容で構成されています。',
}

export default function DetailPanel({ seminar, onClose, onOpenDetail }) {
  if (!seminar) return null

  const audience = seminar.targetAudience[0]
  const color = AUDIENCE_COLORS[audience]
  const committeeComment = COMMITTEE_COMMENTS[seminar.id] ||
    'キュレーションの結果、参加候補として整理されたセミナーです。'

  return (
    <div
      className="absolute z-30 bg-white rounded-2xl shadow-2xl overflow-hidden"
      style={{
        right: 32,
        top: 18,
        width: 360,
        border: `1px solid ${color.border}`,
        boxShadow: `0 18px 50px -12px ${color.hex}40, 0 0 0 1px ${color.border}`,
      }}
    >
      {/* 上部アクセントバー */}
      <div className="h-1 w-full" style={{ background: color.hex }} />

      <div className="p-5">
        {/* バッジ + 閉じる */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex flex-wrap gap-1.5">
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${COST_STYLES[seminar.cost]?.color}`}>
              {seminar.cost}
            </span>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${FORMAT_STYLES[seminar.format]?.color}`}>
              {seminar.format}
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors text-slate-400"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>

        {/* タイトル */}
        <h2 className="text-[18px] font-bold leading-snug mb-4" style={{ color: '#1F3556' }}>
          {seminar.title}
        </h2>

        {/* 基本情報 */}
        <div className="space-y-2.5 mb-5 pb-5 border-b border-slate-100">
          <InfoRow icon={Calendar} label={formatDateTime(seminar.date, seminar.startTime, seminar.endTime)} color={color.hex} />
          <InfoRow icon={JapaneseYen} label={seminar.costDetail} color={color.hex} />
          <InfoRow icon={Monitor} label={seminar.format === 'Web' ? 'Web（ライブ配信）' : seminar.format} color={color.hex} />
          <InfoRow icon={Building2} label={seminar.organizer} color={color.hex} />
        </div>

        {/* 得られること */}
        <div className="mb-5">
          <h3 className="text-xs font-bold text-slate-500 mb-2.5 tracking-wide">得られること</h3>
          <ul className="space-y-1.5">
            {seminar.whatYouLearn.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 leading-snug">
                <CheckCircle2 size={16} strokeWidth={2.2} className="shrink-0 mt-0.5" style={{ color: color.hex }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 教育委員会コメント */}
        <div className="mb-5">
          <h3 className="text-xs font-bold text-slate-500 mb-2 tracking-wide">教育委員会コメント</h3>
          <div className="rounded-xl p-3 flex gap-2 items-start" style={{ background: color.light }}>
            <MessageCircle size={14} strokeWidth={2} className="shrink-0 mt-0.5" style={{ color: color.deep }} />
            <p className="text-[12px] leading-relaxed" style={{ color: color.deep }}>
              {committeeComment}
            </p>
          </div>
        </div>

        {/* ボタン */}
        <div className="flex gap-2">
          <button
            onClick={() => generateIcs(seminar)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-full border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            <Calendar size={14} strokeWidth={2} />
            Outlook追加
          </button>
          <a
            href={seminar.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-full text-white text-sm font-semibold transition-all hover:shadow-md"
            style={{ background: '#1F3556' }}
          >
            公式ページへ
            <ExternalLink size={13} strokeWidth={2} />
          </a>
        </div>
      </div>
    </div>
  )
}

function InfoRow({ icon: Icon, label, color }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center"
        style={{ background: `${color}14` }}
      >
        <Icon size={14} color={color} strokeWidth={2} />
      </span>
      <span className="text-[13px] text-slate-700 leading-snug">{label}</span>
    </div>
  )
}
