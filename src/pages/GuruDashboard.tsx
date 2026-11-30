import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/auth-context';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, ConfirmModal, EmptyState, Feedback, Icon, Input, Modal, Skeleton, Textarea, Toast } from '../components/ui';
import { subjectIconName } from '../lib/subject-icon';

interface Subject {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

const emptyForm = { name: '', description: '' };

export default function GuruDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isSubjectsPage = location.hash === '#subjects';

  const loadSubjects = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('subjects')
      .select('id, name, description, created_at')
      .order('name', { ascending: true });
    if (queryError) setError(`Mata pelajaran gagal dimuat: ${queryError.message}`);
    else setSubjects((data ?? []) as Subject[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadSubjects();
    });
    return () => { active = false; };
  }, [loadSubjects]);

  useEffect(() => {
    if (location.hash === '#subjects') {
      requestAnimationFrame(() => document.getElementById('subjects')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location.hash]);

  useEffect(() => {
    if (isFormOpen) requestAnimationFrame(() => document.getElementById('subject-name')?.focus());
  }, [isFormOpen]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setEditingId(null);
    setIsFormOpen(false);
    setError('');
  }, []);

  const openAddForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
    setNotice('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = form.name.trim();
    const description = form.description.trim();
    if (!name) {
      setError('Nama mata pelajaran wajib diisi.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const result = editingId === null
      ? await supabase.from('subjects').insert({ name, description: description || null })
      : await supabase.from('subjects').update({ name, description: description || null }).eq('id', editingId);

    if (result.error) setError(`Mata pelajaran gagal ${editingId === null ? 'ditambahkan' : 'diperbarui'}: ${result.error.message}`);
    else {
      setNotice(editingId === null ? 'Mata pelajaran berhasil ditambahkan.' : 'Mata pelajaran berhasil diperbarui.');
      resetForm();
      await loadSubjects();
    }
    setSaving(false);
  };

  const handleEdit = (subject: Subject) => {
    setEditingId(subject.id);
    setForm({ name: subject.name, description: subject.description ?? '' });
    setError('');
    setNotice('');
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!subjectToDelete) return;
    const subject = subjectToDelete;
    setSubjectToDelete(null);
    setDeletingId(subject.id);
    setError('');
    setNotice('');
    const { error: deleteError } = await supabase.from('subjects').delete().eq('id', subject.id);
    if (deleteError) {
      setError(`Mata pelajaran gagal dihapus: ${deleteError.message}. Mata pelajaran yang sudah dipakai pada tryout atau soal mungkin tidak dapat dihapus.`);
    } else {
      setSubjects((current) => current.filter((item) => item.id !== subject.id));
      setNotice('Mata pelajaran berhasil dihapus.');
      if (editingId === subject.id) resetForm();
    }
    setDeletingId(null);
  };

  return <DashboardLayout role="guru" name={profile?.nama} title={isSubjectsPage ? 'Mata Pelajaran' : 'Dashboard'} onLogout={() => void handleLogout()}>
    <div className="dashboard-page">
      <Toast message={notice} onClose={() => setNotice('')} />
      {!isSubjectsPage && <>
        <section className="welcome-banner">
          <div className="welcome-copy">
            <Badge tone="primary">RUANG KERJA GURU</Badge>
            <h2>Selamat datang kembali, <span>{profile?.nama || 'Guru'}</span></h2>
            <p>Ruang evaluasi dan persiapan tryout siswa dimulai dari sini. Kelola mata pelajaran, susun bank soal, dan pantau hasil peserta.</p>
            <Link className="welcome-link" to="/guru#subjects">Kelola mata pelajaran <Icon name="arrow" size={16} /></Link>
          </div>
          <div className="welcome-meta-panel" aria-label="Ringkasan cepat">
            <div className="welcome-meta-tile"><span>Mata Pelajaran</span><strong>{loading ? '—' : subjects.length.toString().padStart(2, '0')}</strong></div>
            <div className="welcome-meta-tile"><span>Status Akun</span><strong>Pengajar</strong></div>
          </div>
        </section>

        <div className="section-heading dashboard-section-heading"><div><span className="eyebrow">RINGKASAN</span><h2>Gambaran ruang kerja</h2></div></div>
        <section className="stats-grid" aria-label="Ringkasan dashboard">
          <Card className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-violet"><Icon name="book" /></span><Badge tone="success"><Icon name="check" size={12} /> Aktif</Badge></div><strong className="stat-number">{loading ? '—' : subjects.length.toString().padStart(2, '0')}</strong><span className="stat-label">Mata Pelajaran</span><Link to="/guru#subjects" className="stat-link">Kelola mata pelajaran <Icon name="arrow" size={14} /></Link></Card>
          <Card className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-blue"><Icon name="book" /></span><Badge tone="success"><Icon name="check" size={12} /> Tersedia</Badge></div><strong className="stat-number stat-text-number">Bank Soal</strong><span className="stat-label">Kelola kumpulan soal</span><Link to="/guru/bank-soal" className="stat-link">Buka Bank Soal <Icon name="arrow" size={14} /></Link></Card>
          <Card className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-peach"><Icon name="clipboard" /></span><Badge tone="success"><Icon name="check" size={12} /> Tersedia</Badge></div><strong className="stat-number stat-text-number">Paket Try Out</strong><span className="stat-label">Susun soal dan atur jadwal</span><Link to="/guru/paket-tryout" className="stat-link">Buka Paket Try Out <Icon name="arrow" size={14} /></Link></Card>
        </section>

        <div className="section-heading activity-heading"><div><span className="eyebrow">MULAI DI SINI</span><h2>Langkah berikutnya</h2></div></div>
          <Card className="next-step-card"><div className="next-step-icon"><Icon name="sparkle" size={20} /></div><div className="next-step-copy"><strong>Bangun fondasi materi</strong><p>Tambahkan mata pelajaran agar materi ujian dan tryout nantinya lebih mudah diatur.</p></div><div className="next-step-links"><Link className="inline-link" to="/guru#subjects">Buka mata pelajaran <Icon name="arrow" size={15} /></Link><Link className="inline-link" to="/guru/statistik">Lihat statistik tryout <Icon name="arrow" size={15} /></Link></div></Card>
      </>}

      <section id="subjects" className={`subjects-section${isSubjectsPage ? ' subjects-page-mode' : ''}`}>
        <div className="section-heading subjects-heading"><div><span className="eyebrow">KONTEN BELAJAR</span><h2>{isSubjectsPage ? 'Semua mata pelajaran' : 'Mata pelajaran'}</h2><p>Kelompokkan materi dan persiapan tryout berdasarkan mata pelajaran.</p></div><Button onClick={openAddForm}><Icon name="plus" size={17} /> Tambah Mata Pelajaran</Button></div>

        {error && !isFormOpen && subjects.length > 0 && <Feedback>{error}</Feedback>}
        {loading ? <div className="subject-card-grid" aria-label="Memuat mata pelajaran"><Card className="subject-skeleton-card"><Skeleton className="skeleton-icon" /><Skeleton className="skeleton-line skeleton-short" /><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line skeleton-medium" /></Card><Card className="subject-skeleton-card"><Skeleton className="skeleton-icon" /><Skeleton className="skeleton-line skeleton-short" /><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line skeleton-medium" /></Card></div>
          : error && subjects.length === 0 ? <Card className="subjects-empty-card"><EmptyState icon="clock" title="Mata pelajaran belum dapat dimuat" description={error} action={<Button variant="secondary" onClick={() => void loadSubjects()}>Coba lagi</Button>} /></Card>
          : subjects.length === 0 ? <Card className="subjects-empty-card"><EmptyState icon="book" title="Belum ada mata pelajaran" description="Mulai dengan menambahkan mata pelajaran pertama untuk mengatur materi belajarmu." action={<Button onClick={openAddForm}><Icon name="plus" size={16} /> Tambah Mata Pelajaran</Button>} /></Card>
            : <div className="subject-card-grid">{subjects.map((subject, index) => <Card className="subject-card" key={subject.id}><div className="subject-card-top"><span className={`subject-card-icon subject-color-${index % 4}`}><Icon name={subjectIconName(subject.name)} size={21} /></span><button className="subject-menu-button" type="button" aria-label={`Aksi untuk ${subject.name}`} onClick={() => handleEdit(subject)}><Icon name="edit" size={17} /></button></div><span className="subject-card-kicker">MATA PELAJARAN {String(index + 1).padStart(2, '0')}</span><h3>{subject.name}</h3><p className="subject-description">{subject.description || 'Belum ada deskripsi untuk mata pelajaran ini.'}</p><div className="subject-card-footer"><Badge tone="primary">Materi</Badge><div className="subject-card-actions"><Button variant="ghost" className="subject-action" onClick={() => handleEdit(subject)} aria-label={`Edit ${subject.name}`}><Icon name="edit" size={16} /> Edit</Button><Button variant="ghost" className="subject-action subject-action-delete" onClick={() => setSubjectToDelete(subject)} disabled={deletingId === subject.id} aria-label={`Hapus ${subject.name}`}><Icon name="trash" size={16} />{deletingId === subject.id ? 'Menghapus…' : 'Hapus'}</Button></div></div></Card>)}</div>}
      </section>
    </div>

    {isFormOpen && <Modal title={editingId === null ? 'Tambah Mata Pelajaran' : 'Edit Mata Pelajaran'} onClose={resetForm}>
      <p className="modal-description">{editingId === null ? 'Lengkapi informasi untuk menambahkan mata pelajaran baru.' : 'Perbarui informasi mata pelajaran ini.'}</p>
      {error && <Feedback>{error}</Feedback>}
      <form className="subject-form" onSubmit={(event) => void handleSubmit(event)}>
        <Input label="Nama mata pelajaran" id="subject-name" type="text" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Contoh: Matematika" maxLength={100} required />
        <Textarea label="Deskripsi (opsional)" id="subject-description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Jelaskan cakupan mata pelajaran…" rows={4} maxLength={1000} />
        <span className="character-count">{form.description.length}/1000</span>
        <div className="modal-actions"><Button variant="secondary" type="button" onClick={resetForm}>Batal</Button><Button type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editingId === null ? 'Tambah Mata Pelajaran' : 'Simpan Perubahan'}</Button></div>
      </form>
    </Modal>}
    {subjectToDelete && (
      <ConfirmModal
        title="Hapus mata pelajaran?"
        description={`Hapus mata pelajaran “${subjectToDelete.name}”? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus"
        busy={deletingId === subjectToDelete.id}
        onConfirm={() => void confirmDelete()}
        onClose={() => setSubjectToDelete(null)}
      />
    )}
  </DashboardLayout>;
}
