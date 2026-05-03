---
name: nextjs-api-and-auth
description: Use whenever the Jeju project needs Next.js server-side code — route handlers, server actions, Supabase Auth (Google + Apple), Zod input validation, signed photo uploads, or any API contract work. Trigger on requests like "add a review submission endpoint", "wire up Google login", "validate this input", "sign a photo upload URL", "list reviews for a spot", or any backend / API task.
---

# nextjs-api-and-auth

Server-side patterns for the Jeju community: Next.js 15 App Router, Supabase SSR client, Zod validation, social auth.

## Supabase clients (server vs browser)

Two clients, never mixed:

```ts
// lib/db/server.ts — Server Components, server actions, route handlers
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function getServerSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => toSet.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)),
      },
    }
  )
}
```

```ts
// lib/db/browser.ts — Client Components only
import { createBrowserClient } from '@supabase/ssr'

export const getBrowserSupabase = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
```

Service-role key is never imported anywhere except in `scripts/` (server-only ingest). Throw if missing.

## Zod schemas as the contract

Every public API surface has a Zod schema in `lib/api/schemas/`. The frontend imports the inferred type. The API validates with `.parse` (throws) at the boundary.

```ts
// lib/api/schemas/review.ts
import { z } from 'zod'

export const ReviewSubmit = z.object({
  spotId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  body: z.string().min(10).max(4000),
  visitYyyymm: z.number().int().optional(),
  country: z.string().length(2).optional(),
  photos: z.array(z.object({
    storagePath: z.string().min(1),                          // signed-uploaded; no DB row yet
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })).max(3).default([]),
})
export type ReviewSubmit = z.infer<typeof ReviewSubmit>

export const ReviewListItem = z.object({
  id: z.string().uuid(),
  rating: z.number().int(),
  body: z.string(),
  lang: z.string(),
  country: z.string().nullable(),
  visitYyyymm: z.number().int().nullable(),
  photoUrls: z.array(z.string().url()),
  createdAt: z.string(),                 // ISO
})
export type ReviewListItem = z.infer<typeof ReviewListItem>
```

Naming: API responses use camelCase even though DB columns are snake_case — translate in the read layer once.

## Server actions (preferred for forms)

```ts
// app/[locale]/spot/[id]/actions.ts
'use server'

import { ReviewSubmit } from '@/lib/api/schemas/review'
import { getServerSupabase } from '@/lib/db/server'
import { detectLang } from '@/lib/i18n/detect'

export async function submitReview(input: unknown) {
  const data = ReviewSubmit.parse(input)         // throws → caller catches and renders error
  const supa = await getServerSupabase()

  const { data: { user } } = await supa.auth.getUser()
  if (!user) return { ok: false as const, code: 'UNAUTH' as const }

  const lang = detectLang(data.body)             // returns BCP-47, default 'en'
  const { data: row, error } = await supa
    .from('reviews')
    .insert({
      spot_id: data.spotId, user_id: user.id,
      rating: data.rating, body: data.body, lang,
      visit_yyyymm: data.visitYyyymm ?? null,
      country: data.country ?? null,
    })
    .select('id')
    .single()

  if (error) return { ok: false as const, code: 'DB_ERROR' as const, message: error.message }

  if (data.photos.length) {
    await supa.from('review_photos')
      .insert(data.photos.map((p, ordinal) => ({
        review_id: row!.id,
        storage_path: p.storagePath,
        width: p.width ?? null, height: p.height ?? null,
        ordinal,
      })))
  }

  return { ok: true as const, reviewId: row!.id }
}
```

Errors are stable codes (`UNAUTH`, `DB_ERROR`, `VALIDATION`) plus an optional message. Frontend renders the localized text from `messages/<locale>.json` keyed by the code.

## Route handlers (when JSON API is needed by client widgets)

```ts
// app/api/spots/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase } from '@/lib/db/server'

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const themes = sp.getAll('theme')                            // theme=nature&theme=hiking
  const lng = Number(sp.get('lng')); const lat = Number(sp.get('lat'))
  const radiusM = Math.min(50000, Number(sp.get('radius') || 5000))

  const supa = await getServerSupabase()
  let q = supa
    .from('spots')
    .select('id, name_en, name_ko, location, themes:spot_themes(theme)')
    .limit(200)

  if (themes.length) {
    // filter via inner join — requires `themes:spot_themes!inner(theme)` and `in.(...)`
    q = q.in('spot_themes.theme', themes)
  }

  // For "near me" use an RPC with ST_DWithin (define `spots_near` in a migration)
  if (Number.isFinite(lng) && Number.isFinite(lat)) {
    const { data, error } = await supa.rpc('spots_near', { lng, lat, radius_m: radiusM })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ items: data })
  }

  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ items: data })
}
```

## Auth — Google + Apple only

`/auth/callback/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase } from '@/lib/db/server'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  const next = req.nextUrl.searchParams.get('next') || '/'
  if (code) {
    const supa = await getServerSupabase()
    await supa.auth.exchangeCodeForSession(code)
  }
  return NextResponse.redirect(new URL(next, req.url))
}
```

Sign-in trigger from a client component:

```ts
const supa = getBrowserSupabase()
await supa.auth.signInWithOAuth({
  provider: 'google',                                      // or 'apple'
  options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(location.pathname)}` },
})
```

## Photo upload — server-signed, client-uploaded, DB write deferred

1. Client requests an upload URL from a server action with `mime` and `size` (client validates, server re-validates).
2. Server **does NOT create a DB row.** It generates a unique `storage_path` (e.g. `pending/<userId>/<uuid>.<ext>`), signs a `createSignedUploadUrl` for that path, and returns `{ storagePath, signedUrl }`.
3. Client uploads the file directly to Supabase Storage at that path.
4. Client holds the `storagePath` in form state.
5. On review submit (the server action above), the server INSERTs the `reviews` row first, then INSERTs `review_photos` rows referencing the new `review_id` and `storage_path`. The schema mandates `review_id NOT NULL` so rows only ever exist for committed reviews.
6. **Orphan cleanup at the Storage level only:** a nightly job deletes objects under `pending/` older than 24h that have no matching `review_photos.storage_path`. There is never an orphan DB row, by construction.

## Locale-aware actions

```ts
import { getLocale, getTranslations } from 'next-intl/server'

export async function someAction() {
  const t = await getTranslations()                          // uses request locale
  const locale = await getLocale()
  // use t('errors.notSignedIn') for any user-visible error message
}
```

Theme keys (`nature`, `hiking`, ...) NEVER pass through `t()` directly as keys — they're identifiers. Their *labels* are in `messages/<locale>.json` under `themes.nature`, etc.

## When you finish

Write `_workspace/api_contracts.md` listing every public action / route handler with its Zod schema path and a one-line description. The frontend uses this as a contract sheet.
