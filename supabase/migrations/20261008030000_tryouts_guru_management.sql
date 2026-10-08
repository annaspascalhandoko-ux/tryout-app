-- Paket Try Out: grant authenticated API access while relying on RLS for row-level access.
-- Existing tables, columns, status values, and data are preserved.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tryouts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tryout_questions TO authenticated;

-- Replace only the Guru policy on the junction table so every selected question
-- must also belong to the authenticated Guru. The student published-only policy
-- is intentionally left untouched.
DROP POLICY IF EXISTS guru_manage_own_tryout_questions ON public.tryout_questions;
CREATE POLICY guru_manage_own_tryout_questions
ON public.tryout_questions
FOR ALL
TO authenticated
USING (
  (SELECT public.get_my_role()) = 'guru'
  AND EXISTS (
    SELECT 1
    FROM public.tryouts AS own_tryout
    WHERE own_tryout.id = tryout_questions.tryout_id
      AND own_tryout.guru_id = (SELECT auth.uid())
  )
)
WITH CHECK (
  (SELECT public.get_my_role()) = 'guru'
  AND EXISTS (
    SELECT 1
    FROM public.tryouts AS own_tryout
    WHERE own_tryout.id = tryout_questions.tryout_id
      AND own_tryout.guru_id = (SELECT auth.uid())
  )
  AND EXISTS (
    SELECT 1
    FROM public.questions AS own_question
    WHERE own_question.id = tryout_questions.question_id
      AND own_question.guru_id = (SELECT auth.uid())
  )
);
