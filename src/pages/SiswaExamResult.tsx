import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { MathText } from '../components/MathText';
import { Badge, Button, Card, EmptyState, Icon, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/auth-context';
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

type ReviewItem = {
  question_id: number;
  question_order: number;
  question_text: string;
  options: Record<string, string>;
  correct_key: string;
  student_answer: string | null;
  is_correct: boolean;
  weight: number;
  explanation: string | null;
};

type RankInfo = {
  rank: number;
  total_participants: number;
  average_score: number | null;
};

type LeaderboardEntry = {
  rank: number;
  student_name: string;
  score: number;
  is_self: boolean;
};

type AiExplanationState = {
  loading: boolean;
  text?: string;
  notice?: string;
  error?: string;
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
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [images, setImages] = useState<Record<number, string>>({});
  const [rankInfo, setRankInfo] = useState<RankInfo | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [aiExplanations, setAiExplanations] = useState<Record<number, AiExplanationState>>({});

  const requestAiExplanation = async (item: ReviewItem) => {
    setAiExplanations((prev) => ({
      ...prev,
      [item.question_id]: { ...prev[item.question_id], loading: true, error: '' },
    }));

    try {
      const { data, error: fnError } = await supabase.functions.invoke('study-assistant', {
        body: {
          action: 'explain_question',
          subjectName: result?.subject_name || 'Umum',
          questionText: item.question_text,
          options: item.options,
          correctKey: item.correct_key,
          studentAnswer: item.student_answer,
          existingExplanation: item.explanation,
        },
      });
      if (fnError) throw fnError;
      if (!data?.explanation) throw new Error(data?.error || 'Penjelasan AI tidak tersedia.');

      setAiExplanations((prev) => ({
        ...prev,
        [item.question_id]: {
          loading: false,
          text: String(data.explanation),
          notice: data?.message ? String(data.message) : undefined,
        },
      }));
    } catch (err) {
      setAiExplanations((prev) => ({
        ...prev,
        [item.question_id]: {
          ...prev[item.question_id],
          loading: false,
          error: err instanceof Error ? err.message : 'Gagal memuat pembahasan AI.',
        },
      }));
    }
  };

  const load = useCallback(async () => {
    if (!sessionId || !/^\d+$/.test(sessionId)) {
      setResult(null);
      setReview([]);
      setError('Hasil tidak ditemukan atau belum tersedia.');
      setLoading(false);
      return;
    }
    const id = Number(sessionId);
    const [resultRes, reviewRes, imagesRes, rankRes, lbRes] = await Promise.all([
      supabase.rpc('get_student_exam_result', { p_session_id: id }),
      supabase.rpc('get_student_exam_review', { p_session_id: id }),
      supabase.rpc('get_student_question_images', { p_session_id: id }),
      supabase.rpc('get_student_exam_rank', { p_session_id: id }),
      supabase.rpc('get_student_exam_leaderboard', { p_session_id: id }),
    ]);
    if (resultRes.error) {
      if (import.meta.env.DEV) console.error('[SiswaExamResult.load]', { code: resultRes.error.code, message: resultRes.error.message });
      setError('Hasil belum dapat dimuat atau belum tersedia. Coba lagi.');
      setResult(null);
      setReview([]);
      setImages({});
      setRankInfo(null);
      setLeaderboard([]);
    } else {
      setError('');
      setResult(((resultRes.data ?? []) as ExamResult[])[0] ?? null);
      setReview(reviewRes.error ? [] : ((reviewRes.data ?? []) as ReviewItem[]));
      const imageRows = imagesRes.error ? [] : ((imagesRes.data ?? []) as Array<{ question_id: number; image_url: string }>);
      setImages(Object.fromEntries(imageRows.map((row) => [row.question_id, row.image_url])));
      setRankInfo(rankRes.error ? null : (((rankRes.data ?? []) as RankInfo[])[0] ?? null));
      setLeaderboard(lbRes.error ? [] : ((lbRes.data ?? []) as LeaderboardEntry[]));
    }
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => { active = false; };
  }, [load]);

  return (
    <DashboardLayout role="siswa" name={profile?.nama} title="Hasil Tryout" onLogout={() => void supabase.auth.signOut()}>
      <div className="dashboard-page results-page">
        <Link className="student-back-link" to="/siswa/hasil">← Kembali ke riwayat</Link>
        {loading ? <LoadingState label="Memuat hasil…" /> : error ? <Card><EmptyState icon="check" title="Hasil belum tersedia" description={error} action={<Link className="button button-secondary" to="/siswa/hasil">Kembali ke riwayat</Link>} /></Card> : !result ? <Card><EmptyState icon="check" title="Hasil belum tersedia" description="Hasil akan muncul setelah tryout dikumpulkan." action={<Link className="button button-secondary" to="/siswa/hasil">Kembali ke riwayat</Link>} /></Card> : <>
          <div className="results-heading">
            <div><span className="eyebrow">RINGKASAN PENGERJAAN</span><h2>{result.tryout_title}</h2><p>{result.subject_name || 'Mata pelajaran'} · Dikumpulkan {dateTime(result.submitted_at)}</p></div>
            <div className="results-heading-actions">
              <Badge tone={result.status === 'auto_submitted' ? 'warning' : 'success'}>{result.status === 'auto_submitted' ? 'Dikumpulkan otomatis' : 'Dikumpulkan'}</Badge>
              <Button type="button" variant="secondary" className="no-print" onClick={() => window.print()}><Icon name="clipboard" size={15} /> Cetak / PDF</Button>
            </div>
          </div>
          <Card className="result-score-card">
            <span>Skor Akhir</span>
            <strong>{Number(result.score)}</strong>
            <small>dari {result.total_questions} soal · Akurasi {result.total_questions ? Math.round((result.correct_count / result.total_questions) * 100) : 0}%</small>
            {rankInfo && rankInfo.total_participants > 0 && (
              <small>Peringkat #{rankInfo.rank} dari {rankInfo.total_participants} peserta{rankInfo.average_score !== null ? ` · Rata-rata ${Number(rankInfo.average_score)}` : ''}</small>
            )}
            {(() => {
              const acc = result.total_questions ? Math.round((result.correct_count / result.total_questions) * 100) : 0;
              const achievements: string[] = [];
              if (acc === 100) achievements.push('Akurasi Sempurna 100%');
              else if (acc >= 80) achievements.push('Akurasi Tinggi');
              if (rankInfo && rankInfo.rank === 1 && rankInfo.total_participants >= 1) achievements.push('Peringkat #1');
              else if (rankInfo && rankInfo.rank <= 3 && rankInfo.total_participants >= 3) achievements.push('Peringkat 3 Besar');
              if (!achievements.length) return null;
              return (
                <div className="result-achievements" aria-label="Pencapaian">
                  {achievements.map((label) => <Badge key={label} tone="success"><Icon name="check" size={12} /> {label}</Badge>)}
                </div>
              );
            })()}
          </Card>
          <div className="result-stat-grid">
            <Card><span>Benar</span><strong>{result.correct_count}</strong></Card>
            <Card><span>Salah</span><strong>{result.wrong_count}</strong></Card>
            <Card><span>Belum dijawab</span><strong>{result.unanswered_count}</strong></Card>
          </div>
          <Card className="result-meta"><div><span>Mulai</span><strong>{dateTime(result.started_at)}</strong></div><div><span>Selesai</span><strong>{dateTime(result.submitted_at)}</strong></div><div><span>Waktu pengerjaan</span><strong>{formatDuration(result.duration)}</strong></div></Card>

          {leaderboard.length > 0 && (
            <Card className="result-leaderboard-card">
              <div className="result-leaderboard-head">
                <div>
                  <span className="eyebrow">PAPAN PERINGKAT</span>
                  <h3>Top {leaderboard.length} peserta terbaik</h3>
                </div>
              </div>
              <div className="result-leaderboard-list">
                {leaderboard.map((entry, idx) => (
                  <div className={`result-leaderboard-row${entry.is_self ? ' is-self' : ''}`} key={`${entry.student_name}-${idx}`}>
                    <span className="result-lb-rank">#{entry.rank}</span>
                    <span className="result-lb-name">
                      {entry.student_name}
                      {entry.is_self && <Badge tone="success">Kamu</Badge>}
                    </span>
                    <strong className="result-lb-score">{Number(entry.score)}</strong>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {review.length > 0 && (
            <section className="result-review-section">
              <div className="section-heading"><div><span className="eyebrow">EVALUASI BUTIR SOAL</span><h2>Pembahasan &amp; kunci jawaban</h2><p>Bandingkan jawabanmu dengan kunci jawaban yang benar.</p></div></div>
              <div className="result-review-list">
                {review.map((item) => (
                  <Card className="result-review-card" key={item.question_id}>
                    <div className="result-review-head">
                      <span className="question-number">SOAL {String(item.question_order).padStart(2, '0')} · BOBOT {item.weight}</span>
                      <Badge tone={!item.student_answer ? 'neutral' : item.is_correct ? 'success' : 'warning'}>
                        {!item.student_answer ? 'Tidak dijawab' : item.is_correct ? 'Benar' : 'Salah'}
                      </Badge>
                    </div>
                    <h3 className="result-review-question"><MathText text={item.question_text} /></h3>
                    {images[item.question_id] && <img src={images[item.question_id]} alt={`Ilustrasi soal ${item.question_order}`} className="question-image" />}
                    <div className="question-options">
                      {(['A', 'B', 'C', 'D'] as const).map((key) => {
                        const isCorrectKey = item.correct_key === key;
                        const isStudentChoice = item.student_answer === key;
                        return (
                          <div
                            key={key}
                            className={`question-option${isCorrectKey ? ' is-correct' : ''}${isStudentChoice && !isCorrectKey ? ' is-wrong-choice' : ''}`}
                          >
                            <span className="question-option-key">{key}</span>
                            <span><MathText text={item.options?.[key] ?? '—'} /></span>
                            {isCorrectKey && <span className="correct-mark"><Icon name="check" size={13} /> Kunci</span>}
                            {isStudentChoice && !isCorrectKey && <span className="wrong-mark">Jawabanmu</span>}
                          </div>
                        );
                      })}
                    </div>
                    {item.explanation && (
                      <div className="result-explanation">
                        <strong>Pembahasan</strong>
                        <p><MathText text={item.explanation} /></p>
                      </div>
                    )}
                    <div className="ai-explain-block no-print">
                      <Button
                        type="button"
                        variant="secondary"
                        className="ai-explain-btn"
                        disabled={Boolean(aiExplanations[item.question_id]?.loading)}
                        onClick={() => void requestAiExplanation(item)}
                      >
                        <Icon name="sparkle" size={14} />
                        {aiExplanations[item.question_id]?.loading
                          ? 'Menyusun pembahasan AI…'
                          : aiExplanations[item.question_id]?.text
                            ? 'Perbarui Pembahasan AI'
                            : 'Jelaskan dengan AI'}
                      </Button>
                      {aiExplanations[item.question_id]?.error && (
                        <p className="ai-explain-error" role="alert">{aiExplanations[item.question_id]?.error}</p>
                      )}
                      {aiExplanations[item.question_id]?.text && (
                        <div className="result-explanation result-explanation-ai">
                          <strong><Icon name="sparkle" size={14} /> Penjelasan Tutor AI</strong>
                          {aiExplanations[item.question_id]?.notice && (
                            <small className="ai-fallback-note">{aiExplanations[item.question_id]?.notice}</small>
                          )}
                          <div className="ai-explain-copy">
                            {aiExplanations[item.question_id]!.text!.split('\n\n').map((para, idx) => (
                              <p key={idx}><MathText text={para} /></p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </>}
      </div>
    </DashboardLayout>
  );
}
