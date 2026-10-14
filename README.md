# Tryout App

Web-based Try Out application for managing questions, running timed exams, and viewing results.

## Stack
- React + TypeScript + Vite
- Supabase Auth + PostgreSQL

## Development

1. Copy `.env.example` to `.env.local`.
2. Fill in the Supabase URL and publishable key.
3. Run `npm install`.
4. Run `npm run dev`.

The MVP has two roles: Guru and Siswa.

## Deployment (Vercel)

This project is a Vite single-page app that uses React Router. The root
`vercel.json` rewrite serves the app entry point for direct links such as
`/guru/statistik` and `/siswa/hasil`.

When importing the repository into Vercel, use the default Vite build settings:

- Build command: `npm run build`
- Output directory: `dist`
- Environment variables: `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY`

Set the environment variables in Vercel's project settings for each deployment
environment. Use only the Supabase publishable key in this browser app; never
add a service-role key. In Supabase Auth URL Configuration, set the deployed
site URL and add its sign-in redirect URL to the allowed redirect URLs before
testing production authentication.
