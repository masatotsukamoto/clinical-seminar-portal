import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { validateSeminar } from '../lib/schema.js'
import { callOpenRouterJson, getOpenRouterConfig } from './openrouterClient.js'
import { buildRoute1SeminarId, groundExtractedSeminar } from './grounding.js'

const MAX_LLM_TEXT_CHARS = 2000
const DEFAULT_CONCURRENCY = 1
const DEFAULT_REQUEST_DELAY_MS = 3000
const DEFAULT_MAX_RETRIES = 3
const DEFAULT_RETRY_BASE_DELAY_MS = 3000
const DEFAULT_MAX_LLM_CALLS_PER_RUN = 45

const SYSTEM_PROMPT = `You classify Japanese public seminar pages for a clinical seminar portal.
Return only a JSON object. Do not invent facts.

Scope:
- Include clinical development, clinical trials, GCP/regulatory, clinical research, CRC/CRA/RBM/DCT/CRO, statistics/trial design.
- Include clinical development x AI as relevanceTier=2 only when the verified text explicitly discusses AI in clinical development or clinical research.
- Include business-oriented AI/DX only when business/process/data-utilization oriented as relevanceTier=3.
- Exclude recruitment, job descriptions, product-only promotion, purely academic research presentations, and certification hiring content.

Enums:
- targetAudience: one or more of ["若手","中堅","管理職","全員"]
- theme: one of ["CRC・施設現場","CRA実務","RBM/DCT","CRO管理","AI/DX","GCP・規制","統計・試験設計","臨床研究基礎"]
- format: one of ["Web","現地","Hybrid"]
- cost: one of ["無料","低額","有料","高額"]
- timeSlot: one of ["午前","午後","夕方","午前・午後","終日"]; use exactly "夕方" for evening.
- relevanceTier: 1 clinical development, 2 clinical development x AI, 3 business-oriented AI.

Grounding rules:
- Use only facts present in the verified text or the provided verified metadata.
- Do not add AI, industry trends, case studies, certification value, or practical benefits unless the verified text says so.
- officialUrl/date/format/cost must not be guessed.
- whatYouLearn must contain only topics grounded in the verified text.

Tone:
- whyCandidate must be Japanese, 60-110 characters, objective, and useful for deciding whether to inspect the official page.
- whyCandidate should summarize what the seminar covers and who may need to check it.
- Avoid promotional or definitive wording. Do not use phrases such as "最適", "絶好の機会", "即戦力", "活躍できます", "身につけましょう", "必須", "おすすめ", "参加すべき".
- Do not tell the reader to act. Do not overstate outcomes.
- whatYouLearn should be up to 3 short Japanese noun phrases grounded in the text.

JSON fields:
title, organizer, date, startTime, endTime, timeSlot, format, cost, costDetail, targetAudience, theme, attendeeImage, whyCandidate, whatYouLearn, notes, officialUrl, relevanceTier`

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function buildUserPrompt(candidate) {
  const text = String(candidate.extractedText || '').slice(0, MAX_LLM_TEXT_CHARS)
  return `Verified URL: ${candidate.finalUrl || candidate.url}
Discover title guess: ${candidate.rawTitleGuess || ''}
Discover date guess: ${candidate.rawDateGuess || ''}
Verified date guess: ${candidate.verifiedDateGuess || ''}
Signal strength: ${candidate.signalStrength}
Verify notes: ${(candidate.verifyNotes || []).join(', ')}

Extract from this verified text:
${text}`
}

function shouldExcludeBeforeLlm(item) {
  return item.verdict !== 'exists' ||
    item.verifyNotes?.some(note => note.startsWith('pdf_low_text')) ||
    item.pdfTextQuality?.ok === false ||
    !item.extractedText
}

function dedupeByUrl(items) {
  const seen = new Set()
  const output = []
  for (const item of items) {
    const key = item.finalUrl || item.url
    if (seen.has(key)) continue
    seen.add(key)
    output.push(item)
  }
  return output
}

function parseIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date
}

