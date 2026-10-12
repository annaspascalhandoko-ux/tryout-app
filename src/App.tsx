import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

import Login from './pages/Login';
import Register from './pages/Register';
import GuruDashboard from './pages/GuruDashboard';
import GuruStatistics from './pages/GuruStatistics';
import BankSoal from './pages/BankSoal';
import PaketTryOut from './pages/PaketTryOut';
import SiswaDashboard from './pages/SiswaDashboard';
import SiswaTryout from './pages/SiswaTryout';
import SiswaTryoutDetail from './pages/SiswaTryoutDetail';
import SiswaExamSession from './pages/SiswaExamSession';
import SiswaExamResult from './pages/SiswaExamResult';
import SiswaExamHistory from './pages/SiswaExamHistory';
import './index.css';

function RoleRedirectHelper() {
  const { profile } = useAuth();
  if (!profile) return <div>Loading profile...</div>;
  return <Navigate to={`/${profile.role}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected routes */}
          <Route 
            path="/guru" 
            element={
              <ProtectedRoute allowedRole="guru">
                <GuruDashboard />
              </ProtectedRoute>
            } 
          />
          <Route
            path="/guru/bank-soal"
            element={
              <ProtectedRoute allowedRole="guru">
                <BankSoal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/guru/paket-tryout"
            element={
              <ProtectedRoute allowedRole="guru">
                <PaketTryOut />
              </ProtectedRoute>
            }
          />
          <Route path="/guru/statistik" element={<ProtectedRoute allowedRole="guru"><GuruStatistics /></ProtectedRoute>} />
          <Route path="/guru/statistik/:tryoutId" element={<ProtectedRoute allowedRole="guru"><GuruStatistics /></ProtectedRoute>} />
          <Route 
            path="/siswa" 
            element={
              <ProtectedRoute allowedRole="siswa">
                <SiswaDashboard />
              </ProtectedRoute>
            } 
          />
          <Route path="/siswa/tryout" element={<ProtectedRoute allowedRole="siswa"><SiswaTryout /></ProtectedRoute>} />
          <Route path="/siswa/tryout/:id" element={<ProtectedRoute allowedRole="siswa"><SiswaTryoutDetail /></ProtectedRoute>} />
          <Route path="/siswa/session/:id" element={<ProtectedRoute allowedRole="siswa"><SiswaExamSession /></ProtectedRoute>} />
          <Route path="/siswa/hasil" element={<ProtectedRoute allowedRole="siswa"><SiswaExamHistory /></ProtectedRoute>} />
          <Route path="/siswa/hasil/:sessionId" element={<ProtectedRoute allowedRole="siswa"><SiswaExamResult /></ProtectedRoute>} />

          {/* Root redirect */}
          <Route 
            path="/" 
            element={
              <ProtectedRoute>
                <RoleRedirectHelper />
              </ProtectedRoute>
            } 
          />
          
          {/* Catch all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
