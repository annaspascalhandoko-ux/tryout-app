-- Expose student's rank and class average for a finalized exam session.

CREATE OR REPLACE FUNCTION public.get_student_exam_rank(p_session_id bigint)
RETURNS TABLE(
  rank bigint,
  total_participants bigint,
  average_score numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_tryout_id bigint;
  v_status text;
  v_score numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  SELECT es.tryout_id, es.status, es.score
    INTO v_tryout_id, v_status, v_score
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id AND es.student_id = auth.uid();

  IF NOT FOUND OR v_status NOT IN ('submitted', 'auto_submitted') THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*) + 1 FROM public.exam_sessions AS other
     WHERE other.tryout_id = v_tryout_id
       AND other.status IN ('submitted', 'auto_submitted')
       AND other.graded_at IS NOT NULL
       AND COALESCE(other.score, 0) > COALESCE(v_score, 0)),
    COUNT(*),
    ROUND(AVG(COALESCE(es.score, 0)), 2)
  FROM public.exam_sessions AS es
  WHERE es.tryout_id = v_tryout_id
    AND es.status IN ('submitted', 'auto_submitted')
    AND es.graded_at IS NOT NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_exam_rank(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_rank(bigint) TO authenticated;
