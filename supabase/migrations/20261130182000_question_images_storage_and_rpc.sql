-- Create public storage bucket for question images and RPC to fetch question images for student sessions.

INSERT INTO storage.buckets (id, name, public)
VALUES ('question-images', 'question-images', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'question_images_public_read'
  ) THEN
    CREATE POLICY "question_images_public_read"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'question-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'question_images_guru_insert'
  ) THEN
    CREATE POLICY "question_images_guru_insert"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
      bucket_id = 'question-images'
      AND (SELECT public.get_my_role()) = 'guru'
    );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_student_question_images(p_session_id bigint)
RETURNS TABLE (
  question_id bigint,
  image_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT q.id, q.image_url
  FROM public.exam_sessions AS es
  JOIN public.tryout_questions AS tq ON tq.tryout_id = es.tryout_id
  JOIN public.questions AS q ON q.id = tq.question_id
  WHERE es.id = p_session_id
    AND es.student_id = auth.uid()
    AND q.image_url IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.profiles AS p
      WHERE p.id = auth.uid() AND p.role = 'siswa'
    );
$$;

REVOKE ALL ON FUNCTION public.get_student_question_images(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_question_images(bigint) TO authenticated;
