-- supabase/migrations/002_rls_public_reads.sql
alter table spots       enable row level security;
alter table spot_themes enable row level security;
alter table spot_stats  enable row level security;

create policy spots_read_all       on spots       for select using (true);
create policy spot_themes_read_all on spot_themes for select using (true);
create policy spot_stats_read_all  on spot_stats  for select using (true);
