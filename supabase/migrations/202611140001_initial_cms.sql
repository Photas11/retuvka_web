create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'editor' check (role in ('admin', 'editor', 'board')),
  created_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role from public.profiles as p where p.id = (select auth.uid())),
    ''
  );
$$;

create or replace function public.can_manage_content(content_type text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case public.current_app_role()
    when 'admin' then content_type in ('news', 'events', 'board', 'gallery', 'pages')
    when 'editor' then content_type in ('news', 'events', 'gallery', 'pages')
    when 'board' then content_type = 'board'
    else false
  end;
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, coalesce(new.email, ''), 'editor');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('news', 'events', 'board', 'gallery', 'pages')),
  title text not null check (length(trim(title)) between 1 and 200),
  summary text not null default '',
  body text not null default '',
  category text not null default '',
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'archived')),
  content_date date not null default current_date,
  event_time time,
  location text not null default '',
  document_type text not null default '',
  published_on date,
  remove_on date,
  slug text,
  file_path text,
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_board_dates check (
    content_type <> 'board'
    or remove_on is null
    or published_on is null
    or remove_on >= published_on
  ),
  constraint valid_pages_slug check (
    content_type <> 'pages'
    or slug is null
    or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  )
);

create unique index content_items_type_slug_unique
  on public.content_items (content_type, slug)
  where slug is not null;
create index content_items_public_listing
  on public.content_items (content_type, status, content_date desc);
create index content_items_file_path on public.content_items (file_path)
  where file_path is not null;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_content_items_updated_at
  before update on public.content_items
  for each row execute procedure public.set_updated_at();

create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.content_items (id) on delete cascade,
  file_path text not null unique,
  caption text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index gallery_photos_album_position on public.gallery_photos (album_id, position);

create table public.site_settings (
  id text primary key default 'public' check (id = 'public'),
  office_name text not null default 'Obecní úřad Řetůvka',
  address text not null default '',
  phone text not null default '',
  email text not null default '',
  office_hours text not null default '',
  announcement text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values ('public') on conflict (id) do nothing;
create trigger set_site_settings_updated_at
  before update on public.site_settings
  for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.content_items enable row level security;
alter table public.gallery_photos enable row level security;
alter table public.site_settings enable row level security;

create policy "Profiles readable by self or administrators"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.current_app_role()) = 'admin');
create policy "Administrators manage other profiles"
  on public.profiles for update to authenticated
  using ((select public.current_app_role()) = 'admin' and id <> (select auth.uid()))
  with check ((select public.current_app_role()) = 'admin' and id <> (select auth.uid()));

create policy "Published content is public"
  on public.content_items for select to anon, authenticated
  using (
    (
      status = 'published'
      and (content_type <> 'board' or (
        (published_on is null or published_on <= current_date)
        and (remove_on is null or remove_on >= current_date)
      ))
    )
    or (
      (select auth.uid()) is not null
      and (select public.can_manage_content(content_type))
    )
  );
create policy "Editors create permitted content"
  on public.content_items for insert to authenticated
  with check ((select public.can_manage_content(content_type)));
create policy "Editors update permitted content"
  on public.content_items for update to authenticated
  using ((select public.can_manage_content(content_type)))
  with check ((select public.can_manage_content(content_type)));
create policy "Editors delete permitted content"
  on public.content_items for delete to authenticated
  using ((select public.can_manage_content(content_type)));

create policy "Published album photos are public"
  on public.gallery_photos for select to anon, authenticated
  using (
    exists (
      select 1 from public.content_items as album
      where album.id = album_id
        and album.content_type = 'gallery'
        and album.status = 'published'
    )
    or exists (
      select 1 from public.content_items as album
      where album.id = album_id
        and album.content_type = 'gallery'
        and (select auth.uid()) is not null
        and (select public.can_manage_content('gallery'))
    )
  );
create policy "Editors add photos to permitted albums"
  on public.gallery_photos for insert to authenticated
  with check (
    (select public.can_manage_content('gallery'))
    and exists (
      select 1 from public.content_items as album
      where album.id = album_id and album.content_type = 'gallery'
    )
  );
create policy "Editors update photos in permitted albums"
  on public.gallery_photos for update to authenticated
  using (
    (select public.can_manage_content('gallery'))
    and exists (
      select 1 from public.content_items as album
      where album.id = album_id and album.content_type = 'gallery'
    )
  )
  with check (
    (select public.can_manage_content('gallery'))
    and exists (
      select 1 from public.content_items as album
      where album.id = album_id and album.content_type = 'gallery'
    )
  );
create policy "Editors delete photos in permitted albums"
  on public.gallery_photos for delete to authenticated
  using (
    (select public.can_manage_content('gallery'))
    and exists (
      select 1 from public.content_items as album
      where album.id = album_id and album.content_type = 'gallery'
    )
  );

create policy "Public can read public contact settings"
  on public.site_settings for select to anon, authenticated using (id = 'public');
create policy "Administrators update contact settings"
  on public.site_settings for update to authenticated
  using ((select public.current_app_role()) = 'admin')
  with check ((select public.current_app_role()) = 'admin');

grant select on public.profiles to authenticated;
grant update (role) on public.profiles to authenticated;
grant select on public.content_items to anon, authenticated;
grant insert, update, delete on public.content_items to authenticated;
grant select on public.gallery_photos to anon, authenticated;
grant insert, update, delete on public.gallery_photos to authenticated;
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;
grant execute on function public.current_app_role() to anon, authenticated;
grant execute on function public.can_manage_content(text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media',
  'site-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Users upload files for their content role"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'site-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_manage_content((storage.foldername(name))[2]))
  );
create policy "Published files and authorized editors are readable"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'site-media'
    and (
      exists (
        select 1 from public.content_items as item
        where item.file_path = name
          and item.status = 'published'
          and (item.content_type <> 'board' or (
            (item.published_on is null or item.published_on <= current_date)
            and (item.remove_on is null or item.remove_on >= current_date)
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
          and album.status = 'published'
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
create policy "Editors delete files for their content role"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'site-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.can_manage_content((storage.foldername(name))[2]))
    )
    and (select public.can_manage_content((storage.foldername(name))[2]))
  );
