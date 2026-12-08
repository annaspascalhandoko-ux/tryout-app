import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/auth-context';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { Button, Icon, Input } from '../components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { user, profile, loading: authLoading } = useAuth();

  if (!authLoading && user && profile) {
    return <Navigate to={`/${profile.role}`} replace />;
  }

  if (!authLoading && user && !profile) {
    return <Navigate to="/onboarding" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setErrorMsg(error.message);
    } catch (err: any) {
      setErrorMsg(err.message || 'Terjadi kesalahan yang tidak terduga.');
    } finally {
      setLoading(false);
    }
  };

  return <AuthLayout title="Senang bertemu lagi" description="Masuk ke akunmu untuk melanjutkan perjalanan belajar." footer={<>Belum punya akun? <Link to="/register">Daftar sekarang <Icon name="arrow" size={15} /></Link></>}>
    <form className="auth-form" onSubmit={handleLogin}>
      {errorMsg && <div className="auth-error" role="alert"><span className="error-symbol">!</span><span>{errorMsg}</span></div>}
      <GoogleAuthButton label="Masuk dengan Google" onError={setErrorMsg} disabled={loading} />
      <div className="auth-divider"><span>atau dengan email</span></div>
      <Input label="Alamat email" id="login-email" type="email" autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <Input label="Password" id="login-password" type="password" autoComplete="current-password" placeholder="Masukkan password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <div className="auth-link-row"><Link to="/forgot-password">Lupa password?</Link></div>
      <Button type="submit" className="auth-submit" disabled={loading}>{loading ? 'Sedang masuk…' : <>Masuk ke akun <Icon name="arrow" size={17} /></>}</Button>
    </form>
  </AuthLayout>;
}
