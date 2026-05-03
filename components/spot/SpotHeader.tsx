import { useTranslations } from 'next-intl'
import { THEME_PALETTE } from '@/lib/themes/palette'
import type { ThemeKey } from '@/lib/themes/keys'

export function SpotHeader({
  nameEn, nameKo, address, themes,
}: {
  nameEn: string; nameKo: string; address: string | null; themes: ThemeKey[];
}) {
  const t = useTranslations('themes')
  const tSpot = useTranslations('spot')
  return (
    <header className="border-b p-4">
      <h1 className="text-2xl font-semibold">{nameEn}</h1>
      <p className="text-sm text-neutral-500">{nameKo}</p>
      {address && (
        <p className="mt-2 text-sm">
          <span className="text-neutral-500 mr-1">{tSpot('address')}:</span>{address}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {themes.map((k) => (
          <span key={k} className="rounded-full px-2 py-0.5 text-xs text-white"
            style={{ backgroundColor: THEME_PALETTE[k] }}>
            {t(k)}
          </span>
        ))}
      </div>
    </header>
  )
}
