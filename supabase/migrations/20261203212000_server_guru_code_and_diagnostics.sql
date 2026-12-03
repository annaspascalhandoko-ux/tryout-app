-- Server-side guru invite code validation and student topic diagnostics RPC.

CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.app_config (
  key text PRIMARY KEY,
  value text NOT NULL
);

REVOKE ALL ON TABLE private.app_config FROM PUBLIC, anon, authenticated;

INSERT INTO private.app_config (key, value)
VALUES ('guru_invite_code', 'GURU2026')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.register_user_profile(
  p_nama text,
  p_role text,
  p_invite_code text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid;
  v_expected_code text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Autentikasi diperlukan untuk membuat profil.';
  END IF;

  IF p_role NOT IN ('siswa', 'guru') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Peran tidak valid.';
  END IF;

  IF p_role = 'guru' THEN
    SELECT value INTO v_expected_code
    FROM private.app_config
    WHERE key = 'guru_invite_code';

    IF v_expected_code IS NOT NULL AND length(trim(v_expected_code)) > 0 THEN
      IF trim(COALESCE(p_invite_code, '')) <> trim(v_expected_code) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Kode akses guru tidak valid. Hubungi admin atau pilih peran Siswa.';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.profiles (id, nama, role)
  VALUES (v_uid, trim(p_nama), p_role)
  ON CONFLICT (id) DO UPDATE
    SET nama = EXCLUDED.nama,
        role = EXCLUDED.role;
END;
$function$;

REVOKE ALL ON FUNCTION public.register_user_profile(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_user_profile(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_student_topic_diagnostics()
RETURNS TABLE(
  subject_id bigint,
  subject_name text,
  total_questions bigint,
  correct_count bigint,
  accuracy_pct numeric,
  mastery_level text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'siswa'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Student authentication required';
  END IF;

  RETURN QUERY
  WITH stats AS (
    SELECT
      sub.id AS sub_id,
      sub.name AS sub_name,
      COUNT(tq.question_id) AS total_q,
      COUNT(tq.question_id) FILTER (WHERE a.is_correct IS TRUE) AS correct_q
    FROM public.exam_sessions AS es
    JOIN public.tryouts AS t ON t.id = es.tryout_id
    JOIN public.subjects AS sub ON sub.id = t.subject_id
    JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
    LEFT JOIN public.answers AS a ON a.session_id = es.id AND a.question_id = tq.question_id
    WHERE es.student_id = auth.uid()
      AND es.status IN ('submitted', 'auto_submitted')
      AND es.graded_at IS NOT NULL
    GROUP BY sub.id, sub.name
  )
  SELECT
    s.sub_id,
    s.sub_name,
    s.total_q,
    s.correct_q,
    ROUND((s.correct_q::numeric / NULLIF(s.total_q, 0)) * 100, 1) AS acc,
    CASE
      WHEN (s.correct_q::numeric / NULLIF(s.total_q, 0)) * 100 >= 80 THEN 'Kuat'
      WHEN (s.correct_q::numeric / NULLIF(s.total_q, 0)) * 100 >= 60 THEN 'Cukup'
      ELSE 'Perlu Penguatan'
    END AS mastery
  FROM stats AS s
  ORDER BY acc ASC, s.total_q DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_topic_diagnostics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_topic_diagnostics() TO authenticated;
