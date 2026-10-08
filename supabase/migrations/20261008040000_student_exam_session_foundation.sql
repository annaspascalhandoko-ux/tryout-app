-- Stage 3A: expose only currently available tryouts to students and allow
-- students to create and read their own first exam session.

-- Keep the existing teacher policy. Replace the student policy so that draft,
-- closed, and out-of-period tryouts are not visible through the API.
drop policy if exists "students_read_published_tryouts" on public.tryouts;
create policy "students_read_available_tryouts"
on public.tryouts
for select
to authenticated
using (
  (select public.get_my_role()) = 'siswa'
  and status = 'published'
  and start_at <= now()
  and end_at >= now()
);

-- Students cannot inspect tryout_questions (which contains question IDs and
-- ordering). They get only an aggregate count through a narrowly scoped RPC.
drop policy if exists "students_read_published_tryout_questions" on public.tryout_questions;

create or replace function public.get_student_tryout_question_count(p_tryout_id bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)
  from public.tryout_questions tq
  join public.tryouts t on t.id = tq.tryout_id
  where tq.tryout_id = p_tryout_id
    and t.status = 'published'
    and t.start_at <= now()
    and t.end_at >= now()
    and auth.uid() is not null
    and public.get_my_role() = 'siswa';
$$;

revoke all on function public.get_student_tryout_question_count(bigint) from public, anon;
grant execute on function public.get_student_tryout_question_count(bigint) to authenticated;

-- Remove the previous student ALL policy; students may read their own sessions
-- and insert a session for an available tryout, but cannot update or delete it.
drop policy if exists "students_manage_own_sessions" on public.exam_sessions;
create policy "students_read_own_exam_sessions"
on public.exam_sessions
for select
to authenticated
using (
  student_id = (select auth.uid())
  and (select public.get_my_role()) = 'siswa'
);

create policy "students_start_own_available_exam_sessions"
on public.exam_sessions
for insert
to authenticated
with check (
  student_id = (select auth.uid())
  and (select public.get_my_role()) = 'siswa'
  and status = 'in_progress'
  and score = 0
  and submitted_at is null
  and exists (
    select 1
    from public.tryouts t
    where t.id = exam_sessions.tryout_id
      and t.status = 'published'
      and t.start_at <= now()
      and t.end_at >= now()
  )
);

-- exam_sessions had no DML privileges for authenticated. Grant only what is
-- required for Stage 3A and limit inserted columns so DB defaults set the time,
-- status, and score. Existing Guru SELECT remains governed by its RLS policy.
grant select on public.exam_sessions to authenticated;
grant insert (tryout_id, student_id) on public.exam_sessions to authenticated;
