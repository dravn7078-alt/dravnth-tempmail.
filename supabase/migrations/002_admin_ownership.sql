-- Kepemilikan browser pseudonim + audit pembuatan inbox untuk panel admin.
alter table public.temporary_inboxes
  add column if not exists owner_hash text,
  add column if not exists created_ip text,
  add column if not exists device_info text;
create index if not exists idx_inboxes_owner on public.temporary_inboxes(owner_hash, created_at desc);
create index if not exists idx_inboxes_created_at on public.temporary_inboxes(created_at desc);
