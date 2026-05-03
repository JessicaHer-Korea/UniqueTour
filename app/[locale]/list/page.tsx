import { getServerSupabase } from '@/lib/db/server'
import { SpotCard } from '@/components/spot/SpotCard'
import { type ThemeKey, isThemeKey } from '@/lib/themes/keys'

type SearchParams = Promise<{ theme?: string | string[] }>

export default async function ListPage({
  params, searchParams,
}: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await params
  const sp = await searchParams
  const themesParam = ([] as string[]).concat(sp.theme ?? []).filter(isThemeKey) as ThemeKey[]

  const supa = await getServerSupabase()
  const { data, error } = await supa
    .from('spots')
    .select('id, name_en, name_ko, region, spot_themes(theme)')
    .order('name_en', { ascending: true })
    .limit(200)

  if (error) {
    console.error('[list/page]', error)
    return <main className="p-4"><p className="text-red-700">Something went wrong. Please try again.</p></main>
  }

  const filtered = (data ?? [])
    .map((row) => ({
      id: row.id,
      nameEn: row.name_en,
      nameKo: row.name_ko,
      region: row.region,
      themes: (row.spot_themes ?? []).map((t: { theme: string }) => t.theme).filter(isThemeKey) as ThemeKey[],
    }))
    .filter((s) => themesParam.length === 0 || s.themes.some((t) => themesParam.includes(t)))

  return (
    <main className="mx-auto max-w-3xl p-4 space-y-2">
      <h1 className="text-xl font-semibold mb-3">All spots ({filtered.length})</h1>
      {filtered.map((s) => (
        <SpotCard key={s.id} {...s} locale={locale} />
      ))}
    </main>
  )
}