function formatMonth(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function buildDateWindow(now = new Date()) {
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  return {
    currentMonthStart: new Date(Date.UTC(year, month, 1)),
    start: new Date(Date.UTC(year, month + 1, 1)),
    endExclusive: new Date(Date.UTC(year, month + 3, 1)),
  }
}

function getCandidateDateHint(candidate) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate.verifiedDateGuess || '')) {
    return { source: 'verifiedDateGuess', value: candidate.verifiedDateGuess, date: parseIsoDate(candidate.verifiedDateGuess) }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate.rawDateGuess || '')) {
    return { source: 'rawDateGuess', value: candidate.rawDateGuess, date: parseIsoDate(candidate.rawDateGuess) }
  }
  return { source: 'none', value: null, date: null }
}

function classifyDateWindow(candidate, window) {
  const hint = getCandidateDateHint(candidate)
  if (!hint.date) return { keep: true, reason: 'date_unknown_kept', ...hint }
  if (hint.date < window.currentMonthStart) return { keep: false, reason: 'past_before_current_month', ...hint }
  if (hint.date < window.start) return { keep: false, reason: 'current_month', ...hint }
  if (hint.date >= window.endExclusive) return { keep: false, reason: 'after_target_window', ...hint }
  return { keep: true, reason: 'inside_target_window', ...hint }
}

function applyDateWindowFilter(items, now) {
  const window = buildDateWindow(now)
  const kept = []
  const excluded = []
  for (const candidate of items) {
    const decision = classifyDateWindow(candidate, window)
    if (decision.keep) {
      kept.push(candidate)
    } else {
      excluded.push({ candidate, decision })
    }
  }
  return { kept, excluded, window }
}

async function loadExistingSeminarKeys(pathToSeminars) {
  try {
    const seminars = JSON.parse(await readFile(pathToSeminars, 'utf8'))
    return {
      urls: new Set(seminars.map(item => item.officialUrl).filter(Boolean)),
      ids: new Set(seminars.map(item => item.id).filter(Boolean)),
      count: seminars.length,
    }
  } catch (error) {
    if (error.code === 'ENOENT') return { urls: new Set(), ids: new Set(), count: 0 }
    throw error
  }
}

function candidateId(candidate) {
  const officialUrl = candidate.finalUrl || candidate.url
  return buildRoute1SeminarId(candidate.sourceId, officialUrl)
}

function applyExistingSeminarSkip(items, existingKeys) {
  const kept = []
  const skipped = []
  for (const candidate of items) {
    const officialUrl = candidate.finalUrl || candidate.url
    const id = candidateId(candidate)
    const matchedByUrl = existingKeys.urls.has(officialUrl)
    const matchedById = existingKeys.ids.has(id)
    if (matchedByUrl || matchedById) {
      skipped.push({ candidate, reason: matchedByUrl ? 'existing_officialUrl' : 'existing_id', officialUrl, id })
    } else {
      kept.push(candidate)
    }
  }
  return { kept, skipped }
}

function sortForLlmPriority(items) {
  return [...items].sort((a, b) => {
    const strength = Number(b.signalStrength === 'strong') - Number(a.signalStrength === 'strong')
    if (strength !== 0) return strength
    return String(a.sourceId || '').localeCompare(String(b.sourceId || ''))
  })
}

function resolveMaxLlmCalls(options, env = globalThis.process?.env || {}) {
  const value = options.maxLlmCallsPerRun ?? env.MAX_LLM_CALLS_PER_RUN ?? DEFAULT_MAX_LLM_CALLS_PER_RUN
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : DEFAULT_MAX_LLM_CALLS_PER_RUN
}

async function runLimited(items, limit, worker, delayMs = 0) {
  if (limit <= 1) {
    const results = []
    for (let index = 0; index < items.length; index += 1) {
      if (index > 0 && delayMs > 0) await sleep(delayMs)
      results[index] = await worker(items[index], index)
    }
    return results
  }

  const results = []
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await worker(items[index], index)
      if (delayMs > 0) await sleep(delayMs)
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

function isRetryableOpenRouterError(error) {
  return error?.retryable ||
    error?.status === 429 ||
    error?.name === 'AbortError' ||
    /aborted/i.test(error?.message || '') ||
    /^openrouter_http_5\d\d$/.test(error?.message || '')
}

function retryDelay(baseDelayMs, attemptIndex) {
  return baseDelayMs * (2 ** attemptIndex)
}

async function callWithModelFallback(candidate, config, options) {
  const models = config.models?.length ? config.models : [config.model]
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
  const baseDelayMs = options.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS
  const attempts = []

  for (const model of models) {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const llm = await callOpenRouterJson({
          apiKey: config.apiKey,
          model,
          timeoutMs: options.llmTimeoutMs || 60000,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: buildUserPrompt(candidate) },
          ],
        })
        attempts.push({ model, attempt: attempt + 1, ok: true })
        return { llm, modelUsed: model, attempts }
      } catch (error) {
        const reason = error.name === 'SyntaxError' ? 'llm_json_parse_failed' : error.message
        attempts.push({ model, attempt: attempt + 1, ok: false, reason })
        if (!isRetryableOpenRouterError(error)) {
          throw Object.assign(error, { attempts, modelUsed: model })
        }
        if (attempt < maxRetries) await sleep(retryDelay(baseDelayMs, attempt))
      }
    }
  }

  const last = attempts.at(-1)
  const error = new Error(last?.reason || 'openrouter_all_models_failed')
  error.attempts = attempts
  error.modelUsed = last?.model
  throw error
}

