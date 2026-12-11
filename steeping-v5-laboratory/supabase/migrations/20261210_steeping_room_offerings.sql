-- The Steeping Room :: offerings
-- NOT APPLIED when written (December 10, 2026). Switch-on steps: docs/steeping-room/SELF-GUIDED-TRANSITION.md
-- An offering is an observation or an inquiry a Steeper chooses to send. No account, no steeper code, no session code.
-- Additive only: one new table and one function.

create table if not exists public.offerings (
  id          bigserial   primary key,
  day         text        not null check (day ~ '^0[1-8]$'),
  observation text        not null default '' check (char_length(observation) <= 1200),
  inquiry     text        not null default '' check (char_length(inquiry) <= 1200),
  signature   text        not null default '' check (char_length(signature) <= 120),  -- name or email, only if the Steeper adds it
  may_quote   boolean     not null default false,                                     -- may be quoted without a name
  created_at  timestamptz not null default now(),
  check (char_length(observation) + char_length(inquiry) >= 3)
);
create index if not exists offerings_at on public.offerings (created_at desc);

-- nobody reads or writes the table from the page :: no policies, no grants. Kamau reads it in the Supabase dashboard.
alter table public.offerings enable row level security;
revoke all on table public.offerings from public, anon, authenticated;
revoke all on sequence public.offerings_id_seq from public, anon, authenticated;

-- ---------------------------------------------------------------- make_offering(...) :: the one door in
-- answers: 'received' | 'links' (words only) | 'full' (hourly or daily limit) | 'empty'
create or replace function public.make_offering(
  p_day text, p_observation text, p_inquiry text, p_signature text default '', p_may_quote boolean default false, p_trap text default ''
) returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seen text := btrim(coalesce(p_observation, ''));
  v_ask  text := btrim(coalesce(p_inquiry, ''));
  v_sign text := btrim(coalesce(p_signature, ''));
begin
  -- a hidden field no person fills :: a script that fills it is answered politely and stored nowhere
  if coalesce(p_trap, '') <> '' then return 'received'; end if;
  if p_day is null or p_day !~ '^0[1-8]$'
     or char_length(v_seen) > 1200 or char_length(v_ask) > 1200 or char_length(v_sign) > 120
     or char_length(v_seen) + char_length(v_ask) < 3 then
    return 'empty';
  end if;
  if (v_seen || ' ' || v_ask || ' ' || v_sign) ~* '(https?://|www\.|\[url|<a\s)' then return 'links'; end if;

  -- one at a time, so the limits below hold when many arrive together
  perform pg_advisory_xact_lock(hashtext('make_offering'));
  -- a resend that adds a name or changes the quoting answer is a new offering, so that choice is never lost
  if exists (select 1 from offerings where observation = v_seen and inquiry = v_ask and signature = v_sign
             and may_quote = coalesce(p_may_quote, false) and created_at > now() - interval '1 day') then
    return 'received';  -- the same offering again is kept once
  end if;
  -- room-wide limits; no internet address or device is recorded to enforce them
  if (select count(*) from offerings where created_at > now() - interval '1 hour') >= 30
     or (select count(*) from offerings where created_at > now() - interval '1 day') >= 150 then
    return 'full';
  end if;

  insert into offerings (day, observation, inquiry, signature, may_quote)
  values (p_day, v_seen, v_ask, v_sign, coalesce(p_may_quote, false));
  return 'received';
end $$;

revoke all on function public.make_offering(text, text, text, text, boolean, text) from public;
grant execute on function public.make_offering(text, text, text, text, boolean, text) to anon, authenticated;

-- ---------------------------------------------------------------- for Kamau, in the SQL editor
-- read the newest first:     select created_at, day, observation, inquiry, signature, may_quote from public.offerings order by created_at desc;
-- remove one on request:     delete from public.offerings where observation ilike '%a line they quoted%' or inquiry ilike '%a line they quoted%';
