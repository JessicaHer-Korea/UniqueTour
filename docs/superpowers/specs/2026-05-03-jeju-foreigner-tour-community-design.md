# Jeju Foreigner Tour Community — v1 Design Spec

**Date:** 2026-05-03
**Status:** Approved by user, ready for implementation planning
**Audience:** Western foreign tourists (English-first, independent travelers, trekkers/foodies)

## 1. Mission

A web app that helps Western foreign visitors discover Jeju Island through a theme-categorized map and per-spot review threads. The data backbone is the Jeju Tourism Organization Big Data Platform (`data.ijto.or.kr/bigdata`), which provides foreigner-aware visitation and consumption statistics. Visitors browse spots on a map, filter by theme, and post reviews after social sign-in.

## 2. v1 Scope

In scope:

- Public map page with clustered theme markers
- Theme filter (chips, persisted in URL)
- Spot detail page (info, ijto stats teaser, review thread)
- Review submission (stars + text + up to 3 photos + optional visit-month + optional reviewer-country)
- Social sign-in (Google + Apple) gated to review actions
- Hidden Gems route (computed list)
- Locales: `en` (complete), `ja` / `zh` / `ko` (skeleton, fall back to `en`)
- ijto CSV ingest (monthly cron) → `spots`, `spot_themes`, `spot_stats`
- Post-moderation: `review_flags` + auto-hide at 3 flags via DB trigger

Out of scope (v2+):

- User profile pages, favorites, follow
- Trip itinerary planner, day-by-day routing
- Comment replies on reviews
- Email/password auth, magic-link
- Server-side translation of user-generated content
- Tour booking integration, partner ads, monetization
- Native apps (web only in v1)

## 3. User-Facing Themes

Stable identifiers (never change once shipped). Labels live in `messages/<locale>.json`.

| Key              | Label (en)         | Source mapping (ijto)                                    |
|------------------|--------------------|----------------------------------------------------------|
| `nature`         | Nature & Scenery   | beaches, oreum, parks, waterfalls                        |
| `hiking`         | Hiking & Trekking  | Hallasan, Olle trails, mountain paths                    |
| `food_cafe`      | Local Food & Cafes | restaurants (음식점업) + cafes/bakeries                  |
| `culture`        | Culture & Heritage | museums, folk villages, temples, heritage sites          |
| `wellness_beach` | Wellness & Beaches | hot springs, spas, swimming-purpose beaches              |
| `hidden`         | Hidden Gems        | computed: top-quartile foreigner share + bottom-half visits |

A spot can hold multiple theme keys (e.g., `nature` + `hiking`). `hidden` is assigned by the materialized view, never by ingest.

## 4. Architecture

```
                     ┌──────────────────────────────┐
                     │  ijto Big Data Platform      │
                     │  data.ijto.or.kr/bigdata     │
                     └─────────────┬────────────────┘
                                   │ monthly CSV
                                   ▼
                     ┌──────────────────────────────┐
                     │  GitHub Actions cron         │
                     │  scripts/ingest/*.ts         │
                     │  (geocode + theme-map +      │
                     │   upsert)                    │
                     └─────────────┬────────────────┘
                                   │
                                   ▼
   ┌─────────────────────────────────────────────────────┐
   │  Supabase Postgres (PostGIS)                        │
   │  spots │ spot_themes │ spot_stats │ reviews │       │
   │  review_photos │ review_flags │ hidden_gems (MV)    │
   │  ───── RLS enforced on every table ─────            │
   └──────────┬───────────────────────────┬──────────────┘
              │                           │
              │ Supabase JS (server)      │ Supabase Storage
              ▼                           │ (review photos, signed URLs)
   ┌─────────────────────────────────┐    │
   │  Next.js 15 App Router (Vercel) │◄───┘
   │  Server actions + RSC + RLS     │
   │  next-intl (en/ja/zh/ko)        │
   └──────────┬──────────────────────┘
              │
              ▼
   ┌─────────────────────────────────┐
   │  Browser                        │
   │  Mapbox GL JS · Tailwind ·      │
   │  shadcn/ui · Google/Apple OAuth │
   └─────────────────────────────────┘
```