async function extractOne(candidate, config, options = {}) {
  try {
    const { llm, modelUsed, attempts } = await callWithModelFallback(candidate, config, options)
    const grounded = groundExtractedSeminar(candidate, llm)
    if (grounded.discardReasons.length > 0) {
      return {
        ok: false,
        stage: 'grounding',
        candidate,
        reasons: grounded.discardReasons,
        groundingNotes: grounded.groundingNotes,
        contractFlags: grounded.contractFlags,
        modelUsed,
        modelAttempts: attempts,
      }
    }

    const validation = validateSeminar(grounded.seminar)
    if (!validation.ok) {
      return {
        ok: false,
        stage: 'validator',
        candidate,
        reasons: validation.fatalErrors.map(error => `${error.field}:${error.code}`),
        warnings: validation.warnings,
        seminar: grounded.seminar,
        modelUsed,
        modelAttempts: attempts,
      }
    }

    return {
      ok: true,
      seminar: grounded.seminar,
      sourceId: candidate.sourceId,
      signalStrength: candidate.signalStrength,
      groundingNotes: grounded.groundingNotes,
      warnings: validation.warnings,
      modelUsed,
      modelAttempts: attempts,
    }
  } catch (error) {
    const message = error.name === 'SyntaxError' ? 'llm_json_parse_failed' : error.message
    return {
      ok: false,
      stage: error.name === 'SyntaxError' ? 'parse' : 'llm',
      candidate,
      reasons: [message],
      modelUsed: error.modelUsed,
      modelAttempts: error.attempts || [],
    }
  }
}

function summarizeModelAttempts(results) {
  const summary = {}
  for (const attempt of results.flatMap(result => result.modelAttempts || [])) {
    if (!summary[attempt.model]) summary[attempt.model] = { attempts: 0, successes: 0, failures: 0, reasons: {} }
    summary[attempt.model].attempts += 1
    if (attempt.ok) {
      summary[attempt.model].successes += 1
    } else {
      summary[attempt.model].failures += 1
      summary[attempt.model].reasons[attempt.reason] = (summary[attempt.model].reasons[attempt.reason] || 0) + 1
    }
  }
  return summary
}

function candidateSummary(candidate) {
  return {
    sourceId: candidate.sourceId,
    url: candidate.url,
    finalUrl: candidate.finalUrl,
    rawTitleGuess: candidate.rawTitleGuess,
    verifiedDateGuess: candidate.verifiedDateGuess,
    rawDateGuess: candidate.rawDateGuess,
    signalStrength: candidate.signalStrength,
  }
}

