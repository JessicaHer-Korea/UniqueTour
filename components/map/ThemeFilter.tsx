'use client'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { VISIBLE_THEME_KEYS, type ThemeKey } from '@/lib/themes/keys'
import { THEME_PALETTE } from '@/lib/themes/palette'

export function ThemeFilter() {
  const t = useTranslations('themes')
  const tFilter = useTranslations('filter')
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const active = new Set(params.getAll('theme'))

  const toggle = (key: ThemeKey) => {
    const next = new URLSearchParams(params.toString())
    next.delete('theme')
    const updated = new Set(active)
    if (updated.has(key)) { updated.delete(key) } else { updated.add(key) }
    updated.forEach((k) => next.append('theme', k))
    router.replace(`${pathname}?${next.toString()}`, { scroll: false })
  }

  const reset = () => {
    const next = new URLSearchParams(params.toString())
    next.delete('theme')
    router.replace(`${pathname}${next.toString() ? '?' + next.toString() : ''}`, { scroll: false })
  }

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b">
      <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600 mr-1">
        {tFilter('title')}
      </span>
      {VISIBLE_THEME_KEYS.map((k) => {
        const on = active.has(k)
        return (
          <button
            key={k}
            type="button"
            onClick={() => toggle(k)}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              on ? 'text-white' : 'text-neutral-700 hover:bg-neutral-50'
            }`}
            style={on ? { backgroundColor: THEME_PALETTE[k], borderColor: THEME_PALETTE[k] } : { borderColor: '#d4d4d4' }}
            aria-pressed={on}
          >
            {t(k)}
          </button>
        )
      })}
      {active.size > 0 && (
        <button type="button" onClick={reset} className="text-xs text-neutral-500 underline ml-2">
          {tFilter('reset')}
        </button>
      )}
    </div>
  )
}
