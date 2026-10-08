import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, EmptyState, Feedback, Icon, Input, Modal, Skeleton, Textarea } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

interface Subject { id: number; name: string }
interface Question { id: number; subject_id: number; question: string; weight: number }
interface Tryout { id: number; guru_id: string; subject_id: number; title: string; description: string | null; duration: number; start_at: string | null; end_at: string | null; status: 'draft' | 'published' | 'closed'; created_at: string }
interface TryoutQuestion { id: number; tryout_id: number; question_id: number; question_order: number }
interface PackageForm { title: string; description: string; subject_id: string; duration: string; start_at: string; end_at: string }

const blankForm: PackageForm = { title: '', description: '', subject_id: '', duration: '60', start_at: '', end_at: '' };
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak terduga.';
const toLocalInput = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

export default function PaketTryOut() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [packages, setPackages] = useState<Tryout[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [links, setLinks] = useState<TryoutQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Tryout | null>(null);
  const [form, setForm] = useState<PackageForm>(blankForm);
  const [selected, setSelected] = useState<number[]>([]);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [publishingId, setPublishingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Keep Modal's close handler stable while form state changes. Modal uses this
  // callback as an effect dependency for focus trapping/restoration.
  const closeModal = useCallback(() => {
    if (!saving) setOpen(false);
  }, [saving]);

  const load = useCallback(async () => {
    if (!user?.id) { setPageError('Sesi Guru tidak ditemukan. Silakan masuk kembali.'); setLoading(false); return; }
    setLoading(true); setPageError('');
    try {
      const [packageResult, subjectResult, questionResult, linkResult] = await Promise.all([
        supabase.from('tryouts').select('id,guru_id,subject_id,title,description,duration,start_at,end_at,status,created_at').eq('guru_id', user.id).order('created_at', { ascending: false }),
        supabase.from('subjects').select('id,name').order('name'),
        supabase.from('questions').select('id,subject_id,question,weight').eq('guru_id', user.id).order('created_at', { ascending: false }),
        supabase.from('tryout_questions').select('id,tryout_id,question_id,question_order').order('question_order'),
      ]);
      if (packageResult.error) throw packageResult.error;
      if (subjectResult.error) throw subjectResult.error;
      if (questionResult.error) throw questionResult.error;
      if (linkResult.error) throw linkResult.error;
      setPackages((packageResult.data ?? []) as Tryout[]);
      setSubjects((subjectResult.data ?? []) as Subject[]);
      setQuestions((questionResult.data ?? []) as Question[]);
      const ownPackageIds = new Set((packageResult.data ?? []).map((item) => Number(item.id)));
      setLinks(((linkResult.data ?? []) as TryoutQuestion[]).filter((link) => ownPackageIds.has(link.tryout_id)));
    } catch (error) { setPageError(`Data paket try out gagal dimuat: ${messageOf(error)}`); }
    finally { setLoading(false); }
  }, [user?.id]);

  useEffect(() => { void load(); }, [load]);
  const logout = async () => { await supabase.auth.signOut(); navigate('/login'); };
  const subjectMap = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject.name])), [subjects]);
  const questionMap = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);

  const startCreate = () => { setEditing(null); setForm({ ...blankForm }); setSelected([]); setFormError(''); setNotice(''); setOpen(true); };
  const startEdit = async (item: Tryout) => {
    setEditing(item); setForm({ title: item.title, description: item.description ?? '', subject_id: String(item.subject_id), duration: String(item.duration), start_at: toLocalInput(item.start_at), end_at: toLocalInput(item.end_at) });
    setFormError(''); setNotice('');
    try {
      const { data, error } = await supabase.from('tryout_questions').select('question_id,question_order').eq('tryout_id', item.id).order('question_order');
      if (error) throw error;
      setSelected(((data ?? []) as { question_id: number; question_order: number }[]).map((row) => row.question_id));
      setOpen(true);
    } catch (error) { setPageError(`Daftar soal dalam paket gagal dimuat: ${messageOf(error)}`); }
  };

  const moveQuestion = (index: number, direction: -1 | 1) => setSelected((current) => {
    const target = index + direction;
    if (target < 0 || target >= current.length) return current;
    const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next;
  });

  const validate = (publish: boolean) => {
    if (!form.title.trim()) return 'Judul paket wajib diisi.';
    if (!subjects.some((subject) => String(subject.id) === form.subject_id)) return 'Pilih mata pelajaran yang valid.';
    const duration = Number(form.duration);
    if (!Number.isInteger(duration) || duration <= 0) return 'Durasi harus berupa bilangan bulat lebih dari 0 menit.';
    if (!form.start_at || !form.end_at) return 'Periode mulai dan selesai wajib diisi.';
    const start = new Date(form.start_at).getTime(); const end = new Date(form.end_at).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 'Periode selesai harus setelah periode mulai.';
    if (publish && selected.length === 0) return 'Pilih minimal satu soal sebelum mempublikasikan paket.';
    if (selected.some((id) => !questionMap.has(id))) return 'Ada soal terpilih yang tidak lagi tersedia di Bank Soal. Muat ulang lalu pilih kembali.';
    return '';
  };

  const persist = async (publish: boolean) => {
    setFormError(''); setNotice('');
    if (!user?.id) { setFormError('Sesi Guru tidak ditemukan.'); return; }
    const validation = validate(publish); if (validation) { setFormError(validation); return; }
    setSaving(true);
    try {
      const payload = { guru_id: user.id, subject_id: Number(form.subject_id), title: form.title.trim(), description: form.description.trim() || null, duration: Number(form.duration), start_at: new Date(form.start_at).toISOString(), end_at: new Date(form.end_at).toISOString(), status: publish ? 'published' : editing?.status ?? 'draft' };
      let tryoutId = editing?.id;
      if (editing) {
        const { error } = await supabase.from('tryouts').update(payload).eq('id', editing.id).eq('guru_id', user.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('tryouts').insert(payload).select('id').single();
        if (error) throw error;
        tryoutId = Number(data.id);
      }
      if (!tryoutId) throw new Error('ID paket tidak ditemukan setelah disimpan.');
      const { error: deleteError } = await supabase.from('tryout_questions').delete().eq('tryout_id', tryoutId);
      if (deleteError) throw deleteError;
      if (selected.length) {
        const rows = selected.map((question_id, index) => ({ tryout_id: tryoutId, question_id, question_order: index + 1 }));
        const { error: insertError } = await supabase.from('tryout_questions').insert(rows);
        if (insertError) throw insertError;
      }
      setOpen(false); setNotice(publish ? 'Paket berhasil dipublikasikan.' : editing ? 'Perubahan paket berhasil disimpan.' : 'Paket berhasil disimpan sebagai draft.');
      await load();
    } catch (error) { setFormError(`Paket gagal disimpan: ${messageOf(error)}`); }
    finally { setSaving(false); }
  };

  const publishPackage = async (item: Tryout) => {
    const chosen = links.filter((link) => link.tryout_id === item.id);
    if (!item.title.trim() || !item.subject_id || item.duration <= 0 || !item.start_at || !item.end_at || new Date(item.end_at).getTime() <= new Date(item.start_at).getTime() || chosen.length === 0) {
      setPageError('Paket belum lengkap. Edit paket, lengkapi informasi, periode, dan pilih minimal satu soal sebelum publish.'); return;
    }
    if (!window.confirm(`Publikasikan paket “${item.title}”?`)) return;
    setPublishingId(item.id); setPageError(''); setNotice('');
    try {
      const { error } = await supabase.from('tryouts').update({ status: 'published' }).eq('id', item.id).eq('guru_id', user?.id ?? '');
      if (error) throw error;
      setNotice('Paket berhasil dipublikasikan.'); await load();
    } catch (error) { setPageError(`Paket gagal dipublikasikan: ${messageOf(error)}`); }
    finally { setPublishingId(null); }
  };

  const deletePackage = async (item: Tryout) => {
    const confirmed = window.confirm(
      `Hapus paket “${item.title}”? Relasi soal di paket ini akan dihapus, tetapi soal tetap tersimpan di Bank Soal. Tindakan ini tidak dapat dibatalkan.`,
    );
    if (!confirmed) return;
    if (!user?.id) { setPageError('Sesi Guru tidak ditemukan. Silakan masuk kembali.'); return; }

    setDeletingId(item.id);
    setPageError('');
    setNotice('');
    try {
      // The tryout_questions.tryout_id foreign key is ON DELETE CASCADE.
      // This removes only package links; questions remain reusable in the bank.
      const { error } = await supabase
        .from('tryouts')
        .delete()
        .eq('id', item.id)
        .eq('guru_id', user.id);
      if (error) throw error;
      setPackages((current) => current.filter((entry) => entry.id !== item.id));
      setLinks((current) => current.filter((link) => link.tryout_id !== item.id));
      setNotice('Paket try out berhasil dihapus. Soal tetap tersimpan di Bank Soal.');
      await load();
    } catch (error) {
      setPageError(`Paket gagal dihapus: ${messageOf(error)}`);
    } finally {
      setDeletingId(null);
    }
  };

  return <DashboardLayout role="guru" name={profile?.nama} title="Paket Try Out" onLogout={() => void logout()}>
    <div className="dashboard-page tryout-page">
      {notice && <Feedback tone="success">{notice}</Feedback>}
      {pageError && <Feedback>{pageError}</Feedback>}
      <section className="question-page-heading"><div><span className="eyebrow">PENGELOLAAN EVALUASI</span><h2>Paket Try Out</h2><p>Susun paket dari soal yang sudah ada di Bank Soal dan atur jadwalnya.</p></div><Button onClick={startCreate} disabled={!subjects.length}><Icon name="plus" size={17} /> Buat Paket</Button></section>
      {!subjects.length && !loading && <Feedback>Tambahkan mata pelajaran terlebih dahulu sebelum membuat paket.</Feedback>}
      {loading ? <div className="tryout-list">{[0, 1, 2].map((n) => <Card key={n} className="tryout-skeleton"><Skeleton className="skeleton-line skeleton-short" /><Skeleton className="skeleton-line" /></Card>)}</div>
        : pageError && !packages.length ? <Card className="subjects-empty-card"><EmptyState icon="clock" title="Paket belum dapat dimuat" description={pageError} action={<Button variant="secondary" onClick={() => void load()}>Coba lagi</Button>} /></Card>
          : packages.length === 0 ? <Card className="subjects-empty-card"><EmptyState icon="clipboard" title="Belum ada paket try out" description="Buat paket pertama dengan memilih soal dari Bank Soal." action={<Button onClick={startCreate} disabled={!subjects.length}><Icon name="plus" size={16} /> Buat Paket</Button>} /></Card>
            : <div className="tryout-list">{packages.map((item) => {
              const count = links.filter((link) => link.tryout_id === item.id).length;
              const tone = item.status === 'published' ? 'success' : item.status === 'closed' ? 'warning' : 'neutral';
              return <Card className="tryout-card" key={item.id}>
                <div className="tryout-card-head"><div><Badge tone={tone}>{item.status === 'published' ? 'Published' : item.status === 'closed' ? 'Ditutup' : 'Draft'}</Badge><span className="tryout-subject"><Icon name="book" size={14} /> {subjectMap.get(item.subject_id) ?? 'Mata pelajaran'}</span></div><div className="tryout-actions"><Button variant="secondary" onClick={() => void startEdit(item)}><Icon name="edit" size={15} /> Edit</Button>{item.status === 'draft' && <Button onClick={() => void publishPackage(item)} disabled={publishingId === item.id}>{publishingId === item.id ? 'Memublikasikan…' : 'Publish'}</Button>}<Button variant="danger" className="tryout-delete-button" onClick={() => void deletePackage(item)} disabled={deletingId === item.id}>{deletingId === item.id ? 'Menghapus…' : <><Icon name="trash" size={15} /> Hapus</>}</Button></div></div>
                <h3>{item.title}</h3>{item.description && <p className="tryout-description">{item.description}</p>}
                <div className="tryout-meta"><span><Icon name="clock" size={15} /> {item.duration} menit</span><span><Icon name="clipboard" size={15} /> {count} soal</span><span>{item.start_at ? new Date(item.start_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Belum dijadwalkan'} – {item.end_at ? new Date(item.end_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Belum dijadwalkan'}</span></div>
              </Card>;
            })}</div>}
    </div>
    {open && <Modal title={editing ? 'Edit Paket Try Out' : 'Buat Paket Try Out'} onClose={closeModal}>
      {formError && <div className="tryout-form-message"><Feedback>{formError}</Feedback></div>}
      <form className="tryout-form" onSubmit={(event) => { event.preventDefault(); void persist(false); }}>
        <Input label="Judul paket" id="tryout-title" value={form.title} onChange={(event) => setForm((v) => ({ ...v, title: event.target.value }))} required placeholder="Contoh: Try Out Matematika Bab 1" />
        <Textarea label="Deskripsi" id="tryout-description" value={form.description} onChange={(event) => setForm((v) => ({ ...v, description: event.target.value }))} rows={3} placeholder="Deskripsi singkat paket (opsional)" />
        <div className="tryout-fields-row"><div className="field"><label htmlFor="tryout-subject">Mata pelajaran</label><select id="tryout-subject" value={form.subject_id} onChange={(event) => setForm((v) => ({ ...v, subject_id: event.target.value }))} required><option value="">Pilih mata pelajaran</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></div><Input label="Durasi (menit)" id="tryout-duration" type="number" min="1" step="1" value={form.duration} onChange={(event) => setForm((v) => ({ ...v, duration: event.target.value }))} required /></div>
        <div className="tryout-fields-row"><Input label="Periode mulai" id="tryout-start" type="datetime-local" value={form.start_at} onChange={(event) => setForm((v) => ({ ...v, start_at: event.target.value }))} required /><Input label="Periode selesai" id="tryout-end" type="datetime-local" value={form.end_at} onChange={(event) => setForm((v) => ({ ...v, end_at: event.target.value }))} required /></div>
        <section className="tryout-question-picker"><div className="tryout-section-title"><div><h3>Pilih soal dari Bank Soal</h3><p>{selected.length} soal dipilih · urutan dapat diatur</p></div><Badge tone="primary">{questions.length} tersedia</Badge></div>
          {questions.length === 0 ? <p className="tryout-no-questions">Belum ada soal. Tambahkan soal terlebih dahulu di <a href="/guru/bank-soal">Bank Soal</a>.</p> : <div className="tryout-question-options">{questions.map((question) => {
            const checked = selected.includes(question.id);
            return <label className={`tryout-question-choice${checked ? ' is-selected' : ''}`} key={question.id}><input type="checkbox" checked={checked} onChange={() => setSelected((current) => checked ? current.filter((id) => id !== question.id) : [...current, question.id])} /><span className="tryout-question-copy"><strong>{question.question}</strong><small>{subjectMap.get(question.subject_id) ?? 'Mata pelajaran'} · Bobot {question.weight}</small></span></label>;
          })}</div>}
        </section>
        {selected.length > 0 && <section className="tryout-selected"><h3>Urutan soal dalam paket</h3><ol>{selected.map((id, index) => { const question = questionMap.get(id); return <li key={`${id}-${index}`}><span>{question?.question ?? 'Soal tidak tersedia'}</span><div><Button variant="ghost" className="tryout-order-button" type="button" aria-label="Naikkan urutan" disabled={index === 0} onClick={() => moveQuestion(index, -1)}>↑</Button><Button variant="ghost" className="tryout-order-button" type="button" aria-label="Turunkan urutan" disabled={index === selected.length - 1} onClick={() => moveQuestion(index, 1)}>↓</Button></div></li>; })}</ol></section>}
        <div className="tryout-form-actions"><Button variant="secondary" type="button" onClick={() => setOpen(false)} disabled={saving}>Batal</Button><Button variant="secondary" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan Draft'}</Button><Button type="button" disabled={saving} onClick={() => void persist(true)}>Simpan &amp; Publish</Button></div>
      </form>
    </Modal>}
  </DashboardLayout>;
}
