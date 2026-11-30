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
    // If user is logged in but profile is not loaded/exists, show a message or loading
    // Because profile fetch might take a moment or profile might be missing.
    return <LoadingState label="Memuat profil… Jika terlalu lama, profil akunmu mungkin belum tersedia." />;
  }

  if (allowedRole && profile.role !== allowedRole) {
    // Redirect to the correct dashboard based on their role
    return <Navigate to={`/${profile.role}`} replace />;
  }

  return <>{children}</>;
}
