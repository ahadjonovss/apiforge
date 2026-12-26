import { describe, expect, it } from 'vitest'
import {
  LABELS_PER_COLLECTION,
  addLabel,
  collectLabels,
  matchesLabels,
  normalizeLabel,
  removeLabel,
} from './label'

describe('normalizeLabel', () => {
  it('trims, lowercases and collapses spaces', () => {
    expect(normalizeLabel('  Telegram   Bot ')).toBe('telegram bot')
  })

  it('cuts overlong input without leaving a trailing space', () => {
    expect(normalizeLabel('a'.repeat(30))).toBe('a'.repeat(24))
    expect(normalizeLabel(`${'a'.repeat(23)} tail`)).toBe('a'.repeat(23))
  })

  it('returns empty for blank input', () => {
    expect(normalizeLabel('   ')).toBe('')
  })
})

describe('addLabel', () => {
  it('appends a normalized label', () => {
    expect(addLabel(['web'], ' Mobile ')).toEqual(['web', 'mobile'])
  })

  it('ignores duplicates regardless of case', () => {
    expect(addLabel(['mobile'], 'MOBILE')).toEqual(['mobile'])
  })

  it('ignores blank input', () => {
    expect(addLabel(['web'], '  ')).toEqual(['web'])
  })

  it('stops at the per-collection cap', () => {
    const full = Array.from({ length: LABELS_PER_COLLECTION }, (_, index) => `l${index}`)
    expect(addLabel(full, 'extra')).toEqual(full)
  })

  it('keeps the same array when nothing changes', () => {
    const labels = ['web']
    expect(addLabel(labels, 'web')).toBe(labels)
  })
})

describe('removeLabel', () => {
  it('drops the label', () => {
    expect(removeLabel(['web', 'mobile'], 'web')).toEqual(['mobile'])
  })

  it('leaves the list alone when absent', () => {
    expect(removeLabel(['web'], 'mobile')).toEqual(['web'])
  })
})

describe('collectLabels', () => {
  it('returns unique labels sorted', () => {
    expect(
      collectLabels([{ labels: ['web', 'mobile'] }, { labels: ['mobile', 'admin'] }]),
    ).toEqual(['admin', 'mobile', 'web'])
  })

  it('handles collections without labels', () => {
    expect(collectLabels([{ labels: [] }])).toEqual([])
  })
})

describe('matchesLabels', () => {
  it('matches everything when nothing is selected', () => {
    expect(matchesLabels([], [])).toBe(true)
  })

  it('requires every selected label', () => {
    expect(matchesLabels(['web', 'mobile'], ['web', 'mobile'])).toBe(true)
    expect(matchesLabels(['web'], ['web', 'mobile'])).toBe(false)
  })
})
