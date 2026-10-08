-- PostgREST upsert requires table-level UPDATE for this schema, which would
-- also grant students permission to update grading columns. Keep answer writes
-- behind a narrowly scoped database function instead.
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
  IF p_student_answer NOT IN ('A', 'B', 'C', 'D') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Answer must be A, B, C, or D';
  END IF;

  IF NOT public.student_can_answer_exam_question(p_session_id, p_question_id) THEN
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

-- Students read only their answer fields. Write access is through the function
-- above; no table-level UPDATE is granted, so grading columns stay protected.
REVOKE INSERT, UPDATE, DELETE ON public.answers FROM authenticated;
REVOKE INSERT (session_id, question_id, student_answer), UPDATE (student_answer) ON public.answers FROM authenticated;
