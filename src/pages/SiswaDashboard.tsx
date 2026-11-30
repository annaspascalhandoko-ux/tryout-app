import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/auth-context';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Card, Icon } from '../components/ui';

type HistorySummary = {
  session_id: number;
  tryout_title: string;
  score: number;
};

type ActiveSession = {
  id: number;
  tryouts: { title: string } | null;
};

export default function SiswaDashboard() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [activeTryoutCount, setActiveTryoutCount] = useState<number | null>(null);
  const [completedCount, setCompletedCount] = useState<number | null>(null);
  const [latestScore, setLatestScore] = useState<number | null>(null);
  const [ongoingSession, setOngoingSession] = useState<ActiveSession | null>(null);

  const loadSummary = useCallback(async () => {
    if (!user?.id) return;
    const now = new Date().toISOString();
    const [tryoutsRes, historyRes, sessionRes] = await Promise.all([
      supabase
        .from('tryouts')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'published')
        .lte('start_at', now)
        .gte('end_at', now),
      supabase.rpc('get_student_exam_history'),
      supabase
        .from('exam_sessions')
        .select('id, tryouts(title)')
        .eq('student_id', user.id)
        .eq('status', 'in_progress')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (!tryoutsRes.error) setActiveTryoutCount(tryoutsRes.count ?? 0);
    if (!historyRes.error) {
      const history = (historyRes.data ?? []) as HistorySummary[];
      setCompletedCount(history.length);
      setLatestScore(history.length > 0 ? Number(history[0].score) : null);
    }
    if (!sessionRes.error && sessionRes.data) {
      setOngoingSession(sessionRes.data as unknown as ActiveSession);
    } else {
      setOngoingSession(null);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadSummary();
    });
    return () => { active = false; };
  }, [loadSummary]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return (
    <DashboardLayout role="siswa" name={profile?.nama} title="Beranda" onLogout={() => void handleLogout()}>
      <div className="dashboard-page student-page">
        <section className="welcome-banner student-welcome">
          <div className="welcome-copy">
            <Badge tone="primary">RUANG BELAJAR SISWA</Badge>
            <h2>Selamat datang, <span>{profile?.nama || 'Siswa'}</span></h2>
            <p>Pilih tryout yang sedang dibuka atau tinjau riwayat hasil pengerjaanmu sebelumnya.</p>
            <Link className="welcome-link" to="/siswa/tryout">Mulai kerjakan tryout <Icon name="arrow" size={16} /></Link>
          </div>
          <div className="welcome-meta-panel" aria-label="Ringkasan belajar">
            <div className="welcome-meta-tile"><span>Tryout Aktif</span><strong>{activeTryoutCount === null ? '—' : String(activeTryoutCount).padStart(2, '0')}</strong></div>
            <div className="welcome-meta-tile"><span>Selesai</span><strong>{completedCount === null ? '—' : String(completedCount).padStart(2, '0')}</strong></div>
          </div>
        </section>

        {ongoingSession && (
          <Card className="next-step-card">
            <span className="next-step-icon"><Icon name="clock" size={20} /></span>
            <div className="next-step-copy">
              <strong>Sesi ujian sedang berlangsung</strong>
              <p>{ongoingSession.tryouts?.title || 'Tryout'} masih terbuka. Lanjutkan pengerjaan sebelum waktu habis.</p>
            </div>
            <Link className="button button-primary" to={`/siswa/session/${ongoingSession.id}`}>Lanjutkan sesi <Icon name="arrow" size={15} /></Link>
          </Card>
        )}

        <div className="section-heading student-heading">
          <div><span className="eyebrow">RUANG BELAJAR</span><h2>Aktivitas &amp; persiapan</h2><p>Akses tryout aktif, pantau skor terakhir, dan kelola profil akunmu.</p></div>
        </div>
        <section className="student-feature-grid">
          <Card className="student-feature-card">
            <span className="stat-icon stat-icon-blue"><Icon name="clipboard" size={21} /></span>
            <Badge tone="success">{activeTryoutCount === null ? 'Tryout' : `${activeTryoutCount} tersedia`}</Badge>
            <h3>Tryout tersedia</h3>
            <p>Lihat daftar tryout yang sedang dibuka dan mulai sesi ujian berbatas waktu.</p>
            <Link className="inline-link" to="/siswa/tryout">Lihat tryout <Icon name="arrow" size={14} /></Link>
          </Card>
          <Card className="student-feature-card">
            <span className="stat-icon stat-icon-violet"><Icon name="check" size={21} /></span>
            <Badge tone="primary">{latestScore === null ? 'Belum ada skor' : `Skor terakhir: ${latestScore}`}</Badge>
            <h3>Hasil &amp; pembahasan</h3>
            <p>Tinjau riwayat skor, akurasi jawaban, dan pembahasan setiap butir soal.</p>
            <Link className="inline-link" to="/siswa/hasil">Lihat hasil <Icon name="arrow" size={14} /></Link>
          </Card>
        </section>
      </div>
    </DashboardLayout>
  );
}