Stack: **Next.js 15 App Router** + **Supabase** (Postgres + PostGIS + Auth + Storage + RLS) + **Mapbox GL JS** + **next-intl** + **Vercel**.

Why these:

- Next.js App Router gives RSC for SEO-friendly spot pages and server actions for clean form submissions.
- Supabase bundles Postgres, PostGIS, auth (Google + Apple), storage with signed URLs, and RLS — replaces what would be 3-4 services.
- Mapbox is the only mainstream provider with a clean English label layer that works for global visitors. Naver/Kakao force Korean labels; MapLibre needs us to host tiles.
- next-intl is the standard locale router for App Router — we tested no alternatives because it ships locale-aware route segmentation that we'd otherwise hand-roll.

## 5. Data Model

```sql
spots (
  id uuid pk, ijto_id text unique, name_en text, name_ko text,
  description text, address text,
  location geography(Point, 4326),  -- GIST indexed
  region text                        -- 'jeju-si' | 'seogwipo'
)

spot_themes (spot_id, theme theme_key) -- M:N

spot_stats (
  spot_id, yyyymm int,
  total_visits int, foreign_visits int, top_country text  -- ISO-3166 a2
)  -- pk (spot_id, yyyymm)

reviews (
  id uuid, spot_id, user_id uuid (auth.users),
  rating 1..5, body 10..4000 chars, lang text,
  visit_yyyymm int?, country text?,
  flag_count int, is_hidden bool
)

review_photos (id, review_id, storage_path, ordinal 0..2)

review_flags (review_id, user_id, reason)
  -- composite pk; trigger updates flag_count + is_hidden

hidden_gems (spot_id) -- materialized view, refreshed nightly
```

RLS summary:

- `spots` / `spot_themes` / `spot_stats`: public SELECT
- `reviews`: SELECT non-hidden OR own; INSERT must match `auth.uid()`; UPDATE/DELETE own only
- `review_photos`: SELECT mirrors parent review; INSERT only by review owner
- `review_flags`: INSERT as self only; SELECT only your own flags

The auto-hide trigger fires on `review_flags` insert, recounts and updates `flag_count` + `is_hidden` on the parent review.

## 6. Components

### 6.1 Page routes

```
/[locale]                       → home (map)
/[locale]/list                  → list view (a11y fallback for map)
/[locale]/spot/[id]             → spot detail (RSC)
/[locale]/hidden-gems           → curated Hidden Gems list
/auth/callback                  → OAuth callback handler
/api/spots                      → JSON API for the map widget
```

### 6.2 Key components

- `MapView` — Mapbox GL, single GeoJSON source clustered. Five symbol layers, one per concrete theme (`nature`, `hiking`, `food_cafe`, `culture`, `wellness_beach`), color-coded. `hidden` is **not** a map layer — it surfaces only on `/hidden-gems`.
- `ThemeFilter` — chips, multi-select, URL-synced.
- `SpotHeader` — name, address, theme chips, ijto stats teaser ("23% foreign visitors last quarter").
- `ReviewList` — paged, lang badge, photo thumbnails, flag button.
- `ReviewForm` — stars (radix radio group), textarea with counter, photo uploader (max 3), visit-month picker, country select.
- `AuthModal` — Google + Apple buttons, triggered by gated CTAs.
- `LangSwitcher` — top-right; persists locale via cookie.

### 6.3 Server actions

Defined in `app/[locale]/spot/[id]/actions.ts`:

- `submitReview(input)` → `{ ok: true, reviewId }` or `{ ok: false, code, message? }`
- `flagReview({ reviewId, reason })` → `{ ok }` (idempotent per (review, user))
- `requestPhotoUpload({ mime, size })` → `{ storagePath, signedUrl }` (no DB row created yet; row only inserted on review submit)
- `deleteOwnReview({ reviewId })` → `{ ok }`

