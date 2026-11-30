import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Feedback, Icon, Input } from '../components/ui';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) throw error;
      setSent(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim tautan reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Lupa password"
      description="Masukkan alamat email akunmu untuk menerima tautan pemulihan password."
      footer={<>Ingat password kamu? <Link to="/login">Kembali masuk <Icon name="arrow" size={15} /></Link></>}
    >
      {sent ? (
        <div className="auth-form">
          <Feedback tone="success">
            Tautan reset password telah dikirim ke <strong>{email}</strong>. Periksa kotak masuk atau folder spam email kamu.
          </Feedback>
          <Link className="button button-secondary" to="/login">Kembali ke halaman masuk</Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
          {errorMsg && <div className="auth-error" role="alert"><span className="error-symbol">!</span><span>{errorMsg}</span></div>}
          <Input label="Alamat email" id="forgot-email" type="email" autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Button type="submit" className="auth-submit" disabled={loading}>{loading ? 'Mengirim tautan…' : <>Kirim tautan reset <Icon name="arrow" size={17} /></>}</Button>
        </form>
      )}
    </AuthLayout>
  );
}
