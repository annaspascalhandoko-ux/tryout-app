-- Stage 3B: return sanitized questions for an owned active session and
-- allow students to persist only their own A-D selections.

CREATE OR REPLACE FUNCTION public.get_student_exam_questions(p_session_id bigint)
RETURNS TABLE (
  question_id bigint,
  question_text text,
  options jsonb,
  question_order integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    q.id,
    q.question,
    jsonb_build_object(
      'A', q.options -> 'A',
      'B', q.options -> 'B',
      'C', q.options -> 'C',
      'D', q.options -> 'D'
    ),
    tq.question_order
  FROM public.exam_sessions AS es
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  JOIN public.questions AS q ON q.id = tq.question_id
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
    AND es.status = 'in_progress'
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS p
      WHERE p.id = auth.uid()
        AND p.role = 'siswa'
    )
  ORDER BY tq.question_order;
$$;

REVOKE ALL ON FUNCTION public.get_student_exam_questions(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_questions(bigint) TO authenticated;

-- Preserve the Guru SELECT policy. Replace only the previous broad student
-- ALL policy with operation-specific policies, and require question membership
-- in the session's tryout for every student write.
DROP POLICY IF EXISTS "students_manage_own_answers" ON public.answers;
DROP POLICY IF EXISTS "students_read_own_answers" ON public.answers;
DROP POLICY IF EXISTS "students_insert_own_answers" ON public.answers;
DROP POLICY IF EXISTS "students_update_own_answers" ON public.answers;

CREATE POLICY "students_read_own_answers"
ON public.answers
FOR SELECT
TO authenticated
USING (
  session_id IN (
    SELECT es.id
    FROM public.exam_sessions AS es
    WHERE es.student_id = (SELECT auth.uid())
  )
  AND (SELECT public.get_my_role()) = 'siswa'
);

CREATE POLICY "students_insert_own_answers"
ON public.answers
FOR INSERT
TO authenticated
WITH CHECK (
  student_answer IN ('A', 'B', 'C', 'D')
  AND (SELECT public.get_my_role()) = 'siswa'
  AND EXISTS (
    SELECT 1
    FROM public.exam_sessions AS es
    JOIN public.tryout_questions AS tq
      ON tq.tryout_id = es.tryout_id
     AND tq.question_id = answers.question_id
    WHERE es.id = answers.session_id
      AND es.student_id = (SELECT auth.uid())
      AND es.status = 'in_progress'
  )
);

CREATE POLICY "students_update_own_answers"
ON public.answers
FOR UPDATE
TO authenticated
USING (
  (SELECT public.get_my_role()) = 'siswa'
  AND EXISTS (
    SELECT 1
    FROM public.exam_sessions AS es
    JOIN public.tryout_questions AS tq
      ON tq.tryout_id = es.tryout_id
     AND tq.question_id = answers.question_id
    WHERE es.id = answers.session_id
      AND es.student_id = (SELECT auth.uid())
      AND es.status = 'in_progress'
  )
)
WITH CHECK (
  student_answer IN ('A', 'B', 'C', 'D')
  AND (SELECT public.get_my_role()) = 'siswa'
  AND EXISTS (
    SELECT 1
    FROM public.exam_sessions AS es
    JOIN public.tryout_questions AS tq
      ON tq.tryout_id = es.tryout_id
     AND tq.question_id = answers.question_id
    WHERE es.id = answers.session_id
      AND es.student_id = (SELECT auth.uid())
      AND es.status = 'in_progress'
  )
);

-- Column grants keep answer keys/grades unwriteable and unselectable for
-- browser clients. The existing Guru policy definition is not modified.
REVOKE ALL ON public.answers FROM authenticated;
GRANT SELECT (session_id, question_id, student_answer) ON public.answers TO authenticated;
GRANT INSERT (session_id, question_id, student_answer) ON public.answers TO authenticated;
GRANT UPDATE (student_answer) ON public.answers TO authenticated;
