import { AUDIENCES, THEMES, COSTS, FORMATS } from '../../src/utils/constants.js'

export const STRICTNESS = {
  FILTER_OR_AGGREGATION: 'filter-or-aggregation',
  DISPLAY_CONTRACT: 'display-contract',
  INTERNAL_CONTROL: 'internal-control',
}

export const SEMINAR_CONTRACT_META = {
  enumAuthority: '../../src/utils/constants.js',
  enumPolicy:
    'targetAudience, theme, cost, and format must use app-side constants to avoid drift between pipeline output and UI filters.',
  constraints: {
    costUnconfirmed: {
      problem:
        "COST_STYLES contains '要確認', but COSTS does not. Emitting cost: '要確認' would make the item partially displayable but silently absent from cost filters.",
      contractPolicy:
        "cost must be one of COSTS only. '要確認' is not an emit-ready value; unresolved cost should be marked as a discard/hold candidate for later emit policy.",
      unsupportedValue: '要確認',
      discardCandidateFlag: 'contractFlags.discardCandidate',
      reasonCode: 'UNRESOLVED_COST_NOT_FILTERABLE',
    },
    radialViewFixedCountLabels: {
      problem:
        'RadialView center node count labels are hard-coded, so changing emitted counts can create silent visual inconsistency.',
      emitHandoff:
        'Emit must control count and ordering to match the existing RadialView assumptions unless the UI is explicitly changed in a later task.',
      currentAudienceSlots: {
        '若手': 3,
        '中堅': 5,
        '管理職': 3,
        '全員': 1,
      },
    },
  },
}

export const RECOMMENDED_TIME_SLOTS = ['午前', '午後', '夕方', '午前・午後', '終日']

export const OBSERVED_ATTENDEE_IMAGES = [
  '若手CRA',
  'CRC',
  '治験事務局',
  '中堅CRA',
  'CTL候補',
  'RBM担当',
  '品質管理',
  'PM',
  'PL',
  '管理職',
  'DCT担当',
]

export const SEMINAR_FIELD_CONTRACT = {
  id: {
    type: 'string',
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Stable item id used as React key and ICS filename.',
  },
  title: {
    type: 'string',
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Public seminar title.',
  },
  organizer: {
    type: 'string',
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Public organizer name.',
  },
  date: {
    type: 'string',
    required: true,
    format: 'YYYY-MM-DD',
    strictness: STRICTNESS.FILTER_OR_AGGREGATION,
    description: 'Calendar key and App highlightDate comparison value.',
  },
  startTime: {
    type: ['string', 'null'],
    required: true,
    format: 'HH:mm',
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: "Start time when publicly available. Use null when the source does not publish a specific time.",
  },
  endTime: {
    type: ['string', 'null'],
    required: true,
    format: 'HH:mm',
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: "End time when publicly available. Use null when the source does not publish a specific time.",
  },
  timeSlot: {
    type: 'string',
    required: true,
    recommendedValues: RECOMMENDED_TIME_SLOTS,
    strictness: STRICTNESS.FILTER_OR_AGGREGATION,
    description: "Display value. '夕方' must be exact because SummaryBar counts s.timeSlot === '夕方'.",
  },
  format: {
    type: 'string',
    required: true,
    enumValues: FORMATS,
    strictness: STRICTNESS.FILTER_OR_AGGREGATION,
    description: 'Filter value and display style key.',
  },
  cost: {
    type: 'string',
    required: true,
    enumValues: COSTS,
    strictness: STRICTNESS.FILTER_OR_AGGREGATION,
    description: "Filter value and display style key. '要確認' is intentionally not accepted.",
  },
  costDetail: {
    type: 'string',
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Human-readable public cost detail.',
  },
  targetAudience: {
    type: 'array',
    itemType: 'string',
    required: true,
    nonEmpty: true,
    enumValues: AUDIENCES,
    strictness: STRICTNESS.FILTER_OR_AGGREGATION,
    description: 'Audience filter values. First element also controls primary color in several views.',
  },
  theme: {
    type: 'string',
    required: true,
    enumValues: THEMES,
    strictness: STRICTNESS.FILTER_OR_AGGREGATION,
    description: 'Theme filter value and icon/style key.',
  },
  attendeeImage: {
    type: 'array',
    itemType: 'string',
    required: true,
    nonEmpty: true,
    observedValues: OBSERVED_ATTENDEE_IMAGES,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Display-only participant image labels; no enum hard fail.',
  },
  whyCandidate: {
    type: 'string',
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Short curation rationale displayed in cards and modal.',
  },
  whatYouLearn: {
    type: 'array',
    itemType: 'string',
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Display list; Modal and HoverPopup call map(), so it must be an array.',
  },
  notes: {
    type: ['string', 'null'],
    required: true,
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Optional public note. Use null when absent.',
  },
  officialUrl: {
    type: 'string',
    required: true,
    format: 'public-url',
    strictness: STRICTNESS.DISPLAY_CONTRACT,
    description: 'Public official seminar URL used for links and ICS.',
  },
  relevanceTier: {
    type: 'number',
    required: true,
    enumValues: [1, 2, 3],
    strictness: STRICTNESS.INTERNAL_CONTROL,
    description:
      'Internal pipeline-only field. 1=clinical development, 2=clinical development x AI, 3=business-oriented AI.',
  },
}

export const SEMINAR_CONTRACT = {
  version: 1,
  fields: SEMINAR_FIELD_CONTRACT,
  meta: SEMINAR_CONTRACT_META,
}
