-- Stage 3E: teacher-owned tryout statistics and participant/question summaries.
-- Read-only endpoints; final sessions not graded by Stage 3D remain visible as pending.

CREATE OR REPLACE FUNCTION public.get_guru_tryout_statistics()
RETURNS TABLE(
  tryout_id bigint,
  title text,
  subject_name text,
  duration integer,
  tryout_status text,
  completed_count bigint,
  graded_count bigint,
  pending_grade_count bigint,
  average_score numeric,
  highest_score numeric,
  lowest_score numeric,
  manual_submit_count bigint,
  auto_submit_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p
    WHERE p.id = auth.uid() AND p.role = 'guru'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Teacher authentication required';
  END IF;

  RETURN QUERY
  SELECT t.id,
         t.title,
         sub.name,
         t.duration,
         t.status,
         COUNT(es.id) FILTER (WHERE es.status IN ('submitted', 'auto_submitted')),
         COUNT(es.id) FILTER (WHERE es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NOT NULL),
         COUNT(es.id) FILTER (WHERE es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NULL),
         AVG(es.score) FILTER (WHERE es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NOT NULL),
         MAX(es.score) FILTER (WHERE es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NOT NULL),
         MIN(es.score) FILTER (WHERE es.status IN ('submitted', 'auto_submitted') AND es.graded_at IS NOT NULL),
         COUNT(es.id) FILTER (WHERE es.status = 'submitted'),
         COUNT(es.id) FILTER (WHERE es.status = 'auto_submitted')
  FROM public.tryouts AS t
  LEFT JOIN public.subjects AS sub ON sub.id = t.subject_id
  LEFT JOIN public.exam_sessions AS es ON es.tryout_id = t.id
  WHERE t.guru_id = auth.uid()
  GROUP BY t.id, t.title, sub.name, t.duration, t.status
  ORDER BY t.created_at DESC, t.id DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_guru_tryout_results(p_tryout_id bigint)
RETURNS TABLE(
  student_name text,
  score numeric,
  is_graded boolean,
  status text,
  started_at timestamptz,
  submitted_at timestamptz,
  duration interval
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p
    WHERE p.id = auth.uid() AND p.role = 'guru'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Teacher authentication required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.tryouts AS t
    WHERE t.id = p_tryout_id AND t.guru_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Tryout not found for this teacher';
  END IF;

  RETURN QUERY
  SELECT COALESCE(p.nama, 'Siswa'),
         CASE WHEN es.graded_at IS NOT NULL THEN es.score ELSE NULL END,
         es.graded_at IS NOT NULL,
         es.status,
         es.started_at,
         es.submitted_at,
         es.submitted_at - es.started_at
  FROM public.exam_sessions AS es
  LEFT JOIN public.profiles AS p ON p.id = es.student_id
  JOIN public.tryouts AS t ON t.id = es.tryout_id
  WHERE t.id = p_tryout_id
    AND t.guru_id = auth.uid()
    AND es.status IN ('submitted', 'auto_submitted')
  ORDER BY es.submitted_at DESC NULLS LAST, es.id DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_guru_tryout_question_statistics(p_tryout_id bigint)
RETURNS TABLE(
  question_order integer,
  question_text text,
  graded_session_count bigint,
  correct_count bigint,
  wrong_count bigint,
  unanswered_count bigint,
  success_percentage numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p
    WHERE p.id = auth.uid() AND p.role = 'guru'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Teacher authentication required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.tryouts AS t
    WHERE t.id = p_tryout_id AND t.guru_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Tryout not found for this teacher';
  END IF;

  RETURN QUERY
  SELECT tq.question_order,
         q.question,
         COUNT(es.id),
         COUNT(es.id) FILTER (WHERE a.is_correct IS TRUE),
         COUNT(es.id) FILTER (WHERE a.student_answer IS NOT NULL AND a.is_correct IS FALSE),
         COUNT(es.id) FILTER (WHERE a.id IS NULL OR a.student_answer IS NULL),
         CASE WHEN COUNT(es.id) = 0 THEN NULL
              ELSE ROUND(COUNT(es.id) FILTER (WHERE a.is_correct IS TRUE)::numeric * 100 / COUNT(es.id), 2)
         END
  FROM public.tryout_questions AS tq
  JOIN public.questions AS q ON q.id = tq.question_id
  JOIN public.tryouts AS t ON t.id = tq.tryout_id
  LEFT JOIN public.exam_sessions AS es
    ON es.tryout_id = t.id
   AND es.status IN ('submitted', 'auto_submitted')
   AND es.graded_at IS NOT NULL
  LEFT JOIN public.answers AS a
    ON a.session_id = es.id
   AND a.question_id = tq.question_id
  WHERE t.id = p_tryout_id
    AND t.guru_id = auth.uid()
  GROUP BY tq.question_order, q.question
  ORDER BY tq.question_order;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_guru_tryout_statistics() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_guru_tryout_results(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_guru_tryout_question_statistics(bigint) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_guru_tryout_statistics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_guru_tryout_results(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_guru_tryout_question_statistics(bigint) TO authenticated;
