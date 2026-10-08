import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Card, EmptyState, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import './SiswaResults.css';

type HistoryItem = {
  session_id: number;
  tryout_id: number;
  tryout_title: string;
  submitted_at: string;
  status: 'submitted' | 'auto_submitted';
  score: number;
  total_questions: number;
};

const dateTime = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function SiswaExamHistory() {
  const { profile } = useAuth();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc('get_student_exam_history');
    if (rpcError) {
      if (import.meta.env.DEV) console.error('[SiswaExamHistory.load]', { code: rpcError.code, message: rpcError.message, details: rpcError.details, hint: rpcError.hint });
      setError('Riwayat hasil belum dapat dimuat. Coba lagi.');
      setItems([]);
    } else {
      setError('');
      setItems((data ?? []) as HistoryItem[]);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <DashboardLayout role="siswa" name={profile?.nama} title="Riwayat Hasil" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page results-page">
      <div className="results-heading"><div><span className="eyebrow">HASIL TRYOUT</span><h2>Riwayat pengerjaan</h2><p>Tryout yang sudah kamu kumpulkan tersimpan di sini.</p></div></div>
      {error && <div className="feedback feedback-error" role="alert">{error} <button type="button" onClick={() => void load()}>Coba lagi</button></div>}
      {loading ? <LoadingState label="Memuat riwayat…" /> : items.length === 0 ? <Card><EmptyState icon="check" title="Belum ada hasil" description="Hasil akan muncul setelah kamu mengumpulkan tryout." action={<Link className="button button-primary" to="/siswa/tryout">Lihat tryout</Link>} /></Card> : <div className="result-history-list">{items.map((item) => <Card className="result-history-card" key={item.session_id}>
        <div className="result-history-copy"><Badge tone={item.status === 'auto_submitted' ? 'warning' : 'success'}>{item.status === 'auto_submitted' ? 'Otomatis' : 'Selesai'}</Badge><h3>{item.tryout_title}</h3><p>{dateTime(item.submitted_at)} · {item.total_questions} soal</p></div>
        <div className="result-history-score"><span>Skor</span><strong>{Number(item.score)}</strong></div>
        <Link className="button button-secondary" to={`/siswa/hasil/${item.session_id}`}>Lihat hasil</Link>
      </Card>)}</div>}
    </div>
  </DashboardLayout>;
}
