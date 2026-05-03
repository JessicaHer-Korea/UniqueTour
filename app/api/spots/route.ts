import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase } from '@/lib/db/server'
import { ApiSpotsList } from '@/lib/api/schemas/spot'
import { isThemeKey } from '@/lib/themes/keys'

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const themes = sp.getAll('theme').filter(isThemeKey)
  const lngParam = sp.get('lng'); const latParam = sp.get('lat')
  const rawRadius = Number(sp.get('radius'))
  const radiusM = Number.isFinite(rawRadius) && rawRadius > 0
    ? Math.min(80_000, rawRadius)
    : 80_000

  const supa = await getServerSupabase()

  // "near me" path: use the RPC, then filter themes in app since the RPC returns the full theme list per row
  if (lngParam && latParam) {
    const lng = Number(lngParam); const lat = Number(latParam)
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      return NextResponse.json({ error: 'invalid_coords' }, { status: 400 })
    }
    const { data, error } = await supa.rpc('spots_near', { lng, lat, radius_m: radiusM })
    if (error) {
      console.error('[/api/spots] rpc error', error)
      return NextResponse.json({ error: 'internal_error' }, { status: 500 })
    }

    const items = (data ?? [])
      .filter((row: { themes: string[] }) =>
        themes.length === 0 || row.themes.some((t) => (themes as string[]).includes(t)),
      )
      .map((row: { id: string; name_en: string; name_ko: string; region: string; lng: number; lat: number; themes: string[] }) => ({
        id: row.id, nameEn: row.name_en, nameKo: row.name_ko, region: row.region,
        lng: row.lng, lat: row.lat, themes: row.themes,
      }))
    return NextResponse.json(ApiSpotsList.parse({ items }))
  }

  // Default: return up to 200 spots, optionally filtered by theme
  const q = supa
    .from('spots')
    .select('id, name_en, name_ko, region, location, spot_themes(theme)')
    .limit(200)

  const { data, error } = await q
  if (error) {
    console.error('[/api/spots] select error', error)
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }

  const items = (data ?? [])
    .map((row) => {
      const rowThemes = (row.spot_themes ?? []).map((t: { theme: string }) => t.theme)
      // location comes back as a stringified WKB hex when not selected via PostGIS-aware fn;
      // we use a separate path: select lng/lat via the RPC, or compute via to_jsonb on a view.
      // For simplicity, this default path serves the list view — map view always uses ?lng=&lat=
      return { row, rowThemes }
    })
    .filter(({ rowThemes }) => themes.length === 0 || rowThemes.some((t: string) => (themes as string[]).includes(t)))
    .map(({ row, rowThemes }: { row: { id: string; name_en: string; name_ko: string; region: string }; rowThemes: string[] }) => ({
      id: row.id,
      nameEn: row.name_en,
      nameKo: row.name_ko,
      region: row.region,
      lng: 0, lat: 0,                                // see comment above; map path uses ?lng=&lat=
      themes: rowThemes,
    }))

  return NextResponse.json(ApiSpotsList.parse({ items }))
}
