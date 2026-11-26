-- =====================================================================
-- Our Christmas Wishlist — core schema, privacy rules, atomic RPCs
-- Run order: 0001_schema.sql, then 0002_storage.sql
-- =====================================================================
-- PRIVACY DESIGN (the heart of this app)
--   * `item_status`  : item_id + status only. Readable by EVERYONE (incl. the owner).
--                      This is the only reservation-related table the wishlist owner can see
--                      and the only one whose realtime events the owner receives.
--   * `reservations` : who reserved/purchased. Row Level Security hides every row from the
--                      wishlist owner (owner_id <> auth.uid()), so the owner cannot read the
--                      identity through REST, SQL views, or Realtime.
--   * Nobody (not even participants) can INSERT/UPDATE/DELETE reservations directly. All
--     changes go through three SECURITY DEFINER functions that use auth.uid() as the only
--     source of truth for "who is acting".
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- helpers ---------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- participants ---------------------------------------------
create table public.participants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint participants_name_len check (char_length(btrim(name)) between 1 and 40)
);
create unique index participants_name_unique on public.participants (lower(btrim(name)));
create trigger participants_touch before update on public.participants
  for each row execute function public.touch_updated_at();

-- PIN hashes live in their own table that no client role can ever read.
create table public.participant_secrets (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  pin_hash       text not null,
  updated_at     timestamptz not null default now()
);

-- ---------- login rate limiting ---------------------------------------
create table public.login_attempts (
  id             bigint generated always as identity primary key,
  participant_id uuid references public.participants(id) on delete cascade,
  ip             text,
  succeeded      boolean not null,
  attempted_at   timestamptz not null default now()
);
create index login_attempts_participant_idx on public.login_attempts (participant_id, attempted_at desc);
create index login_attempts_ip_idx          on public.login_attempts (ip, attempted_at desc);

-- ---------- event configuration ---------------------------------------
create table public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('event_name',     'Christmas'),
  ('event_date',     '2026-12-25'),
  ('event_timezone', 'Asia/Jakarta');

-- ---------- wishlist items ---------------------------------------------
create type public.item_priority as enum ('must_have', 'would_love', 'just_an_idea');
create type public.item_state    as enum ('available', 'reserved', 'purchased');

create table public.wishlist_items (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.participants(id) on delete cascade,
  item_name       text not null,
  product_url     text,
  image_url       text,
  description     text,
  estimated_price bigint,
  priority        public.item_priority,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint item_name_len   check (char_length(btrim(item_name)) between 1 and 120),
  constraint product_url_ok  check (product_url is null or (product_url ~* '^https?://[^[:space:]]+$' and char_length(product_url) <= 2000)),
  constraint image_url_ok    check (image_url   is null or (image_url   ~* '^https?://[^[:space:]]+$' and char_length(image_url)   <= 2000)),
  constraint description_len check (description is null or char_length(description) <= 2000),
  constraint price_range     check (estimated_price is null or (estimated_price >= 0 and estimated_price <= 1000000000000))
);
create index wishlist_items_owner_idx on public.wishlist_items (owner_id, created_at);
create trigger wishlist_items_touch before update on public.wishlist_items
  for each row execute function public.touch_updated_at();

create or replace function public.wishlist_items_lock_owner()
returns trigger language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger wishlist_items_lock_owner before update on public.wishlist_items
  for each row execute function public.wishlist_items_lock_owner();

-- ---------- item_status: PUBLIC, identity-free ------------------------
create table public.item_status (
  item_id    uuid primary key references public.wishlist_items(id) on delete cascade,
  owner_id   uuid not null references public.participants(id) on delete cascade,
  status     public.item_state not null default 'available',
  updated_at timestamptz not null default now()
);
create index item_status_owner_idx on public.item_status (owner_id);

create or replace function public.item_status_seed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.item_status (item_id, owner_id, status) values (new.id, new.owner_id, 'available');
  return new;
end $$;
create trigger wishlist_items_status_seed after insert on public.wishlist_items
  for each row execute function public.item_status_seed();

