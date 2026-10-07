-- Keep question CRUD available only to the owning Guru through RLS.
-- Students must not query questions directly because the row contains correct_key.
alter table public.questions enable row level security;

drop policy if exists students_read_questions_in_published_tryouts on public.questions;
drop policy if exists guru_manage_own_questions on public.questions;

create policy guru_manage_own_questions
on public.questions
for all
to authenticated
using (
  guru_id = (select auth.uid())
  and (select public.get_my_role()) = 'guru'
)
with check (
  guru_id = (select auth.uid())
  and (select public.get_my_role()) = 'guru'
);

grant select, insert, update, delete on table public.questions to authenticated;
grant usage, select on sequence public.questions_id_seq to authenticated;
