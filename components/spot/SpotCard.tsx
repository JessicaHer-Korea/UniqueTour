import Link from 'next/link'
import { THEME_PALETTE } from '@/lib/themes/palette'
import type { ThemeKey } from '@/lib/themes/keys'

export function SpotCard({
  id, nameEn, nameKo, region, themes, locale,
}: {
  id: string; nameEn: string; nameKo: string; region: string;
  themes: ThemeKey[]; locale: string;
}) {
  return (
    <Link
      href={`/${locale}/spot/${id}`}
      className="block rounded-md border p-4 hover:shadow-sm transition"
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="text-base font-semibold">{nameEn}</div>
          <div className="text-xs text-neutral-500">{nameKo} · {region}</div>
        </div>
        <div className="flex gap-1">
          {themes.map((t) => (
            <span key={t} className="h-2 w-2 rounded-full" style={{ backgroundColor: THEME_PALETTE[t] }} />
          ))}
        </div>
      </div>
    </Link>
  )
}
