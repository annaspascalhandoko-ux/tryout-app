-- Expose Top 5 leaderboard for a finalized student exam session.

CREATE OR REPLACE FUNCTION public.get_student_exam_leaderboard(p_session_id bigint)
RETURNS TABLE(
  rank bigint,
  student_name text,
  score numeric,
  is_self boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_tryout_id bigint;
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  SELECT es.tryout_id, es.status
    INTO v_tryout_id, v_status
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id AND es.student_id = auth.uid();

  IF NOT FOUND OR v_status NOT IN ('submitted', 'auto_submitted') THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    DENSE_RANK() OVER (ORDER BY COALESCE(es.score, 0) DESC) AS rank,
    p.nama AS student_name,
    COALESCE(es.score, 0) AS score,
    (es.student_id = auth.uid()) AS is_self
  FROM public.exam_sessions AS es
  JOIN public.profiles AS p ON p.id = es.student_id
  WHERE es.tryout_id = v_tryout_id
    AND es.status IN ('submitted', 'auto_submitted')
    AND es.graded_at IS NOT NULL
  ORDER BY COALESCE(es.score, 0) DESC, es.submitted_at ASC
  LIMIT 5;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_exam_leaderboard(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_leaderboard(bigint) TO authenticated;
