-- Add optional explanation column on questions and secure student exam review RPC.

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS explanation text;

CREATE OR REPLACE FUNCTION public.get_student_exam_review(p_session_id bigint)
RETURNS TABLE(
  question_id bigint,
  question_order integer,
  question_text text,
  options jsonb,
  correct_key text,
  student_answer text,
  is_correct boolean,
  weight numeric,
  explanation text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  SELECT es.status INTO v_status
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id AND es.student_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Result not found for this student';
  END IF;

  IF v_status NOT IN ('submitted', 'auto_submitted') THEN
    RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'Review is not available before session finalization';
  END IF;

  PERFORM private.grade_exam_session(p_session_id);

  RETURN QUERY
  SELECT q.id,
         tq.question_order,
         q.question,
         q.options,
         q.correct_key,
         a.student_answer,
         COALESCE(a.is_correct, false),
         q.weight,
         q.explanation
  FROM public.exam_sessions AS es
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  JOIN public.questions AS q ON q.id = tq.question_id
  LEFT JOIN public.answers AS a ON a.session_id = es.id AND a.question_id = q.id
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
    AND es.status IN ('submitted', 'auto_submitted')
  ORDER BY tq.question_order ASC, q.id ASC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_exam_review(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_review(bigint) TO authenticated;
