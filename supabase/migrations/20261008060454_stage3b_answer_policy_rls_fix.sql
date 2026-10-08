-- RLS policies cannot see tryout_questions directly for students. Validate
-- membership through this narrowly scoped security-definer helper instead.
CREATE OR REPLACE FUNCTION public.student_can_answer_exam_question(
  p_session_id bigint,
  p_question_id bigint
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS p
      JOIN public.exam_sessions AS es ON es.student_id = p.id
      JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
      WHERE p.id = auth.uid()
        AND p.role = 'siswa'
        AND es.id = p_session_id
        AND es.status = 'in_progress'
        AND tq.question_id = p_question_id
    );
$$;

REVOKE ALL ON FUNCTION public.student_can_answer_exam_question(bigint, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.student_can_answer_exam_question(bigint, bigint) TO authenticated;

DROP POLICY IF EXISTS "students_insert_own_answers" ON public.answers;
CREATE POLICY "students_insert_own_answers"
ON public.answers
FOR INSERT
TO authenticated
WITH CHECK (
  student_answer IN ('A', 'B', 'C', 'D')
  AND public.student_can_answer_exam_question(session_id, question_id)
);

DROP POLICY IF EXISTS "students_update_own_answers" ON public.answers;
CREATE POLICY "students_update_own_answers"
ON public.answers
FOR UPDATE
TO authenticated
USING (public.student_can_answer_exam_question(session_id, question_id))
WITH CHECK (
  student_answer IN ('A', 'B', 'C', 'D')
  AND public.student_can_answer_exam_question(session_id, question_id)
);
