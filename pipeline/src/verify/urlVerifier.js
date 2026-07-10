import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import dns from 'node:dns/promises'
import tls from 'node:tls'
import zlib from 'node:zlib'

const DEFAULT_USER_AGENT =
  'clinical-seminar-portal-verify/0.1 (+https://github.com/masatotsukamoto/clinical-seminar-portal)'
const DEFAULT_TIMEOUT_MS = 15000
const DEFAULT_CONCURRENCY = 3
const MAX_EXTRACTED_TEXT_CHARS = 24000
const MIN_PDF_TEXT_CHARS = 200
const MIN_PDF_READABLE_CHARS = 120

const SOFT_404_PATTERNS = [
  /404\s+not\s+found/i,
  /page\s+not\s+found/i,
  /ページが見つかりません/,
  /お探しのページが見つかりません/,
  /指定されたページは存在しません/,
  /Not Found/i,
]

function cleanText(value) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|td|th|dt|dd|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeForMatch(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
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

async function fetchBytes(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': options.userAgent || DEFAULT_USER_AGENT,
        Accept: 'text/html,application/pdf,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    })
    const buffer = await response.arrayBuffer()
    return {
      status: response.status,
      ok: response.ok,
      finalUrl: response.url,
      contentType: response.headers.get('content-type') || '',
      buffer,
      redirected: response.redirected,
    }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchBytesWithRetry(url, options = {}) {
  const attempts = options.retries ?? 2
  let lastError
  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    try {
      return await fetchBytes(url, options)
    } catch (error) {
      lastError = error
      if (classifyFetchError(error) === 'timeout') break
    }
  }
  throw lastError
}

function classifyFetchError(error) {
  if (error.name === 'AbortError') return 'timeout'
  const message = `${error.message || ''} ${error.cause?.message || ''} ${error.cause?.code || ''}`
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(message)) return 'dns'
  if (/CERT|TLS|SSL|EPROTO|handshake/i.test(message)) return 'tls'
  if (/timeout|ETIMEDOUT/i.test(message)) return 'timeout'
  return 'fetch_failed'
}

function isPdfContent(contentType, url) {
  return /application\/pdf/i.test(contentType) || /\.pdf(?:$|[?#])/i.test(url)
}

function isHtmlContent(contentType) {
  return /text\/html|application\/xhtml\+xml/i.test(contentType) || contentType === ''
}

function pdfUnescape(value) {
  return value
    .replace(/\\([nrtbf()\\])/g, (_, char) => ({
      n: '\n',
      r: '\r',
      t: '\t',
      b: '\b',
      f: '\f',
      '(': '(',
      ')': ')',
      '\\': '\\',
    })[char] || char)
    .replace(/\\([0-7]{1,3})/g, (_, octal) => String.fromCharCode(Number.parseInt(octal, 8)))
}

function hexPdfStringToText(hex) {
  const cleanHex = hex.replace(/\s+/g, '')
  const bytes = []
  for (let index = 0; index < cleanHex.length - 1; index += 2) {
    bytes.push(Number.parseInt(cleanHex.slice(index, index + 2), 16))
  }
  const buffer = Buffer.from(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buffer.slice(2))
  }
  if (bytes.length > 2 && bytes.filter((byte, index) => index % 2 === 0 && byte === 0).length > bytes.length / 4) {
    try {
      return new TextDecoder('utf-16be').decode(buffer)
    } catch {
      // Fall through to latin1.
    }
  }
  return buffer.toString('latin1')
}

function sanitizePdfText(text) {
  return String(text || '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function readableLength(text) {
  return (String(text || '').match(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}A-Za-z0-9]/gu) || []).length
}

