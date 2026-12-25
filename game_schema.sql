-- Secret Gift Party v3: independent from the previous simple game.
-- No existing application table or winner record is changed.
begin;
create schema secret_gift_game_private;
revoke all on schema secret_gift_game_private from public, anon, authenticated;
grant usage on schema secret_gift_game_private to anon, authenticated;

create table public.secret_gift_game_prizes (
  id smallint primary key,
  name text not null check (char_length(name) between 1 and 100),
  emoji text not null default '🎁',
  image_set text not null check (image_set in ('original','extra')),
  image_index smallint not null check (image_index >= 0),
  image_url text check (image_url is null or image_url ~ '^https://'),
  is_special boolean not null default false,
  is_active boolean not null default true
);
insert into public.secret_gift_game_prizes(id,name,emoji,image_set,image_index,is_special) values
 (1,'Lon nước ngọt','🥤','original',0,false),(2,'Gói snack','🍟','original',1,false),
 (3,'Quả táo','🍎','original',2,false),(4,'Móc khóa','🔑','original',3,false),
 (5,'Đôi tất Noel','🧦','original',4,false),(6,'Gói mì','🍜','original',5,false),
 (7,'Thanh chocolate','🍫','original',6,false),(8,'Cây bút','🖊️','original',7,false),
 (9,'Hộp sữa','🥛','original',8,false),(10,'Gói rong biển','🌿','original',9,false),
 (11,'Hộp kẹo bạc hà','🍬','original',10,false),(12,'Gương mini','🪞','original',11,false),
 (13,'Gói khăn giấy','🧻','original',12,false),(14,'Cục xà phòng','🧼','original',13,false),
 (15,'Gói hạt hướng dương','🌻','original',14,false),(16,'Cây sen đá mini','🪴','original',15,false),
 (17,'Miếng dán giữ nhiệt','🌡️','original',16,false),(18,'Túi thơm','💐','original',17,false),
 (19,'Vịt cao su mini','🐤','original',18,false),(20,'Kẹo mút','🍭','original',19,false),
 (21,'Hộp đất nặn','🎨','extra',0,false),(22,'Bộ sticker','⭐','extra',1,false),
 (23,'Gói cà phê','☕','extra',2,false),(24,'Quả trứng gà','🥚','extra',3,false),
 (25,'Củ khoai lang','🍠','extra',4,false),(26,'Cuộn giấy vệ sinh','🧻','extra',5,false),
 (27,'Khẩu trang hình thú','😷','extra',6,false),(28,'Dây buộc tóc','🎀','extra',7,false),
 (29,'Nến thơm mini','🕯️','extra',8,false),(30,'JACKPOT · Lì xì bí ẩn','🧧','extra',9,true);

