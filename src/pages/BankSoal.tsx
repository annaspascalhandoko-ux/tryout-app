import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import { DashboardLayout } from '../components/DashboardLayout';
import { MathText } from '../components/MathText';
import { Badge, Button, Card, ConfirmModal, EmptyState, Feedback, Icon, Input, Modal, Skeleton, Textarea, Toast } from '../components/ui';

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
  explanation?: string | null;
  image_url?: string | null;
  created_at: string;
}

interface QuestionForm {
  subject_id: string;
  question: string;
  options: QuestionOptions;
  correct_key: AnswerKey | '';
  weight: string;
  explanation: string;
  image_url: string;
}

const emptyOptions: QuestionOptions = { A: '', B: '', C: '', D: '' };
const emptyForm: QuestionForm = { subject_id: '', question: '', options: emptyOptions, correct_key: '', weight: '1', explanation: '', image_url: '' };

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const normalized = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"' && normalized[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && normalized[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((value) => value !== '')) rows.push(row);
  return rows;
}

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
  const [questionToDelete, setQuestionToDelete] = useState<Question | null>(null);
  const [isCsvOpen, setIsCsvOpen] = useState(false);
  const [csvSubjectId, setCsvSubjectId] = useState('');
  const [csvRows, setCsvRows] = useState<Array<{ question: string; options: QuestionOptions; correct_key: AnswerKey; weight: number; explanation: string | null }>>([]);
  const [csvError, setCsvError] = useState('');
  const [csvImporting, setCsvImporting] = useState(false);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [form, setForm] = useState<QuestionForm>(emptyForm);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [aiSubjectId, setAiSubjectId] = useState('');
  const [aiTopic, setAiTopic] = useState('');
  const [aiDifficulty, setAiDifficulty] = useState<'mudah' | 'sedang' | 'sulit'>('sedang');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState('');

  const loadBank = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      if (!user?.id) throw new Error('Sesi Guru tidak ditemukan. Silakan masuk kembali.');
      const [subjectResult, questionResult] = await Promise.all([
        supabase.from('subjects').select('id, name').order('name', { ascending: true }),
        supabase
          .from('questions')
          .select('id, guru_id, subject_id, question, options, correct_key, weight, explanation, image_url, created_at')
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
  }, [user]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadBank();
    });
    return () => { active = false; };
  }, [loadBank]);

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
      explanation: question.explanation ?? '',
      image_url: question.image_url ?? '',
    });
    setFormError('');
    setNotice('');
    setIsFormOpen(true);
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file || !user?.id) return;
    if (file.size > 3 * 1024 * 1024) {
      setFormError('Ukuran gambar maksimal 3 MB.');
      return;
    }
    setUploadingImage(true);
    setFormError('');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('question-images').upload(path, file, { upsert: false });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from('question-images').getPublicUrl(path);
      setForm((current) => ({ ...current, image_url: urlData.publicUrl }));
    } catch (error) {
      setFormError(`Gambar gagal diunggah: ${readableError(error)}`);
    } finally {
      setUploadingImage(false);
    }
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
      explanation: form.explanation.trim() || null,
      image_url: form.image_url.trim() || null,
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

  const confirmDeleteQuestion = async () => {
    if (!questionToDelete) return;
    const question = questionToDelete;
    setQuestionToDelete(null);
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

  const openCsvModal = () => {
    setCsvSubjectId(subjects.length === 1 ? String(subjects[0].id) : '');
    setCsvRows([]);
    setCsvError('');
    setIsCsvOpen(true);
  };

  const openAiModal = () => {
    setAiSubjectId(subjects.length === 1 ? String(subjects[0].id) : '');
    setAiTopic('');
    setAiDifficulty('sedang');
    setAiError('');
    setIsAiOpen(true);
  };

  const handleAiGenerate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAiError('');
    const subject = subjects.find((s) => String(s.id) === aiSubjectId);
    if (!subject) {
      setAiError('Pilih mata pelajaran terlebih dahulu.');
      return;
    }
    if (!aiTopic.trim()) {
      setAiError('Tuliskan topik atau ringkasan materi.');
      return;
    }
    setAiGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-question', {
        body: { topic: aiTopic.trim(), subjectName: subject.name, difficulty: aiDifficulty },
      });
      if (error) throw error;
      const draft = data?.draft;
      if (!draft?.question) throw new Error(data?.error || 'Draf soal tidak tersedia.');

      setEditingQuestion(null);
      setForm({
        subject_id: String(subject.id),
        question: String(draft.question),
        options: asQuestionOptions(draft.options),
        correct_key: ANSWER_KEYS.includes(draft.correct_key) ? draft.correct_key : 'A',
        weight: '1',
        explanation: typeof draft.explanation === 'string' ? draft.explanation : '',
        image_url: '',
      });
      setIsAiOpen(false);
      setIsFormOpen(true);
      if (data?.message) setNotice(String(data.message));
    } catch (error) {
      setAiError(`Gagal membuat draf soal: ${readableError(error)}`);
    } finally {
      setAiGenerating(false);
    }
  };

  const downloadCsvTemplate = () => {
    const sample = [
      'pertanyaan,opsi_a,opsi_b,opsi_c,opsi_d,kunci,bobot,pembahasan',
      '"Hasil dari 2 + 3 x 4 adalah...","14","20","10","24","A","1","Perkalian dikerjakan terlebih dahulu: 3 x 4 = 12, lalu 2 + 12 = 14."',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'template-bank-soal.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (file: File | undefined) => {
    setCsvError('');
    setCsvRows([]);
    if (!file) return;
    const text = await file.text();
    const rows = parseCsvRows(text);
    if (rows.length < 2) {
      setCsvError('File CSV minimal berisi baris header dan 1 baris soal.');
      return;
    }
    const startIndex = rows[0][0].toLowerCase().includes('pertanyaan') ? 1 : 0;
    const parsed: Array<{ question: string; options: QuestionOptions; correct_key: AnswerKey; weight: number; explanation: string | null }> = [];
    for (let i = startIndex; i < rows.length; i += 1) {
      const cols = rows[i];
      const [qText, optA, optB, optC, optD, rawKey, rawWeight, rawExplanation] = cols;
      const key = (rawKey ?? '').toUpperCase() as AnswerKey;
      const weight = rawWeight ? Number(rawWeight) : 1;
      if (!qText || !optA || !optB || !optC || !optD || !ANSWER_KEYS.includes(key) || !Number.isFinite(weight) || weight <= 0) {
        setCsvError(`Baris ${i + 1} tidak valid. Pastikan pertanyaan, opsi A–D, kunci (A/B/C/D), dan bobot (> 0) terisi benar.`);
        return;
      }
      parsed.push({
        question: qText,
        options: { A: optA, B: optB, C: optC, D: optD },
        correct_key: key,
        weight,
        explanation: rawExplanation?.trim() || null,
      });
    }
    if (!parsed.length) {
      setCsvError('Tidak ada baris soal yang valid ditemukan.');
      return;
    }
    setCsvRows(parsed);
  };

  const handleCsvImport = async () => {
    if (!user?.id) { setCsvError('Sesi Guru tidak ditemukan.'); return; }
    const subjectId = Number(csvSubjectId);
    if (!csvSubjectId || !subjects.some((s) => s.id === subjectId)) {
      setCsvError('Pilih mata pelajaran tujuan terlebih dahulu.');
      return;
    }
    if (!csvRows.length) {
      setCsvError('Unggah file CSV yang valid terlebih dahulu.');
      return;
    }
    setCsvImporting(true);
    setCsvError('');
    try {
      const payload = csvRows.map((row) => ({
        guru_id: user.id,
        subject_id: subjectId,
        question: row.question,
        options: row.options,
        correct_key: row.correct_key,
        weight: row.weight,
        explanation: row.explanation,
      }));
      const { error } = await supabase.from('questions').insert(payload);
      if (error) throw error;
      setIsCsvOpen(false);
      setNotice(`${csvRows.length} soal berhasil diimpor ke Bank Soal.`);
      await loadBank();
    } catch (error) {
      setCsvError(`Impor gagal: ${readableError(error)}`);
    } finally {
      setCsvImporting(false);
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
      <Toast message={notice} onClose={() => setNotice('')} />

      <section className="question-page-heading">
        <div><span className="eyebrow">KONTEN BELAJAR</span><h2>Bank Soal</h2><p>Susun dan kelola soal pilihan ganda untuk setiap mata pelajaran.</p></div>
        <div className="question-heading-actions">
          <Button variant="secondary" onClick={openAiModal} disabled={subjects.length === 0}><Icon name="sparkle" size={16} /> Asisten AI Soal</Button>
          <Button variant="secondary" onClick={openCsvModal} disabled={subjects.length === 0}><Icon name="clipboard" size={16} /> Impor CSV</Button>
          <Button onClick={openAddForm} disabled={subjects.length === 0}><Icon name="plus" size={17} /> Tambah Soal</Button>
        </div>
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
              <div className="question-card-heading"><div className="question-card-meta"><span className="question-number">SOAL {String(index + 1).padStart(2, '0')}</span><Badge tone="primary"><Icon name="book" size={12} /> {subjectNames.get(question.subject_id) ?? 'Mata pelajaran'}</Badge></div><div className="question-actions"><Button variant="ghost" className="question-action" onClick={() => openEditForm(question)} aria-label="Edit soal"><Icon name="edit" size={16} /> Edit</Button><Button variant="ghost" className="question-action question-action-delete" onClick={() => setQuestionToDelete(question)} disabled={deletingId === question.id} aria-label="Hapus soal"><Icon name="trash" size={16} />{deletingId === question.id ? 'Menghapus…' : 'Hapus'}</Button></div></div>
              <h4><MathText text={question.question} /></h4>
              {question.image_url && <img src={question.image_url} alt="Ilustrasi soal" className="question-image" />}
              <div className="question-options">{ANSWER_KEYS.map((key) => <div key={key} className={`question-option${question.correct_key === key ? ' is-correct' : ''}`}><span className="question-option-key">{key}</span><span><MathText text={question.options[key]} /></span>{question.correct_key === key && <span className="correct-mark"><Icon name="check" size={13} /> Kunci</span>}</div>)}</div>
              <div className="question-card-footer"><span><Icon name="clipboard" size={14} /> Bobot <strong>{question.weight}</strong></span><span><Icon name="check" size={14} /> Kunci jawaban <strong>{question.correct_key}</strong></span></div>
            </Card>)}</div>}
    </div>

    {isFormOpen && <Modal title={editingQuestion ? 'Edit Soal' : 'Tambah Soal'} onClose={resetForm}>
      <p className="modal-description">Buat soal pilihan ganda dengan empat pilihan jawaban.</p>
      {formError && <Feedback>{formError}</Feedback>}
      <form className="question-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="field"><label htmlFor="question-subject">Mata pelajaran</label><select id="question-subject" value={form.subject_id} onChange={(event) => setForm((current) => ({ ...current, subject_id: event.target.value }))} required><option value="" disabled>Pilih mata pelajaran</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></div>
        <Textarea label="Pertanyaan (mendukung rumus $...$)" id="question-text" value={form.question} onChange={(event) => setForm((current) => ({ ...current, question: event.target.value }))} placeholder="Tuliskan pertanyaan… Contoh rumus: $\frac{1}{2}$" rows={4} required />
        <div className="question-image-upload">
          <div className="field">
            <label htmlFor="question-image-file">Gambar soal (opsional · maks 3 MB)</label>
            <input id="question-image-file" type="file" accept="image/*" disabled={uploadingImage} onChange={(event) => void handleImageUpload(event.target.files?.[0])} />
          </div>
          {form.image_url && (
            <div className="question-image-preview">
              <img src={form.image_url} alt="Pratinjau gambar soal" />
              <Button type="button" variant="ghost" onClick={() => setForm((current) => ({ ...current, image_url: '' }))}>Hapus gambar</Button>
            </div>
          )}
        </div>
        <fieldset className="answer-fields"><legend>Pilihan jawaban</legend><div className="answer-fields-grid">{ANSWER_KEYS.map((key) => <Input key={key} label={`Pilihan ${key}`} id={`question-option-${key}`} type="text" value={form.options[key]} onChange={(event) => updateOption(key, event.target.value)} placeholder={`Tulis pilihan ${key}`} required />)}</div></fieldset>
        <div className="field"><label htmlFor="question-correct-key">Jawaban benar</label><select id="question-correct-key" value={form.correct_key} onChange={(event) => setForm((current) => ({ ...current, correct_key: event.target.value as AnswerKey | '' }))} required><option value="" disabled>Pilih kunci jawaban</option>{ANSWER_KEYS.map((key) => <option value={key} key={key}>{key}</option>)}</select></div>
        <Textarea label="Pembahasan (opsional)" id="question-explanation" value={form.explanation} onChange={(event) => setForm((current) => ({ ...current, explanation: event.target.value }))} placeholder="Penjelasan singkat jawaban benar untuk ditampilkan setelah tryout selesai…" rows={2} />
        <details className="question-advanced-settings"><summary>Atur bobot nilai <span>Opsional · bawaan 1</span></summary><p>Bobot mengatur nilai soal ini dibanding soal lain.</p><Input label="Bobot nilai" id="question-weight" type="number" inputMode="decimal" min="0.01" step="any" value={form.weight} onChange={(event) => setForm((current) => ({ ...current, weight: event.target.value }))} /></details>
        <div className="modal-actions"><Button variant="secondary" type="button" onClick={resetForm}>Batal</Button><Button type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editingQuestion ? 'Simpan Perubahan' : 'Tambah Soal'}</Button></div>
      </form>
    </Modal>}

    {isCsvOpen && (
      <Modal title="Impor Soal dari CSV" onClose={() => setIsCsvOpen(false)}>
        <p className="modal-description">Unggah file CSV untuk menambahkan banyak soal pilihan ganda sekaligus.</p>
        {csvError && <Feedback>{csvError}</Feedback>}
        <div className="question-form">
          <div className="field">
            <label htmlFor="csv-subject">Mata pelajaran tujuan</label>
            <select id="csv-subject" value={csvSubjectId} onChange={(event) => setCsvSubjectId(event.target.value)} required>
              <option value="" disabled>Pilih mata pelajaran</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </div>
          <div className="csv-import-box">
            <p>Format kolom: <code>pertanyaan,opsi_a,opsi_b,opsi_c,opsi_d,kunci,bobot,pembahasan</code></p>
            <Button type="button" variant="secondary" onClick={downloadCsvTemplate}>Unduh Template CSV</Button>
          </div>
          <div className="field">
            <label htmlFor="csv-file">Pilih file CSV</label>
            <input id="csv-file" type="file" accept=".csv,text/csv" onChange={(event) => void handleCsvFile(event.target.files?.[0])} />
          </div>
          {csvRows.length > 0 && <Feedback tone="success">{csvRows.length} soal siap diimpor.</Feedback>}
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={() => setIsCsvOpen(false)} disabled={csvImporting}>Batal</Button>
            <Button type="button" onClick={() => void handleCsvImport()} disabled={csvImporting || csvRows.length === 0}>{csvImporting ? 'Mengimpor…' : `Impor ${csvRows.length || ''} Soal`}</Button>
          </div>
        </div>
      </Modal>
    )}

    {isAiOpen && (
      <Modal title="Asisten AI Penyusun Soal" onClose={() => setIsAiOpen(false)}>
        <p className="modal-description">Buat draf soal pilihan ganda dan pembahasan secara otomatis dari topik materi.</p>
        {aiError && <Feedback>{aiError}</Feedback>}
        <form className="question-form" onSubmit={(event) => void handleAiGenerate(event)}>
          <div className="field">
            <label htmlFor="ai-subject">Mata pelajaran</label>
            <select id="ai-subject" value={aiSubjectId} onChange={(event) => setAiSubjectId(event.target.value)} required>
              <option value="" disabled>Pilih mata pelajaran</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </div>
          <Textarea label="Topik atau ringkasan materi" id="ai-topic" value={aiTopic} onChange={(event) => setAiTopic(event.target.value)} placeholder="Contoh: Persamaan kuadrat, Hukum II Newton, atau Teks Argumentasi" rows={3} required />
          <div className="field">
            <label htmlFor="ai-difficulty">Tingkat kesulitan</label>
            <select id="ai-difficulty" value={aiDifficulty} onChange={(event) => setAiDifficulty(event.target.value as 'mudah' | 'sedang' | 'sulit')}>
              <option value="mudah">Mudah</option>
              <option value="sedang">Sedang</option>
              <option value="sulit">Sulit</option>
            </select>
          </div>
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={() => setIsAiOpen(false)} disabled={aiGenerating}>Batal</Button>
            <Button type="submit" disabled={aiGenerating}>{aiGenerating ? 'Menyusun draf…' : 'Buat Draf Soal'}</Button>
          </div>
        </form>
      </Modal>
    )}

    {questionToDelete && (
      <ConfirmModal
        title="Hapus soal?"
        description="Hapus soal ini dari bank soal? Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, Hapus"
        busy={deletingId === questionToDelete.id}
        onConfirm={() => void confirmDeleteQuestion()}
        onClose={() => setQuestionToDelete(null)}
      />
    )}
  </DashboardLayout>;
}
