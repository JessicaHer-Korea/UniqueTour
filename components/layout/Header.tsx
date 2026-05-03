import Link from 'next/link'
import { getTranslations, getLocale } from 'next-intl/server'
import { LangSwitcher } from './LangSwitcher'

export async function Header() {
  const locale = await getLocale()
  const t = await getTranslations('header')
  return (
    <header className="flex items-center justify-between border-b px-4 py-3">
      <Link href={`/${locale}`} className="text-lg font-semibold">{t('siteName')}</Link>
      <LangSwitcher />
    </header>
  )
}
