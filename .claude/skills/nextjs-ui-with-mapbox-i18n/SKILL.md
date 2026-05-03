---
name: nextjs-ui-with-mapbox-i18n
description: Use whenever the Jeju project needs UI work — Next.js App Router pages, Mapbox map, theme markers, theme filter, spot detail, review form, social sign-in modal, or next-intl i18n catalogs. Trigger on requests like "build the map page", "add the review form", "wire up the theme filter", "show review photos", "translate this UI string", "add a sign-in modal", or any frontend / component / i18n task.
---

# nextjs-ui-with-mapbox-i18n

Frontend patterns for the Jeju community: Next.js 15 App Router, Mapbox GL, Tailwind + shadcn/ui, next-intl.

## Routing layout

```
app/
  [locale]/
    layout.tsx                 # locale provider, header, language switcher
    page.tsx                   # home — embeds the map
    spot/[id]/
      page.tsx                 # spot detail (RSC)
      actions.ts               # submitReview, flagReview, etc.
    hidden-gems/page.tsx       # curated list view
  api/
    spots/route.ts             # JSON for the map
  auth/callback/route.ts
middleware.ts                  # next-intl locale middleware
messages/
  en.json   ja.json   zh.json   ko.json
```

Locales: `en` (default), `ja`, `zh`, `ko`. The default locale is **`en`** because the audience is Western. URL: `/en/spot/abc`, `/ja/spot/abc`. Korean is included for residents/operators only.

## next-intl setup

```ts
// i18n/config.ts
export const locales = ['en','ja','zh','ko'] as const
export const defaultLocale = 'en'
```

```ts
// middleware.ts
import createMiddleware from 'next-intl/middleware'
import { locales, defaultLocale } from './i18n/config'

export default createMiddleware({
  locales: [...locales],
  defaultLocale,
  localePrefix: 'always',
})
export const config = { matcher: ['/((?!api|_next|.*\\..*).*)'] }
```

Theme keys live in `messages/*.json`:

```json
{
  "themes": {
    "nature": "Nature & Scenery",
    "hiking": "Hiking & Trekking",
    "food_cafe": "Local Food & Cafes",
    "culture": "Culture & Heritage",
    "wellness_beach": "Wellness & Beaches",
    "hidden": "Hidden Gems"
  },
  "errors": { "UNAUTH": "Please sign in to leave a review.", "DB_ERROR": "Something went wrong. Try again.", "VALIDATION": "Please check the form." },
  "review": {
    "rating": "Rating", "body": "Your review", "submit": "Post review",
    "visit": "When did you visit?", "country": "Where are you from? (optional)"
  }
}
```

In components:

```tsx
'use client'
import { useTranslations } from 'next-intl'

export function ThemeChip({ theme }: { theme: ThemeKey }) {
  const t = useTranslations('themes')
  return <span className={`chip chip-${theme}`}>{t(theme)}</span>
}
```

In server components:

```tsx
import { getTranslations } from 'next-intl/server'
const t = await getTranslations('errors')
```

## Mapbox GL setup

`components/map/MapView.tsx` (client):

```tsx
'use client'
import 'mapbox-gl/dist/mapbox-gl.css'
import mapboxgl from 'mapbox-gl'
import { useEffect, useRef } from 'react'

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!

export function MapView({ spots, themes }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const map = new mapboxgl.Map({
      container: ref.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [126.5312, 33.4996],   // Jeju center
      zoom: 9,
      language: 'en',                // English label layer
    })
    map.addControl(new mapboxgl.NavigationControl(), 'top-right')
    map.on('load', () => {
      map.addSource('spots', {
        type: 'geojson',
        data: toGeoJSON(spots),
        cluster: true,
        clusterRadius: 50,
        clusterMaxZoom: 13,
      })
      // one symbol layer per theme key, color from theme palette
      // ...
    })
    return () => map.remove()
  }, [spots])
  return <div ref={ref} className="h-[calc(100vh-4rem)]" />
}
```

Performance rules:
- One source, clustered. Don't add a marker per spot — use symbol layers.
- Cap to 200 unclustered features in the viewport.
- Lazy-load the page that hosts the map (`dynamic(() => import(...), { ssr: false })`).

## Theme palette

Stable HSL values, used in CSS variables and as Mapbox paint:

| theme           | label (en)             | hex     |
|-----------------|------------------------|---------|
| nature          | Nature & Scenery       | #2E8B57 |
| hiking          | Hiking & Trekking      | #6B4423 |
| food_cafe       | Local Food & Cafes     | #E07A5F |
| culture         | Culture & Heritage     | #8E44AD |
| wellness_beach  | Wellness & Beaches     | #00A8CC |
| hidden          | Hidden Gems            | #F4B400 |

## Theme filter

`components/map/ThemeFilter.tsx` is a row of toggle chips. Selection state goes in the URL (`?theme=nature&theme=hiking`) so map state survives reloads and can be shared.

## Spot detail (RSC)

```tsx
// app/[locale]/spot/[id]/page.tsx
import { getServerSupabase } from '@/lib/db/server'
import { ReviewList } from '@/components/review/ReviewList'

export default async function SpotPage({ params }: { params: Promise<{ id: string, locale: string }> }) {
  const { id } = await params
  const supa = await getServerSupabase()
  const { data: spot } = await supa.from('spots').select('*, themes:spot_themes(theme)').eq('id', id).single()
  if (!spot) return notFound()
  const { data: reviews } = await supa.from('reviews')
    .select('id, rating, body, lang, country, visit_yyyymm, created_at, photos:review_photos(storage_path, ordinal)')
    .eq('spot_id', id).eq('is_hidden', false)
    .order('created_at', { ascending: false })
    .limit(50)

  return (
    <main>
      <SpotHeader spot={spot} />
      <ReviewList items={reviews ?? []} />
      <ReviewCTA spotId={id} />
    </main>
  )
}
```

## Review form

Client component. Fields: stars (radix radio group), text (textarea, char counter), photos (max 3 with preview), visit-month (month picker), country (searchable select with ISO-3166 list). Submits the server action. Error code → translated message.

## Auth modal — Google + Apple

Triggered when an unauthenticated user clicks "Post review". Two buttons. After success, the modal closes and re-runs the original action. Implementation uses Supabase `signInWithOAuth` with `redirectTo` pointing back to the same route.

## Hidden Gems route

`app/[locale]/hidden-gems/page.tsx` is RSC. Reads from a server action that joins `hidden_gems` with `spots`. Each card shows the spot, the theme chips, and a small "why hidden" microcopy keyed off `themes.hidden_subtitle` in the locale file.

## Accessibility

- Map page provides a list-view fallback at `/[locale]/list` for keyboard users — same data, same filters.
- Every button has an aria-label when it's icon-only.
- Color is never the only signal — themes use icons + labels too.

## Loading & empty states

- Spot detail: streaming with `<Suspense>` for the review list.
- Empty review list: "Be the first to review this spot" with the CTA.
- Map empty after filters: "No spots match — try removing a filter" with a reset chip.

## When you finish

Write `_workspace/i18n_keys.md` with: every key used (auto-extract via `pnpm i18n:extract`), every locale's coverage % for those keys, and any orphaned keys to delete.
