import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRole?: 'guru' | 'siswa';
}

export default function ProtectedRoute({ children, allowedRole }: ProtectedRouteProps) {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <div>Loading session...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!profile) {
    // If user is logged in but profile is not loaded/exists, show a message or loading
    // Because profile fetch might take a moment or profile might be missing.
    return (
      <div className="app-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', flexDirection: 'column' }}>
        <div>Loading profile...</div>
        <p style={{ marginTop: '1rem', color: '#666' }}>If this takes too long, your profile might be missing.</p>
      </div>
    );
  }

  if (allowedRole && profile.role !== allowedRole) {
    // Redirect to the correct dashboard based on their role
    return <Navigate to={`/${profile.role}`} replace />;
  }

  return <>{children}</>;
}
