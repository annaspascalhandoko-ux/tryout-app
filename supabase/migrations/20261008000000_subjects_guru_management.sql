grant select, insert, update, delete on table public.subjects to authenticated;
grant usage, select on sequence public.subjects_id_seq to authenticated;

create policy subjects_guru_insert
on public.subjects
for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'guru'
  )
);

create policy subjects_guru_update
on public.subjects
for update
to authenticated
using (
  exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'guru'
  )
)
with check (
  exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'guru'
  )
);

create policy subjects_guru_delete
on public.subjects
for delete
to authenticated
using (
  exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'guru'
  )
);
