import { createHash } from 'node:crypto'
import { AUDIENCES, THEMES, COSTS, FORMATS } from '../../../src/utils/constants.js'

const TIME_SLOT_VALUES = ['午前', '午後', '夕方', '午前・午後', '終日']

function normalizeForMatch(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function textIncludes(text, value) {
  const needle = normalizeForMatch(value)
  if (!needle) return false
  return normalizeForMatch(text).includes(needle)
}

function normalizeDate(year, month, day) {
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function findDates(text) {
  const dates = []
  const patterns = [
    /((20\d{2})[./-](\d{1,2})[./-](\d{1,2}))/g,
    /((20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日?)/g,
  ]
  for (const pattern of patterns) {
    let match
    while ((match = pattern.exec(text || ''))) {
      const normalized = normalizeDate(match[2], match[3], match[4])
      if (normalized) dates.push({ normalized, raw: match[1], index: match.index })
    }
  }
  return dates
}

function dateAppears(text, dateValue) {
  if (!dateValue) return false
  const [year, month, day] = String(dateValue).split('-')
  if (!year || !month || !day) return false
  return [
    `${year}-${month}-${day}`,
    `${year}/${month}/${day}`,
    `${year}.${Number(month)}.${Number(day)}`,
    `${year}.${month}.${day}`,
    `${year}年${Number(month)}月${Number(day)}日`,
  ].some(value => textIncludes(text, value))
}

export function extractTimes(text) {
  const normalized = String(text || '').normalize('NFKC')
  const range = normalized.match(/(\d{1,2})[:：](\d{2})\s*[~〜\-－–]\s*(\d{1,2})[:：](\d{2})/)
  if (range) {
    return {
      startTime: `${range[1].padStart(2, '0')}:${range[2]}`,
      endTime: `${range[3].padStart(2, '0')}:${range[4]}`,
    }
  }
  const times = [...normalized.matchAll(/(\d{1,2})[:：](\d{2})/g)].map(match => `${match[1].padStart(2, '0')}:${match[2]}`)
  return {
    startTime: times[0] || null,
    endTime: times[1] || null,
  }
}

function inferFormat(text, llmFormat) {
  const normalized = String(text || '').normalize('NFKC')
  const hasWeb = /Web|WEB|オンライン|ウェビナー|Zoom|ライブ配信|オンデマンド/i.test(normalized)
  const hasVenue = /会場|現地|対面|来場|開催場所|ハイブリッド/i.test(normalized)
  if (/ハイブリッド|Hybrid/i.test(normalized) || (hasWeb && hasVenue)) return 'Hybrid'
  if (hasWeb) return 'Web'
  if (hasVenue) return '現地'
  return FORMATS.includes(llmFormat) ? llmFormat : null
}

function inferCost(text) {
  const normalized = String(text || '').normalize('NFKC')
  if (/無料|参加費\s*0円|受講料\s*0円/.test(normalized)) return { cost: '無料', costDetail: '無料' }
  const labeled = normalized.match(/(参加費|受講料|費用|会費|価格|受講費)\s*[:：]?\s*([0-9][0-9,]*)\s*円/)
  const yen = labeled || normalized.match(/([0-9][0-9,]*)\s*円/)
  if (!yen) return { cost: null, costDetail: null }
  const label = labeled ? labeled[1] : null
  const amountText = labeled ? labeled[2] : yen[1]
  const amount = Number(amountText.replace(/,/g, ''))
  const cost = amount <= 10000 ? '低額' : amount >= 40000 ? '高額' : '有料'
  const costDetail = label ? `${label} ${amountText}円` : `${amountText}円`
  return { cost, costDetail }
}

function inferTimeSlot(startTime, endTime, llmTimeSlot) {
  if (TIME_SLOT_VALUES.includes(llmTimeSlot)) return llmTimeSlot
  if (!startTime) return '終日'
  const hour = Number(startTime.slice(0, 2))
  const endHour = endTime ? Number(endTime.slice(0, 2)) : hour
  if (hour < 12 && endHour <= 12) return '午前'
  if (hour < 12 && endHour > 12) return '午前・午後'
  if (hour >= 17) return '夕方'
  if (endHour - hour >= 6) return '終日'
  return '午後'
}

function sanitizeString(value, fallback = '') {
  return String(value || fallback).replace(/\s+/g, ' ').trim()
}

function arrayFromEnum(value, allowed, fallback) {
  const source = Array.isArray(value) ? value : [value]
  const filtered = source.filter(item => allowed.includes(item))
  return filtered.length > 0 ? [...new Set(filtered)] : fallback
}

function findWhyCandidateQualityWarnings(value) {
  const text = String(value || '')
  const patterns = [
    ['最適', /最適/],
    ['絶好の機会', /絶好の機会/],
    ['即戦力', /即戦力/],
    ['活躍できます', /活躍できます/],
    ['しましょう', /しましょう/],
    ['必須', /必須/],
    ['おすすめ', /おすすめ|お勧め/],
    ['参加すべき', /参加すべき/],
  ]
  return patterns
    .filter(([, pattern]) => pattern.test(text))
    .map(([label]) => `whyCandidate_quality_warning:${label}`)
}
export function buildRoute1SeminarId(sourceId, officialUrl) {
  const hash = createHash('sha1').update(String(officialUrl || '')).digest('hex').slice(0, 16)
  return `route1-${sourceId}-${hash}`
}

export function groundExtractedSeminar(candidate, llm) {
  const text = candidate.extractedText || ''
  const notes = []
  const discardReasons = []

  const officialUrl = candidate.finalUrl || candidate.url
  if (llm.officialUrl && llm.officialUrl !== officialUrl) {
    notes.push('official_url_replaced_with_verified_final_url')
  }

  let date = /^\d{4}-\d{2}-\d{2}$/.test(llm.date || '') && dateAppears(text, llm.date)
    ? llm.date
    : null
  if (!date && candidate.verifiedDateGuess) {
    date = candidate.verifiedDateGuess
    notes.push('date_fallback_to_verifiedDateGuess')
  }
  if (!date && /^\d{4}-\d{2}-\d{2}$/.test(candidate.rawDateGuess || '')) {
    date = candidate.rawDateGuess
    notes.push('date_fallback_to_rawDateGuess')
  }
  if (!date) discardReasons.push('date_unverified')

  const times = extractTimes(text)
  const startTime = times.startTime || null
  const endTime = times.endTime || null
  if (!startTime || !endTime) notes.push('time_unverified_null_allowed')

  const format = inferFormat(text, llm.format)
  if (!format || !FORMATS.includes(format)) discardReasons.push('format_unverified')

  const inferredCost = inferCost(text)
  const llmCost = COSTS.includes(llm.cost) ? llm.cost : null
  const cost = inferredCost.cost || llmCost
  let costDetail = inferredCost.costDetail || sanitizeString(llm.costDetail)
  if (!costDetail && cost) {
    costDetail = cost
    notes.push('costDetail_fallback_to_cost')
  }
  if (!cost || !COSTS.includes(cost)) discardReasons.push('cost_unverified')

  const theme = THEMES.includes(llm.theme) ? llm.theme : '臨床研究基礎'
  if (!THEMES.includes(llm.theme)) notes.push(`theme_invalid_fallback:${llm.theme ?? 'missing'}->臨床研究基礎`)

  const targetAudience = arrayFromEnum(llm.targetAudience, AUDIENCES, ['全員'])
  const rawAudience = Array.isArray(llm.targetAudience) ? llm.targetAudience : [llm.targetAudience]
  if (!rawAudience.some(item => AUDIENCES.includes(item))) {
    notes.push('targetAudience_invalid_fallback:全員')
  }

  const relevanceTier = [1, 2, 3].includes(Number(llm.relevanceTier)) ? Number(llm.relevanceTier) : 1
  if (![1, 2, 3].includes(Number(llm.relevanceTier))) {
    notes.push(`relevanceTier_invalid_fallback:${llm.relevanceTier ?? 'missing'}->1`)
  }

  const seminar = {
    id: buildRoute1SeminarId(candidate.sourceId, officialUrl),
    title: sanitizeString(llm.title || candidate.rawTitleGuess),
    organizer: sanitizeString(llm.organizer || candidate.sourceId),
    date,
    startTime,
    endTime,
    timeSlot: inferTimeSlot(startTime, endTime, llm.timeSlot),
    format,
    cost,
    costDetail,
    targetAudience,
    theme,
    attendeeImage: Array.isArray(llm.attendeeImage) && llm.attendeeImage.length > 0
      ? llm.attendeeImage.map(item => sanitizeString(item)).filter(Boolean)
      : targetAudience,
    whyCandidate: sanitizeString(llm.whyCandidate),
    whatYouLearn: Array.isArray(llm.whatYouLearn)
      ? llm.whatYouLearn.map(item => sanitizeString(item)).filter(Boolean).slice(0, 3)
      : [],
    notes: llm.notes ? sanitizeString(llm.notes) : null,
    officialUrl,
    relevanceTier,
  }

  if (!seminar.whyCandidate) discardReasons.push('whyCandidate_missing')
  notes.push(...findWhyCandidateQualityWarnings(seminar.whyCandidate))
  if (seminar.whatYouLearn.length === 0) discardReasons.push('whatYouLearn_missing')

  return {
    seminar,
    groundingNotes: notes,
    discardReasons,
    contractFlags: discardReasons.includes('cost_unverified')
      ? { discardCandidate: true, reasonCode: 'UNRESOLVED_COST_NOT_FILTERABLE' }
      : undefined,
  }
}