-- ---------- reservations: PRIVATE from the item's owner ---------------
create type public.reservation_state as enum ('reserved', 'purchased', 'cancelled');

create table public.reservations (
  id           uuid primary key default gen_random_uuid(),
  -- NULL only for cancelled history rows whose item was later deleted by its owner
  -- (ON DELETE SET NULL instead of CASCADE so no DELETE event ever reaches the owner).
  item_id      uuid references public.wishlist_items(id) on delete set null,
  owner_id     uuid not null references public.participants(id) on delete cascade,
  reserver_id  uuid not null references public.participants(id) on delete cascade,
  status       public.reservation_state not null default 'reserved',
  reserved_at  timestamptz not null default now(),
  purchased_at timestamptz,
  cancelled_at timestamptz,
  updated_at   timestamptz not null default now(),
  constraint reserver_is_not_owner check (reserver_id <> owner_id),
  constraint purchased_ts_matches  check ((status = 'purchased') = (purchased_at is not null)),
  constraint cancelled_ts_matches  check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint item_required_unless_cancelled check (item_id is not null or status = 'cancelled')
);
-- THE double-booking guard: at most one live (reserved|purchased) row per item.
create unique index one_active_reservation_per_item
  on public.reservations (item_id) where status in ('reserved', 'purchased');
create index reservations_reserver_idx on public.reservations (reserver_id, status);
create index reservations_item_idx     on public.reservations (item_id);
create index reservations_owner_idx    on public.reservations (owner_id);

create or replace function public.reservations_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- never trust a caller-supplied owner: derive it from the item
    select owner_id into new.owner_id from public.wishlist_items where id = new.item_id;
    if new.owner_id is null then
      raise exception 'item not found' using errcode = 'P0002';
    end if;
  else
    if new.item_id is distinct from old.item_id and not (new.item_id is null and old.status = 'cancelled') then
      raise exception 'item_id is immutable' using errcode = '42501';
    end if;
    if new.owner_id is distinct from old.owner_id or new.reserver_id is distinct from old.reserver_id then
      raise exception 'owner_id and reserver_id are immutable' using errcode = '42501';
    end if;
    -- only reserved -> purchased | cancelled is allowed; purchased/cancelled are final
    if new.status is distinct from old.status and old.status <> 'reserved' then
      raise exception 'a % reservation can no longer change', old.status using errcode = '42501';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger reservations_guard before insert or update on public.reservations
  for each row execute function public.reservations_guard();

-- keep the public, identity-free status in step with the private reservation
create or replace function public.reservations_sync_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.item_id is not null then
    update public.item_status
       set status = case new.status
                      when 'reserved'  then 'reserved'::public.item_state
                      when 'purchased' then 'purchased'::public.item_state
                      else 'available'::public.item_state
                    end,
           updated_at = now()
     where item_id = new.item_id;
  end if;
  return new;
end $$;
create trigger reservations_sync_status after insert or update of status on public.reservations
  for each row execute function public.reservations_sync_status();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.participants        enable row level security;
alter table public.participant_secrets enable row level security;
alter table public.login_attempts      enable row level security;
alter table public.app_settings        enable row level security;
alter table public.wishlist_items      enable row level security;
alter table public.item_status         enable row level security;
alter table public.reservations        enable row level security;

-- participants / settings / item_status: everyone signed in may read, nobody may write
create policy participants_read on public.participants for select to authenticated using (true);
create policy settings_read     on public.app_settings  for select to authenticated using (true);
create policy item_status_read  on public.item_status  for select to authenticated using (true);

-- wishlist items: everyone reads, only the owner writes
create policy items_read on public.wishlist_items for select to authenticated using (true);
create policy items_insert_own on public.wishlist_items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy items_update_own on public.wishlist_items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
-- An owner may only delete an item nobody has claimed yet. (Uses item_status, which the owner
-- CAN read; the reservations table is invisible to them.)
create policy items_delete_own_unclaimed on public.wishlist_items for delete to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (select 1 from public.item_status s where s.item_id = wishlist_items.id and s.status = 'available')
  );