function extractPdfText(arrayBuffer) {
  const binary = Buffer.from(arrayBuffer).toString('latin1')
  const textParts = []
  const streamRe = /<<(?:.|\n|\r)*?>>\s*stream\r?\n?([\s\S]*?)\r?\n?endstream/g
  let match

  while ((match = streamRe.exec(binary))) {
    const dict = binary.slice(Math.max(0, match.index), binary.indexOf('stream', match.index))
    const raw = Buffer.from(match[1], 'latin1')
    let data
    try {
      data = /FlateDecode/i.test(dict) ? zlib.inflateSync(raw) : raw
    } catch {
      continue
    }

    const stream = data.toString('latin1')
    for (const item of stream.matchAll(/\((?:\\.|[^\\()])*\)\s*Tj/g)) {
      textParts.push(pdfUnescape(item[0].replace(/\)\s*Tj$/, '').slice(1)))
    }
    for (const item of stream.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
      textParts.push(hexPdfStringToText(item[1]))
    }
    for (const array of stream.matchAll(/\[((?:.|\n|\r)*?)\]\s*TJ/g)) {
      for (const item of array[1].matchAll(/\((?:\\.|[^\\()])*\)/g)) {
        textParts.push(pdfUnescape(item[0].slice(1, -1)))
      }
      for (const item of array[1].matchAll(/<([0-9A-Fa-f\s]+)>/g)) {
        textParts.push(hexPdfStringToText(item[1]))
      }
    }
  }

  return sanitizePdfText(textParts.join(' '))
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

