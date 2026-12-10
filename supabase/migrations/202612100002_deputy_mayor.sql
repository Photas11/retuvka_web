alter table public.site_settings
  add column if not exists deputy_mayor_name text not null default '',
  add column if not exists deputy_mayor_phone text not null default '',
  add column if not exists deputy_mayor_email text not null default '';
