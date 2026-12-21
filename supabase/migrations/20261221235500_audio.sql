insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('rk-audio','rk-audio',false,12582912,array['audio/mpeg']);
create policy rk_couple_music on storage.objects for select to authenticated
using(bucket_id='rk-audio' and (select rk_private.member()));
