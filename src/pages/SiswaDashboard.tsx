import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/auth-context';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, Icon } from '../components/ui';
import { predictNextScore } from '../lib/score-prediction-ml';

type HistorySummary = {
  session_id: number;
  tryout_title: string;
  score: number;
};

type ActiveSession = {
  id: number;
  tryouts: { title: string } | null;
};

type TopicDiagnostic = {
  subject_id: number;
  subject_name: string;
  total_questions: number;
  correct_count: number;
  accuracy_pct: number;
  mastery_level: 'Kuat' | 'Cukup' | 'Perlu Penguatan';
};

type StudyPriority = {
  subject: string;
  focus: string;
  action_steps: string[];
};

type AiRecommendation = {
  summary: string;
  priorities: StudyPriority[];
};

export default function SiswaDashboard() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [activeTryoutCount, setActiveTryoutCount] = useState<number | null>(null);
  const [completedCount, setCompletedCount] = useState<number | null>(null);
  const [latestScore, setLatestScore] = useState<number | null>(null);
  const [ongoingSession, setOngoingSession] = useState<ActiveSession | null>(null);
  const [diagnostics, setDiagnostics] = useState<TopicDiagnostic[]>([]);
  const [aiPlan, setAiPlan] = useState<AiRecommendation | null>(null);
  const [aiNotice, setAiNotice] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [predictedScore, setPredictedScore] = useState<number | null>(null);
  const [targetScore, setTargetScore] = useState<number>(() => {
    const saved = typeof window !== 'undefined' && user?.id
      ? window.localStorage.getItem(`ruanguji_target_score_${user.id}`)
      : null;
    const parsed = saved ? Number(saved) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 80;
  });

  const updateTargetScore = (next: number) => {
    const clamped = Math.max(1, Math.min(100, Math.round(next)));
    setTargetScore(clamped);
    if (user?.id) {
      window.localStorage.setItem(`ruanguji_target_score_${user.id}`, String(clamped));
    }
  };

  const requestStudyRecommendation = async () => {
    if (diagnostics.length === 0) return;
    setAiLoading(true);
    setAiError('');
    setAiNotice('');

    try {
      const { data, error } = await supabase.functions.invoke('study-assistant', {
        body: {
          action: 'recommend_study',
          studentName: profile?.nama || 'Siswa',
          diagnostics,
        },
      });
      if (error) throw error;
      if (!data?.recommendation?.summary) {
        throw new Error(data?.error || 'Rekomendasi belajar AI tidak tersedia.');
      }
      setAiPlan(data.recommendation as AiRecommendation);
      if (data?.message) setAiNotice(String(data.message));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menyusun rekomendasi belajar AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const loadSummary = useCallback(async () => {
    if (!user?.id) return;
    const now = new Date().toISOString();
    const [tryoutsRes, historyRes, sessionRes, diagRes] = await Promise.all([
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
      supabase.rpc('get_student_topic_diagnostics'),
    ]);

    if (!tryoutsRes.error) setActiveTryoutCount(tryoutsRes.count ?? 0);
    if (!historyRes.error) {
      const history = (historyRes.data ?? []) as HistorySummary[];
      setCompletedCount(history.length);
      setLatestScore(history.length > 0 ? Number(history[0].score) : null);
      const pred = predictNextScore([...history].reverse().slice(-8).map((h) => Number(h.score)));
      setPredictedScore(pred ? pred.predictedScore : null);
    }
    if (!sessionRes.error && sessionRes.data) {
      setOngoingSession(sessionRes.data as unknown as ActiveSession);
    } else {
      setOngoingSession(null);
    }
    if (!diagRes.error) {
      setDiagnostics((diagRes.data ?? []) as TopicDiagnostic[]);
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

  const weakestTopic = diagnostics.find((item) => item.mastery_level === 'Perlu Penguatan') ?? diagnostics[0];

  return (
    <DashboardLayout role="siswa" name={profile?.nama} title="Beranda" onLogout={() => void handleLogout()}>
      <div className="dashboard-page student-page">
        <section className="welcome-banner student-welcome">
          <div className="welcome-copy">
            <Badge tone="primary">RUANG BELAJAR SISWA</Badge>
            <h2>Selamat datang, <span>{profile?.nama || 'Siswa'}</span></h2>
            <p>Pilih tryout yang sedang dibuka atau tinjau riwayat hasil serta pemetaan penguasaan materimu.</p>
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

        {diagnostics.length > 0 && (() => {
          const totalQ = diagnostics.reduce((s, d) => s + Number(d.total_questions), 0);
          const totalC = diagnostics.reduce((s, d) => s + Number(d.correct_count), 0);
          const overallAcc = totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0;
          const progressPct = Math.max(0, Math.min(100, Math.round((overallAcc / targetScore) * 100)));
          return (
            <Card className="target-score-card">
              <div className="target-score-head">
                <div>
                  <span className="eyebrow">TARGET BELAJAR</span>
                  <h3>Target akurasi pribadi: {targetScore}%</h3>
                  <p>
                    Akurasi keseluruhan saat ini <strong>{overallAcc}%</strong> ({totalC}/{totalQ} benar)
                    {predictedScore !== null ? ` · Proyeksi skor ML berikutnya: ${predictedScore}` : ''}
                  </p>
                </div>
                <label className="target-score-input">
                  <span>Ubah target</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={targetScore}
                    onChange={(e) => updateTargetScore(Number(e.target.value) || 80)}
                  />
                </label>
              </div>
              <div className="diagnostics-track" role="img" aria-label={`Progres target belajar ${progressPct}%`}>
                <span style={{ width: `${progressPct}%` }} />
              </div>
              <small className="target-score-foot">
                {overallAcc >= targetScore
                  ? 'Target tercapai! Tingkatkan targetmu untuk tantangan lebih tinggi.'
                  : `Kurang ${targetScore - overallAcc}% lagi untuk mencapai target.`}
              </small>
            </Card>
          );
        })()}

        {diagnostics.length > 0 && (
          <section className="diagnostics-section">
            <div className="section-heading student-heading diagnostics-heading-row">
              <div><span className="eyebrow">DIAGNOSTIK BELAJAR</span><h2>Pemetaan penguasaan materi</h2><p>Dihitung otomatis dari seluruh riwayat jawaban tryout yang sudah dinilai.</p></div>
              <Button type="button" variant="secondary" disabled={aiLoading} onClick={() => void requestStudyRecommendation()}>
                <Icon name="sparkle" size={15} />
                {aiLoading ? 'Menyusun rekomendasi…' : aiPlan ? 'Perbarui Rekomendasi AI' : 'Minta Rekomendasi Belajar AI'}
              </Button>
            </div>
            <Card className="diagnostics-card">
              {weakestTopic && (
                <div className="diagnostics-recommendation">
                  <Badge tone={weakestTopic.mastery_level === 'Kuat' ? 'success' : 'warning'}>
                    {weakestTopic.mastery_level === 'Kuat' ? 'Performa Baik' : 'Rekomendasi Fokus'}
                  </Badge>
                  <p>
                    {weakestTopic.mastery_level === 'Kuat'
                      ? `Penguasaan materimu sudah baik di seluruh topik (${weakestTopic.subject_name}: ${Number(weakestTopic.accuracy_pct)}%). Pertahankan latihan rutin!`
                      : `Fokus latihan berikutnya: tingkatkan penguasaan pada mata pelajaran ${weakestTopic.subject_name} (akurasi saat ini ${Number(weakestTopic.accuracy_pct)}%).`}
                  </p>
                </div>
              )}
              <div className="diagnostics-list">
                {diagnostics.map((item) => {
                  const pct = Math.max(0, Math.min(100, Number(item.accuracy_pct ?? 0)));
                  const tone = item.mastery_level === 'Kuat' ? 'success' : item.mastery_level === 'Cukup' ? 'primary' : 'warning';
                  return (
                    <div className="diagnostics-row" key={item.subject_id}>
                      <div className="diagnostics-row-head">
                        <strong>{item.subject_name}</strong>
                        <div className="diagnostics-row-meta">
                          <span>{item.correct_count}/{item.total_questions} benar · {pct}%</span>
                          <Badge tone={tone}>{item.mastery_level}</Badge>
                        </div>
                      </div>
                      <div className="diagnostics-track" role="img" aria-label={`Penguasaan ${item.subject_name} ${pct}%`}>
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {aiError && <p className="ai-plan-error" role="alert">{aiError}</p>}
              {aiPlan && (
                <div className="ai-study-plan">
                  <div className="ai-study-plan-head">
                    <strong><Icon name="sparkle" size={15} /> Rekomendasi Belajar AI</strong>
                    {aiNotice && <small>{aiNotice}</small>}
                  </div>
                  <p className="ai-study-summary">{aiPlan.summary}</p>
                  <div className="ai-study-priorities">
                    {aiPlan.priorities.map((item) => (
                      <div className="ai-priority-item" key={item.subject}>
                        <strong>{item.subject}</strong>
                        <p>{item.focus}</p>
                        {item.action_steps?.length > 0 && (
                          <ul>
                            {item.action_steps.map((step, i) => <li key={i}>{step}</li>)}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </section>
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
