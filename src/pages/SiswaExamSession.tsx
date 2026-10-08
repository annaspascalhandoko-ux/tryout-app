import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button, Card, EmptyState, Feedback, LoadingState } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import './SiswaExamSession.css';

type ExamSession = { id: number; tryout_id: number; started_at: string; status: string };
type Question = { question_id: number; question_text: string; options: Record<string, string>; question_order: number };
type Answer = { question_id: number; student_answer: string | null };
type AnswerState = Record<number, string>;
type SaveState = Record<number, 'saving' | 'saved' | 'error'>;

const logDatabaseError = (context: string, error: { code?: string; message: string; details?: string; hint?: string }) => {
  if (import.meta.env.DEV) console.error(`[${context}]`, { code: error.code, message: error.message, details: error.details, hint: error.hint });
};

export default function SiswaExamSession() {
  const { id } = useParams();
  const { profile, user } = useAuth();
  const [session, setSession] = useState<ExamSession | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<AnswerState>({});
  const [saveStates, setSaveStates] = useState<SaveState>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const saveQueues = useRef(new Map<number, Promise<void>>());

  const load = useCallback(async () => {
    if (!user || !id || !/^\d+$/.test(id)) { setLoading(false); return; }
    setLoading(true);
    setError('');
    const { data: sessionData, error: sessionError } = await supabase.from('exam_sessions')
      .select('id,tryout_id,started_at,status').eq('id', Number(id)).eq('student_id', user.id).maybeSingle();
    if (sessionError) logDatabaseError('SiswaExamSession.loadSession', sessionError);
    const ownSession = sessionData as ExamSession | null;
    if (sessionError || !ownSession || ownSession.status !== 'in_progress') {
      setSession(null);
      setQuestions([]);
      setAnswers({});
      setError(sessionError ? 'Sesi belum dapat dimuat. Coba muat ulang.' : 'Sesi tidak ditemukan atau sudah tidak aktif.');
      setLoading(false);
      return;
    }
    setSession(ownSession);

    const [{ data: questionData, error: questionError }, { data: answerData, error: answerError }] = await Promise.all([
      supabase.rpc('get_student_exam_questions', { p_session_id: ownSession.id }),
      supabase.from('answers').select('question_id,student_answer').eq('session_id', ownSession.id),
    ]);
    if (questionError) logDatabaseError(`SiswaExamSession.loadQuestions session=${ownSession.id}`, questionError);
    if (answerError) logDatabaseError(`SiswaExamSession.loadAnswers session=${ownSession.id}`, answerError);
    if (questionError || answerError) {
      setQuestions([]);
      setAnswers({});
      setError('Soal atau jawaban belum dapat dimuat. Coba muat ulang halaman.');
      setLoading(false);
      return;
    }
    const loadedQuestions = (questionData ?? []) as Question[];
    setQuestions(loadedQuestions);
    setAnswers(Object.fromEntries(((answerData ?? []) as Answer[]).filter((a) => a.student_answer).map((a) => [a.question_id, a.student_answer as string])));
    setCurrentIndex(0);
    setLoading(false);
  }, [id, user]);

  useEffect(() => { void load(); }, [load]);

  const saveAnswer = (question: Question, choice: string) => {
    if (!session) return;
    setAnswers((previous) => ({ ...previous, [question.question_id]: choice }));
    setSaveStates((previous) => ({ ...previous, [question.question_id]: 'saving' }));
    const prior = saveQueues.current.get(question.question_id) ?? Promise.resolve();
    const next = prior.catch(() => undefined).then(async () => {
      const { error: saveError } = await supabase.from('answers').upsert({
        session_id: session.id,
        question_id: question.question_id,
        student_answer: choice,
      }, { onConflict: 'session_id,question_id' });
      if (saveError) {
        logDatabaseError(`SiswaExamSession.saveAnswer session=${session.id} question=${question.question_id}`, saveError);
        setSaveStates((previous) => ({ ...previous, [question.question_id]: 'error' }));
        return;
      }
      setSaveStates((previous) => ({ ...previous, [question.question_id]: 'saved' }));
    });
    saveQueues.current.set(question.question_id, next);
  };

  const currentQuestion = questions[currentIndex];
  const answeredCount = questions.reduce((count, question) => count + (answers[question.question_id] ? 1 : 0), 0);
  const saveState = currentQuestion ? saveStates[currentQuestion.question_id] : undefined;

  return <DashboardLayout role="siswa" name={profile?.nama} title="Mengerjakan Try Out" onLogout={() => void supabase.auth.signOut()}>
    <div className="dashboard-page exam-page">
      <Link className="student-back-link" to="/siswa/tryout">← Kembali ke tryout</Link>
      {loading ? <LoadingState label="Memuat soal…" /> : !session ? <Card><EmptyState icon="clipboard" title="Sesi tidak ditemukan" description={error || 'Sesi ini tidak ada atau bukan milik akunmu.'} /></Card> : error ? <Card><Feedback>{error}</Feedback><Button variant="secondary" onClick={() => void load()}>Coba lagi</Button></Card> : questions.length === 0 ? <Card><EmptyState icon="clipboard" title="Belum ada soal" description="Paket ini belum memiliki soal yang dapat dikerjakan." /></Card> : <>
        <div className="exam-topline"><div><span className="exam-eyebrow">SESI TRY OUT</span><h2>Mengerjakan soal</h2></div><span className="exam-progress-copy">{answeredCount} dari {questions.length} dijawab</span></div>
        <Card className="exam-question-card">
          <div className="exam-question-heading"><span className="exam-question-number">Soal {currentQuestion.question_order}</span><span className="exam-save-status" role="status">{saveState === 'saving' ? 'Menyimpan…' : saveState === 'error' ? 'Gagal menyimpan' : saveState === 'saved' ? 'Tersimpan' : answers[currentQuestion.question_id] ? 'Sudah dijawab' : 'Belum dijawab'}</span></div>
          <div className="exam-question-text">{currentQuestion.question_text}</div>
          <div className="exam-options" role="group" aria-label={`Pilihan untuk soal ${currentQuestion.question_order}`}>
            {(['A', 'B', 'C', 'D'] as const).map((letter) => <button key={letter} type="button" aria-pressed={answers[currentQuestion.question_id] === letter} className={`exam-option ${answers[currentQuestion.question_id] === letter ? 'is-selected' : ''}`} onClick={() => saveAnswer(currentQuestion, letter)}>
              <span className="exam-option-letter">{letter}</span><span className="exam-option-text">{currentQuestion.options?.[letter] ?? 'Pilihan tidak tersedia'}</span>
            </button>)}
          </div>
          {saveState === 'error' && <Feedback>Jawaban belum tersimpan. Pilih kembali opsi atau coba lagi.</Feedback>}
          <div className="exam-question-navigation"><Button variant="secondary" onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))} disabled={currentIndex === 0}>← Sebelumnya</Button><span>Soal {currentIndex + 1} dari {questions.length}</span><Button onClick={() => setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))} disabled={currentIndex === questions.length - 1}>Berikutnya →</Button></div>
        </Card>
        <Card className="exam-question-list"><div className="exam-list-heading"><h3>Nomor soal</h3><span>{answeredCount}/{questions.length} dijawab</span></div><div className="exam-number-grid">{questions.map((question, index) => <button key={question.question_id} type="button" className={`exam-number ${index === currentIndex ? 'is-current' : ''} ${answers[question.question_id] ? 'is-answered' : ''}`} aria-label={`Soal ${question.question_order}${answers[question.question_id] ? ', sudah dijawab' : ', belum dijawab'}`} aria-current={index === currentIndex ? 'step' : undefined} onClick={() => setCurrentIndex(index)}>{question.question_order}</button>)}</div><p className="exam-list-legend"><span className="exam-legend-dot is-answered" />Sudah dijawab <span className="exam-legend-dot" />Belum dijawab</p></Card>
      </>}
    </div>
  </DashboardLayout>;
}
