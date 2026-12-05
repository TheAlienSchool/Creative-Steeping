-- The Steeping Room :: steeper registration and account linking (applied Dec 4, 2026)
-- The HMAC secret is created in Supabase Vault as 'steeper_link_secret' and never leaves the database.
-- steeper_email_hash(email)          private :: lower(trim(email)) -> HMAC-SHA256 hex
-- register_steeper(code, email)      service_role only :: stores code + fingerprint, returns the existing code for a repeat email
-- link_steeper()                      authenticated :: attaches every Open Steeps day recorded under the signed-in email

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'steeper_link_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'steeper_link_secret', 'HMAC key for Open Steeps email fingerprints');
  end if;
end $$;

create or replace function public.steeper_email_hash(p_email text)
returns text language sql stable security definer set search_path = public, extensions as $$
  select encode(extensions.hmac(lower(trim(p_email)), (select decrypted_secret from vault.decrypted_secrets where name = 'steeper_link_secret' limit 1), 'sha256'), 'hex');
$$;
revoke all on function public.steeper_email_hash(text) from public, anon, authenticated;

create or replace function public.register_steeper(p_code text, p_email text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare h text; existing text;
begin
  if p_code !~ '^[A-Za-z0-9_-]{6,64}$' or p_email is null or position('@' in p_email) < 2 then
    raise exception 'register_steeper: out of range';
  end if;
  h := public.steeper_email_hash(p_email);
  select code into existing from open_steeps_steepers where email_hash = h;
  if existing is not null then return existing; end if;
  insert into open_steeps_steepers (code, email_hash) values (p_code, h) on conflict (code) do nothing;
  return p_code;
end $$;
revoke all on function public.register_steeper(text, text) from public, anon, authenticated;
grant execute on function public.register_steeper(text, text) to service_role;

create or replace function public.link_steeper()
returns table (code text, days integer) language plpgsql security definer set search_path = public, extensions as $$
declare em text; h text;
begin
  if auth.uid() is null then return; end if;
  select email into em from auth.users where id = auth.uid();
  if em is null then return; end if;
  h := public.steeper_email_hash(em);
  update open_steeps_steepers s set user_id = auth.uid(), linked_at = now()
   where s.email_hash = h and (s.user_id is null or s.user_id = auth.uid());
  return query select s.code, (select count(*)::int from steep_presence p where p.code = s.code)
    from open_steeps_steepers s where s.user_id = auth.uid();
end $$;
revoke all on function public.link_steeper() from public, anon;
grant execute on function public.link_steeper() to authenticated;
