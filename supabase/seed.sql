-- supabase/seed.sql
-- 20 demo spots covering all 5 concrete themes (nature, hiking, food_cafe, culture, wellness_beach)
-- Coordinates are approximate; adjust later when ijto ingest is wired up.

with inserted as (
  insert into spots (id, name_en, name_ko, description, address, location, region) values
    ('11111111-1111-4111-8111-111111111101'::uuid, 'Hallasan',          '한라산',        'Korea''s tallest mountain',                'Jeju-do',                  st_makepoint(126.5312, 33.3617)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111102'::uuid, 'Seongsan Ilchulbong','성산일출봉',     'Sunrise peak, UNESCO site',                'Seogwipo, Seongsan-eup',   st_makepoint(126.9420, 33.4584)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-111111111103'::uuid, 'Manjanggul Cave',   '만장굴',         'Lava tube cave',                           'Jeju-si, Gujwa-eup',       st_makepoint(126.7714, 33.5286)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111104'::uuid, 'Jeongbang Falls',   '정방폭포',       'Waterfall directly into the sea',          'Seogwipo',                 st_makepoint(126.5717, 33.2447)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-111111111105'::uuid, 'Hyeopjae Beach',    '협재해수욕장',    'White sand, shallow waters',               'Jeju-si, Hallim-eup',      st_makepoint(126.2398, 33.3942)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111106'::uuid, 'Olle Trail Route 7','올레길 7코스',    'Coastal walking trail',                    'Seogwipo, Beophwan-dong',  st_makepoint(126.5300, 33.2380)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-111111111107'::uuid, 'Eoseungsaengak',    '어승생악',       'Easy oreum hike with Hallasan views',      'Jeju-si',                  st_makepoint(126.4933, 33.3870)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111108'::uuid, 'Yongduam Cafe Street','용두암 카페거리','Coastal cafes near Yongduam',              'Jeju-si',                  st_makepoint(126.5175, 33.5147)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111109'::uuid, 'Dongmun Market',    '동문시장',       'Local food and street eats',               'Jeju-si, Ido 1-dong',      st_makepoint(126.5306, 33.5135)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-11111111110a'::uuid, 'Black Pork Street', '흑돼지 거리',     'Famous black pork BBQ alley',              'Jeju-si',                  st_makepoint(126.5258, 33.5102)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-11111111110b'::uuid, 'Jeju Folk Village', '제주민속촌',     'Reconstructed traditional village',        'Seogwipo, Pyoseon-myeon',  st_makepoint(126.7934, 33.3251)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-11111111110c'::uuid, 'Jeju Stone Park',   '제주돌문화공원', 'Stone heritage park',                      'Jeju-si, Jocheon-eup',     st_makepoint(126.7115, 33.4836)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-11111111110d'::uuid, 'Yakcheonsa Temple', '약천사',         'Large modern Buddhist temple',             'Seogwipo, Daepo-dong',     st_makepoint(126.4226, 33.2495)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-11111111110e'::uuid, 'Sanbangsan Spa Land','산방산 스파랜드','Hot spring spa with views',                'Seogwipo, Andeok-myeon',   st_makepoint(126.3146, 33.2440)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-11111111110f'::uuid, 'Jungmun Beach',     '중문해수욕장',    'Resort beach',                             'Seogwipo, Jungmun-dong',   st_makepoint(126.4115, 33.2456)::geography, 'seogwipo'),
    ('11111111-1111-4111-8111-111111111110'::uuid, 'Hamdeok Beach',     '함덕해수욕장',    'Beach with shallow turquoise water',       'Jeju-si, Jocheon-eup',     st_makepoint(126.6700, 33.5430)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111111'::uuid, 'Saryeoni Forest',   '사려니숲길',     'Cedar forest walking trail',               'Jeju-si',                  st_makepoint(126.6586, 33.4262)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111112'::uuid, 'Jeju Loveland',     '제주러브랜드',    'Adult sculpture park (cultural curio)',    'Jeju-si',                  st_makepoint(126.4894, 33.4708)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111113'::uuid, 'Aewol Cafe Street', '애월 카페거리',   'Trendy coastal cafe district',             'Jeju-si, Aewol-eup',       st_makepoint(126.3233, 33.4615)::geography, 'jeju-si'),
    ('11111111-1111-4111-8111-111111111114'::uuid, 'Bijarim Forest',    '비자림',         'Ancient nutmeg tree forest, easy walks',   'Jeju-si, Gujwa-eup',       st_makepoint(126.8060, 33.4870)::geography, 'jeju-si')
  returning id
)
select count(*) from inserted;

insert into spot_themes (spot_id, theme) values
  ('11111111-1111-4111-8111-111111111101', 'nature'),
  ('11111111-1111-4111-8111-111111111101', 'hiking'),
  ('11111111-1111-4111-8111-111111111102', 'nature'),
  ('11111111-1111-4111-8111-111111111102', 'hiking'),
  ('11111111-1111-4111-8111-111111111102', 'culture'),
  ('11111111-1111-4111-8111-111111111103', 'nature'),
  ('11111111-1111-4111-8111-111111111103', 'culture'),
  ('11111111-1111-4111-8111-111111111104', 'nature'),
  ('11111111-1111-4111-8111-111111111105', 'wellness_beach'),
  ('11111111-1111-4111-8111-111111111105', 'nature'),
  ('11111111-1111-4111-8111-111111111106', 'hiking'),
  ('11111111-1111-4111-8111-111111111107', 'hiking'),
  ('11111111-1111-4111-8111-111111111107', 'nature'),
  ('11111111-1111-4111-8111-111111111108', 'food_cafe'),
  ('11111111-1111-4111-8111-111111111109', 'food_cafe'),
  ('11111111-1111-4111-8111-11111111110a', 'food_cafe'),
  ('11111111-1111-4111-8111-11111111110b', 'culture'),
  ('11111111-1111-4111-8111-11111111110c', 'culture'),
  ('11111111-1111-4111-8111-11111111110d', 'culture'),
  ('11111111-1111-4111-8111-11111111110e', 'wellness_beach'),
  ('11111111-1111-4111-8111-11111111110f', 'wellness_beach'),
  ('11111111-1111-4111-8111-111111111110', 'wellness_beach'),
  ('11111111-1111-4111-8111-111111111111', 'nature'),
  ('11111111-1111-4111-8111-111111111111', 'hiking'),
  ('11111111-1111-4111-8111-111111111112', 'culture'),
  ('11111111-1111-4111-8111-111111111113', 'food_cafe'),
  ('11111111-1111-4111-8111-111111111114', 'nature');