All input validated with Zod schemas in `lib/api/schemas/`. Error codes are stable (`UNAUTH`, `FORBIDDEN`, `VALIDATION`, `DB_ERROR`, `RATE_LIMIT`); messages localized at render. `UNAUTH` = no session, `FORBIDDEN` = signed-in but RLS rejected (e.g., editing someone else's review).

## 7. Data Flow Example — Submit a Review

```
1. User on /en/spot/<id> taps "Post review"
2. ReviewCTA reads session via useUser(); not signed in → AuthModal opens
3. User taps "Continue with Google" → Supabase signInWithOAuth → /auth/callback
4. Callback exchanges code → cookie session → redirect back to /en/spot/<id>
5. Modal closes; ReviewForm appears
6. User uploads up to 3 photos:
     6.1 Client validates mime + size locally (max 10MB, JPEG/PNG/WebP)
     6.2 Calls requestPhotoUpload server action → { storagePath, signedUrl } (no DB row written yet)
     6.3 Client PUTs file to signedUrl on Supabase Storage
     6.4 Form state holds the list of uploaded storagePaths + dimensions
7. User submits → submitReview server action with body + ratings + storagePaths[]
     7.1 Zod parses input
     7.2 detectLang(body) → BCP-47 tag
     7.3 INSERT into reviews (RLS: user_id = auth.uid())
     7.4 For each storagePath, INSERT review_photos row referencing the new review_id and ordinal
     7.5 Returns { ok, reviewId }
8. Form clears, ReviewList refetches, new review appears
9. Storage lifecycle policy: any object in the photos bucket older than 24h with no matching review_photos row is deleted by a nightly cleanup job. This catches abandoned uploads.
```

## 8. Hidden Gems Algorithm

Heuristic, not ML. Recomputed nightly via `pg_cron` or GitHub Actions.

```
For each spot, last 12 months:
  total_v       = sum(spot_stats.total_visits)
  foreign_v     = sum(spot_stats.foreign_visits)
  foreign_ratio = foreign_v / total_v   (0 when total_v = 0)

A spot is "hidden" iff:
  foreign_ratio >= P75(foreign_ratio across all spots)
  AND total_v   <= P50(total_v across all spots)
```

The materialized view caches the spot_id list; the API joins it with `spots` and returns ranked cards.

Cold-start: at v1 launch, the materialized view runs against ingested ijto stats only (no review data needed). When user reviews accumulate, a future v2 weight may incorporate `reviews_per_visit` ratio.

## 9. Internationalization

- `en` ships fully translated.
- `ja`, `zh`, `ko` ship with skeleton catalogs (theme labels, navigation). Missing keys silently fall back to `en` via next-intl's default handling.
- User-generated content (reviews) is **not** translated server-side. The `lang` badge tells readers what language the original is in. The UI offers a "Translate this in your browser" hint that defers to the user's browser/OS translation.
- Theme keys are identifiers, never strings to translate; their *labels* live under `themes.<key>` in each catalog.

## 10. Error Handling

- **API server actions:** return `{ ok: false, code, message? }`. Frontend renders `t(\`errors.\${code}\`)`. Network errors are caught at the boundary and rendered as a generic toast with a "retry" affordance.
- **Map:** Mapbox tile load failures fall back to the `/[locale]/list` route via a banner — never a blank screen.
- **Photo upload:** any of (mime invalid, size > 10MB, network fail, signing fail, count > 3) is caught client-side and shown inline with a remove-and-retry button.
- **RLS rejection:** treated as `UNAUTH`; the user sees "Please sign in to do this" not the SQL error.
- **Ingest failure:** the GitHub Actions job stops on first hard failure, posts the error to a maintainer channel, and the cron retries the next day. We never partially apply a CSV — ingest scripts are transactional per dataset.

## 11. Testing

| Layer | Tool | Required coverage |
|-------|------|-------------------|
| Pure logic (theme mapping, lang detect, hidden-gems heuristic) | Vitest | 80%+ |
| Schema/Zod parsers | Vitest | 100% of public schemas |
| RLS policies | Vitest hitting local Supabase | every (table, role) combo |
| API contracts vs frontend hooks | qa-engineer boundary diff | every Zod schema |
| User flows | Playwright | three critical e2e flows (browse-and-read, sign-in-and-review, flag-and-hide) |
| i18n keys | qa-engineer audit | zero missing in `en` |

Mock all OAuth providers in tests — never hit Google/Apple in CI.

Red-green discipline for any new regression test: revert the fix once, confirm test fails, restore fix, confirm test passes.

## 12. Repository Layout

```
app/
  [locale]/
    layout.tsx
    page.tsx                          # map (home)
    list/page.tsx                     # a11y list view
    spot/[id]/
      page.tsx                        # detail (RSC)
      actions.ts                      # server actions
    hidden-gems/page.tsx
  api/
    spots/route.ts
  auth/callback/route.ts
components/
  map/{MapView, ThemeFilter}.tsx
  spot/{SpotHeader, SpotCard}.tsx
  review/{ReviewList, ReviewForm, ReviewItem, FlagButton}.tsx
  auth/AuthModal.tsx
  layout/{Header, LangSwitcher, Footer}.tsx
lib/
  db/{server.ts, browser.ts, types.ts}
  api/schemas/{review.ts, spot.ts, photo.ts}
  i18n/{config.ts, detect.ts}
  themes/palette.ts
messages/{en,ja,zh,ko}.json
supabase/migrations/00x_*.sql
scripts/
  ingest/{spots.ts, spot-stats.ts, geocode.ts}
  qa/extract-i18n-keys.ts
tests/{rls.smoke.ts, schemas.test.ts, themes.test.ts}
e2e/{browse-and-read.spec.ts, sign-in-and-review.spec.ts, flag-and-hide.spec.ts}
```

## 13. Environment Variables

| Var | Where used | Notes |
|-----|------------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | public |
| `SUPABASE_SERVICE_ROLE_KEY` | scripts only | NEVER imported by `app/` or `components/` |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | client | scoped to public read |
| `MAPBOX_GEOCODING_TOKEN` | scripts only | for one-shot geocoding |
| `IJTO_DATA_BASE_URL` | scripts | source of truth |

`.env.local` for development; Vercel env vars for production.

## 14. Milestones (build order)

1. **M0 — Skeleton:** Next.js scaffold, Supabase project, locale routing, empty pages, env wired.
2. **M1 — Map browsing:** spots schema, seed 20 ijto spots, `/api/spots`, map page with theme filter, `/list` fallback. e2e: browse → filter → open spot.
3. **M2 — Reviews:** reviews/photos/flags schema + RLS + auto-hide trigger, server actions, review form, AuthModal. e2e: sign-in → submit → flag-to-hide.
4. **M3 — Hidden Gems:** stats ingest, materialized view + nightly refresh, `/hidden-gems` page. e2e: hidden gems renders curated list with valid spots.
5. **M4 — Polish:** complete `ja`/`zh`/`ko` catalogs, accessibility pass, Lighthouse perf budget, monitoring.

Each milestone runs through the full pipeline: db-architect → backend-engineer → frontend-engineer → qa-engineer.

## 15. Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| ijto CSV format changes | Ingest scripts validate column headers before importing; abort on schema drift with a clear message. |
| Cold-start: no reviews yet | Hidden Gems works from day one (only needs ijto stats). Reviews bootstrap organically; we may seed 2-3 demo reviews per featured spot if needed. |
| Spam reviews after social login | Rate limit: 1 review per (user, spot, day); flag-to-hide kicks in at 3. v1.5 may add a simple keyword filter. |
| Mapbox cost spike | Free tier covers 50k loads/month. Add monitoring alert at 70% of limit; map source is cached on spot pages. |
| Supabase free-tier limits | Migrate review photos to a CDN if storage exceeds free tier; the photo path scheme already supports this. |
| OAuth provider outage | Sign-in is gated only at review submit; browsing remains anonymous. Show a clear "Try the other provider" message when one fails. |

## 16. Open Items (deferred, not blocking v1)

- Email digest of new reviews per favorited spot — needs profiles + favorites (v2).
- Server-side translation (DeepL or Google Cloud Translation) — paid, defer until traction is clear.
- Native mobile apps — start with installable PWA before native.
- Operator dashboard for moderation — v1.5; v1 ships with auto-hide-at-3-flags only.

---

End of design spec.
