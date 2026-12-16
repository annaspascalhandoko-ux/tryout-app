import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Card, EmptyState, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import { predictNextScore } from '../lib/score-prediction-ml';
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
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => { active = false; };
  }, [load]);

  return <DashboardLayout role="siswa" name={profile?.nama} title="Riwayat Hasil" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page results-page">
      <div className="results-heading"><div><span className="eyebrow">HASIL TRYOUT</span><h2>Riwayat pengerjaan</h2><p>Tryout yang sudah kamu kumpulkan tersimpan di sini.</p></div></div>
      {error && <div className="feedback feedback-error" role="alert">{error} <button type="button" onClick={() => void load()}>Coba lagi</button></div>}
      {loading ? <LoadingState label="Memuat riwayat…" /> : items.length === 0 ? <Card><EmptyState icon="check" title="Belum ada hasil" description="Hasil akan muncul setelah kamu mengumpulkan tryout." action={<Link className="button button-primary" to="/siswa/tryout">Lihat tryout</Link>} /></Card> : <>
        {items.length >= 2 && (() => {
          const ordered = [...items].reverse().slice(-8);
          const peak = Math.max(100, ...ordered.map((x) => Number(x.score)));
          const prediction = predictNextScore(ordered.map((x) => Number(x.score)));
          const trendTone =
            prediction?.trend === 'Naik' ? 'success' : prediction?.trend === 'Turun' ? 'warning' : 'primary';
          const slopeSign = prediction && prediction.slope > 0 ? '+' : '';
          return (
            <Card className="history-trend-card">
              <div className="history-trend-head">
                <div><span className="eyebrow">PERKEMBANGAN</span><h3>Tren skor terakhir</h3></div>
                <span className="history-trend-meta">{ordered.length} tryout terakhir</span>
              </div>
              <div className="history-trend-bars" role="img" aria-label="Grafik tren skor siswa">
                {ordered.map((item) => {
                  const pct = Math.max(8, Math.round((Number(item.score) / peak) * 100));
                  return (
                    <div className="history-trend-col" key={item.session_id} title={`${item.tryout_title}: ${Number(item.score)}`}>
                      <strong>{Number(item.score)}</strong>
                      <div className="history-trend-track"><span style={{ height: `${pct}%` }} /></div>
                      <small>{item.tryout_title}</small>
                    </div>
                  );
                })}
                {prediction && (
                  <div className="history-trend-col is-prediction" title={`Prediksi berikutnya: ${prediction.predictedScore}`}>
                    <strong>{prediction.predictedScore}</strong>
                    <div className="history-trend-track">
                      <span style={{ height: `${Math.max(8, Math.round((prediction.predictedScore / peak) * 100))}%` }} />
                    </div>
                    <small>Prediksi ML</small>
                  </div>
                )}
              </div>
              {prediction && (
                <div className="history-ml-prediction">
                  <div className="history-ml-badges">
                    <Badge tone="primary">ML · Regresi Linear</Badge>
                    <Badge tone={trendTone}>
                      {prediction.trend === 'Naik'
                        ? 'Tren Naik'
                        : prediction.trend === 'Turun'
                          ? 'Perlu Perbaikan'
                          : 'Tren Stabil'}
                    </Badge>
                  </div>
                  <div className="history-ml-copy">
                    <p>
                      Proyeksi skor tryout berikutnya: <strong>{prediction.predictedScore}</strong>{' '}
                      <span>(laju {slopeSign}{prediction.slope} poin/sesi · R² = {prediction.rSquared})</span>
                    </p>
                  </div>
                </div>
              )}
            </Card>
          );
        })()}
        <div className="result-history-list">{items.map((item) => <Card className="result-history-card" key={item.session_id}>
        <div className="result-history-copy"><Badge tone={item.status === 'auto_submitted' ? 'warning' : 'success'}>{item.status === 'auto_submitted' ? 'Otomatis' : 'Selesai'}</Badge><h3>{item.tryout_title}</h3><p>{dateTime(item.submitted_at)} · {item.total_questions} soal</p></div>
        <div className="result-history-score"><span>Skor</span><strong>{Number(item.score)}</strong></div>
        <Link className="button button-secondary" to={`/siswa/hasil/${item.session_id}`}>Lihat hasil</Link>
      </Card>)}</div>
      </>}
    </div>
  </DashboardLayout>;
}
