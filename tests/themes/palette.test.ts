import { describe, it, expect } from 'vitest'
import { THEME_KEYS, isThemeKey } from '@/lib/themes/keys'
import { THEME_PALETTE } from '@/lib/themes/palette'

describe('theme keys', () => {
  it('exposes the six stable keys in order', () => {
    expect(THEME_KEYS).toEqual([
      'nature', 'hiking', 'food_cafe', 'culture', 'wellness_beach', 'hidden',
    ])
  })

  it('isThemeKey accepts known and rejects unknown', () => {
    expect(isThemeKey('hiking')).toBe(true)
    expect(isThemeKey('shopping')).toBe(false)
  })
})

describe('theme palette', () => {
  it('has a hex color for every key', () => {
    for (const k of THEME_KEYS) {
      expect(THEME_PALETTE[k]).toMatch(/^#[0-9A-F]{6}$/i)
    }
  })
})

describe('VISIBLE_THEME_KEYS', () => {
  it('has length 5 and does not include hidden', async () => {
    const { VISIBLE_THEME_KEYS } = await import('@/lib/themes/keys')
    expect(VISIBLE_THEME_KEYS).toHaveLength(5)
    expect(VISIBLE_THEME_KEYS).not.toContain('hidden')
  })
})
