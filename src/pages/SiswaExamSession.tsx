import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { MathText } from '../components/MathText';
import { Button, Card, ConfirmModal, EmptyState, Feedback, Icon, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/auth-context';
import { useTheme } from '../lib/theme';
import { supabase } from '../lib/supabase';
import './SiswaExamSession.css';

type ExamSession = {
  id: number;
  tryout_id: number;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
};
type SessionSnapshot = ExamSession & { server_now: string };
type Question = { question_id: number; question_text: string; options: Record<string, string>; question_order: number };
type Answer = { question_id: number; student_answer: string | null };
type AnswerState = Record<number, string>;
type SaveState = Record<number, 'saving' | 'saved' | 'error'>;

const logDatabaseError = (context: string, error: { code?: string; message: string; details?: string; hint?: string }) => {
  if (import.meta.env.DEV) console.error(`[${context}] ${JSON.stringify({ code: error.code, message: error.message, details: error.details, hint: error.hint })}`);
};

const formatCountdown = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainder = safeSeconds % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':');
};

export default function SiswaExamSession() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [session, setSession] = useState<ExamSession | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<AnswerState>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>(() => {
    try {
      const raw = id ? localStorage.getItem(`ruanguji:flags:${id}`) : null;
      return raw ? (JSON.parse(raw) as Record<number, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [images, setImages] = useState<Record<number, string>>({});
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [saveStates, setSaveStates] = useState<SaveState>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState('');
  const saveQueues = useRef(new Map<number, Promise<boolean>>());
  const deadlineMonotonic = useRef(0);
  const finalizingRef = useRef(false);
  const autoSubmitAttempted = useRef(false);

  const finalizeSession = useCallback(async (sessionId: number) => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setFinalizing(true);
    setError('');
    const { data, error: finalizeError } = await supabase.rpc('finalize_student_exam_session', { p_session_id: sessionId });
    if (finalizeError || (data !== 'submitted' && data !== 'auto_submitted')) {
      if (finalizeError) logDatabaseError(`SiswaExamSession.finalize session=${sessionId}`, finalizeError);
      setError('Try out belum dapat dikumpulkan. Periksa koneksi lalu coba lagi.');
      finalizingRef.current = false;
      setFinalizing(false);
      return;
    }
    setSession((previous) => previous ? { ...previous, status: data } : previous);
    setQuestions([]);
    setRemainingSeconds(0);
    navigate(`/siswa/hasil/${sessionId}`, { replace: true });
    finalizingRef.current = false;
    setFinalizing(false);
  }, [navigate]);

  const load = useCallback(async () => {
    if (!user || !id || !/^\d+$/.test(id)) { setLoading(false); return; }
    setLoading(true);
    setError('');
    setSession(null);
    setQuestions([]);
    setAnswers({});
    setSaveStates({});
    saveQueues.current.clear();
    autoSubmitAttempted.current = false;
    deadlineMonotonic.current = 0;

    const snapshotRequestStartedAt = performance.now();
    const { data: snapshotData, error: sessionError } = await supabase.rpc('get_student_exam_session', { p_session_id: Number(id) });
    const snapshotRequestElapsedMs = performance.now() - snapshotRequestStartedAt;
    if (sessionError) logDatabaseError(`SiswaExamSession.loadSession session=${id}`, sessionError);
    const snapshot = ((snapshotData ?? []) as SessionSnapshot[])[0];
    if (sessionError || !snapshot) {
      setError(sessionError ? 'Sesi belum dapat dimuat. Coba muat ulang.' : 'Sesi tidak ditemukan atau bukan milik akunmu.');
      setLoading(false);
      return;
    }

    const { server_now: serverNow, ...sessionData } = snapshot;
    setSession(sessionData);
    if (sessionData.status !== 'in_progress') {
      setLoading(false);
      return;
    }

    // server_now is captured in Postgres before the response reaches this page.
    // Subtract the full RPC round-trip so network latency can never extend the
    // timer shown to the student after a load or refresh.
    const remainingMs = Date.parse(sessionData.expires_at) - Date.parse(serverNow) - snapshotRequestElapsedMs;
    if (remainingMs <= 0) {
      autoSubmitAttempted.current = true;
      await finalizeSession(sessionData.id);
      setLoading(false);
      return;
    }
    deadlineMonotonic.current = performance.now() + remainingMs;
    setRemainingSeconds(Math.ceil(remainingMs / 1000));

    const [{ data: questionData, error: questionError }, { data: answerData, error: answerError }, { data: tryoutMeta }, { data: imageData }] = await Promise.all([
      supabase.rpc('get_student_exam_questions', { p_session_id: sessionData.id }),
      supabase.from('answers').select('question_id,student_answer').eq('session_id', sessionData.id),
      supabase.from('tryouts').select('shuffle_questions').eq('id', sessionData.tryout_id).maybeSingle(),
      supabase.rpc('get_student_question_images', { p_session_id: sessionData.id }),
    ]);
    if (questionError) logDatabaseError(`SiswaExamSession.loadQuestions session=${sessionData.id}`, questionError);
    if (answerError) logDatabaseError(`SiswaExamSession.loadAnswers session=${sessionData.id}`, answerError);
    if (questionError || answerError) {
      setError('Soal atau jawaban belum dapat dimuat. Coba muat ulang halaman.');
      setLoading(false);
      return;
    }

    const rawQuestions = (questionData ?? []) as Question[];
    const shouldShuffle = Boolean((tryoutMeta as { shuffle_questions?: boolean } | null)?.shuffle_questions);
    const loadedQuestions = shouldShuffle
      ? [...rawQuestions].sort((a, b) => {
          const ha = ((sessionData.id * 2654435761 + a.question_id * 1597334677) >>> 0) % 1000003;
          const hb = ((sessionData.id * 2654435761 + b.question_id * 1597334677) >>> 0) % 1000003;
          return ha - hb;
        })
      : rawQuestions;
    if (loadedQuestions.length === 0) {
      // The deadline may have passed between reading session metadata and the
      // questions RPC. Let the database finalize it before showing the page.
      const { data: refreshedData, error: refreshedError } = await supabase.rpc('get_student_exam_session', { p_session_id: sessionData.id });
      const refreshed = ((refreshedData ?? []) as SessionSnapshot[])[0];
      if (refreshedError) logDatabaseError(`SiswaExamSession.refreshSession session=${sessionData.id}`, refreshedError);
      if (refreshed && Date.parse(refreshed.expires_at) <= Date.parse(refreshed.server_now)) {
        autoSubmitAttempted.current = true;
        setLoading(false);
        await finalizeSession(sessionData.id);
        return;
      }
    }
    setQuestions(loadedQuestions);
    const imageRows = (imageData ?? []) as Array<{ question_id: number; image_url: string }>;
    setImages(Object.fromEntries(imageRows.map((row) => [row.question_id, row.image_url])));
    setAnswers(Object.fromEntries(((answerData ?? []) as Answer[]).filter((answer) => answer.student_answer).map((answer) => [answer.question_id, answer.student_answer as string])));
    setCurrentIndex(0);
    setLoading(false);
  }, [finalizeSession, id, user]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!session || session.status !== 'in_progress' || deadlineMonotonic.current <= 0) return;
    const tick = () => {
      const nextRemaining = Math.max(0, Math.ceil((deadlineMonotonic.current - performance.now()) / 1000));
      setRemainingSeconds(nextRemaining);
      if (nextRemaining === 0 && !autoSubmitAttempted.current) {
        autoSubmitAttempted.current = true;
        void finalizeSession(session.id);
      }
    };
    const interval = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(interval);
  }, [finalizeSession, session]);

  const persistPending = (sessionId: number, questionId: number, choice: string | null) => {
    try {
      const key = `ruanguji:pending:${sessionId}`;
      const raw = localStorage.getItem(key);
      const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      if (choice === null) delete map[String(questionId)];
      else map[String(questionId)] = choice;
      if (Object.keys(map).length === 0) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  };

  const flushPendingAnswers = useCallback(async (sessionId: number): Promise<boolean> => {
    let map: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(`ruanguji:pending:${sessionId}`);
      map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return true;
    }
    const entries = Object.entries(map);
    if (!entries.length) return true;
    let allOk = true;
    for (const [qIdStr, choice] of entries) {
      const qId = Number(qIdStr);
      const { error: retryErr } = await supabase.rpc('save_student_exam_answer', {
        p_session_id: sessionId,
        p_question_id: qId,
        p_student_answer: choice,
      });
      if (retryErr) {
        allOk = false;
      } else {
        persistPending(sessionId, qId, null);
        setSaveStates((prev) => ({ ...prev, [qId]: 'saved' }));
      }
    }
    return allOk;
  }, []);

  useEffect(() => {
    if (!session || session.status !== 'in_progress') return;
    const handleOnline = () => { void flushPendingAnswers(session.id); };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setTabSwitchCount((c) => c + 1);
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushPendingAnswers, session]);

  const saveAnswer = (question: Question, choice: string) => {
    if (!session || session.status !== 'in_progress' || remainingSeconds <= 0 || finalizing) return;
    setAnswers((previous) => ({ ...previous, [question.question_id]: choice }));
    setSaveStates((previous) => ({ ...previous, [question.question_id]: 'saving' }));
    const prior = saveQueues.current.get(question.question_id) ?? Promise.resolve(true);
    const next = prior.catch(() => false).then(async () => {
      const { error: saveError } = await supabase.rpc('save_student_exam_answer', {
        p_session_id: session.id,
        p_question_id: question.question_id,
        p_student_answer: choice,
      });
      if (saveError) {
        logDatabaseError(`SiswaExamSession.saveAnswer session=${session.id} question=${question.question_id}`, saveError);
        persistPending(session.id, question.question_id, choice);
        setSaveStates((previous) => ({ ...previous, [question.question_id]: 'error' }));
        return false;
      }
      persistPending(session.id, question.question_id, null);
      setSaveStates((previous) => ({ ...previous, [question.question_id]: 'saved' }));
      return true;
    });
    saveQueues.current.set(question.question_id, next);
  };

  const submit = async () => {
    if (!session || session.status !== 'in_progress' || finalizing) return;
    const allAnswersSaved = await Promise.all([...saveQueues.current.values()]);
    const pendingFlushed = await flushPendingAnswers(session.id);
    if (allAnswersSaved.some((saved) => !saved) || !pendingFlushed) {
      setError('Ada jawaban yang belum tersimpan. Periksa koneksi dan coba kembali sebelum mengumpulkan.');
      return;
    }
    setConfirmSubmitOpen(true);
  };

  const confirmFinalize = async () => {
    if (!session || session.status !== 'in_progress' || finalizing) return;
    setConfirmSubmitOpen(false);
    await finalizeSession(session.id);
  };

  const toggleFlag = (questionId: number) => {
    setFlagged((previous) => {
      const next = { ...previous, [questionId]: !previous[questionId] };
      if (!next[questionId]) delete next[questionId];
      try {
        if (id) localStorage.setItem(`ruanguji:flags:${id}`, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const currentQuestion = questions[currentIndex];
  const answeredCount = questions.reduce((count, question) => count + (answers[question.question_id] ? 1 : 0), 0);
  const flaggedCount = questions.reduce((count, question) => count + (flagged[question.question_id] ? 1 : 0), 0);
  const unansweredCount = questions.length - answeredCount;
  const saveState = currentQuestion ? saveStates[currentQuestion.question_id] : undefined;
  const urgent = remainingSeconds <= 300;

  useEffect(() => {
    if (!session || session.status !== 'in_progress' || !currentQuestion || confirmSubmitOpen || finalizing || remainingSeconds <= 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setCurrentIndex((index) => Math.max(0, index - 1));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setCurrentIndex((index) => Math.min(questions.length - 1, index + 1));
      } else {
        const upper = event.key.toUpperCase();
        if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D') {
          event.preventDefault();
          saveAnswer(currentQuestion, upper);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (!loading && session && session.status === 'in_progress' && !error && questions.length > 0) {
    return (
      <div className="exam-focus-shell">
        <header className="exam-focus-header">
          <div className="exam-focus-brand">
            <Link className="student-back-link" to="/siswa/tryout">← Keluar sesi</Link>
            <span className="exam-focus-divider" aria-hidden="true">|</span>
            <strong>RuangUji · Mode Ujian</strong>
          </div>
          <div className="exam-session-actions">
            <Button variant="ghost" className="theme-toggle-button" onClick={toggleTheme} title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'} aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
            </Button>
            <div className={`exam-countdown${urgent ? ' is-urgent' : ''}`} aria-label={`Waktu tersisa ${formatCountdown(remainingSeconds)}`}>
              <span>Waktu tersisa</span>
              <strong>{formatCountdown(remainingSeconds)}</strong>
            </div>
            <Button variant="danger" onClick={() => void submit()} disabled={finalizing || remainingSeconds <= 0}>
              {finalizing ? 'Mengumpulkan…' : 'Kumpulkan Try Out'}
            </Button>
          </div>
        </header>
        <div className="exam-progress-bar" aria-hidden="true">
          <span style={{ width: `${questions.length ? Math.round((answeredCount / questions.length) * 100) : 0}%` }} />
        </div>

        <main className="exam-focus-main">
          {tabSwitchCount > 0 && <Feedback>Terdeteksi perpindahan tab sebanyak {tabSwitchCount} kali selama ujian berlangsung. Harap tetap fokus pada halaman ujian.</Feedback>}
          <div className="exam-focus-grid">
            <Card className="exam-question-card" key={currentQuestion.question_id}>
              <div className="exam-question-heading">
                <span className="exam-question-number">Soal {currentQuestion.question_order}</span>
                <div className="exam-heading-actions">
                  <button
                    type="button"
                    className={`exam-flag-button${flagged[currentQuestion.question_id] ? ' is-flagged' : ''}`}
                    onClick={() => toggleFlag(currentQuestion.question_id)}
                    disabled={finalizing || remainingSeconds <= 0}
                    aria-pressed={Boolean(flagged[currentQuestion.question_id])}
                  >
                    <Icon name="flag" size={14} />
                    <span>{flagged[currentQuestion.question_id] ? 'Ditandai ragu-ragu' : 'Ragu-ragu'}</span>
                  </button>
                  <span className="exam-save-status" role="status">{saveState === 'saving' ? 'Menyimpan…' : saveState === 'error' ? 'Menunggu koneksi' : saveState === 'saved' ? 'Tersimpan' : answers[currentQuestion.question_id] ? 'Sudah dijawab' : 'Belum dijawab'}</span>
                </div>
              </div>
              <div className="exam-question-text"><MathText text={currentQuestion.question_text} /></div>
              {images[currentQuestion.question_id] && <img src={images[currentQuestion.question_id]} alt={`Ilustrasi soal ${currentQuestion.question_order}`} className="question-image" />}
              <div className="exam-options" role="group" aria-label={`Pilihan untuk soal ${currentQuestion.question_order}`}>
                {(['A', 'B', 'C', 'D'] as const).map((letter) => <button key={letter} type="button" disabled={finalizing || remainingSeconds <= 0} aria-pressed={answers[currentQuestion.question_id] === letter} className={`exam-option ${answers[currentQuestion.question_id] === letter ? 'is-selected' : ''}`} onClick={() => saveAnswer(currentQuestion, letter)}>
                  <span className="exam-option-letter">{letter}</span><span className="exam-option-text"><MathText text={currentQuestion.options?.[letter] ?? 'Pilihan tidak tersedia'} /></span>
                </button>)}
              </div>
              {saveState === 'error' && <Feedback>Jawaban tersimpan lokal sementara. Akan dikirim otomatis saat koneksi kembali.</Feedback>}
              <div className="exam-question-navigation"><Button variant="secondary" onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))} disabled={currentIndex === 0 || finalizing || remainingSeconds <= 0}>← Sebelumnya</Button><span>Soal {currentIndex + 1} dari {questions.length} · ←/→ &amp; A–D</span><Button onClick={() => setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))} disabled={currentIndex === questions.length - 1 || finalizing || remainingSeconds <= 0}>Berikutnya →</Button></div>
            </Card>

            <aside className="exam-focus-sidebar">
              <Card className="exam-question-list">
                <div className="exam-list-heading"><h3>Navigasi Soal</h3><span>{answeredCount}/{questions.length} dijawab</span></div>
                <div className="exam-number-grid">{questions.map((question, index) => <button key={question.question_id} type="button" disabled={finalizing || remainingSeconds <= 0} className={`exam-number ${index === currentIndex ? 'is-current' : ''} ${answers[question.question_id] ? 'is-answered' : ''} ${flagged[question.question_id] ? 'is-flagged' : ''}`} aria-label={`Soal ${question.question_order}${answers[question.question_id] ? ', sudah dijawab' : ', belum dijawab'}${flagged[question.question_id] ? ', ragu-ragu' : ''}`} aria-current={index === currentIndex ? 'step' : undefined} onClick={() => setCurrentIndex(index)}>{question.question_order}</button>)}</div>
                <p className="exam-list-legend"><span className="exam-legend-dot is-answered" />Dijawab <span className="exam-legend-dot is-flagged" />Ragu <span className="exam-legend-dot" />Kosong</p>
              </Card>
            </aside>
          </div>
        </main>

        {confirmSubmitOpen && (
          <ConfirmModal
            title="Kumpulkan Try Out?"
            description="Setelah dikumpulkan, jawaban tidak dapat diubah lagi."
            confirmLabel={finalizing ? 'Mengumpulkan…' : 'Ya, Kumpulkan'}
            cancelLabel="Kembali mengerjakan"
            confirmVariant="danger"
            busy={finalizing}
            onConfirm={() => void confirmFinalize()}
            onClose={() => setConfirmSubmitOpen(false)}
          >
            <div className="exam-confirm-summary">
              <div><span>Sudah dijawab</span><strong>{answeredCount} soal</strong></div>
              <div><span>Ragu-ragu</span><strong>{flaggedCount} soal</strong></div>
              <div><span>Belum dijawab</span><strong>{unansweredCount} soal</strong></div>
            </div>
          </ConfirmModal>
        )}
      </div>
    );
  }

  return <DashboardLayout role="siswa" name={profile?.nama} title="Mengerjakan Try Out" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page exam-page">
      <Link className="student-back-link" to="/siswa/tryout">← Kembali ke tryout</Link>
      {loading ? <LoadingState label="Memuat soal…" /> : !session ? <Card><EmptyState icon="clipboard" title="Sesi tidak ditemukan" description={error || 'Sesi ini tidak ada atau bukan milik akunmu.'} /></Card> : session.status !== 'in_progress' ? <Card className="exam-complete-card">
        <span className="exam-complete-icon" aria-hidden="true">✓</span>
        <h2>Try Out sudah dikumpulkan</h2>
        <p>{session.status === 'auto_submitted' ? 'Waktu pengerjaan habis dan jawaban yang tersimpan sudah dikumpulkan otomatis.' : 'Jawaban yang tersimpan sudah dikumpulkan. Kamu tidak dapat mengubahnya lagi.'}</p>
        <Link className="button button-primary" to={`/siswa/hasil/${session.id}`}>Lihat hasil</Link>
        <Link className="button button-secondary" to="/siswa/tryout">Kembali ke daftar tryout</Link>
      </Card> : error ? <Card><Feedback>{error}</Feedback><Button variant="secondary" onClick={() => void load()}>Coba lagi</Button>{remainingSeconds <= 0 && <Button onClick={() => void finalizeSession(session.id)} disabled={finalizing}>Coba kumpulkan lagi</Button>}</Card> : questions.length === 0 ? <Card><EmptyState icon="clipboard" title="Belum ada soal" description="Paket ini belum memiliki soal yang dapat dikerjakan." /></Card> : <>
        <div className="exam-topline"><div><span className="exam-eyebrow">SESI TRY OUT</span><h2>Mengerjakan soal</h2><span className="exam-progress-copy">{answeredCount} dari {questions.length} dijawab</span></div><div className="exam-session-actions"><div className={`exam-countdown${urgent ? ' is-urgent' : ''}`} aria-label={`Waktu tersisa ${formatCountdown(remainingSeconds)}`}><span>Waktu tersisa</span><strong>{formatCountdown(remainingSeconds)}</strong></div><Button variant="danger" onClick={() => void submit()} disabled={finalizing || remainingSeconds <= 0}>{finalizing ? 'Mengumpulkan…' : 'Kumpulkan Try Out'}</Button></div></div>
        {tabSwitchCount > 0 && <Feedback>Terdeteksi perpindahan tab sebanyak {tabSwitchCount} kali selama ujian berlangsung. Harap tetap fokus pada halaman ujian.</Feedback>}
        {error && <Feedback>{error}</Feedback>}
        <Card className="exam-question-card">
          <div className="exam-question-heading">
            <span className="exam-question-number">Soal {currentQuestion.question_order}</span>
            <div className="exam-heading-actions">
              <button
                type="button"
                className={`exam-flag-button${flagged[currentQuestion.question_id] ? ' is-flagged' : ''}`}
                onClick={() => toggleFlag(currentQuestion.question_id)}
                disabled={finalizing || remainingSeconds <= 0}
                aria-pressed={Boolean(flagged[currentQuestion.question_id])}
              >
                <Icon name="flag" size={14} />
                <span>{flagged[currentQuestion.question_id] ? 'Ditandai ragu-ragu' : 'Ragu-ragu'}</span>
              </button>
              <span className="exam-save-status" role="status">{saveState === 'saving' ? 'Menyimpan…' : saveState === 'error' ? 'Menunggu koneksi' : saveState === 'saved' ? 'Tersimpan' : answers[currentQuestion.question_id] ? 'Sudah dijawab' : 'Belum dijawab'}</span>
            </div>
          </div>
          <div className="exam-question-text"><MathText text={currentQuestion.question_text} /></div>
          {images[currentQuestion.question_id] && <img src={images[currentQuestion.question_id]} alt={`Ilustrasi soal ${currentQuestion.question_order}`} className="question-image" />}
          <div className="exam-options" role="group" aria-label={`Pilihan untuk soal ${currentQuestion.question_order}`}>
            {(['A', 'B', 'C', 'D'] as const).map((letter) => <button key={letter} type="button" disabled={finalizing || remainingSeconds <= 0} aria-pressed={answers[currentQuestion.question_id] === letter} className={`exam-option ${answers[currentQuestion.question_id] === letter ? 'is-selected' : ''}`} onClick={() => saveAnswer(currentQuestion, letter)}>
              <span className="exam-option-letter">{letter}</span><span className="exam-option-text"><MathText text={currentQuestion.options?.[letter] ?? 'Pilihan tidak tersedia'} /></span>
            </button>)}
          </div>
          {saveState === 'error' && <Feedback>Jawaban belum tersimpan. Pilih kembali opsi atau coba lagi.</Feedback>}
          <div className="exam-question-navigation"><Button variant="secondary" onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))} disabled={currentIndex === 0 || finalizing || remainingSeconds <= 0}>← Sebelumnya</Button><span>Soal {currentIndex + 1} dari {questions.length} · Pintasan: ←/→ &amp; A–D</span><Button onClick={() => setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))} disabled={currentIndex === questions.length - 1 || finalizing || remainingSeconds <= 0}>Berikutnya →</Button></div>
        </Card>
        <Card className="exam-question-list"><div className="exam-list-heading"><h3>Nomor soal</h3><span>{answeredCount}/{questions.length} dijawab</span></div><div className="exam-number-grid">{questions.map((question, index) => <button key={question.question_id} type="button" disabled={finalizing || remainingSeconds <= 0} className={`exam-number ${index === currentIndex ? 'is-current' : ''} ${answers[question.question_id] ? 'is-answered' : ''} ${flagged[question.question_id] ? 'is-flagged' : ''}`} aria-label={`Soal ${question.question_order}${answers[question.question_id] ? ', sudah dijawab' : ', belum dijawab'}${flagged[question.question_id] ? ', ragu-ragu' : ''}`} aria-current={index === currentIndex ? 'step' : undefined} onClick={() => setCurrentIndex(index)}>{question.question_order}</button>)}</div><p className="exam-list-legend"><span className="exam-legend-dot is-answered" />Sudah dijawab <span className="exam-legend-dot is-flagged" />Ragu-ragu <span className="exam-legend-dot" />Belum dijawab</p></Card>
      </>}
    </div>
    {confirmSubmitOpen && (
      <ConfirmModal
        title="Kumpulkan Try Out?"
        description="Setelah dikumpulkan, jawaban tidak dapat diubah lagi."
        confirmLabel={finalizing ? 'Mengumpulkan…' : 'Ya, Kumpulkan'}
        cancelLabel="Kembali mengerjakan"
        confirmVariant="danger"
        busy={finalizing}
        onConfirm={() => void confirmFinalize()}
        onClose={() => setConfirmSubmitOpen(false)}
      >
        <div className="exam-confirm-summary">
          <div><span>Sudah dijawab</span><strong>{answeredCount} soal</strong></div>
          <div><span>Ragu-ragu</span><strong>{flaggedCount} soal</strong></div>
          <div><span>Belum dijawab</span><strong>{unansweredCount} soal</strong></div>
        </div>
      </ConfirmModal>
    )}
  </DashboardLayout>;
}
