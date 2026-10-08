import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Card, EmptyState, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import './SiswaResults.css';

type ExamResult = {
  session_id: number;
  tryout_id: number;
  tryout_title: string;
  subject_name: string | null;
  started_at: string;
  submitted_at: string;
  duration: string;
  status: 'submitted' | 'auto_submitted';
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  score: number;
};

const dateTime = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const formatDuration = (value: string) => {
  const match = value.match(/^(?:(\d+) days? )?(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/);
  if (!match) return value;
  const seconds = Number(match[1] ?? 0) * 86400 + Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]) + Number(`0.${match[5] ?? 0}`);
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)} jam ${Math.floor((seconds % 3600) / 60)} menit`;
  if (seconds >= 60) return `${Math.floor(seconds / 60)} menit`;
  return `${Math.round(seconds)} detik`;
};

export default function SiswaExamResult() {
  const { sessionId } = useParams();
  const { profile } = useAuth();
  const [result, setResult] = useState<ExamResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!sessionId || !/^\d+$/.test(sessionId)) {
      setResult(null);
      setError('Hasil tidak ditemukan atau belum tersedia.');
      setLoading(false);
      return;
    }
    const { data, error: rpcError } = await supabase.rpc('get_student_exam_result', { p_session_id: Number(sessionId) });
    if (rpcError) {
      if (import.meta.env.DEV) console.error('[SiswaExamResult.load]', { code: rpcError.code, message: rpcError.message, details: rpcError.details, hint: rpcError.hint });
      setError('Hasil belum dapat dimuat atau belum tersedia. Coba lagi.');
      setResult(null);
    } else {
      setError('');
      setResult(((data ?? []) as ExamResult[])[0] ?? null);
    }
    setLoading(false);
  }, [sessionId]);

  useEffect(() => { void load(); }, [load]);

  return <DashboardLayout role="siswa" name={profile?.nama} title="Hasil Tryout" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page results-page">
      <Link className="student-back-link" to="/siswa/hasil">← Kembali ke riwayat</Link>
      {loading ? <LoadingState label="Memuat hasil…" /> : error ? <Card><EmptyState icon="check" title="Hasil belum tersedia" description={error} action={<Link className="button button-secondary" to="/siswa/hasil">Kembali ke riwayat</Link>} /></Card> : !result ? <Card><EmptyState icon="check" title="Hasil belum tersedia" description="Hasil akan muncul setelah tryout dikumpulkan." action={<Link className="button button-secondary" to="/siswa/hasil">Kembali ke riwayat</Link>} /></Card> : <>
        <div className="results-heading"><div><span className="eyebrow">RINGKASAN PENGERJAAN</span><h2>{result.tryout_title}</h2><p>{result.subject_name || 'Mata pelajaran'} · Dikumpulkan {dateTime(result.submitted_at)}</p></div><Badge tone={result.status === 'auto_submitted' ? 'warning' : 'success'}>{result.status === 'auto_submitted' ? 'Dikumpulkan otomatis' : 'Dikumpulkan'}</Badge></div>
        <Card className="result-score-card"><span>Skor</span><strong>{Number(result.score)}</strong><small>dari {result.total_questions} soal</small></Card>
        <div className="result-stat-grid">
          <Card><span>Benar</span><strong>{result.correct_count}</strong></Card>
          <Card><span>Salah</span><strong>{result.wrong_count}</strong></Card>
          <Card><span>Belum dijawab</span><strong>{result.unanswered_count}</strong></Card>
        </div>
        <Card className="result-meta"><div><span>Mulai</span><strong>{dateTime(result.started_at)}</strong></div><div><span>Selesai</span><strong>{dateTime(result.submitted_at)}</strong></div><div><span>Waktu pengerjaan</span><strong>{formatDuration(result.duration)}</strong></div></Card>
      </>}
    </div>
  </DashboardLayout>;
}
