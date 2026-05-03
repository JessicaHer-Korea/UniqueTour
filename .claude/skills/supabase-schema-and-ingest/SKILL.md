---
name: supabase-schema-and-ingest
description: Use whenever the Jeju project needs Postgres + PostGIS schema design, migrations, RLS policies, ijto CSV ingest pipelines, or hidden-gems heuristic computation. Trigger on requests like "add a column", "create the spots table", "set up RLS for reviews", "ingest the ijto restaurant CSV", "recompute hidden gems", or any database / migration / ETL task.
---

# supabase-schema-and-ingest

Concrete patterns for the data layer of the Jeju foreign-tourist community. Read this whenever you touch SQL, migrations, RLS, or the ijto ingest pipeline.

## Core tables

```sql
-- 001_init.sql

create extension if not exists postgis;

create type theme_key as enum ('nature','hiking','food_cafe','culture','wellness_beach','hidden');

create table spots (
  id            uuid primary key default gen_random_uuid(),
  ijto_id       text unique,              -- null for non-ijto spots we add
  name_en       text not null,
  name_ko       text not null,
  description   text,
  address       text,
  location      geography(Point, 4326) not null,
  region        text not null,            -- 'jeju-si' | 'seogwipo'
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index spots_location_gix on spots using gist (location);
create index spots_region_idx on spots (region);

create table spot_themes (
  spot_id  uuid references spots(id) on delete cascade,
  theme    theme_key not null,
  primary key (spot_id, theme)
);
create index spot_themes_theme_idx on spot_themes (theme);

create table spot_stats (
  spot_id          uuid references spots(id) on delete cascade,
  yyyymm           int not null,           -- e.g. 202604
  total_visits     int not null default 0,
  foreign_visits   int not null default 0,
  top_country      text,                   -- ISO-3166 alpha-2
  primary key (spot_id, yyyymm)
);

create table reviews (
  id           uuid primary key default gen_random_uuid(),
  spot_id      uuid not null references spots(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  rating       int not null check (rating between 1 and 5),
  body         text not null check (length(body) between 10 and 4000),
  lang         text not null,              -- BCP-47, auto-detected
  visit_yyyymm int,
  country      text,                       -- self-reported, ISO-3166 alpha-2
  flag_count   int not null default 0,
  is_hidden    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index reviews_spot_idx on reviews (spot_id) where is_hidden = false;
create index reviews_user_idx on reviews (user_id);

create table review_photos (
  id         uuid primary key default gen_random_uuid(),
  review_id  uuid not null references reviews(id) on delete cascade,
  storage_path text not null,
  width      int,
  height     int,
  ordinal    int not null check (ordinal between 0 and 2)
);

create table review_flags (
  review_id  uuid references reviews(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete cascade,
  reason     text,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
```

## Auto-hide trigger (3 flags)

```sql
create or replace function reviews_recount_flags() returns trigger as $$
begin
  update reviews
     set flag_count = (select count(*) from review_flags where review_id = new.review_id),
         is_hidden  = (select count(*) >= 3 from review_flags where review_id = new.review_id)
   where id = new.review_id;
  return new;
end $$ language plpgsql;

create trigger review_flags_after_ins
  after insert on review_flags
  for each row execute function reviews_recount_flags();
```

## RLS — start with `force row level security` and deny by default

```sql
alter table spots         enable row level security;
alter table spot_themes   enable row level security;
alter table spot_stats    enable row level security;
alter table reviews       enable row level security;
alter table review_photos enable row level security;
alter table review_flags  enable row level security;

-- Public read on spots and theme links
create policy spots_read_all       on spots         for select using (true);
create policy spot_themes_read_all on spot_themes   for select using (true);
create policy spot_stats_read_all  on spot_stats    for select using (true);

-- Reviews: read non-hidden; insert as self; update/delete own only
create policy reviews_read         on reviews
  for select using (is_hidden = false or user_id = auth.uid());
create policy reviews_insert_self  on reviews
  for insert with check (user_id = auth.uid());
create policy reviews_update_own   on reviews
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reviews_delete_own   on reviews
  for delete using (user_id = auth.uid());

-- Photos: read with parent review, insert by review owner
create policy review_photos_read   on review_photos
  for select using (exists (
    select 1 from reviews r
     where r.id = review_photos.review_id
       and (r.is_hidden = false or r.user_id = auth.uid())
  ));
create policy review_photos_insert on review_photos
  for insert with check (exists (
    select 1 from reviews r
     where r.id = review_photos.review_id and r.user_id = auth.uid()
  ));

-- Flags: insert as self only, no read for others
create policy review_flags_insert_self on review_flags
  for insert with check (user_id = auth.uid());
create policy review_flags_read_own    on review_flags
  for select using (user_id = auth.uid());
```

## Hidden Gems materialized view

The heuristic: foreigner share is high (top quartile) AND total visits are low (bottom half), over the last 12 months.

```sql
create materialized view hidden_gems as
with last_year as (
  select spot_id,
         sum(total_visits)   as total_v,
         sum(foreign_visits) as foreign_v
    from spot_stats
   where yyyymm >= to_char(current_date - interval '12 months', 'YYYYMM')::int
  group by spot_id
), scored as (
  select spot_id,
         total_v,
         case when total_v = 0 then 0
              else foreign_v::float / total_v end as foreign_ratio
    from last_year
)
select s.spot_id
  from scored s
 where s.foreign_ratio >= (select percentile_cont(0.75) within group (order by foreign_ratio) from scored)
   and s.total_v       <= (select percentile_cont(0.50) within group (order by total_v)        from scored);

create unique index hidden_gems_pk on hidden_gems (spot_id);
```

Refresh nightly via `pg_cron` (Supabase extension) or a GitHub Actions cron.

## ijto CSV ingest pattern

Each ijto dataset gets one ingest script under `scripts/ingest/<dataset>.ts`:

1. Download the CSV from `data.ijto.or.kr` (URL or local mirror in `data/raw/`).
2. Parse with `csv-parse/sync`.
3. Map columns to our schema columns; reject rows missing required fields with a count summary.
4. Map ijto's business categories to our `theme_key` using the table below.
5. Geocode rows missing coordinates via Mapbox geocoding (one-shot, store result).
6. Upsert by `(ijto_id)` for spots and `(spot_id, yyyymm)` for stats.
7. Print a final report: rows read / inserted / updated / rejected.

### Theme mapping (ijto business category → theme_key)

| ijto category (KO) | theme_key |
|--------------------|-----------|
| 자연관광지, 해변, 오름, 폭포, 공원 | `nature` |
| 한라산, 올레길, 등산로, 트레킹 | `hiking` |
| 음식점업, 카페, 베이커리 | `food_cafe` |
| 박물관, 유적지, 민속마을, 사찰 | `culture` |
| 온천, 스파, 수영장, 해수욕장(휴양 목적) | `wellness_beach` |
| (computed: foreign-share-high + visits-low) | `hidden` |

`hidden` is never assigned by ingest — it is computed by the materialized view. Other themes can co-exist (a spot can be both `nature` and `hiking`).

## Migration discipline

- Numbered files: `001_init.sql`, `002_add_<thing>.sql`, ...
- Never edit a migration that has been committed. Add a new one.
- Each migration is idempotent where possible (`create extension if not exists`, `create policy if not exists`...).
- Generate types after every migration: `pnpm supabase gen types typescript --local > lib/db/types.ts`.

## When you finish

Write `_workspace/db_schema.md` summarizing the current schema in human-readable form (tables, key columns, RLS intent). This is what other agents will read instead of re-parsing SQL.
