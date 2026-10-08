-- Stage 3C: persist an immutable per-session deadline and finalize sessions
-- through narrowly scoped, owner-checked database functions.
-- Existing sessions have no duration snapshot or duration history. To avoid
-- guessing and accidentally extending any active session, legacy rows are
-- conservatively treated as expired at their recorded start time. Their
-- status, submitted_at, and answers are not changed by this migration.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.exam_sessions AS es
    LEFT JOIN public.tryouts AS t ON t.id = es.tryout_id
    WHERE es.started_at IS NULL OR t.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot add exam-session deadlines: a session has no start time or valid tryout';
  END IF;
END;
$$;

ALTER TABLE public.exam_sessions
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

-- Historical duration is unavailable. An expiry equal to started_at is the
-- earliest defensible deadline and prevents giving legacy active sessions
-- additional time. The status remains unchanged until the student-facing
-- finalization RPC is called.
UPDATE public.exam_sessions AS es
SET expires_at = es.started_at
WHERE es.expires_at IS NULL;

ALTER TABLE public.exam_sessions
  ALTER COLUMN expires_at SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.exam_sessions'::regclass
      AND conname = 'exam_sessions_expires_at_not_before_started_at_check'
  ) THEN
    ALTER TABLE public.exam_sessions
      ADD CONSTRAINT exam_sessions_expires_at_not_before_started_at_check
      CHECK (expires_at >= started_at);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.set_exam_session_expiry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_duration integer;
BEGIN
  SELECT t.duration
  INTO v_duration
  FROM public.tryouts AS t
  WHERE t.id = NEW.tryout_id;

  IF v_duration IS NULL OR v_duration <= 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Tryout duration is invalid';
  END IF;

  -- Use the database-generated start time and snapshot the configured duration.
  NEW.expires_at := NEW.started_at + make_interval(mins => v_duration);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_exam_session_expiry() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER set_exam_session_expiry_before_insert
BEFORE INSERT ON public.exam_sessions
FOR EACH ROW
EXECUTE FUNCTION private.set_exam_session_expiry();

-- Serialize answer writes and finalization on the owning session row. A write
-- cannot pass once the database deadline has elapsed or the session is closed.
CREATE OR REPLACE FUNCTION private.student_can_answer_exam_question(
  p_session_id bigint,
  p_question_id bigint
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tryout_id bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT es.tryout_id
  INTO v_tryout_id
  FROM public.exam_sessions AS es
  JOIN public.profiles AS p ON p.id = es.student_id
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
    AND p.role = 'siswa'
    AND es.status = 'in_progress'
    AND es.expires_at > clock_timestamp()
  FOR UPDATE OF es;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.tryout_questions AS tq
    WHERE tq.tryout_id = v_tryout_id
      AND tq.question_id = p_question_id
  );
END;
$$;

REVOKE ALL ON FUNCTION private.student_can_answer_exam_question(bigint, bigint)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.student_can_answer_exam_question(bigint, bigint)
  TO authenticated;

-- Continue returning only question text, A-D options, and order. Expired
-- sessions no longer receive question content.
CREATE OR REPLACE FUNCTION public.get_student_exam_questions(p_session_id bigint)
RETURNS TABLE(question_id bigint, question_text text, options jsonb, question_order integer)
LANGUAGE sql
VOLATILE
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
    AND es.expires_at > clock_timestamp()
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

-- Return narrowly scoped metadata plus the database clock for an owned session.
CREATE OR REPLACE FUNCTION public.get_student_exam_session(p_session_id bigint)
RETURNS TABLE(
  id bigint,
  tryout_id bigint,
  started_at timestamptz,
  expires_at timestamptz,
  submitted_at timestamptz,
  status text,
  server_now timestamptz
)
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT es.id, es.tryout_id, es.started_at, es.expires_at,
         es.submitted_at, es.status, clock_timestamp()
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
    AND auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.profiles AS p
      WHERE p.id = auth.uid() AND p.role = 'siswa'
    );
$$;

REVOKE ALL ON FUNCTION public.get_student_exam_session(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_exam_session(bigint) TO authenticated;

-- One atomic, idempotent transition. The final state comes from database time,
-- never from a client-provided status or expiry value.
CREATE OR REPLACE FUNCTION public.finalize_student_exam_session(p_session_id bigint)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_expires_at timestamptz;
  v_now timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p
    WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  SELECT es.status, es.expires_at
  INTO v_status, v_expires_at
  FROM public.exam_sessions AS es
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Session not found for this student';
  END IF;

  -- Repeated requests are safe and return the already-final state.
  IF v_status <> 'in_progress' THEN
    RETURN v_status;
  END IF;

  v_now := clock_timestamp();
  v_status := CASE WHEN v_now >= v_expires_at THEN 'auto_submitted' ELSE 'submitted' END;

  UPDATE public.exam_sessions AS es
  SET status = v_status,
      submitted_at = v_now
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
    AND es.status = 'in_progress';

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_student_exam_session(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_student_exam_session(bigint) TO authenticated;
