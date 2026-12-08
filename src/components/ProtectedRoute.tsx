import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/auth-context';
import { LoadingState } from './ui';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRole?: 'guru' | 'siswa';
}

export default function ProtectedRoute({ children, allowedRole }: ProtectedRouteProps) {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return <LoadingState label="Memuat sesi…" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!profile) {
    return <Navigate to="/onboarding" replace />;
  }

  if (allowedRole && profile.role !== allowedRole) {
    // Redirect to the correct dashboard based on their role
    return <Navigate to={`/${profile.role}`} replace />;
  }

  return <>{children}</>;
}
