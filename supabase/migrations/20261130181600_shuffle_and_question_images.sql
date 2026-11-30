-- Add shuffle_questions on tryouts and image_url on questions.

ALTER TABLE public.tryouts
  ADD COLUMN IF NOT EXISTS shuffle_questions boolean NOT NULL DEFAULT false;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS image_url text;
