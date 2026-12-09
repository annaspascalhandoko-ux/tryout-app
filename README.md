# RuangUji — Platform Tryout & Evaluasi Belajar (Web + Mobile)

Aplikasi tryout berbasis **Web (React + TypeScript + Vite)** dan **Mobile (Flutter Android)** yang terintegrasi dalam satu backend **Supabase** (PostgreSQL, Row Level Security, Auth + Google OAuth, dan Edge Functions).

- **Web Deployment:** https://ruangujikeren.vercel.app
- **Mobile APK:** Dibangun otomatis via GitHub Actions ([build-mobile-apk.yml](.github/workflows/build-mobile-apk.yml)) dari folder [`mobile/`](mobile/)

---

## Arsitektur & Fitur Utama

1. **Integrasi Web & Mobile (Saling Melengkapi):**
   - **Web (Guru & Siswa):** Guru mengelola mata pelajaran, Bank Soal (manual, impor CSV, Asisten AI Soal), Paket TryOut, rekap peserta, serta statistik & kalibrasi soal. Siswa dapat mengerjakan tryout, mencetak hasil PDF, dan melihat analitik.
   - **Mobile Flutter (Siswa & Ringkasan Guru):** Siswa mengerjakan tryout berbatas waktu langsung dari HP, melihat hasil & pembahasan AI, melihat rekomendasi belajar AI, dan memantau prediksi skor. Data tersinkronisasi *real-time* melalui Supabase yang sama.
2. **Autentikasi & Hak Akses:**
   - Email/Password dan **Google Login (OAuth)** di Web maupun Mobile.
   - Onboarding pemilihan peran (`siswa` / `guru` dengan validasi kode akses server-side `register_user_profile`) serta kebijakan RLS per peran.
3. **Integrasi AI API (Google Gemini via Supabase Edge Functions):**
   - **Generator Soal AI (`generate-question`):** Membantu guru menyusun draf soal pilihan ganda beserta kunci dan pembahasan.
   - **Pembahasan Soal Otomatis (`study-assistant` → `explain_question`):** Menjelaskan langkah penyelesaian dan kekeliruan jawaban siswa setelah ujian selesai.
   - **Rekomendasi Belajar AI (`study-assistant` → `recommend_study`):** Menganalisis diagnostik penguasaan materi siswa untuk menyusun prioritas belajar.
4. **Algoritma Machine Learning:**
   - **K-Means Clustering ($k = 3$)** ([`src/lib/question-difficulty-ml.ts`](src/lib/question-difficulty-ml.ts)): Mengelompokkan tingkat kesulitan soal (`Mudah`, `Sedang`, `Sulit`) di Statistik Guru berdasarkan rasio benar dan jawaban kosong.
   - **Regresi Linear Sederhana (OLS)** ([`src/lib/score-prediction-ml.ts`](src/lib/score-prediction-ml.ts) & [`mobile/lib/ml/score_prediction_ml.dart`](mobile/lib/ml/score_prediction_ml.dart)): Memprediksi proyeksi skor tryout berikutnya dan arah tren siswa dari riwayat nilai.

---

## Menjalankan Aplikasi Web (Lokal)

1. Salin `.env.example` menjadi `.env`.
2. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
4. Untuk build produksi:
   ```bash
   npm run build
   ```

---

## Menjalankan Aplikasi Mobile Flutter (Lokal)

1. Masuk ke folder `mobile/`:
   ```bash
   cd mobile
   ```
2. Jika folder `android/` belum ada di lokal, generate terlebih dahulu:
   ```bash
   flutter create --platforms=android --org com.ruanguji --project-name ruanguji_mobile .
   ```
3. Jalankan dependency, test, dan aplikasi:
   ```bash
   flutter pub get
   flutter test
   flutter run
   ```
4. Build APK rilis:
   ```bash
   flutter build apk --release
   ```
   Atau unduh APK hasil build otomatis dari tab **Actions → Build RuangUji Flutter APK → Artifacts (`ruanguji-mobile-apk`)**.

---

## Deployment (Vercel & Supabase)

- **Vercel:** Build command `npm run build`, output directory `dist`, environment variables `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **Supabase Auth Redirect URLs:** Pastikan menambahkan `http://localhost:5173/login`, `https://ruangujikeren.vercel.app/login`, dan `com.ruanguji.mobile://login-callback`.
- **Supabase Edge Functions Secrets:** Pastikan `GEMINI_API_KEY` terpasang untuk menjalankan fitur Gemini AI secara *live*.
