create table rk_private.mural_devices(
 digest bytea primary key, owner uuid not null references public.rk_members(id),
 started timestamptz not null default clock_timestamp(), expires timestamptz not null);
create table rk_private.mural_events(
 seq bigint generated always as identity primary key, note text not null, sender uuid not null, reply boolean not null, created timestamptz not null default clock_timestamp());
alter table rk_private.mural_events enable row level security;
alter table rk_private.mural_devices enable row level security;
create function rk_private.mural_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.payload->>'kind'='8' then
  if tg_op='INSERT' then
   insert into rk_private.mural_events(note,sender,reply) values(new.id,new.author,false);
  elsif old.payload->'reply' is null and new.payload->'reply'->>'by'=auth.uid()::text and new.author<>auth.uid() then
   insert into rk_private.mural_events(note,sender,reply) values(new.id,auth.uid(),true);
  end if;
 end if;
 return new;
end $$;
create trigger rk_mural_event after insert or update on public.rk_records for each row execute function rk_private.mural_event();
create function public.rk_mural_register(secret text, enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not rk_private.member() or secret !~ '^[a-f0-9]{64}$' then raise exception 'denied'; end if;
 delete from rk_private.mural_devices where expires<now();
 if enabled then
  insert into rk_private.mural_devices(digest,owner,expires) values(sha256(convert_to(secret,'UTF8')),auth.uid(),now()+interval '90 days')
  on conflict(digest) do update set expires=excluded.expires where rk_private.mural_devices.owner=auth.uid();
 else
  delete from rk_private.mural_devices where digest=sha256(convert_to(secret,'UTF8')) and owner=auth.uid();
 end if;
end $$;
create function public.rk_mural_pending(secret text, cursor_id bigint) returns table(seq bigint,note text,reply boolean,name text) language sql stable security definer set search_path='' as $$
 select e.seq,e.note,e.reply,m.name from rk_private.mural_devices d
 join rk_private.mural_events e on e.created>=d.started and e.sender<>d.owner
 join public.rk_members m on m.id=e.sender
 join public.rk_records r on r.id=e.note and r.payload->>'kind'='8'
 where d.digest=sha256(convert_to(secret,'UTF8')) and d.expires>now() and e.seq>cursor_id
 order by e.seq limit 50
$$;
revoke all on function public.rk_mural_register(text,boolean),public.rk_mural_pending(text,bigint) from public,anon,authenticated;
grant execute on function public.rk_mural_register(text,boolean) to authenticated;
grant execute on function public.rk_mural_pending(text,bigint) to anon,authenticated;
