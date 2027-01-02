import { describe, expect, it } from 'vitest'
import {
  collectLabels,
  collectionAppearance,
  isCollectionLabel,
  matchesLabels,
  readLabels,
} from './label'

describe('isCollectionLabel', () => {
  it('accepts only the fixed labels', () => {
    expect(isCollectionLabel('web')).toBe(true)
    expect(isCollectionLabel('telegram bot')).toBe(false)
    expect(isCollectionLabel(undefined)).toBe(false)
  })
})

describe('readLabels', () => {
  it('keeps the first known label only', () => {
    expect(readLabels(['admin', 'Mobile', 'web'])).toEqual(['mobile'])
  })

  it('drops legacy free-text labels', () => {
    expect(readLabels(['telegram bot'])).toEqual([])
  })

  it('handles missing data', () => {
    expect(readLabels(undefined)).toEqual([])
  })
})

describe('collectLabels', () => {
  it('returns present labels in fixed order', () => {
    expect(collectLabels([{ labels: ['service'] }, { labels: ['web'] }])).toEqual([
      'web',
      'service',
    ])
  })

  it('handles collections without labels', () => {
    expect(collectLabels([{ labels: [] }])).toEqual([])
  })
})

describe('matchesLabels', () => {
  it('matches everything when nothing is selected', () => {
    expect(matchesLabels([], [])).toBe(true)
  })

  it('matches any selected label', () => {
    expect(matchesLabels(['web'], ['web', 'mobile'])).toBe(true)
    expect(matchesLabels(['service'], ['web', 'mobile'])).toBe(false)
  })
})

describe('collectionAppearance', () => {
  it('follows the type when one is set', () => {
    expect(collectionAppearance({ labels: ['mobile'], icon: 'folder', color: 'blue' })).toEqual({
      icon: 'smartphone',
      color: 'emerald',
    })
  })

  it('keeps the stored look without a type', () => {
    expect(collectionAppearance({ labels: [], icon: 'database', color: 'rose' })).toEqual({
      icon: 'database',
      color: 'rose',
    })
  })
})
