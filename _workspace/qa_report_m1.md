## QA Report — M1 (skeleton + map browsing)

### Commands (verbatim)
$ pnpm typecheck     → exit 0
$ pnpm lint          → exit 0  (2 warnings)
$ pnpm test:unit     → exit 0  (13 passed)
$ pnpm test:rls      → exit 0  (3 passed)
$ pnpm test:e2e      → exit 0  (4 passed)

### Boundary diffs
- lib/api/schemas/spot.ts vs components/map/MapView.tsx → matches
  - MapView imports `ApiSpotsList` and `ApiSpot` directly from the schema
  - GeoJSON features use only `s.lng`, `s.lat`, `s.id`, `s.nameEn`, `s.themes` — all present in ApiSpot
  - Popup reads `f.properties.id` and `f.properties.nameEn` (passed in as properties above) — consistent
- app/[locale]/list/page.tsx → components/spot/SpotCard.tsx → matches
  - list page maps DB rows to `{ id, nameEn, nameKo, region, themes }` + `locale`
  - SpotCard expects exactly those six props — no extras, no missing required fields
  - `address` not in SpotCard; list page does not query it — no divergence
- app/[locale]/spot/[id]/page.tsx → components/spot/SpotHeader.tsx → matches
  - page queries `name_en, name_ko, address, description, spot_themes(theme)` and passes `nameEn, nameKo, address (string|null), themes` to SpotHeader
  - SpotHeader declares `address: string | null` — nullability handled; renders conditionally with `{address && ...}`
  - SpotHeader also uses `themes` (ThemeKey[]) for display via `t(k)` — all theme keys present in en.json

### RLS smoke
- spots SELECT as anon: PASS (3/3 tests passed)
- spot_themes SELECT as anon: PASS
- spots INSERT as anon: rejected PASS

### i18n
- missing in en.json: none
  - `header.siteName` ✓
  - `themes.{nature,hiking,food_cafe,culture,wellness_beach,hidden}` ✓
  - `filter.title`, `filter.reset` ✓
  - `map.openList`, `map.loadFailed` ✓
  - `spot.address`, `spot.noReviews` ✓
- orphan in en.json: `filter.noMatches`, `spot.themes` (defined but not referenced in any component — non-blocking)

### Verdict
PASS

M1 is ready: all 5 verification commands exit 0, 20 total tests pass (13 unit + 3 RLS + 4 E2E), TypeScript is clean, and all API schema / component boundary checks align without divergence. Known deferred items: `NEXT_PUBLIC_MAPBOX_TOKEN` is empty so the map renders a fallback list link instead of a Mapbox canvas — E2E tests accept either state and this is not a blocker. Two non-critical Supabase services (`imgproxy`, `pooler`) are stopped but unused by M1 features. Recommended next milestone: M2 — spot creation/submission flow and user auth (RLS write path).
