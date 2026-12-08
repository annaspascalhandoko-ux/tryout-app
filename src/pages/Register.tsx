import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/auth-context';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { Button, Icon, Input } from '../components/ui';

export default function Register() {
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'guru' | 'siswa'>('siswa');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();

  if (!authLoading && user && profile) {
    return <Navigate to={`/${profile.role}`} replace />;
  }

  if (!authLoading && user && !profile) {
    return <Navigate to="/onboarding" replace />;
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({ email, password });
      if (authError) throw new Error(authError.message);
      if (!authData.user) throw new Error('No user returned from signup.');

      const { error: profileError } = await supabase.rpc('register_user_profile', {
        p_nama: nama.trim(),
        p_role: role,
        p_invite_code: role === 'guru' ? inviteCode.trim() : null,
      });

      if (profileError) {
        await supabase.auth.signOut();
        throw new Error(profileError.message);
      }

      await refreshProfile();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat mendaftar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Buat akun baru" description="Mulai persiapkan langkah belajarmu hari ini." footer={<>Sudah punya akun? <Link to="/login">Masuk di sini <Icon name="arrow" size={15} /></Link></>}>
      <form className="auth-form" onSubmit={(e) => void handleRegister(e)}>
        {errorMsg && <div className="auth-error" role="alert"><span className="error-symbol">!</span><span>{errorMsg}</span></div>}
        <GoogleAuthButton label="Daftar dengan Google" onError={setErrorMsg} disabled={loading} />
        <div className="auth-divider"><span>atau dengan email</span></div>
        <Input label="Nama lengkap" id="register-name" type="text" autoComplete="name" placeholder="Nama kamu" value={nama} onChange={(e) => setNama(e.target.value)} required />
        <Input label="Alamat email" id="register-email" type="email" autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input label="Password" id="register-password" type="password" autoComplete="new-password" placeholder="Minimal 6 karakter" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        <div className="field">
          <label htmlFor="register-role">Daftar sebagai</label>
          <select id="register-role" value={role} onChange={(e) => setRole(e.target.value as 'guru' | 'siswa')}>
            <option value="siswa">Siswa</option>
            <option value="guru">Guru</option>
          </select>
        </div>
        {role === 'guru' && (
          <Input
            label="Kode akses guru"
            id="register-invite-code"
            type="password"
            placeholder="Masukkan kode undangan guru"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            required
          />
        )}
        <Button type="submit" className="auth-submit" disabled={loading}>{loading ? 'Membuat akun…' : <>Buat akun <Icon name="arrow" size={17} /></>}</Button>
      </form>
    </AuthLayout>
  );
}
