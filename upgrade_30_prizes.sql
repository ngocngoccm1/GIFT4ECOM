-- Upgrade 20 to 30 prizes without deleting existing draws.
alter table public.secret_gift_2026_winners
  drop constraint secret_gift_2026_winners_prize_id_check,
  add constraint secret_gift_2026_winners_prize_id_check check (prize_id between 1 and 30);
create or replace function public.secret_gift_2026_assign_prize()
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
  from generate_series(1,30) gift
  where not exists (select 1 from public.secret_gift_2026_winners w where w.prize_id = gift)
  order by random() limit 1;
  if new.prize_id is null then
    raise exception 'SOLD_OUT' using errcode = 'P0001';
  end if;
  new.created_at := clock_timestamp();
  return new;
end $$;
