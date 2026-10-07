# Tryout App

A web-based tryout application built with React, TypeScript, Vite, and Supabase.

## Project Setup

1. Copy the environment variables example file:
   ```bash
   cp .env.example .env.local
   ```
   
2. Fill in your Supabase credentials in `.env.local`:
   - `VITE_SUPABASE_URL`: Your Supabase project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: Your Supabase anon/public key
   
   *Note: Never commit your actual credentials. `.env.local` is ignored in version control.*

3. Install dependencies:
   ```bash
   npm install
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

## Technology Stack
- Frontend: React + TypeScript + Vite
- Backend/Database: Supabase
- Styling: Plain CSS
