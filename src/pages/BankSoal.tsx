import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, EmptyState, Feedback, Icon, Input, Modal, Skeleton, Textarea } from '../components/ui';

const ANSWER_KEYS = ['A', 'B', 'C', 'D'] as const;
type AnswerKey = (typeof ANSWER_KEYS)[number];
type QuestionOptions = Record<AnswerKey, string>;

interface Subject {
  id: number;
  name: string;
}

interface Question {
  id: number;
  guru_id: string;
  subject_id: number;
  question: string;
  options: QuestionOptions;
  correct_key: AnswerKey;
  weight: number;
  created_at: string;
}

interface QuestionForm {
  subject_id: string;
  question: string;
  options: QuestionOptions;
  correct_key: AnswerKey | '';
  weight: string;
}

const emptyOptions: QuestionOptions = { A: '', B: '', C: '', D: '' };
const emptyForm: QuestionForm = { subject_id: '', question: '', options: emptyOptions, correct_key: '', weight: '1' };

function asQuestionOptions(value: unknown): QuestionOptions {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...emptyOptions };
  const options = value as Record<string, unknown>;
  return {
    A: typeof options.A === 'string' ? options.A : '',
    B: typeof options.B === 'string' ? options.B : '',
    C: typeof options.C === 'string' ? options.C : '',
    D: typeof options.D === 'string' ? options.D : '',
  };
}

function readableError(error: unknown) {
  return error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak terduga.';
}

