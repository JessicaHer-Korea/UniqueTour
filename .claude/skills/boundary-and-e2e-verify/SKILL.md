---
name: boundary-and-e2e-verify
description: Use whenever the Jeju project needs verification — comparing API contracts to frontend hooks, RLS smoke testing, Playwright e2e flows, i18n key audit, or any "is this actually correct" check. Trigger on requests like "verify this works", "run the QA pass", "check for boundary mismatches", "smoke-test RLS", "are we missing translation keys", "did the photo upload integrate correctly", or any test / QA / verification task.
---

# boundary-and-e2e-verify

QA patterns for the Jeju community. The job is to find what the build says it did versus what it actually does.

## The verification mindset

- **Self-reports are not evidence.** "Tests passed" without a fresh run is just an assertion.
- **Boundaries hide the bugs.** Inside a single file, types catch most issues. Across files, only diffing finds them.
- **Hidden state is the enemy.** RLS, i18n fallbacks, and lazy imports all hide problems until production.

## Core workflow per milestone

```
1. Read the milestone's stated outputs from _workspace/*.md
2. Run ALL verification commands fresh
3. Diff API schemas vs frontend consumers
4. Smoke-test RLS as anon, authenticated, other-user
5. Run e2e flows for any user-facing changes in scope
6. Audit i18n keys
7. Write _workspace/qa_report_<milestone>.md with verbatim commands and exit codes
8. If FAIL: identify the agent who owns the divergence and SendMessage with specifics
```

## Boundary diff (the most valuable check)

Frontend bugs at the API seam are the most common, most expensive, and the easiest to miss in unit tests.

```
For each Zod schema in lib/api/schemas/:
  1. Read the schema — record field names, types, optionality
  2. Grep the frontend for imports of that schema or types
  3. For each consumer, read the lines that destructure or access the response
  4. Compare:
     - Does the consumer expect a field that the schema doesn't have?
     - Does the consumer use a field as required when the schema marks it optional?
     - Are casing conventions consistent (camelCase across the boundary)?
     - Does the consumer expect a Date but the schema returns a string?
  5. Record any divergence with both file:line locations
```

This is your primary deliverable. A clean unit test suite with a boundary divergence is still broken.

## RLS smoke test

```ts
// tests/rls.smoke.ts (Vitest)
import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const anon = () => createClient(URL, ANON)
const asUser = (jwt: string) => createClient(URL, ANON, {
  global: { headers: { Authorization: `Bearer ${jwt}` } },
})

describe('RLS', () => {
  it('anon can read spots', async () => {
    const { data, error } = await anon().from('spots').select('id').limit(1)
    expect(error).toBeNull(); expect(data).toBeDefined()
  })
  it('anon CANNOT insert reviews', async () => {
    const { error } = await anon().from('reviews').insert({ spot_id: '...', rating: 5, body: 'a'.repeat(20) })
    expect(error).not.toBeNull()
    expect(error!.code).toBe('42501')                 // permission denied
  })
  it('user A CANNOT update user B review', async () => {
    const a = asUser(JWT_A); const b = asUser(JWT_B)
    const { data: review } = await b.from('reviews').insert({...}).select('id').single()
    const { error } = await a.from('reviews').update({ body: 'hijacked' }).eq('id', review!.id)
    expect(error).not.toBeNull()
  })
  it('flagged review is hidden after 3 flags', async () => {
    // ...flag 3 times from 3 users, then read as a 4th anon, expect not found
  })
})
```

The JWTs come from a test fixture: three pre-created auth users in the local Supabase, exported as env vars by the test runner.

## Playwright e2e flows (the three critical ones)

```ts
// e2e/browse-and-read.spec.ts
import { test, expect } from '@playwright/test'

test('browse map → filter by hiking → open a spot → read reviews', async ({ page }) => {
  await page.goto('/en')
  await page.getByRole('button', { name: /hiking/i }).click()
  await expect(page.locator('.mapboxgl-marker')).toHaveCount(0)        // clusters used, not markers
  await page.getByRole('link', { name: /view list/i }).click()
  await page.getByRole('link', { name: /Hallasan/i }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hallasan')
})
```

```ts
// e2e/sign-in-and-review.spec.ts
test('sign in (mock) → submit review with photo', async ({ page }) => {
  await page.goto('/en/spot/<seeded-spot-id>')
  await page.getByRole('button', { name: /post review/i }).click()
  // Mock the OAuth provider via Supabase's `signInWithPassword` or a test-mode magic link
  // ...
})
```

```ts
// e2e/flag-and-hide.spec.ts
test('three flags hide the review', async ({ browser }) => {
  // Use three browser contexts, each signed in as a different test user
  // After 3rd flag, open a 4th context as anon, confirm review is gone
})
```

Mock the OAuth providers in test mode — never hit Google/Apple in CI.

## i18n key audit

```bash
# Extract keys actually referenced in code
pnpm exec ts-node scripts/qa/extract-i18n-keys.ts > _workspace/keys_used.txt

# Compare against messages/en.json
node -e "
  const used = require('fs').readFileSync('_workspace/keys_used.txt','utf8').split('\n').filter(Boolean)
  const en = require('./messages/en.json')
  const flat = (o, p='') => Object.entries(o).flatMap(([k,v]) =>
    typeof v === 'string' ? [p+k] : flat(v, p+k+'.')
  )
  const have = new Set(flat(en))
  const missing = used.filter(k => !have.has(k))
  const orphan = [...have].filter(k => !used.includes(k))
  console.log({ missing, orphan })
"
```

Missing keys = blocker. Orphan keys = cleanup task, not a blocker.

## Required commands per milestone

```bash
pnpm typecheck                       # exit must be 0
pnpm lint                            # exit must be 0
pnpm test:unit                       # exit must be 0
pnpm test:rls                        # exit must be 0
pnpm test:e2e -- --reporter=list     # exit must be 0
```

Run them all, every milestone. Capture exit codes verbatim in the QA report.

## Red-green for new regression tests

When a bug is fixed and a test added:
1. Run the new test against the fixed code → must PASS
2. `git stash` the fix → run again → must FAIL
3. `git stash pop` → run again → must PASS

If step 2 doesn't fail, the test isn't actually testing the fix.

## When you write the QA report

Use this exact structure (the orchestrator parses it):

```markdown
## QA Report — <milestone-name>

### Commands (verbatim)
$ pnpm typecheck
exit: 0

$ pnpm test:unit
exit: 0  (42 passed, 0 failed)

### Boundary diffs
- lib/api/schemas/review.ts vs components/review/ReviewList.tsx: matches
- lib/api/schemas/spot.ts vs components/map/MapView.tsx: DIVERGENCE
  - schema: `themes: { theme: string }[]`
  - consumer reads `spot.theme` (singular) at MapView.tsx:42

### RLS smoke
- spots SELECT as anon: 200+ rows ✓
- reviews INSERT as anon: rejected (42501) ✓
- reviews UPDATE as other-user: rejected ✓

### i18n
- missing in en.json: []
- orphan in en.json: ['old.unused.key']

### Verdict
FAIL — boundary divergence at MapView.tsx:42 must be resolved by frontend-engineer or backend-engineer.
```
