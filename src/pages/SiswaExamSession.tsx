import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card, EmptyState, Icon, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

type ExamSession = { id: number; tryout_id: number; started_at: string; status: string };
const logDatabaseError = (error: { code?: string; message: string; details?: string; hint?: string }) => {
  if (import.meta.env.DEV) console.error('[SiswaExamSession.load]', { code: error.code, message: error.message, details: error.details, hint: error.hint });
};

export default function SiswaExamSession() {
  const { id } = useParams();
  const { profile, user } = useAuth();
  const [session, setSession] = useState<ExamSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!user || !id || !/^\d+$/.test(id)) { setLoading(false); return; }
      const { data, error } = await supabase.from('exam_sessions')
        .select('id,tryout_id,started_at,status').eq('id', Number(id)).eq('student_id', user.id).maybeSingle();
      if (!active) return;
      if (error) logDatabaseError(error);
      setSession(error ? null : data as ExamSession | null);
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [id, user]);

  const startedAt = session ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(session.started_at)) : '';
  return <DashboardLayout role="siswa" name={profile?.nama} title="Sesi Try Out" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page student-tryout-page">
      <Link className="student-back-link" to="/siswa/tryout">← Kembali ke tryout</Link>
      {loading ? <LoadingState label="Memuat sesi…" /> : !session ? <Card><EmptyState icon="clipboard" title="Sesi tidak ditemukan" description="Sesi ini tidak ada atau bukan milik akunmu." /></Card> :
        <Card className="student-tryout-detail"><span className="stat-icon stat-icon-blue"><Icon name="clipboard" size={21} /></span>
          <h2>Sesi tryout sudah dibuat</h2><p className="tryout-description">Waktu mulai sudah tercatat. Halaman pengerjaan soal belum termasuk tahap ini.</p>
          <div className="student-period"><strong>Nomor sesi</strong><span>{session.id}</span></div>
          <div className="student-period"><strong>Waktu mulai</strong><span>{startedAt}</span></div>
          <div className="student-period"><strong>Status</strong><span>{session.status === 'in_progress' ? 'Sedang berlangsung' : session.status}</span></div>
        </Card>}
    </div>
  </DashboardLayout>;
}
