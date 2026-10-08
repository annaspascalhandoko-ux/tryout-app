import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../components/DashboardLayout';
import { Link } from 'react-router-dom';
import { Badge, Card, Icon } from '../components/ui';

export default function SiswaDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return <DashboardLayout role="siswa" name={profile?.nama} title="Beranda" onLogout={() => void handleLogout()}>
    <div className="dashboard-page student-page">
      <section className="welcome-banner student-welcome">
        <div className="welcome-copy"><Badge tone="primary"><Icon name="sparkle" size={13} /> RUANG BELAJAR SISWA</Badge><h2>Hai, {profile?.nama || 'Siswa'}! <span aria-hidden="true">✦</span></h2><p>Selamat datang di ruang belajarmu. Persiapkan diri untuk belajar dan berlatih dengan lebih terarah.</p><span className="welcome-link welcome-link-static">Perjalanan belajar dimulai di sini <Icon name="arrow" size={16} /></span></div>
        <div className="welcome-art student-art" aria-hidden="true"><div className="art-orbit art-orbit-one" /><div className="art-orbit art-orbit-two" /><div className="art-paper"><span /><span /><span /><b>✦</b></div><span className="art-star art-star-one">✦</span><span className="art-star art-star-two">✳</span></div>
      </section>

      <div className="section-heading student-heading"><div><span className="eyebrow">RUANG BELAJAR</span><h2>Siap untuk langkah berikutnya?</h2><p>Semua aktivitas persiapan tryout akan tersedia dari sini.</p></div></div>
      <section className="student-feature-grid">
        <Card className="student-feature-card"><span className="stat-icon stat-icon-blue"><Icon name="clipboard" size={21} /></span><Badge tone="success">Bisa dibuka</Badge><h3>Tryout tersedia di sini</h3><p>Lihat tryout yang sedang dibuka dan detail pengerjaannya.</p><Link className="inline-link" to="/siswa/tryout">Lihat tryout <Icon name="arrow" size={14} /></Link></Card>
        <Card className="student-feature-card"><span className="stat-icon stat-icon-violet"><Icon name="check" size={21} /></span><Badge tone="success">Bisa dibuka</Badge><h3>Hasil tryout</h3><p>Lihat hasil tryout yang sudah kamu kumpulkan.</p><Link className="inline-link" to="/siswa/hasil">Lihat hasil <Icon name="arrow" size={14} /></Link></Card>
      </section>
      <Card className="student-note"><span className="next-step-icon"><Icon name="sparkle" size={20} /></span><div><strong>Ruang belajar yang terus bertumbuh</strong><p>Guru akan menyiapkan mata pelajaran dan tryout untuk mendukung persiapanmu.</p></div></Card>
    </div>
  </DashboardLayout>;
}
