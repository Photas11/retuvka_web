alter table public.content_items
  add column if not exists scheduled_on date;

create index if not exists content_items_scheduled_publication
  on public.content_items (scheduled_on, content_type)
  where status = 'scheduled';

create or replace function public.is_content_publicly_available(item_status text, item_scheduled_on date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select item_status = 'published'
    or (
      item_status = 'scheduled'
      and item_scheduled_on <= (now() at time zone 'Europe/Prague')::date
    );
$$;

grant execute on function public.is_content_publicly_available(text, date) to anon, authenticated;

drop policy if exists "Published content is public" on public.content_items;
create policy "Published content is public"
  on public.content_items for select to anon, authenticated
  using (
    (
      public.is_content_publicly_available(status, scheduled_on)
      and (content_type <> 'board' or (
        (published_on is null or published_on <= (now() at time zone 'Europe/Prague')::date)
        and (remove_on is null or remove_on >= (now() at time zone 'Europe/Prague')::date)
      ))
    )
    or (
      (select auth.uid()) is not null
      and (select public.can_manage_content(content_type))
    )
  );

drop policy if exists "Published album photos are public" on public.gallery_photos;
create policy "Published album photos are public"
  on public.gallery_photos for select to anon, authenticated
  using (
    exists (
      select 1 from public.content_items as album
      where album.id = album_id
        and album.content_type = 'gallery'
        and public.is_content_publicly_available(album.status, album.scheduled_on)
    )
    or exists (
      select 1 from public.content_items as album
      where album.id = album_id
        and album.content_type = 'gallery'
        and (select auth.uid()) is not null
        and (select public.can_manage_content('gallery'))
    )
  );

drop policy if exists "Published files and authorized editors are readable" on storage.objects;
create policy "Published files and authorized editors are readable"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'site-media'
    and (
      exists (
        select 1 from public.content_items as item
        where item.file_path = name
          and public.is_content_publicly_available(item.status, item.scheduled_on)
          and (item.content_type <> 'board' or (
            (item.published_on is null or item.published_on <= (now() at time zone 'Europe/Prague')::date)
            and (item.remove_on is null or item.remove_on >= (now() at time zone 'Europe/Prague')::date)
          ))
      )
      or exists (
        select 1 from public.content_items as item
        where item.file_path = name
          and (select auth.uid()) is not null
          and (select public.can_manage_content(item.content_type))
      )
      or exists (
        select 1 from public.gallery_photos as photo
        join public.content_items as album on album.id = photo.album_id
        where photo.file_path = name
          and public.is_content_publicly_available(album.status, album.scheduled_on)
          and album.content_type = 'gallery'
      )
      or exists (
        select 1 from public.gallery_photos as photo
        join public.content_items as album on album.id = photo.album_id
        where photo.file_path = name
          and (select auth.uid()) is not null
          and album.content_type = 'gallery'
          and (select public.can_manage_content('gallery'))
      )
    )
  );
