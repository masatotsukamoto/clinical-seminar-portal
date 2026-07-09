import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DEFAULT_USER_AGENT =
  'clinical-seminar-portal-discover/0.1 (+https://github.com/masatotsukamoto/clinical-seminar-portal)'
const DEFAULT_TIMEOUT_MS = 12000
const DEFAULT_CONCURRENCY = 3

const NOISE_PATTERNS = [
  /採用|求人|業務説明会|職種説明会/,
  /開催報告|活動報告|レポート/,
  /受賞|就任|サイト公開|リニューアル/,
  /公募|募集のお知らせ/,
  /試験のお知らせ|認定試験|申請書|申請要領|更新申請/,
  /入会|会員|FAQ|お問合せ|問い合わせ|アクセス/,
]

const SEMINAR_SIGNALS =
  /セミナー|研修|講習|講演|研究会|ワークショップ|シンポジウム|学術集会|臨床研究|臨床試験|治験|GCP|CRC|AI|DX/i

const DETAIL_URL_SIGNALS =
  /\/news\/\d+\.html|\/seminar\/[^/]+\.html|\/profession\/crc\/training\?sid=|\/cms\/wp-content\/uploads\/.*\.(pdf|html?)|\/kenshukai\/|\/news_training\/\d+|\/symposia\/\d+\.html|\/seminars\/detail\/\d+|event_detail|event_calendar\.asp/i

