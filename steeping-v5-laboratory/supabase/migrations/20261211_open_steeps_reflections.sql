-- Open Steeps :: reflections (the survey at creativesteeping.com/opensteeps/reflect)
-- NOT APPLIED when written (December 11, 2026). Apply only after Kamau's yes; steps in docs/steeping-room/SELF-GUIDED-TRANSITION.md section 12.
-- Additive only: one new table and one function. Nobody reads the table from the page.
--
-- A Steeper who arrives by their emailed link may send with their registration (their steeper code) or unnamed.
-- Unnamed answers carry no code: the page never sends it, and this function stores none.
-- One row per registration: a second send from the same link replaces the first.

create table if not exists public.reflections (
  id          bigserial   primary key,
  code        text        references public.open_steeps_steepers (code) on delete set null,
  steeped     text        not null default '' check (steeped in ('', 'live', 'room', 'both', 'full')),
  days        text[]      not null default '{}' check (days <@ array['01','02','03','04','05','06','07','08']::text[]),
  learned     text        not null default '' check (char_length(learned)   <= 2000),
  qualities   text        not null default '' check (char_length(qualities) <= 2000),
  arrival     text        not null default '' check (char_length(arrival)   <= 2000),
  improve     text        not null default '' check (char_length(improve)   <= 2000),
  ahead       text[]      not null default '{}' check (cardinality(ahead) <= 2 and ahead <@ array['open-steeps','listeners-path','kamau','room']::text[]),
  share       text        not null default '' check (share in ('', 'yes', 'perhaps', 'not-yet')),
  share_why   text        not null default '' check (char_length(share_why) <= 1000),
  signature   text        not null default '' check (char_length(signature) <= 120),   -- a name or email, only from a visitor without a registration link
  quote       text        not null default 'private' check (quote in ('private', 'unnamed', 'named')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists reflections_one_per_code on public.reflections (code) where code is not null;
create index if not exists reflections_at on public.reflections (created_at desc);

alter table public.reflections enable row level security;
revoke all on table public.reflections from public, anon, authenticated;
revoke all on sequence public.reflections_id_seq from public, anon, authenticated;

-- ---------------------------------------------------------------- make_reflection(...) :: the one door in
-- answers: 'received' | 'unlinked' (a code arrived that matches no registration; saved unnamed) | 'wait' | 'full' | 'empty'
create or replace function public.make_reflection(
  p_code text, p_steeped text, p_days text[], p_learned text, p_qualities text, p_arrival text, p_improve text,
  p_ahead text[], p_share text, p_share_why text, p_signature text default '', p_quote text default 'private', p_trap text default ''
) returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code  text := nullif(btrim(coalesce(p_code, '')), '');
  v_known boolean := false;
  v_days  text[] := coalesce((select array_agg(distinct d order by d) from unnest(coalesce(p_days, '{}')) d where d ~ '^0[1-8]$'), '{}');
  v_ahead text[] := coalesce((select array_agg(distinct a) from unnest(coalesce(p_ahead, '{}')) a
                              where a in ('open-steeps','listeners-path','kamau','room')), '{}');
  v_steep text := case when p_steeped in ('live','room','both','full') then p_steeped else '' end;
  v_share text := case when p_share in ('yes','perhaps','not-yet') then p_share else '' end;
  v_quote text := case when p_quote in ('private','unnamed','named') then p_quote else 'private' end;
  v_sign  text := left(btrim(coalesce(p_signature, '')), 120);
  v_l text := left(btrim(coalesce(p_learned, '')), 2000);
  v_q text := left(btrim(coalesce(p_qualities, '')), 2000);
  v_a text := left(btrim(coalesce(p_arrival, '')), 2000);
  v_i text := left(btrim(coalesce(p_improve, '')), 2000);
  v_w text := left(btrim(coalesce(p_share_why, '')), 1000);
begin
  -- a hidden field no person fills :: a script that fills it is answered politely and stored nowhere
  if coalesce(p_trap, '') <> '' then return 'received'; end if;
  if cardinality(v_ahead) > 2 then v_ahead := v_ahead[1:2]; end if;
  if v_steep = 'full' then v_days := '{}'; end if;
  if v_steep = '' and cardinality(v_days) = 0 and v_l = '' and v_q = '' and v_a = '' and v_i = ''
     and cardinality(v_ahead) = 0 and v_share = '' and v_w = '' then
    return 'empty';
  end if;

  if v_code is not null and v_code ~ '^[A-Za-z0-9_-]{6,64}$' then
    select exists (select 1 from open_steeps_steepers where code = v_code) into v_known;
  end if;

  if v_known then
    -- a registered Steeper :: their latest answers replace the earlier ones, at most one send every ten seconds
    v_sign := '';
    if exists (select 1 from reflections where code = v_code and updated_at > now() - interval '10 seconds') then
      return 'wait';
    end if;
    insert into reflections (code, steeped, days, learned, qualities, arrival, improve, ahead, share, share_why, signature, quote)
    values (v_code, v_steep, v_days, v_l, v_q, v_a, v_i, v_ahead, v_share, v_w, '', v_quote)
    on conflict (code) where code is not null do update set
      steeped = excluded.steeped, days = excluded.days, learned = excluded.learned, qualities = excluded.qualities,
      arrival = excluded.arrival, improve = excluded.improve, ahead = excluded.ahead, share = excluded.share,
      share_why = excluded.share_why, quote = excluded.quote, updated_at = now();
    return 'received';
  end if;

  -- unnamed, or from the Room :: no code is stored; "with my name" needs a name
  if v_quote = 'named' and v_sign = '' then v_quote := 'unnamed'; end if;
  perform pg_advisory_xact_lock(hashtext('make_reflection'));
  -- limits apply only to answers without a registration, so a flood can never close the door on registered Steepers
  if (select count(*) from reflections where code is null and created_at > now() - interval '1 hour') >= 30
     or (select count(*) from reflections where code is null and created_at > now() - interval '1 day') >= 120 then
    return 'full';
  end if;
  -- a retry after a slow answer stores nothing new
  if exists (select 1 from reflections where code is null and created_at > now() - interval '1 day'
             and steeped = v_steep and days = v_days and learned = v_l and qualities = v_q and arrival = v_a and improve = v_i
             and ahead = v_ahead and share = v_share and share_why = v_w and signature = v_sign) then
    return case when v_code is not null then 'unlinked' else 'received' end;
  end if;
  insert into reflections (code, steeped, days, learned, qualities, arrival, improve, ahead, share, share_why, signature, quote)
  values (null, v_steep, v_days, v_l, v_q, v_a, v_i, v_ahead, v_share, v_w, v_sign, v_quote);
  return case when v_code is not null then 'unlinked' else 'received' end;
end $$;

revoke all on function public.make_reflection(text, text, text[], text, text, text, text, text[], text, text, text, text, text) from public;
grant execute on function public.make_reflection(text, text, text[], text, text, text, text, text[], text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- for Kamau, in the SQL editor
-- read the newest first:   select r.updated_at, r.code is not null as registered, r.steeped, r.days, r.learned, r.qualities, r.arrival, r.improve, r.ahead, r.share, r.share_why, r.signature, r.quote from public.reflections r order by r.updated_at desc;
-- remove one on request:   delete from public.reflections where learned ilike '%a line they quoted%' or qualities ilike '%a line they quoted%' or arrival ilike '%a line they quoted%' or improve ilike '%a line they quoted%';
--                          then run refreshReflections() in Apps Script, so the ledger tab matches.
-- one year after the run (December 2027), unless quoted with permission:
--                          delete from public.reflections where created_at < '2027-12-11' and quote = 'private';  then run refreshReflections().
-- undo this migration:     export the rows first, then: drop function public.make_reflection(text, text, text[], text, text, text, text, text[], text, text, text, text, text); drop table public.reflections;