function findDates(text) {
  const value = String(text || '')
  const dates = []
  const patterns = [
    /((20\d{2})[./-](\d{1,2})[./-](\d{1,2}))/g,
    /((20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日?)/g,
  ]

  for (const pattern of patterns) {
    let match
    while ((match = pattern.exec(value))) {
      const normalized = normalizeDate(match[2], match[3], match[4])
      if (normalized) dates.push({ normalized, raw: match[1], index: match.index })
    }
  }

  return dates
}

function extractVerifiedDate(text) {
  const labelPattern = /(開催日時|開催日|開催期間|イベント開催期間|日時|日程|期日)[：:\s]*([\s\S]{0,160})/g
  let labelMatch
  while ((labelMatch = labelPattern.exec(text))) {
    const dates = findDates(labelMatch[2])
    if (dates.length > 0) return dates[0].normalized
  }

  const dates = findDates(text)
  if (dates.length === 0) return null
  return dates[0].normalized
}

function isAggregatePage(item, text) {
  if (item.sourceId === 'pmda_seminar') {
    return /シンポジウム・ワークショップ（(?:令和)?[0-9０-９]+年度|シンポジウム・ワークショップ（20[0-9]{2}年度/.test(
      item.rawTitleGuess || text,
    )
  }
  return false
}

function isAmbiguousPmdaDate(item, text) {
  if (item.sourceId !== 'pmda_seminar') return false
  const labelMatches = [...String(text || '').matchAll(/(開催日時|開催日|開催期間|イベント開催期間|日時|日程)[：:\s]*([\s\S]{0,120})/g)]
  return labelMatches.length === 0 || !labelMatches.some(match => findDates(match[2]).length > 0)
}

function rawDateAppears(rawDateGuess, text) {
  if (!rawDateGuess) return false
  const [year, month, day] = rawDateGuess.split('-')
  const variants = [
    `${year}-${month}-${day}`,
    `${year}/${month}/${day}`,
    `${year}.${Number(month)}.${Number(day)}`,
    `${year}.${month}.${day}`,
    `${year}年${Number(month)}月${Number(day)}日`,
  ]
  const normalizedText = normalizeForMatch(text)
  return variants.some(variant => normalizedText.includes(normalizeForMatch(variant)))
}

function titleAppears(rawTitleGuess, text) {
  const title = normalizeForMatch(rawTitleGuess)
  const body = normalizeForMatch(text)
  if (!title || !body) return false
  if (body.includes(title)) return true

  for (let start = 0; start < title.length; start += 16) {
    const chunk = title.slice(start, start + 28)
    if (chunk.length >= 14 && body.includes(chunk)) return true
  }
  return false
}

function getSignalStrength(candidate, text) {
  const titleMatch = titleAppears(candidate.rawTitleGuess, text)
  const dateMatch = rawDateAppears(candidate.rawDateGuess, text)
  return titleMatch || dateMatch ? 'strong' : 'weak'
}

function hasSoft404(text, finalUrl) {
  return SOFT_404_PATTERNS.some(pattern => pattern.test(text)) || /\/404(?:\.html)?$/i.test(finalUrl)
}

function truncateText(text) {
  const redacted = String(text || '').replace(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
    '[redacted-email]',
  )
  if (redacted.length <= MAX_EXTRACTED_TEXT_CHARS) return redacted
  return redacted.slice(0, MAX_EXTRACTED_TEXT_CHARS)
}

export async function verifyCandidate(candidate, options = {}) {
  const verifyNotes = []
  try {
    const fetched = await fetchBytesWithRetry(candidate.url, options)
    const statusClass = Math.floor(fetched.status / 100)

    let extractedText = ''
    let contentKind = 'unknown'
    let pdfTextQuality = null
    if (isPdfContent(fetched.contentType, fetched.finalUrl)) {
      contentKind = 'pdf'
      try {
        extractedText = extractPdfText(fetched.buffer)
        const readableChars = readableLength(extractedText)
        pdfTextQuality = {
          chars: extractedText.length,
          readableChars,
          ok: extractedText.length >= MIN_PDF_TEXT_CHARS && readableChars >= MIN_PDF_READABLE_CHARS,
        }
        if (!pdfTextQuality.ok) {
          verifyNotes.push(
            `pdf_low_text:chars=${pdfTextQuality.chars},readable=${pdfTextQuality.readableChars}`,
          )
        }
        if (readableChars < 20 && candidate.rawTitleGuess) {
          verifyNotes.push('pdf_text_low_readability_used_discover_context')
          extractedText = `${candidate.rawTitleGuess} ${candidate.rawDateGuess || ''} ${extractedText}`.trim()
        }
      } catch (error) {
        return {
          ...candidate,
          finalUrl: fetched.finalUrl,
          verdict: 'dead',
          signalStrength: 'weak',
          contentType: fetched.contentType || 'application/pdf',
          verifiedDateGuess: null,
          extractedText: '',
          verifyNotes: [`pdf_parse_fail:${error.message}`],
          failureReason: 'pdf_parse_fail',
        }
      }
    } else if (isHtmlContent(fetched.contentType)) {
      contentKind = 'html'
      const decoded = decodeBuffer(fetched.buffer, fetched.contentType)
      extractedText = cleanText(decoded.text)
      verifyNotes.push(`charset:${decoded.charset}`)
    } else {
      const decoded = decodeBuffer(fetched.buffer, fetched.contentType)
      extractedText = cleanText(decoded.text)
      verifyNotes.push('non_html_non_pdf_text_attempt')
    }

    if (fetched.redirected && fetched.finalUrl !== candidate.url) {
      verifyNotes.push(`redirected:${fetched.finalUrl}`)
    }
    verifyNotes.push(`contentKind:${contentKind}`)

    let verdict = 'exists'
    let failureReason = null
    if (statusClass !== 2) {
      verdict = 'dead'
      failureReason = statusClass === 4 ? 'http_4xx' : statusClass === 5 ? 'http_5xx' : `http_${fetched.status}`
    } else if (!extractedText) {
      verdict = 'dead'
      failureReason = contentKind === 'pdf' ? 'pdf_parse_fail' : 'decode_fail'
    } else if (hasSoft404(extractedText, fetched.finalUrl)) {
      verdict = 'dead'
      failureReason = 'soft_404'
    }

    const aggregatePage = isAggregatePage({ ...candidate, finalUrl: fetched.finalUrl }, extractedText)
    const ambiguousPmdaDate = isAmbiguousPmdaDate(candidate, extractedText)
    let signalStrength = verdict === 'exists' ? getSignalStrength(candidate, extractedText) : 'weak'
    if (pdfTextQuality && !pdfTextQuality.ok) signalStrength = 'weak'
    if (aggregatePage) {
      signalStrength = 'weak'
      verifyNotes.push('aggregate_page')
    }
    if (ambiguousPmdaDate) {
      signalStrength = 'weak'
      verifyNotes.push('pmda_date_ambiguous')
    }
    if (signalStrength === 'weak') verifyNotes.push('discover_signals_not_found_in_body')
    const verifiedDateGuess = extractVerifiedDate(extractedText)
    if (candidate.rawDateGuess && verifiedDateGuess && candidate.rawDateGuess !== verifiedDateGuess) {
      verifyNotes.push(`date_guess_changed:${candidate.rawDateGuess}->${verifiedDateGuess}`)
    }

    return {
      ...candidate,
      finalUrl: fetched.finalUrl,
      verdict,
      signalStrength,
      contentType: fetched.contentType,
      verifiedDateGuess,
      extractedText: truncateText(extractedText),
      verifyNotes,
      ...(pdfTextQuality ? { pdfTextQuality } : {}),
      ...(failureReason ? { failureReason } : {}),
    }
  } catch (error) {
    const failureReason = classifyFetchError(error)
    return {
      ...candidate,
      finalUrl: null,
      verdict: 'dead',
      signalStrength: 'weak',
      contentType: null,
      verifiedDateGuess: null,
      extractedText: '',
      verifyNotes: [`${failureReason}:${error.message}`],
      failureReason,
    }
  }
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

function countBy(items, keyFn) {
  return items.reduce((acc, item) => {
    const key = keyFn(item)
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
}

async function tlsProbe(hostname) {
  return new Promise(resolve => {
    const socket = tls.connect({ host: hostname, port: 443, servername: hostname, timeout: 8000 }, () => {
      socket.end()
      resolve({ ok: true, authorized: socket.authorized, authorizationError: socket.authorizationError || null })
    })
    socket.on('timeout', () => {
      socket.destroy()
      resolve({ ok: false, reason: 'timeout' })
    })
    socket.on('error', error => resolve({ ok: false, reason: classifyFetchError(error), message: error.message }))
  })
}

async function diagnoseJcroa(options = {}) {
  const urls = ['https://www.jcroa.or.jp/', 'https://www.jcroa.or.jp/news/', 'https://www.jcroa.or.jp/seminar/']
  const hostname = 'www.jcroa.or.jp'
  const diagnosis = { hostname, dns: null, tls: null, fetchAttempts: [] }

  try {
    diagnosis.dns = { ok: true, records: await dns.lookup(hostname, { all: true }) }
  } catch (error) {
    diagnosis.dns = { ok: false, reason: classifyFetchError(error), message: error.message }
  }

  diagnosis.tls = await tlsProbe(hostname)

  const userAgents = [
    options.userAgent || DEFAULT_USER_AGENT,
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
  ]

  for (const url of urls) {
    for (const userAgent of userAgents) {
      try {
        const fetched = await fetchBytes(url, { ...options, timeoutMs: 8000, userAgent })
        diagnosis.fetchAttempts.push({
          url,
          userAgent: userAgent.startsWith('Mozilla') ? 'browser-like' : 'default',
          ok: fetched.ok,
          status: fetched.status,
          finalUrl: fetched.finalUrl,
        })
      } catch (error) {
        diagnosis.fetchAttempts.push({
          url,
          userAgent: userAgent.startsWith('Mozilla') ? 'browser-like' : 'default',
          ok: false,
          reason: classifyFetchError(error),
          message: error.message,
        })
      }
    }
  }

  return diagnosis
}

export async function verifyRoute1Candidates(options = {}) {
  const repoRoot = options.repoRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
  const inputPath = options.inputPath || path.join(repoRoot, 'pipeline/tmp/candidates.route1.json')
  const outputPath = options.outputPath || path.join(repoRoot, 'pipeline/tmp/verified.route1.json')
  const reportPath = options.reportPath || path.join(repoRoot, 'pipeline/tmp/verified.route1.report.json')
  const candidates = JSON.parse(await readFile(inputPath, 'utf8'))

  const verified = await runLimited(
    candidates,
    options.concurrency || DEFAULT_CONCURRENCY,
    candidate => verifyCandidate(candidate, options),
  )

  const jcroaDiagnosis = await diagnoseJcroa(options)
  const pdfItems = verified.filter(item => isPdfContent(item.contentType || '', item.finalUrl || item.url))
  const dateRechecked = verified.filter(item => item.verifiedDateGuess).length
  const dateChanged = verified.filter(
    item => item.rawDateGuess && item.verifiedDateGuess && item.rawDateGuess !== item.verifiedDateGuess,
  )

  const report = {
    route: 'route1',
    generatedAt: new Date().toISOString(),
    inputCandidates: candidates.length,
    verdictCounts: countBy(verified, item => item.verdict),
    signalStrengthCounts: countBy(verified, item => item.signalStrength),
    failureReasonCounts: countBy(verified.filter(item => item.failureReason), item => item.failureReason),
    sourceVerdictCounts: Object.entries(
      verified.reduce((acc, item) => {
        acc[item.sourceId] ||= { exists: 0, dead: 0 }
        acc[item.sourceId][item.verdict] = (acc[item.sourceId][item.verdict] || 0) + 1
        return acc
      }, {}),
    ).map(([sourceId, counts]) => ({ sourceId, ...counts })),
    pdf: {
      total: pdfItems.length,
      textExtracted: pdfItems.filter(item => item.pdfTextQuality?.ok).length,
      lowText: pdfItems.filter(item => item.pdfTextQuality && !item.pdfTextQuality.ok).length,
      failed: pdfItems.filter(item => item.failureReason === 'pdf_parse_fail').length,
      threshold: {
        minChars: MIN_PDF_TEXT_CHARS,
        minReadableChars: MIN_PDF_READABLE_CHARS,
      },
      lowTextExamples: pdfItems
        .filter(item => item.pdfTextQuality && !item.pdfTextQuality.ok)
        .slice(0, 10)
        .map(item => ({
          sourceId: item.sourceId,
          url: item.url,
          rawTitleGuess: item.rawTitleGuess,
          pdfTextQuality: item.pdfTextQuality,
          signalStrength: item.signalStrength,
        })),
    },
    aggregatePages: verified
      .filter(item => item.verifyNotes.includes('aggregate_page'))
      .map(item => ({ sourceId: item.sourceId, url: item.url, rawTitleGuess: item.rawTitleGuess })),
    dates: {
      verifiedDateGuessCount: dateRechecked,
      changedFromDiscoverCount: dateChanged.length,
      changedExamples: dateChanged.slice(0, 10).map(item => ({
        sourceId: item.sourceId,
        url: item.url,
        rawDateGuess: item.rawDateGuess,
        verifiedDateGuess: item.verifiedDateGuess,
      })),
    },
    soft404Examples: verified
      .filter(item => item.failureReason === 'soft_404')
      .slice(0, 10)
      .map(item => ({ sourceId: item.sourceId, url: item.url, finalUrl: item.finalUrl })),
    jcroaDiagnosis,
    textLimit: MAX_EXTRACTED_TEXT_CHARS,
  }

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(verified, null, 2)}\n`, 'utf8')
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

  return { verified, report, outputPath, reportPath }
}

const invokedPath = globalThis.process?.argv?.[1]
if (invokedPath && import.meta.url === pathToFileURL(path.resolve(invokedPath)).href) {
  verifyRoute1Candidates()
    .then(result => {
      console.log(
        JSON.stringify(
          {
            outputPath: result.outputPath,
            reportPath: result.reportPath,
            verdictCounts: result.report.verdictCounts,
            signalStrengthCounts: result.report.signalStrengthCounts,
            failureReasonCounts: result.report.failureReasonCounts,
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