export default function BankSoal() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [form, setForm] = useState<QuestionForm>(emptyForm);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const loadBank = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      if (!user?.id) throw new Error('Sesi Guru tidak ditemukan. Silakan masuk kembali.');
      const [subjectResult, questionResult] = await Promise.all([
        supabase.from('subjects').select('id, name').order('name', { ascending: true }),
        supabase
          .from('questions')
          .select('id, guru_id, subject_id, question, options, correct_key, weight, created_at')
          .eq('guru_id', user.id)
          .order('created_at', { ascending: false }),
      ]);

      if (subjectResult.error) throw subjectResult.error;
      if (questionResult.error) throw questionResult.error;

      setSubjects((subjectResult.data ?? []) as Subject[]);
      setQuestions((questionResult.data ?? []).map((item) => ({
        ...(item as unknown as Question),
        options: asQuestionOptions((item as unknown as Question).options),
      })));
    } catch (error) {
      setPageError(`Bank soal gagal dimuat: ${readableError(error)}`);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { void loadBank(); }, [loadBank]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  const resetForm = useCallback(() => {
    setForm({ ...emptyForm, options: { ...emptyOptions } });
    setEditingQuestion(null);
    setIsFormOpen(false);
    setFormError('');
  }, []);

  const openAddForm = () => {
    setForm({ ...emptyForm, subject_id: subjects.length === 1 ? String(subjects[0].id) : '', options: { ...emptyOptions } });
    setEditingQuestion(null);
    setFormError('');
    setNotice('');
    setIsFormOpen(true);
  };

  const openEditForm = (question: Question) => {
    setEditingQuestion(question);
    setForm({
      subject_id: String(question.subject_id),
      question: question.question,
      options: { ...question.options },
      correct_key: question.correct_key,
      weight: String(question.weight),
    });
    setFormError('');
    setNotice('');
    setIsFormOpen(true);
  };

  const updateOption = (key: AnswerKey, value: string) => {
    setForm((current) => ({ ...current, options: { ...current.options, [key]: value } }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    setNotice('');

    const question = form.question.trim();
    const options = Object.fromEntries(ANSWER_KEYS.map((key) => [key, form.options[key].trim()])) as QuestionOptions;
    const subjectId = Number(form.subject_id);
    const weight = form.weight.trim() ? Number(form.weight) : 1;

    if (!user?.id) {
      setFormError('Sesi Guru tidak ditemukan. Silakan masuk kembali.');
      return;
    }
    if (!form.subject_id || !subjects.some((subject) => subject.id === subjectId)) {
      setFormError('Pilih mata pelajaran yang valid.');
      return;
    }
    if (!question) {
      setFormError('Pertanyaan wajib diisi.');
      return;
    }
    const missingOption = ANSWER_KEYS.find((key) => !options[key]);
    if (missingOption) {
      setFormError(`Pilihan ${missingOption} wajib diisi.`);
      return;
    }
    if (!ANSWER_KEYS.includes(form.correct_key as AnswerKey)) {
      setFormError('Jawaban benar harus berupa A, B, C, atau D.');
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      setFormError('Bobot harus berupa angka yang lebih besar dari 0.');
      return;
    }

    setSaving(true);
    const payload = {
      guru_id: user.id,
      subject_id: subjectId,
      question,
      options,
      correct_key: form.correct_key,
      weight,
    };

    try {
      const result = editingQuestion
        ? await supabase.from('questions').update(payload).eq('id', editingQuestion.id).eq('guru_id', user.id)
        : await supabase.from('questions').insert(payload);
      if (result.error) throw result.error;

      setNotice(editingQuestion ? 'Soal berhasil diperbarui.' : 'Soal berhasil ditambahkan ke bank soal.');
      resetForm();
      await loadBank();
    } catch (error) {
      setFormError(`Soal gagal ${editingQuestion ? 'diperbarui' : 'ditambahkan'}: ${readableError(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (question: Question) => {
    if (!window.confirm('Hapus soal ini dari bank soal? Tindakan ini tidak dapat dibatalkan.')) return;
    setDeletingId(question.id);
    setPageError('');
    setNotice('');
    try {
      const { error } = await supabase.from('questions').delete().eq('id', question.id).eq('guru_id', user?.id ?? '');
      if (error) throw error;
      setQuestions((current) => current.filter((item) => item.id !== question.id));
      setNotice('Soal berhasil dihapus.');
      if (editingQuestion?.id === question.id) resetForm();
    } catch (error) {
      setPageError(`Soal gagal dihapus. Soal yang sudah digunakan oleh tryout tidak dapat dihapus. ${readableError(error)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const filteredQuestions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('id');
    return questions.filter((question) => {
      const matchesSearch = !normalizedSearch || question.question.toLocaleLowerCase('id').includes(normalizedSearch);
      const matchesSubject = subjectFilter === 'all' || String(question.subject_id) === subjectFilter;
      return matchesSearch && matchesSubject;
    });
  }, [questions, search, subjectFilter]);

  const subjectNames = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject.name])), [subjects]);

  return <DashboardLayout role="guru" name={profile?.nama} title="Bank Soal" onLogout={() => void handleLogout()}>
    <div className="dashboard-page question-bank-page">
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <section className="question-page-heading">
        <div><span className="eyebrow">KONTEN BELAJAR</span><h2>Bank Soal</h2><p>Susun dan kelola soal pilihan ganda untuk setiap mata pelajaran.</p></div>
        <Button onClick={openAddForm} disabled={subjects.length === 0}><Icon name="plus" size={17} /> Tambah Soal</Button>
      </section>

      {subjects.length === 0 && !loading && !pageError && <Feedback>Tambahkan mata pelajaran terlebih dahulu sebelum membuat soal. <Link to="/guru#subjects">Kelola Mata Pelajaran</Link></Feedback>}
      {pageError && <Feedback>{pageError}</Feedback>}

      <Card className="question-tools">
        <label className="question-search" htmlFor="question-search">
          <Icon name="search" size={18} />
          <input id="question-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari berdasarkan teks pertanyaan…" />
        </label>
        <label className="question-filter" htmlFor="subject-filter"><span>Mata pelajaran</span><select id="subject-filter" value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="all">Semua mata pelajaran</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
      </Card>

      <div className="question-list-heading"><div><h3>Daftar soal</h3><p>{loading ? 'Memuat soal…' : `${filteredQuestions.length} soal ditemukan`}</p></div></div>

      {loading ? <div className="question-list" aria-label="Memuat bank soal">{[0, 1, 2].map((item) => <Card key={item} className="question-skeleton"><Skeleton className="skeleton-line skeleton-short" /><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line skeleton-medium" /></Card>)}</div>
        : pageError && questions.length === 0 ? <Card className="subjects-empty-card"><EmptyState icon="clock" title="Bank soal belum dapat dimuat" description={pageError} action={<Button variant="secondary" onClick={() => void loadBank()}>Coba lagi</Button>} /></Card>
          : filteredQuestions.length === 0 ? <Card className="subjects-empty-card"><EmptyState icon={search || subjectFilter !== 'all' ? 'search' : 'book'} title={search || subjectFilter !== 'all' ? 'Soal tidak ditemukan' : 'Bank soal masih kosong'} description={search || subjectFilter !== 'all' ? 'Coba ubah kata pencarian atau filter mata pelajaran.' : 'Tambahkan soal pilihan ganda pertamamu ke bank soal.'} action={!search && subjectFilter === 'all' && subjects.length > 0 ? <Button onClick={openAddForm}><Icon name="plus" size={16} /> Tambah Soal</Button> : undefined} /></Card>
            : <div className="question-list">{filteredQuestions.map((question, index) => <Card className="question-card" key={question.id}>
              <div className="question-card-heading"><div className="question-card-meta"><span className="question-number">SOAL {String(index + 1).padStart(2, '0')}</span><Badge tone="primary"><Icon name="book" size={12} /> {subjectNames.get(question.subject_id) ?? 'Mata pelajaran'}</Badge></div><div className="question-actions"><Button variant="ghost" className="question-action" onClick={() => openEditForm(question)} aria-label="Edit soal"><Icon name="edit" size={16} /> Edit</Button><Button variant="ghost" className="question-action question-action-delete" onClick={() => void handleDelete(question)} disabled={deletingId === question.id} aria-label="Hapus soal"><Icon name="trash" size={16} />{deletingId === question.id ? 'Menghapus…' : 'Hapus'}</Button></div></div>
              <h4>{question.question}</h4>
              <div className="question-options">{ANSWER_KEYS.map((key) => <div key={key} className={`question-option${question.correct_key === key ? ' is-correct' : ''}`}><span className="question-option-key">{key}</span><span>{question.options[key]}</span>{question.correct_key === key && <span className="correct-mark"><Icon name="check" size={13} /> Kunci</span>}</div>)}</div>
              <div className="question-card-footer"><span><Icon name="clipboard" size={14} /> Bobot <strong>{question.weight}</strong></span><span><Icon name="check" size={14} /> Kunci jawaban <strong>{question.correct_key}</strong></span></div>
            </Card>)}</div>}
    </div>

    {isFormOpen && <Modal title={editingQuestion ? 'Edit Soal' : 'Tambah Soal'} onClose={resetForm}>
      <p className="modal-description">Buat soal pilihan ganda dengan empat pilihan jawaban.</p>
      {formError && <Feedback>{formError}</Feedback>}
      <form className="question-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="field"><label htmlFor="question-subject">Mata pelajaran</label><select id="question-subject" value={form.subject_id} onChange={(event) => setForm((current) => ({ ...current, subject_id: event.target.value }))} required><option value="" disabled>Pilih mata pelajaran</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></div>
        <Textarea label="Pertanyaan" id="question-text" value={form.question} onChange={(event) => setForm((current) => ({ ...current, question: event.target.value }))} placeholder="Tuliskan pertanyaan…" rows={4} required />
        <fieldset className="answer-fields"><legend>Pilihan jawaban</legend><div className="answer-fields-grid">{ANSWER_KEYS.map((key) => <Input key={key} label={`Pilihan ${key}`} id={`question-option-${key}`} type="text" value={form.options[key]} onChange={(event) => updateOption(key, event.target.value)} placeholder={`Tulis pilihan ${key}`} required />)}</div></fieldset>
        <div className="field"><label htmlFor="question-correct-key">Jawaban benar</label><select id="question-correct-key" value={form.correct_key} onChange={(event) => setForm((current) => ({ ...current, correct_key: event.target.value as AnswerKey | '' }))} required><option value="" disabled>Pilih kunci jawaban</option>{ANSWER_KEYS.map((key) => <option value={key} key={key}>{key}</option>)}</select></div>
        <details className="question-advanced-settings"><summary>Atur bobot nilai <span>Opsional · bawaan 1</span></summary><p>Bobot mengatur nilai soal ini dibanding soal lain.</p><Input label="Bobot nilai" id="question-weight" type="number" inputMode="decimal" min="0.01" step="any" value={form.weight} onChange={(event) => setForm((current) => ({ ...current, weight: event.target.value }))} /></details>
        <div className="modal-actions"><Button variant="secondary" type="button" onClick={resetForm}>Batal</Button><Button type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editingQuestion ? 'Simpan Perubahan' : 'Tambah Soal'}</Button></div>
      </form>
    </Modal>}
  </DashboardLayout>;
}
