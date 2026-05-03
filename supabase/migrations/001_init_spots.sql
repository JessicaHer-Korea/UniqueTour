-- supabase/migrations/001_init_spots.sql
create extension if not exists postgis;

create type theme_key as enum (
  'nature', 'hiking', 'food_cafe', 'culture', 'wellness_beach', 'hidden'
);

create table spots (
  id          uuid primary key default gen_random_uuid(),
  ijto_id     text unique,
  name_en     text not null,
  name_ko     text not null,
  description text,
  address     text,
  location    geography(Point, 4326) not null,
  region      text not null check (region in ('jeju-si', 'seogwipo')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index spots_location_gix on spots using gist (location);
create index spots_region_idx   on spots (region);

create table spot_themes (
  spot_id uuid references spots(id) on delete cascade,
  theme   theme_key not null,
  primary key (spot_id, theme)
);
create index spot_themes_theme_idx on spot_themes (theme);

create table spot_stats (
  spot_id        uuid references spots(id) on delete cascade,
  yyyymm         int not null,
  total_visits   int not null default 0,
  foreign_visits int not null default 0,
  top_country    text,
  primary key (spot_id, yyyymm)
);