function cleanText(value) {
  return String(value || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|tr|td|th|dt|dd|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#0*39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanContext(value) {
  return cleanText(
    String(value || '')
      .replace(/<[^>]*class=["'][^"']*["'][^>]*>/gi, ' ')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/[.#][A-Za-z0-9_-]+\s*\{[^}]+\}/g, ' '),
  )
}

function detectCharset(buffer, contentType) {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(buffer.slice(0, 4096))
  const match =
    String(contentType || '').match(/charset=([^;]+)/i) ||
    head.match(/charset=["']?([^"'\s/>]+)/i)
  return String(match?.[1] || 'utf-8')
    .toLowerCase()
    .replace('shift-jis', 'shift_jis')
    .replace('sjis', 'shift_jis')
}

function decodeBuffer(buffer, contentType) {
  const charset = detectCharset(buffer, contentType)
  try {
    return {
      charset,
      text: new TextDecoder(charset, { fatal: false }).decode(buffer),
    }
  } catch {
    return {
      charset: 'utf-8',
      text: new TextDecoder('utf-8', { fatal: false }).decode(buffer),
    }
  }
}

async function fetchText(url, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': options.userAgent || DEFAULT_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    })
    const buffer = await response.arrayBuffer()
    const decoded = decodeBuffer(buffer, response.headers.get('content-type'))
    return {
      ok: response.ok,
      status: response.status,
      url: response.url,
      charset: decoded.charset,
      html: decoded.text,
      contentType: response.headers.get('content-type'),
    }
  } finally {
    clearTimeout(timer)
  }
}

function extractAnchors(html, baseUrl) {
  const anchors = []
  const anchorRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let match

  while ((match = anchorRe.exec(html))) {
    const rawHref = match[1]
    if (!rawHref || /^(javascript:|mailto:|tel:)/i.test(rawHref)) continue

    try {
      const url = new URL(rawHref, baseUrl).href
      const inner = match[2].replace(/<img\b[^>]*alt=["']([^"']*)["'][^>]*>/gi, ' $1 ')
      const text = cleanText(inner)
      const context = cleanContext(html.slice(Math.max(0, match.index - 700), anchorRe.lastIndex + 700))
      anchors.push({ url, text, context })
    } catch {
      // Ignore malformed links; discover is intentionally fail-soft.
    }
  }

  return anchors
}

function normalizeDateMatch(year, month, day) {
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function extractDateGuess(text) {
  const value = cleanText(text)
  const matches = []
  const patterns = [
    /((20\d{2})[./-](\d{1,2})[./-](\d{1,2}))/g,
    /((20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日?)/g,
  ]

  for (const pattern of patterns) {
    let match
    while ((match = pattern.exec(value))) {
      const normalized = normalizeDateMatch(match[2], match[3], match[4])
      if (normalized) matches.push({ raw: match[1], normalized, index: match.index })
    }
  }

  if (matches.length === 0) return null
  // Prefer the last date-like token in the title/context so a leading publication date is less likely to win.
  return matches.sort((a, b) => a.index - b.index).at(-1).normalized
}

function isNoise(text, sourcePolicy = {}) {
  const combined = cleanText(text)
  const configured = (sourcePolicy.excludeSignals || []).map(signal => new RegExp(signal))
  return [...NOISE_PATTERNS, ...configured].some(pattern => pattern.test(combined))
}

function candidateFromAnchor(source, anchor, title, dateText) {
  return {
    sourceId: source.id,
    url: anchor.url,
    rawTitleGuess: cleanText(title || anchor.text || anchor.context).slice(0, 300),
    rawDateGuess: extractDateGuess(dateText || title || anchor.text || anchor.context),
    discoveredVia: 'route1',
    priority: source.priority,
  }
}

function parseKeio(source, page) {
  return extractAnchors(page.html, page.url)
    .filter(anchor => /\/news\/\d+\.html$/i.test(new URL(anchor.url).pathname))
    .filter(anchor => /セミナー|講習|研修|Web開催|WEB開催|臨床研究|治験/i.test(anchor.text))
    .filter(anchor => !isNoise(anchor.text))
    .map(anchor => candidateFromAnchor(source, anchor, anchor.text, anchor.text))
}

function parseJscpt(source, page) {
  return extractAnchors(page.html, page.url)
    .filter(anchor =>
      /\/profession\/crc\/training\?sid=crc\d+|\/cms\/wp-content\/uploads\/20\d{2}\/\d{2}\/.*\.pdf$/i.test(
        anchor.url,
      ),
    )
    .filter(anchor => /CRC|臨床研究|臨床薬理|セミナー|研修|講習|開催案内|薬理/i.test(anchor.text + anchor.context))
    .filter(anchor => !isNoise(anchor.text + anchor.context))
    .map(anchor => {
      const code = anchor.url.match(/CRC-(\d+)/i)?.[1]
      let title = anchor.text === '開催案内' ? anchor.context : anchor.text
      if (code) {
        const blockMatch = anchor.context.match(
          new RegExp(`承認番号\\s*CRC-${code}[\\s\\S]*?(?=開催案内\\s*承認番号\\s*CRC-|$)`, 'i'),
        )
        if (blockMatch) title = blockMatch[0]
      }
      return candidateFromAnchor(source, anchor, title, title)
    })
}

function parseJsctr(source, page) {
  const currentBlocks = [...page.html.matchAll(/<div class=["']nopast["'][^>]*>([\s\S]*?)<!--\s*\/\.nopast\s*-->/gi)]
  const currentCandidates = currentBlocks.flatMap(blockMatch => {
    const block = blockMatch[1]
    const sectionId = block.match(/<div id=["']([^"']+)["']><\/div>/i)?.[1]
    const h3 = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1]
    if (!h3) return []
    const anchor = h3.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
    const href = anchor?.[1]
    const title = cleanText(anchor ? anchor[2] : h3)
    if (!title || isNoise(title)) return []
    const pageUrl = sectionId ? `${page.url.split('#')[0]}#${sectionId}` : page.url
    return [
      {
        sourceId: source.id,
        url: pageUrl,
        rawTitleGuess: title,
        rawDateGuess: extractDateGuess(title + cleanContext(block)),
        discoveredVia: 'route1',
        priority: source.priority,
      },
    ]
  })

  return currentCandidates
}

function parseJcroa(source, page) {
  return extractAnchors(page.html, page.url)
    .filter(anchor => /jcroa\.or\.jp/i.test(anchor.url))
    .filter(anchor => /セミナー|研修|講習|CRO|臨床|治験|開催/i.test(anchor.text + anchor.context))
    .filter(anchor => DETAIL_URL_SIGNALS.test(anchor.url) || SEMINAR_SIGNALS.test(anchor.text))
    .filter(anchor => !isNoise(anchor.text + anchor.context))
    .map(anchor => candidateFromAnchor(source, anchor, anchor.text || anchor.context, anchor.text || anchor.context))
}

function parsePmrj(source, page) {
  return extractAnchors(page.html, page.url)
    .filter(anchor => /kenshu\.pmrj\.jp|pmrj-rs\.jp/i.test(anchor.url))
    .filter(anchor => /研修|講座|コース|セミナー|レギュラトリー|開催|2026/i.test(anchor.text + anchor.context))
    .filter(anchor => /news_training\/\d+|workshop|course|program|uploads\/.*\.pdf/i.test(anchor.url))
    .filter(anchor => !/archive|過去|申込方法|利用規約|問合せ|login|ユーザー登録|certification/i.test(anchor.url + anchor.text))
    .filter(anchor => !isNoise(anchor.text + anchor.context))
    .map(anchor => candidateFromAnchor(source, anchor, anchor.text || anchor.context, anchor.text || anchor.context))
}

async function discoverPmrjProducts(source, options) {
  if (!source.apiProductsUrl) return []
  const page = await fetchText(source.apiProductsUrl, {
    ...options,
    userAgent: options.userAgent || DEFAULT_USER_AGENT,
  })
  if (!page.ok) throw new Error(`pmrj_api_http_${page.status}`)
  const payload = JSON.parse(page.html)
  const categories = Object.values(payload.categories || {})
  const candidates = []

  for (const category of categories) {
    for (const product of category.products || []) {
      const title = (product.title || [])
        .map(part => cleanText(`${part.name1 || ''} ${part.name2 || ''}`))
        .filter(Boolean)
        .join(' ')
      if (!title || isNoise(title)) continue

      if (!product.pamphlet_id && !product.outer_url) continue

      const url = product.pamphlet_id
        ? `https://pmrj.s-lms.net/api/pamphlet/${product.pamphlet_id}`
        : product.outer_url

      candidates.push({
        sourceId: source.id,
        url,
        rawTitleGuess: title,
        rawDateGuess: extractDateGuess(product.training_date || title),
        discoveredVia: 'route1',
        priority: source.priority,
      })
    }
  }

  return candidates
}

function parseGeneric(source, page) {
  return extractAnchors(page.html, page.url)
    .filter(anchor => {
      if (source.id === 'pmda_seminar') {
        return /\/symposia\/0[12]\d{2}\.html$/i.test(anchor.url) && extractDateGuess(anchor.text + anchor.context)
      }
      if (source.id === 'johokiko') {
        return /johokiko\.co\.jp\/(seminar_medical|seminar_chemical)\/[A-Z]{1,4}\d{6}\.php$/i.test(anchor.url)
      }
      if (source.id === 'monodukuri') {
        return /monodukuri\.com\/seminars\/detail\/\d+$/i.test(anchor.url)
      }
      if (source.id === 'm3_kenkyuukai') {
        return /event_detail|event_calendar\.asp\?.*(event_id|id|k_id)=/i.test(anchor.url)
      }
      return DETAIL_URL_SIGNALS.test(anchor.url) || SEMINAR_SIGNALS.test(anchor.text + anchor.context)
    })
    .filter(anchor => /https?:\/\//.test(anchor.url))
    .filter(anchor => !isNoise(anchor.text + anchor.context))
    .map(anchor => {
      const title = anchor.text && anchor.text.length > 4 ? anchor.text : anchor.context
      return candidateFromAnchor(source, anchor, title, `${anchor.text} ${anchor.context}`)
    })
}

const PARSERS = {
  keio_ctr: parseKeio,
  jscpt_crc_training: parseJscpt,
  jsctr: parseJsctr,
  jcroa: parseJcroa,
  pmrj: parsePmrj,
  generic: parseGeneric,
}

function dedupeCandidates(candidates) {
  const seen = new Set()
  const output = []
  for (const candidate of candidates) {
    const key = candidate.url.replace(/#$/, '')
    if (seen.has(key)) continue
    seen.add(key)
    output.push({ ...candidate, url: key })
  }
  return output
}

async function runLimited(items, limit, worker) {
  const results = []
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await worker(items[index], index)
    }
  })
  await Promise.all(workers)
  return results
}

async function discoverSource(source, policy, options) {
  const parser = PARSERS[source.parser] || parseGeneric
  const sourceCandidates = []
  const fetches = []
  const failures = []
  let droppedNoise = 0

  if (source.id === 'pmrj' && source.apiProductsUrl) {
    try {
      const apiCandidates = await discoverPmrjProducts(source, options)
      sourceCandidates.push(...apiCandidates)
      fetches.push({
        url: source.apiProductsUrl,
        finalUrl: source.apiProductsUrl,
        status: 200,
        charset: 'utf-8',
        ok: true,
      })
    } catch (error) {
      failures.push({
        url: source.apiProductsUrl,
        reason: error.name === 'AbortError' ? 'timeout' : error.message,
      })
    }
  }

  for (const url of source.listUrls || []) {
    try {
      const page = await fetchText(url, options)
      fetches.push({
        url,
        finalUrl: page.url,
        status: page.status,
        charset: page.charset,
        ok: page.ok,
      })
      if (!page.ok) {
        failures.push({ url, reason: `http_${page.status}` })
        continue
      }
      const beforeGeneric = parseGeneric(source, page).length
      const parsed = parser(source, page)
      droppedNoise += Math.max(0, beforeGeneric - parsed.length)
      sourceCandidates.push(...parsed)
    } catch (error) {
      failures.push({
        url,
        reason: error.name === 'AbortError' ? 'timeout' : error.message,
      })
    }
  }

  const deduped = dedupeCandidates(sourceCandidates)
  if (deduped.length === 0 && failures.length === 0) {
    failures.push({ reason: 'structure_mismatch_or_zero_candidates' })
  }

  return {
    sourceId: source.id,
    priority: source.priority,
    candidates: deduped,
    log: {
      sourceId: source.id,
      priority: source.priority,
      fetched: fetches,
      candidateCount: deduped.length,
      droppedNoise,
      failures,
    },
  }
}

export async function discoverRoute1FixedSources(options = {}) {
  const repoRoot = options.repoRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
  const sourcesPath = options.sourcesPath || path.join(repoRoot, 'pipeline/config/sources.json')
  const outputPath = options.outputPath || path.join(repoRoot, 'pipeline/tmp/candidates.route1.json')
  const reportPath = options.reportPath || path.join(repoRoot, 'pipeline/tmp/candidates.route1.report.json')
  const config = JSON.parse(await readFile(sourcesPath, 'utf8'))
  const policy = config.collection_policy || {}
  const sources = config.route1_fixed_sources || []

  const results = await runLimited(
    sources,
    options.concurrency || DEFAULT_CONCURRENCY,
    source => discoverSource(source, policy, options),
  )

  const candidates = dedupeCandidates(results.flatMap(result => result.candidates))
  const report = {
    route: 'route1',
    generatedAt: new Date().toISOString(),
    totalCandidates: candidates.length,
    sourceSummary: results.map(result => result.log),
  }

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(candidates, null, 2)}\n`, 'utf8')
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

  return { candidates, report, outputPath, reportPath }
}

const invokedPath = globalThis.process?.argv?.[1]
if (invokedPath && import.meta.url === pathToFileURL(path.resolve(invokedPath)).href) {
  discoverRoute1FixedSources()
    .then(result => {
      console.log(
        JSON.stringify(
          {
            outputPath: result.outputPath,
            reportPath: result.reportPath,
            totalCandidates: result.candidates.length,
            sourceCounts: result.report.sourceSummary.map(source => ({
              sourceId: source.sourceId,
              count: source.candidateCount,
              failures: source.failures,
              droppedNoise: source.droppedNoise,
            })),
          },
          null,
          2,
        ),
      )
    })
    .catch(error => {
      console.error(error)
      globalThis.process?.exit?.(1)
    })
}