export async function extractRoute1Candidates(options = {}) {
  const repoRoot = options.repoRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
  const inputPath = options.inputPath || path.join(repoRoot, 'pipeline/tmp/verified.route1.json')
  const outputPath = options.outputPath || path.join(repoRoot, 'pipeline/tmp/extracted.route1.json')
  const reportPath = options.reportPath || path.join(repoRoot, 'pipeline/tmp/extracted.route1.report.json')
  const existingSeminarsPath = options.existingSeminarsPath || path.join(repoRoot, 'src/data/seminars.json')
  const env = options.env || globalThis.process?.env || {}
  const verified = JSON.parse(await readFile(inputPath, 'utf8'))
  const excluded = verified.filter(shouldExcludeBeforeLlm)
  const dedupedEligible = dedupeByUrl(verified.filter(item => !shouldExcludeBeforeLlm(item)))
  const dateWindow = applyDateWindowFilter(dedupedEligible, options.now ? new Date(options.now) : new Date())
  const existingKeys = await loadExistingSeminarKeys(existingSeminarsPath)
  const existingSkip = applyExistingSeminarSkip(dateWindow.kept, existingKeys)
  const prioritized = sortForLlmPriority(existingSkip.kept)
  const maxLlmCallsPerRun = resolveMaxLlmCalls(options, env)
  const limitedByBudget = prioritized.slice(0, maxLlmCallsPerRun)
  const carriedOver = prioritized.slice(maxLlmCallsPerRun)
  const allEligible = limitedByBudget
  const eligible = Number.isInteger(options.limit) ? allEligible.slice(0, options.limit) : allEligible
  const limitCarriedOver = Number.isInteger(options.limit) ? allEligible.slice(options.limit) : []
  const config = getOpenRouterConfig(env)

  let results = []
  let skippedReason = null
  if (!config.apiKey && !options.mockExtractor) {
    skippedReason = 'OPENROUTER_API_KEY_missing'
  } else {
    results = await runLimited(
      eligible,
      options.concurrency || DEFAULT_CONCURRENCY,
      candidate => options.mockExtractor
        ? Promise.resolve(options.mockExtractor(candidate)).then(llm => {
            const grounded = groundExtractedSeminar(candidate, llm)
            if (grounded.discardReasons.length > 0) {
              return { ok: false, stage: 'grounding', candidate, reasons: grounded.discardReasons, groundingNotes: grounded.groundingNotes }
            }
            const validation = validateSeminar(grounded.seminar)
            return validation.ok
              ? { ok: true, seminar: grounded.seminar, sourceId: candidate.sourceId, signalStrength: candidate.signalStrength, warnings: validation.warnings, groundingNotes: grounded.groundingNotes }
              : { ok: false, stage: 'validator', candidate, reasons: validation.fatalErrors.map(error => `${error.field}:${error.code}`), groundingNotes: grounded.groundingNotes }
          })
        : extractOne(candidate, config, options),
      options.requestDelayMs ?? DEFAULT_REQUEST_DELAY_MS,
    )
  }

  const extracted = results.filter(result => result.ok).map(result => result.seminar)
  const rejected = [
    ...excluded.map(candidate => ({
      stage: 'pre_llm_filter',
      sourceId: candidate.sourceId,
      url: candidate.url,
      signalStrength: candidate.signalStrength,
      reasons: candidate.pdfTextQuality?.ok === false ? ['pdf_low_text'] : ['not_extractable'],
    })),
    ...dateWindow.excluded.map(({ candidate, decision }) => ({
      stage: 'date_window_filter',
      sourceId: candidate.sourceId,
      url: candidate.url,
      signalStrength: candidate.signalStrength,
      reasons: [decision.reason],
      dateSource: decision.source,
      dateValue: decision.value,
    })),
    ...existingSkip.skipped.map(({ candidate, reason, officialUrl, id }) => ({
      stage: 'existing_seminar_skip',
      sourceId: candidate.sourceId,
      url: candidate.url,
      signalStrength: candidate.signalStrength,
      reasons: [reason],
      officialUrl,
      id,
    })),
    ...carriedOver.map(candidate => ({
      stage: 'max_llm_calls_deferred',
      sourceId: candidate.sourceId,
      url: candidate.url,
      signalStrength: candidate.signalStrength,
      reasons: ['next_run_carry_over'],
    })),
    ...limitCarriedOver.map(candidate => ({
      stage: 'option_limit_deferred',
      sourceId: candidate.sourceId,
      url: candidate.url,
      signalStrength: candidate.signalStrength,
      reasons: ['option_limit'],
    })),
    ...results.filter(result => !result.ok).map(result => ({
      stage: result.stage,
      sourceId: result.candidate?.sourceId,
      url: result.candidate?.url,
      signalStrength: result.candidate?.signalStrength,
      reasons: result.reasons,
      contractFlags: result.contractFlags,
      modelUsed: result.modelUsed,
      groundingNotes: result.groundingNotes,
    })),
  ]

  const qualityWarningCounts = countBy(
    results.flatMap(result => result.groundingNotes || []).filter(note => note.startsWith('whyCandidate_quality_warning:')),
    note => note,
  )

  const report = {
    route: 'route1',
    generatedAt: new Date().toISOString(),
    inputVerified: verified.length,
    excludedBeforeLlm: excluded.length,
    eligibleAfterUrlDedupe: dedupedEligible.length,
    dateWindow: {
      currentMonth: formatMonth(dateWindow.window.currentMonthStart),
      targetMonths: [formatMonth(dateWindow.window.start), formatMonth(new Date(Date.UTC(dateWindow.window.start.getUTCFullYear(), dateWindow.window.start.getUTCMonth() + 1, 1)))],
      start: dateWindow.window.start.toISOString().slice(0, 10),
      endExclusive: dateWindow.window.endExclusive.toISOString().slice(0, 10),
      kept: dateWindow.kept.length,
      excluded: dateWindow.excluded.length,
      keptByReason: countBy(dateWindow.kept.map(candidate => classifyDateWindow(candidate, dateWindow.window)), item => item.reason),
      keptByDateSource: countBy(dateWindow.kept.map(candidate => classifyDateWindow(candidate, dateWindow.window)), item => item.source),
      excludedByReason: countBy(dateWindow.excluded, item => item.decision.reason),
      excludedByDateSource: countBy(dateWindow.excluded, item => item.decision.source),
      excludedExamples: dateWindow.excluded.slice(0, 8).map(({ candidate, decision }) => ({
        ...candidateSummary(candidate),
        reason: decision.reason,
        dateSource: decision.source,
        dateValue: decision.value,
      })),
    },
    existingSeminarSkip: {
      existingSeminars: existingKeys.count,
      skipped: existingSkip.skipped.length,
      byReason: countBy(existingSkip.skipped, item => item.reason),
      examples: existingSkip.skipped.slice(0, 5).map(item => ({ ...candidateSummary(item.candidate), reason: item.reason })),
    },
    maxLlmCallsPerRun,
    eligibleBeforeRunLimit: prioritized.length,
    deferredByMaxLlmCalls: carriedOver.length,
    deferredByOptionLimit: limitCarriedOver.length,
    eligibleForLlm: eligible.length,
    eligibleTotalBeforeLimit: prioritized.length,
    llmCalls: skippedReason ? 0 : eligible.length,
    skippedReason,
    success: extracted.length,
    parseFailures: results.filter(result => result.stage === 'parse').length,
    validatorDiscarded: results.filter(result => result.stage === 'validator').length,
    groundingDiscarded: results.filter(result => result.stage === 'grounding').length,
    llmFailures: results.filter(result => result.stage === 'llm').length,
    rejectionReasonCounts: countBy(rejected.flatMap(item => item.reasons || []), reason => reason),
    survivalBySignalStrength: {
      strong: {
        input: eligible.filter(item => item.signalStrength === 'strong').length,
        success: results.filter(item => item.ok && item.signalStrength === 'strong').length,
      },
      weak: {
        input: eligible.filter(item => item.signalStrength === 'weak').length,
        success: results.filter(item => item.ok && item.signalStrength === 'weak').length,
      },
    },
    tierCounts: countBy(extracted, item => String(item.relevanceTier)),
    model: config.model,
    models: config.models,
    modelAttemptSummary: summarizeModelAttempts(results),
    successByModel: countBy(results.filter(result => result.ok), result => result.modelUsed || 'unknown'),
    qualityWarningCounts,
    requestDelayMs: options.requestDelayMs ?? DEFAULT_REQUEST_DELAY_MS,
    maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
    retryBaseDelayMs: options.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS,
    textLimit: MAX_LLM_TEXT_CHARS,
    rejected,
  }

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(extracted, null, 2)}\n`, 'utf8')
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

  return { extracted, report, outputPath, reportPath }
}

const invokedPath = globalThis.process?.argv?.[1]
if (invokedPath && import.meta.url === pathToFileURL(path.resolve(invokedPath)).href) {
  extractRoute1Candidates()
    .then(result => {
      console.log(JSON.stringify({
        outputPath: result.outputPath,
        reportPath: result.reportPath,
        llmCalls: result.report.llmCalls,
        success: result.report.success,
        skippedReason: result.report.skippedReason,
        eligibleBeforeRunLimit: result.report.eligibleBeforeRunLimit,
        deferredByMaxLlmCalls: result.report.deferredByMaxLlmCalls,
        models: result.report.models,
        successByModel: result.report.successByModel,
      }, null, 2))
    })
    .catch(error => {
      console.error(error)
      globalThis.process?.exit?.(1)
    })
}