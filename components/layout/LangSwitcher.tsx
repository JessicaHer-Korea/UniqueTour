'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale } from 'next-intl'
import { locales } from '@/i18n/config'

export function LangSwitcher() {
  const pathname = usePathname()
  const current = useLocale()
  const stripped = pathname.replace(/^\/(en|ja|zh|ko)(?=\/|$)/, '')
  return (
    <div className="flex gap-2 text-xs">
      {locales.map((l) => (
        <Link
          key={l}
          href={`/${l}${stripped || ''}`}
          className={l === current ? 'font-bold underline' : 'text-neutral-500'}
        >
          {l.toUpperCase()}
        </Link>
      ))}
    </div>
  )
}
