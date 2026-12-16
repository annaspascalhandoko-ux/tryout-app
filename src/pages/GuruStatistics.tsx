import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, EmptyState, Feedback, Icon, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import { predictQuestionDifficulty } from '../lib/question-difficulty-ml';
import './GuruStatistics.css';

type TryoutStatistics = {
  tryout_id: number;
  title: string;
  subject_name: string | null;
  duration: number;
  tryout_status: string;
  completed_count: number;
  graded_count: number;
  pending_grade_count: number;
  average_score: number | null;
  highest_score: number | null;
  lowest_score: number | null;
  manual_submit_count: number;
  auto_submit_count: number;
};
type StudentResult = {
  student_name: string;
  score: number | null;
  is_graded: boolean;
  status: 'submitted' | 'auto_submitted';
  started_at: string;
  submitted_at: string | null;
  duration: string | null;
};
type QuestionStatistics = {
  question_order: number;
  question_text: string;
  graded_session_count: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  success_percentage: number | null;
};

const dateTime = (value: string | null) => value ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
const scoreText = (value: number | null) => value === null ? '—' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Number(value));
const durationText = (value: string | null) => {
  if (!value) return '—';
  const match = value.match(/^(?:(\d+) days? )?(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/);
  if (!match) return value;
  const seconds = Number(match[1] ?? 0) * 86400 + Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]);
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)} jam ${Math.floor((seconds % 3600) / 60)} menit`;
  if (seconds >= 60) return `${Math.floor(seconds / 60)} menit`;
  return `${seconds} detik`;
};
const durationSeconds = (value: string | null) => {
  if (!value) return null;
  const match = value.match(/^(?:(\d+) days? )?(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/);
  if (!match) return null;
  return Number(match[1] ?? 0) * 86400 + Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]);
};
const difficultyInfo = (pct: number | null) => {
  if (pct === null) return null;
  if (pct >= 75) return { label: 'Mudah', tone: 'success' as const };
  if (pct >= 40) return { label: 'Sedang', tone: 'primary' as const };
  return { label: 'Sulit', tone: 'warning' as const };
};
const logDatabaseError = (context: string, error: { code?: string; message: string; details?: string; hint?: string }) => {
  if (import.meta.env.DEV) console.error(`[${context}]`, { code: error.code, message: error.message, details: error.details, hint: error.hint });
};

export default function GuruStatistics() {
  const { profile } = useAuth();
  const { tryoutId } = useParams();
  const navigate = useNavigate();
  const [statistics, setStatistics] = useState<TryoutStatistics[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [questions, setQuestions] = useState<QuestionStatistics[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [clusterFilter, setClusterFilter] = useState<'Semua' | 'Mudah' | 'Sedang' | 'Sulit'>('Semua');

  const loadStatistics = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: rpcError } = await supabase.rpc('get_guru_tryout_statistics');
    if (rpcError) {
      logDatabaseError('GuruStatistics.overview', rpcError);
      setStatistics([]);
      setError('Statistik tryout belum dapat dimuat. Coba lagi.');
    } else {
      setStatistics((data ?? []) as TryoutStatistics[]);
    }
    setLoading(false);
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setDetailError('');
    const [resultsResponse, questionsResponse] = await Promise.all([
      supabase.rpc('get_guru_tryout_results', { p_tryout_id: id }),
      supabase.rpc('get_guru_tryout_question_statistics', { p_tryout_id: id }),
    ]);
    if (resultsResponse.error || questionsResponse.error) {
      if (resultsResponse.error) logDatabaseError('GuruStatistics.results', resultsResponse.error);
      if (questionsResponse.error) logDatabaseError('GuruStatistics.questions', questionsResponse.error);
      setResults([]);
      setQuestions([]);
      setDetailError('Detail statistik tidak tersedia atau tryout ini bukan milik akun Guru ini.');
    } else {
      setResults((resultsResponse.data ?? []) as StudentResult[]);
      setQuestions((questionsResponse.data ?? []) as QuestionStatistics[]);
    }
    setDetailLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadStatistics();
    });
    return () => { active = false; };
  }, [loadStatistics]);

  const selectedId = tryoutId && /^\d+$/.test(tryoutId) ? Number(tryoutId) : null;
  const selected = useMemo(() => statistics.find((item) => item.tryout_id === selectedId) ?? null, [selectedId, statistics]);
  const distribution = useMemo(() => {
    const graded = results.filter((r) => r.is_graded && r.score !== null).map((r) => Number(r.score));
    if (!graded.length) return [];
    const maxScore = Math.max(100, ...graded);
    const step = maxScore / 5;
    const buckets = Array.from({ length: 5 }, (_, idx) => {
      const min = Math.round(idx * step);
      const max = Math.round((idx + 1) * step);
      return { label: `${min}–${max}`, count: 0 };
    });
    graded.forEach((score) => {
      const idx = Math.min(4, Math.floor((score / maxScore) * 5));
      buckets[idx].count += 1;
    });
    const peak = Math.max(1, ...buckets.map((b) => b.count));
    return buckets.map((b) => ({ ...b, pct: Math.round((b.count / peak) * 100) }));
  }, [results]);
  const mlDifficulty = useMemo(() => predictQuestionDifficulty(questions), [questions]);
  const clusterSummary = useMemo(() => {
    const levels: Array<'Mudah' | 'Sedang' | 'Sulit'> = ['Mudah', 'Sedang', 'Sulit'];
    return levels.map((level) => {
      const matched = questions.filter((q) => {
        const pred = mlDifficulty.get(q.question_order);
        const fallback = difficultyInfo(q.success_percentage);
        const label = pred ? pred.level : fallback?.label;
        return label === level;
      });
      const avg = matched.length
        ? Math.round(
            matched.reduce((sum, q) => sum + Number(q.success_percentage ?? 0), 0) / matched.length,
          )
        : 0;
      return { level, count: matched.length, avg };
    });
  }, [mlDifficulty, questions]);
  const filteredQuestions = useMemo(() => {
    if (clusterFilter === 'Semua') return questions;
    return questions.filter((q) => {
      const pred = mlDifficulty.get(q.question_order);
      const fallback = difficultyInfo(q.success_percentage);
      return (pred ? pred.level : fallback?.label) === clusterFilter;
    });
  }, [clusterFilter, mlDifficulty, questions]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setResults([]);
      setQuestions([]);
      setDetailError('');
      if (selectedId !== null) void loadDetail(selectedId);
      else setDetailLoading(false);
    });
    return () => { active = false; };
  }, [loadDetail, selectedId]);

  const handleLogout = async () => { await supabase.auth.signOut(); navigate('/login'); };

  return <DashboardLayout role="guru" name={profile?.nama} title="Statistik Tryout" onLogout={() => void handleLogout()}>
    <div className="dashboard-page guru-statistics-page">
      <div className="guru-statistics-heading">
        <div><span className="eyebrow">HASIL PESERTA</span><h2>{selected ? selected.title : 'Statistik tryout'}</h2><p>{selected ? `${selected.subject_name || 'Mata pelajaran'} · ${selected.duration} menit` : 'Pantau penyelesaian dan nilai dari paket tryout milikmu.'}</p></div>
        {selected && (
          <div className="guru-statistics-actions no-print">
            <Button type="button" variant="secondary" onClick={() => window.print()}><Icon name="clipboard" size={15} /> Cetak / PDF</Button>
            <Link className="button button-secondary" to="/guru/statistik">← Semua tryout</Link>
          </div>
        )}
      </div>

      {error && <Feedback>{error} <button type="button" onClick={() => void loadStatistics()}>Coba lagi</button></Feedback>}
      {loading ? <LoadingState label="Memuat statistik…" /> : !selectedId ? statistics.length === 0 ? <Card><EmptyState icon="clipboard" title="Belum ada paket tryout" description="Paket tryout yang kamu buat akan tampil di sini." action={<Link className="button button-primary" to="/guru/paket-tryout">Buka Paket Try Out</Link>} /></Card> : <>
        <div className="guru-statistics-list">{statistics.map((item) => <Card className="guru-statistics-package" key={item.tryout_id}>
          <div className="guru-statistics-package-copy"><Badge tone={item.tryout_status === 'published' ? 'success' : 'neutral'}>{item.tryout_status === 'published' ? 'Published' : item.tryout_status}</Badge><h3>{item.title}</h3><p>{item.subject_name || 'Mata pelajaran'} · {item.duration} menit</p></div>
          <div className="guru-statistics-package-metric"><strong>{item.completed_count}</strong><span>peserta selesai</span></div>
          <div className="guru-statistics-package-metric"><strong>{item.graded_count ? scoreText(item.average_score) : '—'}</strong><span>rata-rata nilai</span></div>
          <Link className="button button-secondary" to={`/guru/statistik/${item.tryout_id}`}>Lihat statistik</Link>
        </Card>)}</div>
      </> : detailLoading ? <LoadingState label="Memuat hasil peserta…" /> : detailError ? <Card><EmptyState icon="check" title="Statistik tidak tersedia" description={detailError} action={<Link className="button button-secondary" to="/guru/statistik">Kembali ke statistik</Link>} /></Card> : !selected ? <Card><EmptyState icon="clipboard" title="Tryout tidak ditemukan" description="Tryout tidak tersedia atau bukan milik akun Guru ini." action={<Link className="button button-secondary" to="/guru/statistik">Kembali ke statistik</Link>} /></Card> : <>
        <div className="guru-statistics-summary">
          <Card><span>Peserta selesai</span><strong>{selected.completed_count}</strong><small>{selected.pending_grade_count ? `${selected.pending_grade_count} menunggu penilaian` : 'Semua hasil sudah dinilai'}</small></Card>
          <Card><span>Rata-rata nilai</span><strong>{scoreText(selected.average_score)}</strong><small>{selected.graded_count} hasil dinilai</small></Card>
          <Card><span>Nilai tertinggi</span><strong>{scoreText(selected.highest_score)}</strong><small>Session yang sudah dinilai</small></Card>
          <Card><span>Nilai terendah</span><strong>{scoreText(selected.lowest_score)}</strong><small>Session yang sudah dinilai</small></Card>
          <Card><span>Submit manual</span><strong>{selected.manual_submit_count}</strong><small>Status submitted</small></Card>
          <Card><span>Auto-submit</span><strong>{selected.auto_submit_count}</strong><small>Status auto_submitted</small></Card>
        </div>

        {distribution.length > 0 && (
          <section className="guru-statistics-section">
            <div className="section-heading"><div><span className="eyebrow">SEBARAN NILAI</span><h2>Distribusi skor peserta</h2><p>Jumlah peserta pada masing-masing rentang nilai.</p></div></div>
            <Card className="guru-distribution-card">
              <div className="guru-distribution-bars" role="img" aria-label="Grafik distribusi nilai peserta">
                {distribution.map((bucket) => (
                  <div className="guru-dist-col" key={bucket.label}>
                    <span className="guru-dist-count">{bucket.count}</span>
                    <div className="guru-dist-track"><span style={{ height: `${Math.max(bucket.count ? 10 : 0, bucket.pct)}%` }} /></div>
                    <small>{bucket.label}</small>
                  </div>
                ))}
              </div>
            </Card>
          </section>
        )}

        <section className="guru-statistics-section"><div className="section-heading"><div><span className="eyebrow">PESERTA</span><h2>Hasil pengerjaan</h2><p>Session yang sudah dikumpulkan untuk tryout ini.</p></div></div>
          {results.length === 0 ? <Card><EmptyState icon="users" title="Belum ada peserta selesai" description="Hasil peserta akan muncul setelah tryout dikumpulkan." /></Card> : <Card className="guru-results-table-wrap"><table className="guru-results-table"><thead><tr><th>Peserta</th><th>Nilai</th><th>Status</th><th>Mulai</th><th>Selesai</th><th>Durasi</th><th>Indikator</th></tr></thead><tbody>{results.map((result, index) => {
            const secs = durationSeconds(result.duration);
            const isTooFast = secs !== null && secs < 30 && result.is_graded && Number(result.score ?? 0) > 0;
            return <tr key={`${result.student_name}-${result.started_at}-${index}`}><td>{result.student_name}</td><td>{result.is_graded ? scoreText(result.score) : <span className="guru-pending-score">Menunggu penilaian</span>}</td><td><Badge tone={result.status === 'auto_submitted' ? 'warning' : 'success'}>{result.status === 'auto_submitted' ? 'Auto-submit' : 'Manual'}</Badge></td><td>{dateTime(result.started_at)}</td><td>{dateTime(result.submitted_at)}</td><td>{durationText(result.duration)}</td><td>{isTooFast ? <Badge tone="warning">Sangat Cepat</Badge> : <Badge tone="neutral">Normal</Badge>}</td></tr>;
          })}</tbody></table></Card>}
        </section>

        <section className="guru-statistics-section"><div className="section-heading"><div><span className="eyebrow">ANALISIS SOAL</span><h2>Statistik &amp; kalibrasi kesulitan soal</h2><p>K-Means mengelompokkan pola keberhasilan dan jawaban kosong antarsoal dalam paket ini. Label menunjukkan tingkat kesulitan relatif terhadap soal lain.</p></div></div>
          {questions.length > 0 && <Card className="guru-ml-note"><strong>Pengelompokan Machine Learning · K-Means</strong><span>Model membandingkan persentase benar dan kosong. Diperlukan minimal 3 pola soal yang berbeda; jika datanya belum cukup, gunakan persentase keberhasilan sebagai acuan sementara.</span></Card>}
          {questions.length > 0 && (
            <>
              <div className="guru-ml-cluster-grid">
                {clusterSummary.map((c) => {
                  const tone = c.level === 'Mudah' ? 'success' : c.level === 'Sedang' ? 'primary' : 'warning';
                  const active = clusterFilter === c.level;
                  return (
                    <button
                      type="button"
                      key={c.level}
                      className={`guru-ml-cluster-card${active ? ' is-active' : ''}`}
                      onClick={() => setClusterFilter((prev) => (prev === c.level ? 'Semua' : c.level))}
                    >
                      <div className="guru-ml-cluster-head">
                        <Badge tone={tone}>{mlDifficulty.size > 0 ? `ML · ${c.level}` : c.level}</Badge>
                        <span>{c.count} soal</span>
                      </div>
                      <strong>Rata-rata benar {c.avg}%</strong>
                    </button>
                  );
                })}
              </div>
              <div className="guru-ml-filters" role="group" aria-label="Filter klaster kesulitan soal">
                {(['Semua', 'Mudah', 'Sedang', 'Sulit'] as const).map((level) => (
                  <button
                    type="button"
                    key={level}
                    className={`guru-ml-filter-btn${clusterFilter === level ? ' is-active' : ''}`}
                    onClick={() => setClusterFilter(level)}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </>
          )}
          {questions.length === 0 ? <Card><EmptyState icon="book" title="Belum ada data soal" description="Statistik soal tersedia setelah ada hasil yang dinilai." /></Card> : <div className="guru-question-statistics-list">{filteredQuestions.map((question) => {
            const diff = mlDifficulty.get(question.question_order) ?? difficultyInfo(question.success_percentage);
            return <Card className="guru-question-stat-card" key={question.question_order}>
            <div className="guru-question-stat-heading"><div className="guru-question-stat-badges"><Badge tone="primary">Soal {question.question_order}</Badge>{diff && <Badge tone={diff.tone}>{mlDifficulty.has(question.question_order) ? 'ML · ' : 'Acuan · '}{'level' in diff ? diff.level : diff.label}</Badge>}</div><span>{question.graded_session_count} hasil dinilai</span></div><p>{question.question_text}</p>
            <div className="guru-question-stat-counts"><span><strong>{question.correct_count}</strong> benar</span><span><strong>{question.wrong_count}</strong> salah</span><span><strong>{question.unanswered_count}</strong> kosong</span><strong className="guru-success-rate">{question.success_percentage === null ? '—' : `${scoreText(question.success_percentage)}%`}</strong></div>
            <div className="guru-success-track" role="img" aria-label={`Keberhasilan ${question.success_percentage ?? 0} persen`}><span style={{ width: `${Math.max(0, Math.min(100, Number(question.success_percentage ?? 0)))}%` }} /></div>
          </Card>;
          })}</div>}
        </section>
      </>}
    </div>
  </DashboardLayout>;
}
