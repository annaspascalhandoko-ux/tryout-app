import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, EmptyState, Feedback, Icon, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';

type Tryout = {
  id: number;
  title: string;
  description: string | null;
  duration: number;
  start_at: string;
  end_at: string;
  subjects: { name: string } | null;
};
type Session = { id: number; started_at: string; status: string };
const formatDate = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const logDatabaseError = (context: string, error: { code?: string; message: string; details?: string; hint?: string }) => {
  if (import.meta.env.DEV) console.error(`[${context}]`, { code: error.code, message: error.message, details: error.details, hint: error.hint });
};

export default function SiswaTryoutDetail() {
  const { id } = useParams();
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [item, setItem] = useState<Tryout | null>(null);
  const [questionCount, setQuestionCount] = useState<number | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!id || !/^\d+$/.test(id)) { setLoading(false); return; }
    setLoading(true);
    const now = new Date().toISOString();
    const { data, error: loadError } = await supabase.from('tryouts')
      .select('id,title,description,duration,start_at,end_at,subjects(name)')
      .eq('id', Number(id)).eq('status', 'published').lte('start_at', now).gte('end_at', now).maybeSingle();
    if (loadError || !data) {
      if (loadError) logDatabaseError('SiswaTryoutDetail.loadTryout', loadError);
      setItem(null);
      setError(loadError ? 'Detail tryout belum dapat dimuat.' : 'Tryout ini tidak tersedia atau periodenya sudah berakhir.');
      setLoading(false);
      return;
    }
    const tryout = data as unknown as Tryout;
    setItem(tryout);
    const [{ data: count, error: countError }, { data: ownSession, error: sessionError }] = await Promise.all([
      supabase.rpc('get_student_tryout_question_count', { p_tryout_id: tryout.id }),
      user ? supabase.from('exam_sessions').select('id,started_at,status').eq('tryout_id', tryout.id).eq('student_id', user.id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    if (countError) {
      logDatabaseError(`SiswaTryoutDetail.count tryout=${tryout.id}`, countError);
      setError('Jumlah soal belum dapat dimuat. Coba muat ulang setelah akses database diperbarui.');
      setQuestionCount(null);
    } else setQuestionCount(Number(count ?? 0));
    if (sessionError) {
      logDatabaseError(`SiswaTryoutDetail.readSession tryout=${tryout.id}`, sessionError);
      setError('Sesi tryout belum dapat diperiksa. Coba muat ulang setelah akses database diperbarui.');
    }
    setSession(sessionError ? null : ownSession as Session | null);
    setLoading(false);
  }, [id, user]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => { active = false; };
  }, [load]);

  const start = async () => {
    if (!item || !user || starting) return;
    setStarting(true);
    setError('');
    const now = new Date().toISOString();
    const { data: stillAvailable, error: checkError } = await supabase.from('tryouts').select('id')
      .eq('id', item.id).eq('status', 'published').lte('start_at', now).gte('end_at', now).maybeSingle();
    if (checkError || !stillAvailable) {
      if (checkError) logDatabaseError(`SiswaTryoutDetail.checkAvailability tryout=${item.id}`, checkError);
      setError(checkError ? 'Tryout belum dapat diverifikasi. Coba lagi.' : 'Periode tryout sudah berakhir.');
      setStarting(false);
      if (!checkError) void load();
      return;
    }

    const { data: existing, error: existingError } = await supabase.from('exam_sessions').select('id,started_at,status')
      .eq('tryout_id', item.id).eq('student_id', user.id).maybeSingle();
    if (existingError) {
      logDatabaseError(`SiswaTryoutDetail.findSession tryout=${item.id}`, existingError);
      setError('Sesi tryout belum dapat diperiksa. Coba lagi.');
      setStarting(false);
      return;
    }
    if (existing) {
      setSession(existing as Session);
      setStarting(false);
      navigate(`/siswa/session/${existing.id}`);
      return;
    }

    const { data: created, error: insertError } = await supabase.from('exam_sessions')
      .insert({ tryout_id: item.id, student_id: user.id }).select('id,started_at,status').single();
    if (insertError?.code === '23505') {
      const { data: racedSession, error: racedSessionError } = await supabase.from('exam_sessions').select('id,started_at,status')
        .eq('tryout_id', item.id).eq('student_id', user.id).maybeSingle();
      if (racedSessionError) logDatabaseError(`SiswaTryoutDetail.readRacedSession tryout=${item.id}`, racedSessionError);
      if (racedSession && !racedSessionError) {
        setSession(racedSession as Session);
        navigate(`/siswa/session/${racedSession.id}`);
      } else setError('Sesi sudah tercatat tetapi belum dapat dimuat. Coba muat ulang halaman.');
    } else if (insertError) {
      logDatabaseError(`SiswaTryoutDetail.createSession tryout=${item.id}`, insertError);
      setError('Sesi belum dapat dibuat. Pastikan migration Stage 3A sudah diterapkan, lalu coba lagi.');
    }
    else if (created) {
      setSession(created as Session);
      navigate(`/siswa/session/${created.id}`);
    }
    setStarting(false);
  };

  return <DashboardLayout role="siswa" name={profile?.nama} title="Detail Tryout" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page student-tryout-page">
      <Link className="student-back-link" to="/siswa/tryout">← Kembali ke daftar tryout</Link>
      {loading ? <LoadingState label="Memuat detail tryout…" /> : !item ? <Card><EmptyState icon="clipboard" title="Tryout tidak tersedia" description={error || 'Tryout ini tidak tersedia.'} action={<Button variant="secondary" onClick={() => navigate('/siswa/tryout')}>Lihat tryout tersedia</Button>} /></Card> :
        <Card className="student-tryout-detail">
          <Badge tone="success">Tersedia</Badge><span className="tryout-subject"><Icon name="book" size={14} />{item.subjects?.name ?? 'Mata pelajaran'}</span>
          <h2>{item.title}</h2><p className="tryout-description">{item.description || 'Tidak ada deskripsi.'}</p>
          <div className="student-detail-facts"><div><span>Jumlah soal</span><strong>{questionCount === null ? 'Belum dapat dimuat' : `${questionCount} soal`}</strong></div><div><span>Durasi</span><strong>{item.duration} menit</strong></div></div>
          <div className="student-period"><strong>Periode tersedia</strong><span>{formatDate(item.start_at)} – {formatDate(item.end_at)}</span></div>
          {error && <Feedback>{error}</Feedback>}
          {session ? <Button onClick={() => navigate(`/siswa/session/${session.id}`)} disabled={starting}><Icon name="arrow" size={16} /> Lanjutkan sesi</Button> : <Button onClick={() => void start()} disabled={starting}>{starting ? 'Memulai…' : 'Mulai Try Out'} <Icon name="arrow" size={16} /></Button>}
        </Card>}
    </div>
  </DashboardLayout>;
}