create table public.secret_gift_game_players (
 id uuid primary key,
 player_name text not null check (char_length(player_name) between 1 and 60),
 prize_id smallint not null references public.secret_gift_game_prizes(id),
 power text check (power in ('swap','reroll_self','reroll_other','surprise_swap')),
 power_used_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 constraint secret_gift_game_unique_prize unique(prize_id) deferrable initially deferred
);
create unique index secret_gift_game_unique_name on public.secret_gift_game_players(lower(player_name));
create table public.secret_gift_game_events (
 id bigint generated always as identity primary key,
 event_type text not null check (event_type in ('draw','swap','reroll_self','reroll_other','surprise_swap')),
 actor_id uuid not null references public.secret_gift_game_players(id),
 actor_name text not null,
 power text,
 changes jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
create index secret_gift_game_events_created_idx on public.secret_gift_game_events(created_at desc,id desc);
create table secret_gift_game_private.sessions (
 player_id uuid primary key references public.secret_gift_game_players(id),
 token_hash text not null,
 auth_user_id uuid
);
create table secret_gift_game_private.power_deck (
 slot smallint primary key,
 power text check (power in ('swap','reroll_self','reroll_other','surprise_swap')),
 claimed_by uuid unique references public.secret_gift_game_players(id)
);
-- Exactly 12 bonus cards in the 30 draws, distributed randomly, independent of gift.
insert into secret_gift_game_private.power_deck(slot,power)
select i,case when i<=4 then 'swap' when i<=7 then 'reroll_self' when i<=10 then 'reroll_other' when i<=12 then 'surprise_swap' else null end
from generate_series(1,30) as i;
create table secret_gift_game_private.commands (
 request_id uuid primary key,
 player_id uuid not null references public.secret_gift_game_players(id),
 event_id bigint not null references public.secret_gift_game_events(id),
 result jsonb not null
);
alter table public.secret_gift_game_prizes enable row level security;
alter table public.secret_gift_game_players enable row level security;
alter table public.secret_gift_game_events enable row level security;
alter table secret_gift_game_private.sessions enable row level security;
alter table secret_gift_game_private.power_deck enable row level security;
alter table secret_gift_game_private.commands enable row level security;
revoke all on all tables in schema secret_gift_game_private from public, anon, authenticated;
revoke all on public.secret_gift_game_prizes,public.secret_gift_game_players,public.secret_gift_game_events from public,anon,authenticated;
grant select on public.secret_gift_game_prizes,public.secret_gift_game_players,public.secret_gift_game_events to anon,authenticated;
create policy gift_game_prizes_read on public.secret_gift_game_prizes for select to anon,authenticated using (true);
create policy gift_game_players_read on public.secret_gift_game_players for select to anon,authenticated using (true);
create policy gift_game_events_read on public.secret_gift_game_events for select to anon,authenticated using (true);

-- Device authorization: the browser creates a 256-bit random token.
-- It is never publicly readable. A signed-in user's auth.uid() must also match.
create function secret_gift_game_private.assert_owner(p_id uuid,p_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not exists (
  select 1 from secret_gift_game_private.sessions s
   where s.player_id=p_id and s.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
     and s.auth_user_id is not distinct from auth.uid()
 ) then raise exception 'NOT_OWNER' using errcode='42501'; end if;
end $$;
create function secret_gift_game_private.change_json(p_id uuid,p_name text,p_from smallint,p_to smallint)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('player_id',p_id,'player_name',p_name,'from_prize_id',p_from,'to_prize_id',p_to,
  'from_name',(select name from public.secret_gift_game_prizes where id=p_from),
  'to_name',(select name from public.secret_gift_game_prizes where id=p_to))
$$;

create function secret_gift_game_private.draw(p_id uuid,p_name text,p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_name text; v_prize smallint; v_slot smallint; v_power text; v_player public.secret_gift_game_players%rowtype; v_event bigint;
begin
 if p_id is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_SESSION' using errcode='22023'; end if;
 v_name:=btrim(regexp_replace(p_name,'[[:space:]]+',' ','g'));
 if v_name is null or char_length(v_name) not between 1 and 60 then raise exception 'INVALID_NAME' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(20261225,13001);
 select * into v_player from public.secret_gift_game_players where id=p_id;
 if found then
   perform secret_gift_game_private.assert_owner(p_id,p_token);
   return to_jsonb(v_player);
 end if;
 if exists(select 1 from public.secret_gift_game_players where lower(player_name)=lower(v_name)) then raise exception 'ALREADY_PLAYED' using errcode='23505'; end if;
 select p.id into v_prize from public.secret_gift_game_prizes p where p.is_active and not exists(select 1 from public.secret_gift_game_players w where w.prize_id=p.id) order by random() limit 1;
 if v_prize is null then raise exception 'SOLD_OUT' using errcode='P0001'; end if;
 select slot,power into v_slot,v_power from secret_gift_game_private.power_deck where claimed_by is null order by random() limit 1;
 insert into public.secret_gift_game_players(id,player_name,prize_id,power) values(p_id,v_name,v_prize,v_power) returning * into v_player;
 insert into secret_gift_game_private.sessions(player_id,token_hash,auth_user_id) values(p_id,encode(sha256(convert_to(p_token,'UTF8')),'hex'),auth.uid());
 if v_slot is not null then update secret_gift_game_private.power_deck set claimed_by=p_id where slot=v_slot; end if;
 insert into public.secret_gift_game_events(event_type,actor_id,actor_name,power,changes)
 values('draw',p_id,v_name,v_power,jsonb_build_array(secret_gift_game_private.change_json(p_id,v_name,null,v_prize))) returning id into v_event;
 return to_jsonb(v_player);
end $$;

create function secret_gift_game_private.use_power(p_id uuid,p_token text,p_request_id uuid,p_target uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor public.secret_gift_game_players%rowtype; subject public.secret_gift_game_players%rowtype; partner public.secret_gift_game_players%rowtype;
 v_selected smallint; v_changes jsonb; v_event bigint; v_old jsonb;
begin
 if p_request_id is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(20261225,13001);
 perform secret_gift_game_private.assert_owner(p_id,p_token);
 select result into v_old from secret_gift_game_private.commands where request_id=p_request_id and player_id=p_id;
 if found then return v_old; end if;
 select * into actor from public.secret_gift_game_players where id=p_id;
 if actor.power is null or actor.power_used_at is not null then raise exception 'NO_POWER' using errcode='P0001'; end if;
 subject:=actor;
 if actor.power in ('swap','reroll_other') then
   if p_target is null or p_target=p_id then raise exception 'INVALID_TARGET' using errcode='22023'; end if;
   select * into partner from public.secret_gift_game_players where id=p_target;
   if not found then raise exception 'INVALID_TARGET' using errcode='22023'; end if;
   if actor.power='reroll_other' then subject:=partner; partner:=null; end if;
 elsif actor.power='surprise_swap' then
   select * into partner from public.secret_gift_game_players where id<>p_id order by random() limit 1;
   if not found then raise exception 'NO_TARGET' using errcode='P0001'; end if;
 end if;
 if actor.power in ('reroll_self','reroll_other') then
   -- Prefer a still-unclaimed gift; when every gift is claimed, trade with
   -- a random other player. Never consume another gift or duplicate ownership.
   select p.id into v_selected from public.secret_gift_game_prizes p where p.is_active and not exists(select 1 from public.secret_gift_game_players w where w.prize_id=p.id) order by random() limit 1;
   if v_selected is null then
      select * into partner from public.secret_gift_game_players where id<>subject.id order by random() limit 1;
      if not found then raise exception 'NO_TARGET' using errcode='P0001'; end if;
   end if;
 end if;
 if partner.id is not null then
   v_changes:=jsonb_build_array(secret_gift_game_private.change_json(subject.id,subject.player_name,subject.prize_id,partner.prize_id),secret_gift_game_private.change_json(partner.id,partner.player_name,partner.prize_id,subject.prize_id));
   update public.secret_gift_game_players set prize_id=case when id=subject.id then partner.prize_id else subject.prize_id end,updated_at=clock_timestamp() where id in (subject.id,partner.id);
 else
   v_changes:=jsonb_build_array(secret_gift_game_private.change_json(subject.id,subject.player_name,subject.prize_id,v_selected));
   update public.secret_gift_game_players set prize_id=v_selected,updated_at=clock_timestamp() where id=subject.id;
 end if;
 update public.secret_gift_game_players set power_used_at=clock_timestamp(),updated_at=clock_timestamp() where id=p_id;
 insert into public.secret_gift_game_events(event_type,actor_id,actor_name,power,changes) values(actor.power,p_id,actor.player_name,actor.power,v_changes) returning id into v_event;
 v_old:=jsonb_build_object('event_id',v_event,'event_type',actor.power,'actor_id',p_id,'changes',v_changes,'player',(select to_jsonb(w) from public.secret_gift_game_players w where id=p_id));
 insert into secret_gift_game_private.commands(request_id,player_id,event_id,result) values(p_request_id,p_id,v_event,v_old);
 return v_old;
end $$;

create function secret_gift_game_private.resume(p_id uuid,p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform secret_gift_game_private.assert_owner(p_id,p_token);
 return (select to_jsonb(w) from public.secret_gift_game_players w where id=p_id);
end $$;
-- Only narrow public invoker wrappers are exposed in the REST API.
create function public.secret_gift_game_draw(p_id uuid,p_name text,p_token text)
returns jsonb language sql security invoker set search_path='' as $$select secret_gift_game_private.draw(p_id,p_name,p_token)$$;
create function public.secret_gift_game_use_power(p_id uuid,p_token text,p_request_id uuid,p_target uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select secret_gift_game_private.use_power(p_id,p_token,p_request_id,p_target)$$;
create function public.secret_gift_game_resume(p_id uuid,p_token text)
returns jsonb language sql security invoker set search_path='' as $$select secret_gift_game_private.resume(p_id,p_token)$$;
revoke all on all functions in schema secret_gift_game_private from public,anon,authenticated;
grant execute on function secret_gift_game_private.draw(uuid,text,text),secret_gift_game_private.use_power(uuid,text,uuid,uuid),secret_gift_game_private.resume(uuid,text) to anon,authenticated;
revoke all on function public.secret_gift_game_draw(uuid,text,text),public.secret_gift_game_use_power(uuid,text,uuid,uuid),public.secret_gift_game_resume(uuid,text) from public,anon,authenticated;
grant execute on function public.secret_gift_game_draw(uuid,text,text),public.secret_gift_game_use_power(uuid,text,uuid,uuid),public.secret_gift_game_resume(uuid,text) to anon,authenticated;
commit;
