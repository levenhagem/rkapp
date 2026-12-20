create schema rk_private;
revoke all on schema rk_private from public,anon,authenticated;
create table rk_private.access(slot int primary key check(slot in (1,2)), code uuid unique default gen_random_uuid(), expires timestamptz, account uuid unique references auth.users(id));
alter table rk_private.access enable row level security;
insert into rk_private.access(slot) values(1);
create table public.rk_members(id uuid primary key references auth.users(id),slot int unique not null check(slot in(1,2)),name text not null);
create table public.rk_records(id text primary key, payload jsonb, author uuid not null references public.rk_members(id), version uuid not null, changed timestamptz not null default now());
create index rk_author on public.rk_records(author);
alter table public.rk_members enable row level security;
alter table public.rk_records enable row level security;
revoke all on public.rk_members,public.rk_records from public,anon,authenticated;
grant select on public.rk_members,public.rk_records to authenticated;
create function rk_private.member() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rk_members where id=auth.uid())
$$;
revoke all on function rk_private.member() from public,anon;
grant usage on schema rk_private to authenticated;
grant execute on function rk_private.member() to authenticated;
create policy members on public.rk_members for select to authenticated using ((select rk_private.member()));
create policy records on public.rk_records for select to authenticated using ((select rk_private.member()));
create function public.rk_invite() returns uuid language plpgsql security definer set search_path='' as $$
declare token uuid;
begin
 if not exists(select from public.rk_members where id=auth.uid() and slot=1) then raise exception 'denied'; end if;
 insert into rk_private.access(slot,expires) values(2,now()+interval '24 hours')
 on conflict(slot) do update set code=gen_random_uuid(),expires=excluded.expires where rk_private.access.account is null returning code into token;
 return token;
end $$;
create function public.rk_enroll(token uuid,person uuid,nickname text) returns boolean language plpgsql security definer set search_path='' as $$
declare seat int;
begin
 select slot into seat from rk_private.access where code=token and account is null and (expires is null or expires>now()) for update;
 if seat is null then return false; end if;
 if person is null then return true; end if;
 insert into public.rk_members values(person,seat,left(nickname,40));
 update rk_private.access set code=null,account=person where slot=seat;
 return true;
end $$;
create function public.rk_write(rid text,doc jsonb,expected uuid,stamp uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare prev public.rk_records;
begin
 if not rk_private.member() or length(rid)>110 or length(doc::text)>200000 or rid !~ '^(couple|[0-9a-f-]{36}|profile:[0-9a-f-]{36}|rating:[0-9a-f-]{36}:[0-9a-f-]{36})$' then raise exception 'denied'; end if;
 if position(':' in rid)>0 and right(rid,36)<>auth.uid()::text then raise exception 'denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(rid,0));
 select * into prev from public.rk_records where id=rid;
 if prev.version=stamp then return true; end if;
 if prev.version is distinct from expected then return false; end if;
 insert into public.rk_records values(rid,doc,auth.uid(),stamp,clock_timestamp())
 on conflict(id) do update set payload=doc,version=stamp,changed=clock_timestamp();
 return true;
end $$;
revoke all on function public.rk_enroll(uuid,uuid,text),public.rk_invite(),public.rk_write(text,jsonb,uuid,uuid) from public,anon,authenticated;
grant execute on function public.rk_enroll(uuid,uuid,text) to service_role;
grant execute on function public.rk_invite(),public.rk_write(text,jsonb,uuid,uuid) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('rk','rk',false,8388608,array['image/jpeg']);
create policy rk_read on storage.objects for select to authenticated using(bucket_id='rk' and (select rk_private.member()));
create policy rk_add on storage.objects for insert to authenticated with check(bucket_id='rk' and (select rk_private.member()) and (storage.foldername(name))[1]=(select auth.uid())::text);
alter publication supabase_realtime add table public.rk_records,public.rk_members;
