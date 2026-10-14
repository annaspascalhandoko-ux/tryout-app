import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Feedback, Input } from '../components/ui';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import './GuruSettings.css';

export default function GuruSettings() {
  const { profile, user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(profile?.nama ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => { setName(profile?.nama ?? ''); }, [profile?.nama]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.id) { setError('Sesi akun tidak ditemukan. Silakan masuk kembali.'); return; }
    const nextName = name.trim();
    if (!nextName) { setError('Nama lengkap wajib diisi.'); return; }

    setSaving(true);
    setError('');
    setNotice('');
    const { error: updateError } = await supabase.from('profiles').update({ nama: nextName }).eq('id', user.id);
    if (updateError) {
      setError('Perubahan nama belum dapat disimpan. Coba lagi.');
    } else {
      await refreshProfile();
      setNotice('Nama profil berhasil diperbarui.');
    }
    setSaving(false);
  };

  const handleLogout = async () => { await supabase.auth.signOut(); navigate('/login'); };

  return <DashboardLayout role="guru" name={profile?.nama} title="Pengaturan" onLogout={() => void handleLogout()}>
    <div className="dashboard-page guru-settings-page">
      <div className="guru-settings-heading"><span className="eyebrow">AKUN GURU</span><h2>Pengaturan akun</h2><p>Kelola informasi profil yang tampil di ruang kerja guru.</p></div>
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {error && <Feedback>{error}</Feedback>}
      <Card className="guru-settings-card">
        <div className="guru-settings-section-heading"><span className="guru-settings-avatar">{(profile?.nama?.trim().charAt(0) || 'G').toUpperCase()}</span><div><h3>Informasi profil</h3><p>Nama ini akan ditampilkan di dashboard dan area akun.</p></div></div>
        <form className="guru-settings-form" onSubmit={(event) => void handleSubmit(event)}>
          <Input label="Nama lengkap" id="guru-profile-name" type="text" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} autoComplete="name" required />
          <div className="guru-settings-readonly"><span>Email akun</span><strong>{user?.email || '—'}</strong><small>Email dikelola melalui akun autentikasi.</small></div>
          <div className="guru-settings-readonly"><span>Peran akun</span><strong>Guru</strong><small>Peran tidak dapat diubah dari pengaturan profil.</small></div>
          <div className="guru-settings-actions"><Button type="submit" disabled={saving || name.trim() === (profile?.nama ?? '')}>{saving ? 'Menyimpan…' : 'Simpan perubahan'}</Button></div>
        </form>
      </Card>
    </div>
  </DashboardLayout>;
}