-- reservations: you see your own, and everybody's EXCEPT rows on your own wishlist.
create policy reservations_read on public.reservations for select to authenticated
  using (reserver_id = (select auth.uid()) or owner_id <> (select auth.uid()));
-- (no insert/update/delete policies on purpose: writes only via the RPCs below)

-- =====================================================================
-- Table privileges (defence in depth on top of RLS)
-- =====================================================================
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant select on public.participants, public.app_settings, public.item_status, public.reservations to authenticated;
grant select, insert, update, delete on public.wishlist_items to authenticated;
grant all on all tables in schema public to service_role;

-- =====================================================================
-- Atomic reservation RPCs (SECURITY DEFINER, identity = auth.uid())
-- =====================================================================
create or replace function public.reserve_item(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_owner uuid;
  v_id    uuid;
begin
  if v_me is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;

  -- Row lock serialises concurrent attempts on the same item (and blocks a simultaneous delete).
  select owner_id into v_owner from public.wishlist_items where id = p_item_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if v_owner = v_me then
    return jsonb_build_object('ok', false, 'code', 'own_item');
  end if;

  -- The partial unique index is the final arbiter: exactly one concurrent insert wins.
  insert into public.reservations (item_id, owner_id, reserver_id, status)
  values (p_item_id, v_owner, v_me, 'reserved')
  on conflict (item_id) where status in ('reserved', 'purchased') do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('ok', false, 'code', 'taken');
  end if;
  return jsonb_build_object('ok', true, 'reservation_id', v_id);
end $$;

create or replace function public.confirm_purchase(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;
  update public.reservations
     set status = 'purchased', purchased_at = now()
   where item_id = p_item_id and reserver_id = v_me and status = 'reserved'
  returning id into v_id;
  if v_id is not null then
    return jsonb_build_object('ok', true);
  end if;
  if exists (select 1 from public.reservations where item_id = p_item_id and reserver_id = v_me and status = 'purchased') then
    return jsonb_build_object('ok', false, 'code', 'already_purchased');
  end if;
  return jsonb_build_object('ok', false, 'code', 'not_yours');
end $$;

create or replace function public.cancel_reservation(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;
  update public.reservations
     set status = 'cancelled', cancelled_at = now()
   where item_id = p_item_id and reserver_id = v_me and status = 'reserved'
  returning id into v_id;
  if v_id is not null then
    return jsonb_build_object('ok', true);
  end if;
  if exists (select 1 from public.reservations where item_id = p_item_id and reserver_id = v_me and status = 'purchased') then
    return jsonb_build_object('ok', false, 'code', 'already_purchased');
  end if;
  return jsonb_build_object('ok', false, 'code', 'not_yours');
end $$;

grant execute on function public.reserve_item(uuid)        to authenticated;
grant execute on function public.confirm_purchase(uuid)    to authenticated;
grant execute on function public.cancel_reservation(uuid)  to authenticated;

-- =====================================================================
-- PIN authentication helpers — callable ONLY by the server (service_role)
-- =====================================================================
create or replace function public.admin_upsert_participant(p_name text, p_pin text, p_sort_order int default null)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if p_pin !~ '^[0-9]{4}$' then
    raise exception 'PIN must be exactly 4 digits';
  end if;
  insert into public.participants (name, sort_order)
  values (btrim(p_name), coalesce(p_sort_order, (select coalesce(max(sort_order) + 1, 0) from public.participants)))
  on conflict (lower(btrim(name))) do update set sort_order = coalesce(p_sort_order, public.participants.sort_order)
  returning id into v_id;

  insert into public.participant_secrets (participant_id, pin_hash)
  values (v_id, crypt(p_pin, gen_salt('bf', 10)))
  on conflict (participant_id) do update set pin_hash = excluded.pin_hash, updated_at = now();

  delete from public.login_attempts where participant_id = v_id;  -- reset any lockout
  return v_id;
end $$;

-- Policy: 5 wrong PINs for one person within 15 minutes locks that person's login until
-- 15 minutes after the last wrong attempt (attempts made while locked are not counted, so a
-- lock can't be extended forever). 20 wrong PINs from one IP in 15 minutes locks that IP.
create or replace function public.attempt_login(p_participant_id uuid, p_pin text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  c_window   constant interval := interval '15 minutes';
  c_max_user constant int := 5;
  c_max_ip   constant int := 20;
  v_hash     text;
  v_fails    int;
  v_last     timestamptz;
  v_ip_fails int := 0;
  v_ip_last  timestamptz;
  v_ok       boolean;
begin
  -- serialise attempts per person so parallel guesses cannot dodge the counter
  perform pg_advisory_xact_lock(hashtextextended(coalesce(p_participant_id::text, 'none'), 0));
  delete from public.login_attempts where attempted_at < now() - interval '7 days';

  select count(*), max(attempted_at) into v_fails, v_last
    from public.login_attempts
   where participant_id = p_participant_id and not succeeded
     and attempted_at > now() - c_window
     and attempted_at > coalesce((select max(attempted_at) from public.login_attempts
                                   where participant_id = p_participant_id and succeeded), 'epoch');
  if v_fails >= c_max_user then
    return jsonb_build_object('ok', false, 'code', 'locked',
             'retry_after', greatest(1, ceil(extract(epoch from (v_last + c_window - now())))::int));
  end if;

  if p_ip is not null then
    select count(*), max(attempted_at) into v_ip_fails, v_ip_last
      from public.login_attempts where ip = p_ip and not succeeded and attempted_at > now() - c_window;
    if v_ip_fails >= c_max_ip then
      return jsonb_build_object('ok', false, 'code', 'locked',
               'retry_after', greatest(1, ceil(extract(epoch from (v_ip_last + c_window - now())))::int));
    end if;
  end if;

  select pin_hash into v_hash from public.participant_secrets where participant_id = p_participant_id;
  if p_pin !~ '^[0-9]{4}$' then
    return jsonb_build_object('ok', false, 'code', 'bad_format');
  end if;
  -- always run one bcrypt comparison so timing doesn't reveal whether the person exists
  if v_hash is null then
    perform crypt(p_pin, gen_salt('bf', 10));
    v_ok := false;
  else
    v_ok := (v_hash = crypt(p_pin, v_hash));
  end if;

  insert into public.login_attempts (participant_id, ip, succeeded)
  select p_participant_id, p_ip, v_ok
   where exists (select 1 from public.participants where id = p_participant_id);

  if v_ok then
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'code', 'bad_pin', 'attempts_left', greatest(0, c_max_user - v_fails - 1));
end $$;

revoke all on function public.admin_upsert_participant(text, text, int) from public, anon, authenticated;
revoke all on function public.attempt_login(uuid, text, text)           from public, anon, authenticated;
grant execute on function public.admin_upsert_participant(text, text, int) to service_role;
grant execute on function public.attempt_login(uuid, text, text)           to service_role;

-- =====================================================================
-- Final lock-down of function privileges. Postgres gives EXECUTE to PUBLIC on every new
-- function by default (and Supabase also grants it to anon/authenticated), so we strip it
-- from everything and re-grant only what each role really needs.
-- =====================================================================
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.reserve_item(uuid)       to authenticated;
grant execute on function public.confirm_purchase(uuid)   to authenticated;
grant execute on function public.cancel_reservation(uuid) to authenticated;
grant execute on all functions in schema public to service_role;

-- =====================================================================
-- Realtime. IMPORTANT: leave REPLICA IDENTITY at its default (primary key only) on
-- `reservations`. FULL would put whole old rows (incl. reserver_id) into DELETE events,
-- and Realtime does not apply RLS to DELETE payloads.
-- =====================================================================
alter publication supabase_realtime add table
  public.wishlist_items, public.item_status, public.reservations;
