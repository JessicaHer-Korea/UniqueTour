# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Mission

A community web app that helps **foreign visitors** discover Jeju Island. Recommended tourist spots are surfaced on a map, grouped by theme, and each spot has its own review thread where foreigners can leave reviews in their own language.

The data backbone is the **Jeju Tourism Organization Big Data Platform** (data.ijto.or.kr/bigdata). The platform's datasets are not just raw geocoded POIs — they are visitation/consumption statistics broken out by foreigner vs. domestic, country of origin, age, gender, month, business category, and region. This is what makes the recommendations *foreigner-aware* rather than generic.

This is a greenfield project — the repository is empty as of this writing. Architectural decisions below are the working defaults; revisit them with the user before code lands.

## Data Source: ijto Big Data Platform

The platform publishes ~35+ datasets under these top-level themes (Korean originals in parentheses):

- **Arrivals** (입도) — foreign arrivals by country/region/month
- **Consumption** (소비) — credit card spend by visitor type × business category
- **Transport** (교통) — vehicle arrivals, real-time traffic
- **Tourist Spots** (관광지) — visitation stats per spot
- **Population** (인구) — real-time floating population
- **Regional Visits** (지역 방문) — visits by sub-region (Jeju-si, Seogwipo, etc.)
- **Air** (항공) — flight data
- **Social** (소셜) — social-media mentions
- **Dining** (외식) — restaurant consumption

Common fields across datasets: `yyyyMM` (month), region, country/origin, gender, age band, business category, weekday, visitor-type (foreign/domestic).

Most files are CSV. Treat the platform as the **source of truth** for what's trending among foreign visitors *right now*; cache locally and re-ingest on a schedule rather than hitting the platform per request.

## Theme Categorization (User-Facing)

The user-facing themes on the map are derived from the platform's business categories and visitation patterns, **collapsed into a foreigner-friendly taxonomy**:

| Theme (EN)        | Theme (KO)   | Source data                                      |
|-------------------|--------------|--------------------------------------------------|
| Nature & Scenery  | 자연·경관    | Tourist Spots + Regional Visits (parks, oreum, beaches, Hallasan) |
| Culture & Heritage| 문화·유적    | Tourist Spots filtered to museums/folk villages + Social mentions |
| Food & Local Eats | 맛집         | Dining + Consumption (restaurant category)       |
| Activities        | 액티비티     | Consumption (arts/sports/leisure category)       |
| Shopping          | 쇼핑         | Consumption (retail category) + market POIs      |
| Hidden Gems       | 숨은 명소    | High-foreigner-share spots with low overall traffic (derived) |

"Hidden Gems" is computed, not labeled in the source. Surface it once review/visit data is meaningful.

## Architecture (Working Default)

```
[ ijto CSV ingest ] → [ Postgres + PostGIS ] → [ Next.js API ] → [ Map UI + i18n ]
                                                      ↓
                                              [ Reviews table ]
                                                      ↑
                                              [ Auth (foreign users) ]
```

- **Frontend:** Next.js (App Router) with `next-intl` for i18n. Default locales: `en`, `ja`, `zh`, `ko`. Foreigners are the primary audience — `en` is the default route, `ko` is secondary.
- **Map:** Mapbox GL or MapLibre (works internationally; Kakao/Naver maps are Korea-only and a poor fit for foreign users).
- **DB:** Postgres with PostGIS for spatial queries (`ST_DWithin` for "spots near me"). Supabase is acceptable for early stages — gives auth, RLS, and PostGIS in one.
- **Auth & Reviews:** Reviews are tied to authenticated users. Each review carries a language tag so the UI can show originals + offer translation.
- **Ingest:** Scheduled job (cron / GitHub Actions) downloads ijto CSVs, normalizes them into `spots` and `spot_stats` tables. Do not query ijto live from request handlers.

## Repository Layout (Planned)

```
/app              Next.js routes (locale-aware: /[locale]/...)
/components       Map, ThemeFilter, SpotCard, ReviewList, ReviewForm
/lib
  /db             Postgres client, schema, migrations
  /ijto           CSV ingest, theme mapping, derived metrics
  /i18n           next-intl config + message catalogs
/scripts          One-off ingest / backfill scripts
/messages         /en.json /ja.json /zh.json /ko.json
```

## Key Conventions

- **All user-visible strings go through `next-intl`.** No hardcoded English in components — defeats the foreigner-first premise.
- **Theme keys are stable identifiers** (`nature`, `culture`, `food`, `activity`, `shopping`, `hidden`). Display labels are translated; the key never changes.
- **Spot IDs come from ijto** when available; mint our own only for spots not in their dataset.
- **Reviews store the original language** (`lang` column) — never auto-translate at write time. Translate on read if the user requests it.
- **Date/time:** all timestamps in UTC in the DB; render in the visitor's locale on the client.

## Commands

No build system is in place yet. Once Next.js is scaffolded, document `dev`, `build`, `lint`, `test`, and the ingest script command here.

## Locked v1 Decisions (from brainstorming 2026-05-03)

- **Audience:** Western foreign tourists (English-first design)
- **Themes (6, stable keys):** `nature`, `hiking`, `food_cafe`, `culture`, `wellness_beach`, `hidden`
- **Map provider:** Mapbox GL JS (English label layer, glob coverage)
- **Auth:** Supabase Auth — Google + Apple OAuth only (no email/password)
- **Review fields:** stars 1–5, text (auto-detected `lang`), max 3 photos, optional visit-month, optional reviewer-country
- **Translation:** original language stored only; no translation API in v1; browser/user-side translation
- **Moderation:** post-moderation; reviews auto-hide at 3 flags via DB trigger
- **Data ingest:** ijto CSV via GitHub Actions cron, monthly cadence
- **Hidden Gems:** computed (top-quartile foreigner share + bottom-half total visits, last 12 months)
- **MVP exclusions:** user profile pages, favorites, itinerary planner, comment replies (these are v2+)
- **Stack:** Next.js 15 App Router + next-intl + Supabase + Vercel
- **Test:** Vitest (unit/integration) + Playwright (e2e), 80% coverage on logic-heavy modules

## 하네스: 제주 외국인 투어 커뮤니티

**목표:** 4-에이전트 팀(`db-architect`, `backend-engineer`, `frontend-engineer`, `qa-engineer`)이 파이프라인 + 점진적 QA로 v1을 마일스톤 단위로 출하한다.

**트리거:** 이 프로젝트의 구현·검증·재실행 작업이 들어오면 `jeju-build-orchestrator` 스킬을 사용하라. 단순 정보 질문이나 디자인 논의는 직접 응답한다.

**실행 모드:** 에이전트 팀 (기본), 단일 에이전트 보수 작업은 하이브리드(서브 에이전트 직접 호출).

**산출물 위치:**
- 에이전트 정의: `.claude/agents/`
- 스킬: `.claude/skills/`
- 마일스톤·계약·QA 리포트: `_workspace/`
- 디자인 스펙: `docs/superpowers/specs/`

**변경 이력:**

| 날짜 | 변경 내용 | 대상 | 사유 |
|------|----------|------|------|
| 2026-05-03 | 초기 구성: 4 에이전트 + 4 스킬 + 오케스트레이터 1 | 전체 | 신규 프로젝트 — 브레인스토밍 결정사항을 하네스에 인코딩 |
