-- Stage 3A follow-up: fix student question counts and exam-session access.
-- Apply after 20261008040000_student_exam_session_foundation.sql.

-- Ensure students can see only packages whose published period is active.
DROP POLICY IF EXISTS "students_read_published_tryouts" ON public.tryouts;
DROP POLICY IF EXISTS "students_read_available_tryouts" ON public.tryouts;
CREATE POLICY "students_read_available_tryouts"
ON public.tryouts
FOR SELECT
TO authenticated
USING (
  (SELECT public.get_my_role()) = 'siswa'
  AND status = 'published'
  AND start_at <= now()
  AND end_at >= now()
);

-- Students must not inspect question IDs/order through the junction table.
-- Guru policies are left untouched.
DROP POLICY IF EXISTS "students_read_published_tryout_questions" ON public.tryout_questions;
DROP POLICY IF EXISTS "students_read_available_tryout_question_links" ON public.tryout_questions;

-- Return only an aggregate count for a package that the authenticated student
-- is currently allowed to see. No question rows or answer keys are returned.
CREATE OR REPLACE FUNCTION public.get_student_tryout_question_count(p_tryout_id bigint)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)
  FROM public.tryout_questions AS tq
  JOIN public.tryouts AS t ON t.id = tq.tryout_id
  WHERE tq.tryout_id = p_tryout_id
    AND t.status = 'published'
    AND t.start_at <= now()
    AND t.end_at >= now()
    AND auth.uid() IS NOT NULL
    AND public.get_my_role() = 'siswa';
$$;
REVOKE ALL ON FUNCTION public.get_student_tryout_question_count(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_tryout_question_count(bigint) TO authenticated;

-- Students may read their own sessions and insert only the two client-supplied
-- columns. DB defaults set id, started_at, status, and score. The existing
-- (tryout_id, student_id) unique constraint prevents duplicates.
DROP POLICY IF EXISTS "students_manage_own_sessions" ON public.exam_sessions;
DROP POLICY IF EXISTS "students_read_own_exam_sessions" ON public.exam_sessions;
DROP POLICY IF EXISTS "students_start_own_available_exam_sessions" ON public.exam_sessions;
CREATE POLICY "students_read_own_exam_sessions"
ON public.exam_sessions
FOR SELECT
TO authenticated
USING (
  student_id = (SELECT auth.uid())
  AND (SELECT public.get_my_role()) = 'siswa'
);

CREATE POLICY "students_start_own_available_exam_sessions"
ON public.exam_sessions
FOR INSERT
TO authenticated
WITH CHECK (
  student_id = (SELECT auth.uid())
  AND (SELECT public.get_my_role()) = 'siswa'
  AND status = 'in_progress'
  AND score = 0
  AND submitted_at IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.tryouts AS t
    WHERE t.id = exam_sessions.tryout_id
      AND t.status = 'published'
      AND t.start_at <= now()
      AND t.end_at >= now()
  )
);

REVOKE INSERT, UPDATE, DELETE ON public.exam_sessions FROM authenticated;
GRANT SELECT ON public.exam_sessions TO authenticated;
GRANT INSERT (tryout_id, student_id) ON public.exam_sessions TO authenticated;
