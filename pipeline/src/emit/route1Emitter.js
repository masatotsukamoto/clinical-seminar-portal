import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { validateSeminars } from '../lib/schema.js'

const DEFAULT_ROUTE = 'route1'
const ZERO_SOURCE_FAILURE_STAGES = new Set(['grounding', 'validator', 'parse', 'llm', 'pre_llm_filter'])

function parseArgs(argv = []) {
  const options = {}
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dry-run') {
      options.dryRun = true
    } else if (arg === '--force') {
      options.force = true
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase())
      options[key] = argv[i + 1]
      i += 1
    }
  }
  return options
}

function parseJsonArray(text, label) {
  const parsed = JSON.parse(text)
  if (!Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON array`)
  }
  return parsed
}

function parseIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date
}

function formatIsoDate(date) {
  return date.toISOString().slice(0, 10)
}

function formatMonth(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export function buildDateWindow(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now)
  const year = date.getFullYear()
  const month = date.getMonth()
  return {
    start: new Date(Date.UTC(year, month + 1, 1)),
    endExclusive: new Date(Date.UTC(year, month + 3, 1)),
  }
}

function classifyDate(value, window) {
  const date = parseIsoDate(value)
  if (!date) return { keep: false, reason: 'missing_or_invalid_date' }
  if (date < window.start) return { keep: false, reason: 'before_target_window' }
  if (date >= window.endExclusive) return { keep: false, reason: 'after_target_window' }
  return { keep: true, reason: 'inside_target_window' }
}

function countBy(items, keyFn) {
  return items.reduce((acc, item) => {
    const key = keyFn(item) || 'unknown'
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
}

function sourceIdFromSeminar(seminar) {
  if (seminar?.sourceId) return seminar.sourceId
  const match = String(seminar?.id || '').match(/^route1-(.+)-[0-9a-f]{16}$/)
  return match?.[1] || 'unknown'
}

function dedupeSeminars(seminars) {
  const seen = new Map()
  const kept = []
  const duplicates = []

  for (const seminar of seminars) {
    const key = seminar.officialUrl || seminar.id
    if (!key) {
      kept.push(seminar)
      continue
    }
    if (seen.has(key)) {
      duplicates.push({
        key,
        keptId: seen.get(key).id,
        droppedId: seminar.id,
        droppedTitle: seminar.title,
      })
      continue
    }
    seen.set(key, seminar)
    kept.push(seminar)
  }

  return { kept, duplicates }
}

function stripEmitOnlyFields(seminar) {
  const { contractFlags, sourceId, relevanceTier, ...appSeminar } = seminar
  return appSeminar
}

async function readJsonIfExists(filePath, fallback = null) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

function analyzeExtractReport(extractReport, adoptedBySource) {
  const rejected = Array.isArray(extractReport?.rejected) ? extractReport.rejected : []
  const rejectedBySource = {}

  for (const item of rejected) {
    const sourceId = item.sourceId || 'unknown'
    rejectedBySource[sourceId] ||= { total: 0, failureLike: 0, stages: {} }
    rejectedBySource[sourceId].total += 1
    rejectedBySource[sourceId].stages[item.stage || 'unknown'] = (rejectedBySource[sourceId].stages[item.stage || 'unknown'] || 0) + 1
    if (ZERO_SOURCE_FAILURE_STAGES.has(item.stage)) rejectedBySource[sourceId].failureLike += 1
  }

  const zeroSourceFailures = Object.entries(rejectedBySource)
    .filter(([sourceId, stats]) => (adoptedBySource[sourceId] || 0) === 0 && stats.failureLike > 0)
    .map(([sourceId, stats]) => ({ sourceId, ...stats }))

  return { rejectedBySource, zeroSourceFailures }
}

function buildGuards({ adoptedCount, zeroSourceFailures, force }) {
  const warnings = []
  const blockers = []

  if (adoptedCount === 0) {
    blockers.push({
      code: 'ZERO_ADOPTED',
      message: 'Emit result is 0 items; keeping existing seminars.json to avoid accidental empty snapshot.',
    })
  }


  if (zeroSourceFailures.length > 0) {
    blockers.push({
      code: 'SOURCE_ZERO_FAILURE',
      message: 'At least one source had rejected candidates but no adopted seminar, indicating a possible source-level failure.',
      sources: zeroSourceFailures,
    })
  }

  if (force && blockers.length > 0) {
    warnings.push(...blockers.map(blocker => ({ ...blocker, forced: true })))
    return { shouldWrite: true, blockers: [], warnings }
  }

  return { shouldWrite: blockers.length === 0, blockers, warnings }
}

export async function emitRoute1Snapshot(options = {}) {
  const repoRoot = options.repoRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
  const inputPath = options.inputPath || path.join(repoRoot, 'pipeline/tmp/extracted.route1.json')
  const outputPath = options.outputPath || path.join(repoRoot, 'src/data/seminars.json')
  const reportPath = options.reportPath || path.join(repoRoot, 'pipeline/tmp/emit.route1.report.json')
  const existingPath = options.existingPath || path.join(repoRoot, 'src/data/seminars.json')
  const extractReportPath = options.extractReportPath || path.join(repoRoot, 'pipeline/tmp/extracted.route1.report.json')
  const now = options.now ? new Date(options.now) : new Date()
  const dryRun = Boolean(options.dryRun)

  const input = parseJsonArray(await readFile(inputPath, 'utf8'), inputPath)
  const previous = parseJsonArray(await readFile(existingPath, 'utf8'), existingPath)
  const extractReport = await readJsonIfExists(extractReportPath, null)
  const window = buildDateWindow(now)

  const rejected = []
  const costReady = input.filter(seminar => {
    if (seminar?.contractFlags?.discardCandidate) {
      rejected.push({
        stage: 'cost_filter',
        id: seminar.id,
        officialUrl: seminar.officialUrl,
        title: seminar.title,
        reasons: [seminar.contractFlags.reasonCode || 'DISCARD_CANDIDATE'],
      })
      return false
    }
    return true
  })

  const dateReady = []
  for (const seminar of costReady) {
    const decision = classifyDate(seminar.date, window)
    if (decision.keep) {
      dateReady.push(seminar)
    } else {
      rejected.push({
        stage: 'date_window_filter',
        id: seminar.id,
        officialUrl: seminar.officialUrl,
        title: seminar.title,
        date: seminar.date,
        reasons: [decision.reason],
      })
    }
  }

  const deduped = dedupeSeminars(dateReady)
  const withSource = deduped.kept
    .map(seminar => ({
      seminar: stripEmitOnlyFields(seminar),
      sourceId: sourceIdFromSeminar(seminar),
    }))
    .sort((a, b) => a.seminar.date.localeCompare(b.seminar.date) || a.seminar.title.localeCompare(b.seminar.title))

  const sorted = withSource.map(entry => entry.seminar)
  const validation = validateSeminars(sorted, { allowMissingRelevanceTier: true })
  const validationRejectedIndexes = new Set(validation.itemResults.filter(result => !result.ok).map(result => result.index))
  const valid = sorted.filter((_, index) => !validationRejectedIndexes.has(index))
  const finalValidation = validateSeminars(valid, { allowMissingRelevanceTier: true })
  const adoptedBySource = countBy(
    withSource.filter((_, index) => !validationRejectedIndexes.has(index)).map(entry => entry.sourceId),
    sourceId => sourceId,
  )
  const extractReportAnalysis = analyzeExtractReport(extractReport, adoptedBySource)
  const guards = buildGuards({
    adoptedCount: valid.length,
    zeroSourceFailures: extractReportAnalysis.zeroSourceFailures,
    force: options.force,
  })

  const report = {
    route: DEFAULT_ROUTE,
    generatedAt: new Date().toISOString(),
    dryRun,
    wroteOutput: false,
    inputPath,
    outputPath,
    previousCount: previous.length,
    inputCount: input.length,
    dateWindow: {
      targetMonths: [formatMonth(window.start), formatMonth(new Date(Date.UTC(window.start.getUTCFullYear(), window.start.getUTCMonth() + 1, 1)))],
      start: formatIsoDate(window.start),
      endExclusive: formatIsoDate(window.endExclusive),
    },
    counts: {
      costUnknownExcluded: rejected.filter(item => item.stage === 'cost_filter').length,
      dateWindowExcluded: rejected.filter(item => item.stage === 'date_window_filter').length,
      duplicatesMerged: deduped.duplicates.length,
      validatorFatalExcluded: validationRejectedIndexes.size,
      adopted: valid.length,
    },
    rejectedReasonCounts: countBy(rejected.flatMap(item => item.reasons), reason => reason),
    dedup: {
      keyPolicy: 'officialUrl, fallback id',
      duplicates: deduped.duplicates,
    },
    sort: {
      key: 'date ascending, title ascending',
      applied: true,
    },
    validation: {
      initialOk: validation.ok,
      fatalCount: validation.fatalErrors.length,
      warningCount: validation.warnings.length,
      fatalErrors: validation.fatalErrors,
      warnings: validation.warnings,
      excludedIndexes: [...validationRejectedIndexes],
      finalOk: finalValidation.ok,
      finalFatalCount: finalValidation.fatalErrors.length,
      finalFatalErrors: finalValidation.fatalErrors,
    },
    failSoft: {
      policy: 'Skip write on zero adopted, or source-level zero failure from extract report. Use --force only after manual review.',
      shouldWrite: guards.shouldWrite && finalValidation.ok,
      blockers: guards.blockers,
      warnings: guards.warnings,
      extractReportUsed: Boolean(extractReport),
      zeroSourceFailures: extractReportAnalysis.zeroSourceFailures,
    },
    adoptedBySource,
    rejected,
  }

  await mkdir(path.dirname(reportPath), { recursive: true })

  if (validation.fatalErrors.length > 0 || !finalValidation.ok) {
    report.failSoft.shouldWrite = false
    report.failSoft.blockers.push({
      code: 'FINAL_VALIDATION_FATAL',
      message: 'validateSeminars() reported fatal errors; output was not written.',
      fatalErrors: validation.fatalErrors.length > 0 ? validation.fatalErrors : finalValidation.fatalErrors,
    })
  }

  if (report.failSoft.shouldWrite && !dryRun) {
    await mkdir(path.dirname(outputPath), { recursive: true })
    await writeFile(outputPath, `${JSON.stringify(valid, null, 2)}\n`, 'utf8')
    report.wroteOutput = true
  }

  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

  return { seminars: valid, report, outputPath, reportPath }
}

const invokedPath = globalThis.process?.argv?.[1]
if (invokedPath && import.meta.url === pathToFileURL(path.resolve(invokedPath)).href) {
  emitRoute1Snapshot(parseArgs(globalThis.process.argv.slice(2)))
    .then(result => {
      console.log(JSON.stringify({
        outputPath: result.outputPath,
        reportPath: result.reportPath,
        dryRun: result.report.dryRun,
        wroteOutput: result.report.wroteOutput,
        inputCount: result.report.inputCount,
        adopted: result.report.counts.adopted,
        blockers: result.report.failSoft.blockers.map(blocker => blocker.code),
        finalValidationOk: result.report.validation.finalOk,
      }, null, 2))
    })
    .catch(error => {
      console.error(error)
      globalThis.process?.exit?.(1)
    })
}
