import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import './index.css';

const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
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

function RoleRedirectHelper() {
  const { profile } = useAuth();
  if (!profile) return <div>Memuat profil…</div>;
  return <Navigate to={`/${profile.role}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<div className="route-loading-state" role="status">Memuat halaman…</div>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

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

            <Route path="/" element={<ProtectedRoute><RoleRedirectHelper /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

