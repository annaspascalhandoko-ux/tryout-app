import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Feedback, Icon, Input } from '../components/ui';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 6) {
      setErrorMsg('Password baru minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui password. Pastikan tautan reset masih berlaku.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Atur password baru"
      description="Buat password baru yang aman untuk akun RuangUji milikmu."
      footer={<><Link to="/login">Kembali ke halaman masuk <Icon name="arrow" size={15} /></Link></>}
    >
      {done ? (
        <div className="auth-form">
          <Feedback tone="success">Password berhasil diperbarui. Kamu sekarang dapat masuk menggunakan password baru.</Feedback>
          <Button type="button" onClick={() => navigate('/login')}>Masuk ke akun <Icon name="arrow" size={16} /></Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
          {errorMsg && <div className="auth-error" role="alert"><span className="error-symbol">!</span><span>{errorMsg}</span></div>}
          <Input label="Password baru" id="reset-password" type="password" autoComplete="new-password" placeholder="Minimal 6 karakter" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          <Input label="Konfirmasi password baru" id="reset-password-confirm" type="password" autoComplete="new-password" placeholder="Ulangi password baru" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={6} />
          <Button type="submit" className="auth-submit" disabled={loading}>{loading ? 'Menyimpan…' : <>Simpan password baru <Icon name="arrow" size={17} /></>}</Button>
        </form>
      )}
    </AuthLayout>
  );
}
