import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getServerSupabase } from '@/lib/db/server'
import { SpotHeader } from '@/components/spot/SpotHeader'
import { isThemeKey, type ThemeKey } from '@/lib/themes/keys'

export default async function SpotPage({
  params,
}: { params: Promise<{ id: string; locale: string }> }) {
  const { id } = await params
  const t = await getTranslations('spot')

  const supa = await getServerSupabase()
  const { data, error } = await supa
    .from('spots')
    .select('id, name_en, name_ko, address, description, spot_themes(theme)')
    .eq('id', id)
    .single()

  if (error || !data) notFound()
  const themes = (data.spot_themes ?? [])
    .map((row: { theme: string }) => row.theme)
    .filter(isThemeKey) as ThemeKey[]

  return (
    <main>
      <SpotHeader
        nameEn={data.name_en}
        nameKo={data.name_ko}
        address={data.address}
        themes={themes}
      />
      <section className="p-4 space-y-3">
        {data.description && <p className="text-sm leading-6">{data.description}</p>}
        <div className="rounded border p-4 text-sm text-neutral-500">
          {t('noReviews')}
        </div>
      </section>
    </main>
  )
}
