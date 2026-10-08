-- Keep the answer-membership helper off the exposed PostgREST schema.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.student_can_answer_exam_question(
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

REVOKE ALL ON FUNCTION private.student_can_answer_exam_question(bigint, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.student_can_answer_exam_question(bigint, bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_student_exam_answer(
  p_session_id bigint,
  p_question_id bigint,
  p_student_answer text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_student_answer IS NULL OR p_student_answer NOT IN ('A', 'B', 'C', 'D') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Answer must be A, B, C, or D';
  END IF;

  IF NOT private.student_can_answer_exam_question(p_session_id, p_question_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'This answer is not allowed for the current student session';
  END IF;

  INSERT INTO public.answers (session_id, question_id, student_answer)
  VALUES (p_session_id, p_question_id, p_student_answer)
  ON CONFLICT (session_id, question_id)
  DO UPDATE SET student_answer = EXCLUDED.student_answer;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.save_student_exam_answer(bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_student_exam_answer(bigint, bigint, text) TO authenticated;

DROP POLICY IF EXISTS "students_insert_own_answers" ON public.answers;
CREATE POLICY "students_insert_own_answers"
ON public.answers
FOR INSERT
TO authenticated
WITH CHECK (
  student_answer IN ('A', 'B', 'C', 'D')
  AND private.student_can_answer_exam_question(session_id, question_id)
);

DROP POLICY IF EXISTS "students_update_own_answers" ON public.answers;
CREATE POLICY "students_update_own_answers"
ON public.answers
FOR UPDATE
TO authenticated
USING (private.student_can_answer_exam_question(session_id, question_id))
WITH CHECK (
  student_answer IN ('A', 'B', 'C', 'D')
  AND private.student_can_answer_exam_question(session_id, question_id)
);

DROP FUNCTION IF EXISTS public.student_can_answer_exam_question(bigint, bigint);
