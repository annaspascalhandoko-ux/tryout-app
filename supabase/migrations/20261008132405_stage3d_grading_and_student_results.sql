-- Stage 3D: grade finalized exam sessions and expose student-owned results.
-- Applied to Supabase as migration 20261008132405_stage3d_grading_and_student_results.

ALTER TABLE public.exam_sessions
  ADD COLUMN IF NOT EXISTS graded_at timestamptz;

CREATE OR REPLACE FUNCTION private.grade_exam_session(p_session_id bigint)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
  v_graded_at timestamptz;
  v_existing_score numeric;
  v_score numeric;
BEGIN
  SELECT es.status, es.graded_at, es.score
    INTO v_status, v_graded_at, v_existing_score
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Exam session not found';
  END IF;
  IF v_status NOT IN ('submitted', 'auto_submitted') THEN
    RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'Only finalized sessions can be graded';
  END IF;
  IF v_graded_at IS NOT NULL THEN
    RETURN COALESCE(v_existing_score, 0);
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.answers AS a
    WHERE a.session_id = p_session_id
      AND NOT EXISTS (
        SELECT 1 FROM public.exam_sessions AS es
        JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
        WHERE es.id = p_session_id AND tq.question_id = a.question_id
      )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Session contains an answer outside its tryout';
  END IF;

  UPDATE public.answers AS a
  SET is_correct = COALESCE(a.student_answer = q.correct_key, false),
      score = CASE WHEN a.student_answer = q.correct_key THEN q.weight ELSE 0 END
  FROM public.exam_sessions AS es
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  JOIN public.questions AS q ON q.id = tq.question_id
  WHERE es.id = p_session_id AND a.session_id = es.id AND a.question_id = q.id;

  SELECT COALESCE(SUM(CASE WHEN a.student_answer = q.correct_key THEN q.weight ELSE 0 END), 0)
    INTO v_score
  FROM public.exam_sessions AS es
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  JOIN public.questions AS q ON q.id = tq.question_id
  LEFT JOIN public.answers AS a ON a.session_id = es.id AND a.question_id = q.id
  WHERE es.id = p_session_id;

  UPDATE public.exam_sessions AS es
  SET score = v_score, graded_at = pg_catalog.clock_timestamp()
  WHERE es.id = p_session_id
    AND es.status IN ('submitted', 'auto_submitted')
    AND es.graded_at IS NULL;
  RETURN v_score;
END;
$function$;

REVOKE ALL ON FUNCTION private.grade_exam_session(bigint) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.finalize_student_exam_session(p_session_id bigint)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
  v_expires_at timestamptz;
  v_graded_at timestamptz;
  v_now timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  SELECT es.status, es.expires_at, es.graded_at INTO v_status, v_expires_at, v_graded_at
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id AND es.student_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Session not found for this student';
  END IF;

  IF v_status <> 'in_progress' THEN
    IF v_status IN ('submitted', 'auto_submitted') AND v_graded_at IS NULL THEN
      PERFORM private.grade_exam_session(p_session_id);
    END IF;
    RETURN v_status;
  END IF;

  v_now := pg_catalog.clock_timestamp();
  v_status := CASE WHEN v_now >= v_expires_at THEN 'auto_submitted' ELSE 'submitted' END;
  UPDATE public.exam_sessions AS es
  SET status = v_status, submitted_at = v_now
  WHERE es.id = p_session_id AND es.student_id = auth.uid() AND es.status = 'in_progress';
  PERFORM private.grade_exam_session(p_session_id);
  RETURN v_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_student_exam_session(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_student_exam_session(bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_student_exam_result(p_session_id bigint)
RETURNS TABLE(
  session_id bigint, tryout_id bigint, tryout_title text, subject_name text,
  started_at timestamptz, submitted_at timestamptz, duration interval, status text,
  total_questions bigint, correct_count bigint, wrong_count bigint,
  unanswered_count bigint, score numeric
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
  SELECT es.status INTO v_status FROM public.exam_sessions AS es
  WHERE es.id = p_session_id AND es.student_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Result not found for this student';
  END IF;
  IF v_status NOT IN ('submitted', 'auto_submitted') THEN
    RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'Result is not available before session finalization';
  END IF;
  PERFORM private.grade_exam_session(p_session_id);

  RETURN QUERY
  SELECT es.id, es.tryout_id, t.title, sub.name, es.started_at, es.submitted_at,
         es.submitted_at - es.started_at, es.status, COUNT(tq.question_id),
         COUNT(tq.question_id) FILTER (WHERE a.is_correct IS TRUE),
         COUNT(tq.question_id) FILTER (WHERE a.student_answer IS NOT NULL AND a.is_correct IS FALSE),
         COUNT(tq.question_id) FILTER (WHERE a.id IS NULL OR a.student_answer IS NULL), es.score
  FROM public.exam_sessions AS es
  JOIN public.tryouts AS t ON t.id = es.tryout_id
  LEFT JOIN public.subjects AS sub ON sub.id = t.subject_id
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  LEFT JOIN public.answers AS a ON a.session_id = es.id AND a.question_id = tq.question_id
  WHERE es.id = p_session_id AND es.student_id = auth.uid()
    AND es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NOT NULL
  GROUP BY es.id, es.tryout_id, t.title, sub.name, es.started_at, es.submitted_at, es.status, es.score;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_exam_result(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_result(bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_student_exam_history()
RETURNS TABLE(
  session_id bigint, tryout_id bigint, tryout_title text,
  submitted_at timestamptz, status text, score numeric, total_questions bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_session record;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  FOR v_session IN
    SELECT es.id FROM public.exam_sessions AS es
    WHERE es.student_id = auth.uid()
      AND es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NULL
    ORDER BY es.submitted_at DESC NULLS LAST, es.id DESC
    FOR UPDATE
  LOOP
    PERFORM private.grade_exam_session(v_session.id);
  END LOOP;

  RETURN QUERY
  SELECT es.id, es.tryout_id, t.title, es.submitted_at, es.status, es.score, COUNT(tq.question_id)
  FROM public.exam_sessions AS es
  JOIN public.tryouts AS t ON t.id = es.tryout_id
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  WHERE es.student_id = auth.uid()
    AND es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NOT NULL
  GROUP BY es.id, es.tryout_id, t.title, es.submitted_at, es.status, es.score
  ORDER BY es.submitted_at DESC NULLS LAST, es.id DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_exam_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_history() TO authenticated;
