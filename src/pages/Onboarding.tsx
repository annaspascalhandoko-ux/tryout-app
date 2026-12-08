import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/auth-context';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Icon, Input, LoadingState } from '../components/ui';

export default function Onboarding() {
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const [namaInput, setNamaInput] = useState<string | null>(null);
  const [role, setRole] = useState<'guru' | 'siswa'>('siswa');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (authLoading) {
    return <LoadingState label="Memuat sesi akun…" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (profile) {
    return <Navigate to={`/${profile.role}`} replace />;
  }

  const defaultName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split('@')[0] ||
    '';
  const nama = namaInput ?? defaultName;

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const { error } = await supabase.rpc('register_user_profile', {
        p_nama: nama.trim(),
        p_role: role,
        p_invite_code: role === 'guru' ? inviteCode.trim() : null,
      });

      if (error) {
        throw new Error(error.message);
      }

      await refreshProfile();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan profil akun.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthLayout
      title="Lengkapi profil akun"
      description={`Masuk sebagai ${user.email ?? 'pengguna Google'}. Pilih peran untuk melanjutkan ke dashboard.`}
      footer={
        <Button type="button" variant="ghost" onClick={() => void handleSwitchAccount()}>
          Gunakan akun lain
        </Button>
      }
    >
      <form className="auth-form" onSubmit={(e) => void handleCompleteProfile(e)}>
        {errorMsg && (
          <div className="auth-error" role="alert">
            <span className="error-symbol">!</span>
            <span>{errorMsg}</span>
          </div>
        )}
        <Input
          label="Nama lengkap"
          id="onboarding-name"
          type="text"
          autoComplete="name"
          placeholder="Nama kamu"
          value={nama}
          onChange={(e) => setNamaInput(e.target.value)}
          required
        />
        <div className="field">
          <label htmlFor="onboarding-role">Daftar sebagai</label>
          <select
            id="onboarding-role"
            value={role}
            onChange={(e) => setRole(e.target.value as 'guru' | 'siswa')}
          >
            <option value="siswa">Siswa</option>
            <option value="guru">Guru</option>
          </select>
        </div>
        {role === 'guru' && (
          <Input
            label="Kode akses guru"
            id="onboarding-invite-code"
            type="password"
            placeholder="Masukkan kode undangan guru"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            required
          />
        )}
        <Button type="submit" className="auth-submit" disabled={loading}>
          {loading ? (
            'Menyimpan profil…'
          ) : (
            <>
              Lanjutkan ke dashboard <Icon name="arrow" size={17} />
            </>
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
