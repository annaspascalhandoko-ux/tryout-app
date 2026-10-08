import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

import Login from './pages/Login';
import Register from './pages/Register';
import GuruDashboard from './pages/GuruDashboard';
import BankSoal from './pages/BankSoal';
import PaketTryOut from './pages/PaketTryOut';
import SiswaDashboard from './pages/SiswaDashboard';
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
          <Route 
            path="/siswa" 
            element={
              <ProtectedRoute allowedRole="siswa">
                <SiswaDashboard />
              </ProtectedRoute>
            } 
          />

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
