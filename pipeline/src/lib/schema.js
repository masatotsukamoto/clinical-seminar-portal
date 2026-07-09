import { SEMINAR_CONTRACT } from '../../config/contract.js'

function issue(severity, field, code, message, value, extra = {}) {
  return { severity, field, code, message, value, ...extra }
}

function typeOfValue(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function typeMatches(value, expectedType) {
  const actual = typeOfValue(value)
  const expected = Array.isArray(expectedType) ? expectedType : [expectedType]
  return expected.includes(actual)
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function isValidTime(value) {
  if (!/^\d{2}:\d{2}$/.test(value)) return false
  const [hour, minute] = value.split(':').map(Number)
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59
}

function isPublicHttpUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function validateFormat(field, value, format) {
  if (!format) return null
  if (format === 'YYYY-MM-DD' && !isValidIsoDate(value)) {
    return issue(
      'fatal',
      field,
      'INVALID_DATE_FORMAT',
      'Expected a valid YYYY-MM-DD date string.',
      value,
    )
  }
  if (format === 'HH:mm' && !isValidTime(value)) {
    return issue(
      'fatal',
      field,
      'INVALID_TIME_FORMAT',
      'Expected a valid HH:mm time string.',
      value,
    )
  }
  if (format === 'public-url' && !isPublicHttpUrl(value)) {
    return issue(
      'fatal',
      field,
      'INVALID_PUBLIC_URL',
      'Expected an http(s) public URL string.',
      value,
    )
  }
  return null
}

function validateScalarEnum(field, value, values) {
  if (!values || values.includes(value)) return null
  if (field === 'cost' && value === SEMINAR_CONTRACT.meta.constraints.costUnconfirmed.unsupportedValue) {
    return issue(
      'fatal',
      field,
      'UNRESOLVED_COST_NOT_FILTERABLE',
      "cost: '要確認' is display-adjacent but not filterable because it is absent from COSTS.",
      value,
      { discardCandidate: true },
    )
  }
  return issue(
    'fatal',
    field,
    'ENUM_MISMATCH',
    `Expected one of: ${values.join(', ')}.`,
    value,
  )
}

function validateArrayField(field, value, definition, issues) {
  if (definition.nonEmpty && value.length === 0) {
    issues.push(issue('fatal', field, 'EMPTY_ARRAY', 'Expected a non-empty array.', value))
  }

  value.forEach((item, index) => {
    const itemField = `${field}[${index}]`
    if (typeOfValue(item) !== definition.itemType) {
      issues.push(
        issue(
          'fatal',
          itemField,
          'ITEM_TYPE_MISMATCH',
          `Expected ${definition.itemType}; received ${typeOfValue(item)}.`,
          item,
        ),
      )
      return
    }

    if (definition.itemType === 'string' && item.trim() === '') {
      issues.push(issue('fatal', itemField, 'EMPTY_STRING', 'Expected a non-empty string.', item))
    }

    if (definition.enumValues && !definition.enumValues.includes(item)) {
      issues.push(
        issue(
          'fatal',
          itemField,
          'ENUM_MISMATCH',
          `Expected one of: ${definition.enumValues.join(', ')}.`,
          item,
        ),
      )
    }
  })
}

export function validateSeminar(seminar, options = {}) {
  const { allowMissingRelevanceTier = false } = options
  const fatalErrors = []
  const warnings = []

  if (!isPlainObject(seminar)) {
    fatalErrors.push(
      issue('fatal', '$', 'NOT_OBJECT', 'Expected seminar to be a plain object.', seminar),
    )
    return {
      ok: false,
      fatalErrors,
      warnings,
      errors: fatalErrors,
    }
  }

  for (const [field, definition] of Object.entries(SEMINAR_CONTRACT.fields)) {
    const value = seminar[field]
    const missing = !Object.prototype.hasOwnProperty.call(seminar, field)

    if (missing) {
      if (field === 'relevanceTier' && allowMissingRelevanceTier) {
        warnings.push(
          issue(
            'warning',
            field,
            'LEGACY_INTERNAL_FIELD_MISSING',
            'Missing relevanceTier allowed for validating existing hand-maintained data only.',
            value,
          ),
        )
        continue
      }
      if (definition.required) {
        fatalErrors.push(issue('fatal', field, 'REQUIRED_FIELD_MISSING', 'Required field is missing.', value))
      }
      continue
    }

    if (!typeMatches(value, definition.type)) {
      fatalErrors.push(
        issue(
          'fatal',
          field,
          'TYPE_MISMATCH',
          `Expected ${Array.isArray(definition.type) ? definition.type.join(' | ') : definition.type}; received ${typeOfValue(value)}.`,
          value,
        ),
      )
      continue
    }

    if (typeOfValue(value) === 'string' && value.trim() === '') {
      fatalErrors.push(issue('fatal', field, 'EMPTY_STRING', 'Expected a non-empty string.', value))
      continue
    }

    if (typeOfValue(value) === 'array') {
      validateArrayField(field, value, definition, fatalErrors)
    } else {
      const enumIssue = validateScalarEnum(field, value, definition.enumValues)
      if (enumIssue) fatalErrors.push(enumIssue)
    }

    const formatIssue = typeOfValue(value) === 'string'
      ? validateFormat(field, value, definition.format)
      : null
    if (formatIssue) fatalErrors.push(formatIssue)

    if (
      field === 'timeSlot' &&
      definition.recommendedValues &&
      !definition.recommendedValues.includes(value)
    ) {
      warnings.push(
        issue(
          'warning',
          field,
          'NON_RECOMMENDED_TIME_SLOT',
          `Expected recommended vocabulary: ${definition.recommendedValues.join(', ')}.`,
          value,
        ),
      )
    }

    if (field === 'whatYouLearn' && Array.isArray(value) && value.length === 0) {
      warnings.push(
        issue('warning', field, 'EMPTY_LEARNING_LIST', 'Display is possible, but an empty learning list is not useful.', value),
      )
    }
  }

  return {
    ok: fatalErrors.length === 0,
    fatalErrors,
    warnings,
    errors: fatalErrors,
  }
}

export function validateSeminars(seminars, options = {}) {
  if (!Array.isArray(seminars)) {
    const fatalErrors = [
      issue('fatal', '$', 'NOT_ARRAY', 'Expected seminars payload to be an array.', seminars),
    ]
    return {
      ok: false,
      itemResults: [],
      fatalErrors,
      warnings: [],
      errors: fatalErrors,
    }
  }

  const itemResults = seminars.map((seminar, index) => ({
    index,
    id: seminar?.id,
    ...validateSeminar(seminar, options),
  }))
  const fatalErrors = itemResults.flatMap(result =>
    result.fatalErrors.map(error => ({ ...error, index: result.index, id: result.id })),
  )
  const warnings = itemResults.flatMap(result =>
    result.warnings.map(warning => ({ ...warning, index: result.index, id: result.id })),
  )

  return {
    ok: fatalErrors.length === 0,
    itemResults,
    fatalErrors,
    warnings,
    errors: fatalErrors,
  }
}
