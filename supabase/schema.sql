-- CLASP database. Run once in the Supabase SQL editor.
-- Price (4999) and quantity limit (5) must match PRICE and MAX_QTY in src/lib/api.js.
create table public.orders (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ref        text not null unique default 'CLASP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  colorway   text not null check (colorway in ('charcoal', 'cream', 'coral')),
  qty        int  not null check (qty between 1 and 5),
  total      int  generated always as (qty * 4999) stored,
  city       text not null check (char_length(city) between 2 and 60),
  pincode    text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;
create policy "own order" on public.orders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Browsers may only write these four columns: never ref, total or user_id.
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant insert (colorway, qty, city, pincode), update (colorway, qty, city, pincode) on public.orders to authenticated;
