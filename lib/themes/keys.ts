export const THEME_KEYS = [
  'nature', 'hiking', 'food_cafe', 'culture', 'wellness_beach', 'hidden',
] as const

export type ThemeKey = (typeof THEME_KEYS)[number]

export const isThemeKey = (v: unknown): v is ThemeKey =>
  typeof v === 'string' && (THEME_KEYS as readonly string[]).includes(v)

// 5 concrete themes that appear on the map and theme filter.
// `hidden` is NOT here — it is computed by a materialized view and surfaces only on /hidden-gems.
export const VISIBLE_THEME_KEYS: readonly ThemeKey[] =
  THEME_KEYS.filter((k) => k !== 'hidden')
