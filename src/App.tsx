import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { isSupabaseConfigured } from './lib/supabase';
import ProtectedRoute from './components/ProtectedRoute';
import './index.css';

const Landing = lazy(() => import('./pages/Landing'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const GuruDashboard = lazy(() => import('./pages/GuruDashboard'));
const GuruStatistics = lazy(() => import('./pages/GuruStatistics'));
const GuruParticipants = lazy(() => import('./pages/GuruParticipants'));
const GuruSettings = lazy(() => import('./pages/GuruSettings'));
const BankSoal = lazy(() => import('./pages/BankSoal'));
const PaketTryOut = lazy(() => import('./pages/PaketTryOut'));
const SiswaDashboard = lazy(() => import('./pages/SiswaDashboard'));
const SiswaTryout = lazy(() => import('./pages/SiswaTryout'));
const SiswaTryoutDetail = lazy(() => import('./pages/SiswaTryoutDetail'));
const SiswaExamSession = lazy(() => import('./pages/SiswaExamSession'));
const SiswaExamResult = lazy(() => import('./pages/SiswaExamResult'));
const SiswaExamHistory = lazy(() => import('./pages/SiswaExamHistory'));
const SiswaSettings = lazy(() => import('./pages/SiswaSettings'));

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <main className="env-setup-screen">
        <section className="env-setup-card" role="alert">
          <span className="eyebrow">KONFIGURASI DIPERLUKAN</span>
          <h1>Variabel lingkungan Supabase belum diatur</h1>
          <p>
            Aplikasi membutuhkan kredensial proyek Supabase agar autentikasi, bank soal, dan sesi tryout dapat berjalan.
          </p>
          <ol className="env-setup-steps">
            <li>Salin file <code>.env.example</code> menjadi <code>.env</code> di direktori utama proyek.</li>
            <li>Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> dari dashboard Supabase Anda.</li>
            <li>Muat ulang server pengembangan (<code>npm run dev</code>).</li>
          </ol>
        </section>
      </main>
    );
  }

  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<div className="route-loading-state" role="status">Memuat halaman…</div>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route path="/guru" element={<ProtectedRoute allowedRole="guru"><GuruDashboard /></ProtectedRoute>} />
            <Route path="/guru/bank-soal" element={<ProtectedRoute allowedRole="guru"><BankSoal /></ProtectedRoute>} />
            <Route path="/guru/paket-tryout" element={<ProtectedRoute allowedRole="guru"><PaketTryOut /></ProtectedRoute>} />
            <Route path="/guru/statistik" element={<ProtectedRoute allowedRole="guru"><GuruStatistics /></ProtectedRoute>} />
            <Route path="/guru/statistik/:tryoutId" element={<ProtectedRoute allowedRole="guru"><GuruStatistics /></ProtectedRoute>} />
            <Route path="/guru/peserta" element={<ProtectedRoute allowedRole="guru"><GuruParticipants /></ProtectedRoute>} />
            <Route path="/guru/pengaturan" element={<ProtectedRoute allowedRole="guru"><GuruSettings /></ProtectedRoute>} />

            <Route path="/siswa" element={<ProtectedRoute allowedRole="siswa"><SiswaDashboard /></ProtectedRoute>} />
            <Route path="/siswa/tryout" element={<ProtectedRoute allowedRole="siswa"><SiswaTryout /></ProtectedRoute>} />
            <Route path="/siswa/tryout/:id" element={<ProtectedRoute allowedRole="siswa"><SiswaTryoutDetail /></ProtectedRoute>} />
            <Route path="/siswa/session/:id" element={<ProtectedRoute allowedRole="siswa"><SiswaExamSession /></ProtectedRoute>} />
            <Route path="/siswa/hasil" element={<ProtectedRoute allowedRole="siswa"><SiswaExamHistory /></ProtectedRoute>} />
            <Route path="/siswa/hasil/:sessionId" element={<ProtectedRoute allowedRole="siswa"><SiswaExamResult /></ProtectedRoute>} />
            <Route path="/siswa/pengaturan" element={<ProtectedRoute allowedRole="siswa"><SiswaSettings /></ProtectedRoute>} />

            <Route path="/" element={<Landing />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

