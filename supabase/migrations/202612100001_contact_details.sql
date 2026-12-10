alter table public.site_settings
  add column if not exists mayor_name text not null default '',
  add column if not exists mayor_phone text not null default '',
  add column if not exists mayor_email text not null default '',
  add column if not exists accountant_name text not null default '',
  add column if not exists accountant_phone text not null default '',
  add column if not exists accountant_email text not null default '',
  add column if not exists ico text not null default '',
  add column if not exists data_box_id text not null default '';
