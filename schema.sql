-- Secret Gift 2026. Independent of all existing application tables.
create table public.secret_gift_2026_winners (
  request_id uuid primary key,
  player_name text not null check (char_length(player_name) between 1 and 60),
  prize_id smallint not null unique check (prize_id between 1 and 20),
  created_at timestamptz not null default now()
);
create unique index secret_gift_2026_one_name
  on public.secret_gift_2026_winners (lower(player_name));

alter table public.secret_gift_2026_winners enable row level security;
revoke all on public.secret_gift_2026_winners from public, anon, authenticated;
grant select on public.secret_gift_2026_winners to anon, authenticated;
grant insert (request_id, player_name) on public.secret_gift_2026_winners to anon, authenticated;
create policy secret_gift_2026_read on public.secret_gift_2026_winners
  for select to anon, authenticated using (true);
create policy secret_gift_2026_draw on public.secret_gift_2026_winners
  for insert to anon, authenticated with check (char_length(player_name) between 1 and 60);

-- Invoker + column grants: clients cannot pick prize_id, forge the timestamp,
-- change or delete winners. A transaction lock serializes parallel draws.
create function public.secret_gift_2026_assign_prize()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.player_name := btrim(regexp_replace(new.player_name, '[[:space:]]+', ' ', 'g'));
  if new.player_name is null or char_length(new.player_name) not between 1 and 60 then
    raise exception 'INVALID_PLAYER_NAME' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(20261225, 12096);
  if exists(select 1 from public.secret_gift_2026_winners where lower(player_name) = lower(new.player_name)) then
    raise exception 'ALREADY_PLAYED' using errcode = '23505';
  end if;
  select gift into new.prize_id
  from generate_series(1,20) gift
  where not exists (select 1 from public.secret_gift_2026_winners w where w.prize_id = gift)
  order by random() limit 1;
  if new.prize_id is null then
    raise exception 'SOLD_OUT' using errcode = 'P0001';
  end if;
  new.created_at := clock_timestamp();
  return new;
end $$;
revoke all on function public.secret_gift_2026_assign_prize() from public, anon, authenticated;
create trigger secret_gift_2026_draw_prize
  before insert on public.secret_gift_2026_winners
  for each row execute function public.secret_gift_2026_assign_prize();
