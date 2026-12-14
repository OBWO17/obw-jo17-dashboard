create table public.staff_records (
 kind text not null check (kind in ('training','match')),
 id text not null check (length(id) between 1 and 120),
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 revision integer not null default 1 check (revision>0),
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(),
 primary key (kind,id)
);
alter table public.staff_records enable row level security;
revoke all on public.staff_records from anon, authenticated;
grant select,insert,update on public.staff_records to authenticated;
grant all on public.staff_records to service_role;
create policy "Admins can read staff records" on public.staff_records for select to authenticated
 using (exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.active and m.role='admin'));
create policy "Admins can insert staff records" on public.staff_records for insert to authenticated
 with check (exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.active and m.role='admin'));
create policy "Admins can update staff records" on public.staff_records for update to authenticated
 using (exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.active and m.role='admin'))
 with check (exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.active and m.role='admin'));
create index staff_records_updated_by_idx on public.staff_records(updated_by);
comment on table public.staff_records is 'Private attendance and playing-time records. Only active app_members with admin role may read or write.';
