REVOKE SELECT ON TABLE public.exam_sessions FROM authenticated;
REVOKE SELECT (submitted_at, expires_at, score) ON TABLE public.exam_sessions FROM authenticated;
GRANT SELECT (id, tryout_id, student_id, started_at, status) ON TABLE public.exam_sessions TO authenticated;
