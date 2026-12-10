-- CLASP database. Run once in the Supabase SQL editor.
-- Price (4999), quantity limit (5), colorways and cities must match PRICE, MAX_QTY, COLORWAYS
-- and CITIES in src/lib/api.js (tests/auth.check.mjs checks colorways and cities).
create table public.orders (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ref        text not null unique default 'CLASP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  colorway   text not null check (colorway in ('charcoal', 'cream')),
  qty        int  not null check (qty between 1 and 5),
  total      int  generated always as (qty * 4999) stored,
  city       text not null,
  pincode    text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  created_at timestamptz not null default now(),
  -- known city, with a pincode that belongs to it
  constraint orders_city_pincode_check check ((city || '=' || left(pincode, 3)) = any (array[
    'Agra=282','Agra=283','Ahmedabad=380','Ahmedabad=382','Ajmer=305','Aligarh=202',
    'Amritsar=143','Aurangabad=431','Bareilly=243','Belagavi=590','Belagavi=591','Bengaluru=560',
    'Bengaluru=562','Bhopal=462','Bhubaneswar=751','Bhubaneswar=752','Bikaner=334','Chandigarh=160',
    'Chennai=600','Coimbatore=641','Coimbatore=642','Cuttack=753','Cuttack=754','Dehradun=248',
    'Delhi=110','Dhanbad=826','Dhanbad=828','Durgapur=713','Faridabad=121','Gandhinagar=382',
    'Ghaziabad=201','Gorakhpur=273','Guntur=522','Gurugram=122','Guwahati=781','Gwalior=474',
    'Gwalior=475','Hubballi=580','Hyderabad=500','Hyderabad=501','Imphal=795','Indore=452',
    'Indore=453','Jabalpur=482','Jabalpur=483','Jaipur=302','Jaipur=303','Jalandhar=144',
    'Jammu=180','Jammu=181','Jamshedpur=831','Jamshedpur=832','Jodhpur=342','Kalaburagi=585',
    'Kanpur=208','Kanpur=209','Kochi=682','Kochi=683','Kohima=797','Kolhapur=416',
    'Kolkata=700','Kota=324','Kota=325','Kozhikode=673','Lucknow=226','Lucknow=227',
    'Ludhiana=141','Madurai=625','Mangaluru=574','Mangaluru=575','Meerut=250','Mumbai=400',
    'Mysuru=570','Mysuru=571','Nagpur=440','Nagpur=441','Nashik=422','Navi Mumbai=400',
    'Navi Mumbai=410','New Delhi=110','Noida=201','Panaji=403','Patna=800','Patna=801',
    'Prayagraj=211','Prayagraj=212','Puducherry=605','Pune=410','Pune=411','Pune=412',
    'Raipur=492','Raipur=493','Rajkot=360','Ranchi=834','Ranchi=835','Salem=636',
    'Shillong=793','Shimla=171','Siliguri=734','Srinagar=190','Srinagar=191','Surat=394',
    'Surat=395','Thane=400','Thane=401','Thane=421','Thiruvananthapuram=695','Thrissur=680',
    'Tiruchirappalli=620','Tiruchirappalli=621','Tirunelveli=627','Udaipur=313','Vadodara=390','Vadodara=391',
    'Varanasi=221','Vijayawada=520','Vijayawada=521','Visakhapatnam=530','Visakhapatnam=531','Warangal=506'
  ]))
);

alter table public.orders enable row level security;
create policy "own order" on public.orders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Browsers may only write these four columns: never ref, total or user_id.
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant insert (colorway, qty, city, pincode), update (colorway, qty, city, pincode) on public.orders to authenticated;
