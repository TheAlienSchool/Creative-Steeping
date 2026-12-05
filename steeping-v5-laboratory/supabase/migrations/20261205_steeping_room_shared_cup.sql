-- The Steeping Room :: the Shared Cup and the Open Steeps ledger
-- Additive only. Words never arrive here: the room sends keystroke counts and a per-tab session code.

-- ---------------------------------------------------------------- the room's cup, one row per day
create table if not exists public.room_cup (
  day        text primary key check (day ~ '^0[1-8]$'),
  pours      bigint      not null default 0,
  depth      real        not null default 0,
  writers    integer     not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.room_cup (day) values ('01'),('02'),('03'),('04'),('05'),('06'),('07'),('08')
  on conflict (day) do nothing;

-- ---------------------------------------------------------------- every pour, for traceability (kept 30 days)
create table if not exists public.pour_log (
  id      bigserial primary key,
  day     text        not null check (day ~ '^0[1-8]$'),
  count   integer     not null check (count between 1 and 300),
  session text        not null check (char_length(session) between 8 and 64),
  at      timestamptz not null default now()
);
create index if not exists pour_log_day_at on public.pour_log (day, at desc);
create index if not exists pour_log_session_at on public.pour_log (session, at desc);

-- ---------------------------------------------------------------- the Open Steeps ledger
create table if not exists public.open_steeps_steepers (
  code          text primary key check (code ~ '^[A-Za-z0-9_-]{6,64}$'),
  email_hash    text unique,
  registered_at timestamptz not null default now(),
  user_id       uuid references auth.users (id) on delete set null,
  linked_at     timestamptz
);
create table if not exists public.steep_presence (
  code          text not null references public.open_steeps_steepers (code) on delete cascade,
  day           text not null check (day ~ '^0[1-8]$'),
  first_seen    timestamptz not null default now(),
  last_seen     timestamptz not null default now(),
  minutes       integer     not null default 0,
  peak_infusion integer     not null default 1 check (peak_infusion between 1 and 7),
  primary key (code, day)
);

-- ---------------------------------------------------------------- row-level security :: read the cup, write only through the doors below
alter table public.room_cup             enable row level security;
alter table public.pour_log             enable row level security;
alter table public.open_steeps_steepers enable row level security;
alter table public.steep_presence       enable row level security;

drop policy if exists "room_cup is public to read" on public.room_cup;
create policy "room_cup is public to read" on public.room_cup for select to anon, authenticated using (true);

drop policy if exists "a linked steeper reads their record" on public.open_steeps_steepers;
create policy "a linked steeper reads their record" on public.open_steeps_steepers for select to authenticated using (user_id = auth.uid());
drop policy if exists "a linked steeper reads their days" on public.steep_presence;
create policy "a linked steeper reads their days" on public.steep_presence for select to authenticated
  using (exists (select 1 from public.open_steeps_steepers s where s.code = steep_presence.code and s.user_id = auth.uid()));

revoke insert, update, delete on public.room_cup, public.pour_log, public.open_steeps_steepers, public.steep_presence from anon, authenticated;

-- ---------------------------------------------------------------- pour(day, count, session) :: the one door into the cup
create or replace function public.pour(p_day text, p_count integer, p_session text)
returns public.room_cup
language plpgsql
security definer
set search_path = public
as $$
declare r public.room_cup;
begin
  if p_day !~ '^0[1-8]$' or p_count is null or p_count < 1 or p_count > 300
     or p_session is null or char_length(p_session) not between 8 and 64 then
    raise exception 'pour: out of range';
  end if;
  -- a gentle limit :: one batch per session every two seconds
  if exists (select 1 from pour_log where session = p_session and at > now() - interval '2 seconds') then
    select * into r from room_cup where day = p_day; return r;
  end if;
  insert into pour_log (day, count, session) values (p_day, p_count, p_session);
  update room_cup c set
    pours      = c.pours + p_count,
    depth      = 1 - exp(-(c.pours + p_count) / 28000.0),
    writers    = (select count(distinct session) from pour_log where day = p_day and at > now() - interval '20 seconds'),
    updated_at = now()
  where c.day = p_day
  returning * into r;
  if random() < 0.01 then delete from pour_log where at < now() - interval '30 days'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------- presence(code, day, infusion) :: a registered steeper's day, counted once and kept current
create or replace function public.presence(p_code text, p_day text, p_infusion integer default 1)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_day !~ '^0[1-8]$' or p_code is null or p_code !~ '^[A-Za-z0-9_-]{6,64}$' then return false; end if;
  if not exists (select 1 from open_steeps_steepers where code = p_code) then return false; end if;
  insert into steep_presence (code, day, peak_infusion) values (p_code, p_day, greatest(1, least(7, coalesce(p_infusion, 1))))
  on conflict (code, day) do update set
    last_seen     = now(),
    minutes       = least(120, greatest(steep_presence.minutes, floor(extract(epoch from now() - steep_presence.first_seen) / 60)::int)),
    peak_infusion = greatest(steep_presence.peak_infusion, least(7, coalesce(p_infusion, 1)));
  return true;
end $$;

-- ---------------------------------------------------------------- audit :: the cup always equals the sum of its log (within the 30-day window)
create or replace function public.cup_audit()
returns table (day text, cup_pours bigint, log_pours bigint, matches boolean)
language sql
security definer
set search_path = public
as $$
  select c.day, c.pours, coalesce(sum(l.count), 0)::bigint, c.pours = coalesce(sum(l.count), 0)
  from room_cup c left join pour_log l on l.day = c.day
  group by c.day, c.pours order by c.day;
$$;

revoke all on function public.pour(text, integer, text), public.presence(text, text, integer), public.cup_audit() from public;
grant execute on function public.pour(text, integer, text), public.presence(text, text, integer) to anon, authenticated;
grant execute on function public.cup_audit() to service_role;

-- ---------------------------------------------------------------- live updates for the presenter's screen
do $$ begin
  alter publication supabase_realtime add table public.room_cup;
exception when duplicate_object then null; end $$;
