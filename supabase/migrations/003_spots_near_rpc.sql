-- supabase/migrations/003_spots_near_rpc.sql
create or replace function spots_near(
  lng     double precision,
  lat     double precision,
  radius_m double precision default 5000
)
returns table (
  id          uuid,
  name_en     text,
  name_ko     text,
  region      text,
  lng         double precision,
  lat         double precision,
  themes      theme_key[]
)
language sql
stable
security invoker
as $$
  select s.id, s.name_en, s.name_ko, s.region,
         st_x(s.location::geometry) as lng,
         st_y(s.location::geometry) as lat,
         coalesce(array_agg(distinct st.theme) filter (where st.theme is not null), '{}'::theme_key[]) as themes
    from spots s
    left join spot_themes st on st.spot_id = s.id
   where st_dwithin(s.location, st_makepoint(spots_near.lng, spots_near.lat)::geography, spots_near.radius_m)
   group by s.id
   limit 200;
$$;

grant execute on function spots_near(double precision, double precision, double precision) to anon, authenticated;
