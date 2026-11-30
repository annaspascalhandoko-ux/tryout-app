import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Card, EmptyState, Icon, LoadingState } from '../components/ui';
import { subjectIconName } from '../lib/subject-icon';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import './SiswaTryout.css';

type Tryout = {
  id: number;
  title: string;
  description: string | null;
  duration: number;
  start_at: string;
  end_at: string;
  subjects: { name: string } | null;
};

const formatDate = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const logDatabaseError = (context: string, error: { code?: string; message: string; details?: string; hint?: string }) => {
  if (import.meta.env.DEV) console.error(`[${context}]`, { code: error.code, message: error.message, details: error.details, hint: error.hint });
};

export default function SiswaTryout() {
  const { profile } = useAuth();
  const [items, setItems] = useState<Tryout[]>([]);
  const [upcoming, setUpcoming] = useState<Tryout[]>([]);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const now = new Date().toISOString();
    const [activeRes, upcomingRes] = await Promise.all([
      supabase
        .from('tryouts')
        .select('id,title,description,duration,start_at,end_at,subjects(name)')
        .eq('status', 'published')
        .lte('start_at', now)
        .gte('end_at', now)
        .order('start_at', { ascending: true }),
      supabase
        .from('tryouts')
        .select('id,title,description,duration,start_at,end_at,subjects(name)')
        .eq('status', 'published')
        .gt('start_at', now)
        .order('start_at', { ascending: true }),
    ]);

    if (activeRes.error) {
      logDatabaseError('SiswaTryout.loadTryouts', activeRes.error);
      setError('Tryout belum dapat dimuat. Coba lagi sebentar.');
      setItems([]);
      setUpcoming([]);
      setCounts({});
    } else {
      const available = (activeRes.data ?? []) as unknown as Tryout[];
      const nextUpcoming = upcomingRes.error ? [] : ((upcomingRes.data ?? []) as unknown as Tryout[]);
      setItems(available);
      setUpcoming(nextUpcoming);
      const allIds = [...available, ...nextUpcoming];
      if (allIds.length) {
        const results = await Promise.all(allIds.map(async (item) => {
          const { data: count, error: countError } = await supabase.rpc('get_student_tryout_question_count', { p_tryout_id: item.id });
          return { id: item.id, count, error: countError };
        }));
        const failedCounts = results.filter((result) => result.error);
        failedCounts.forEach(({ id, error: countError }) => {
          if (countError) logDatabaseError(`SiswaTryout.count tryout=${id}`, countError);
        });
        if (failedCounts.length) setError('Jumlah soal belum dapat dimuat. Coba muat ulang setelah akses database diperbarui.');
        setCounts(Object.fromEntries(results.filter((result) => !result.error).map(({ id, count }) => [id, Number(count ?? 0)])));
      }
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

  return (
    <DashboardLayout role="siswa" name={profile?.nama} title="Tryout" onLogout={() => void supabase.auth.signOut()}>
      <div className="dashboard-page student-tryout-page">
        <div className="question-page-heading"><div><span className="eyebrow">SIAP DIKERJAKAN</span><h2>Tryout tersedia</h2><p>Pilih tryout yang sedang dibuka untuk melihat detail dan mulai mengerjakan.</p></div></div>
        {error && <div className="feedback feedback-error" role="alert">{error} <button type="button" onClick={() => void load()}>Coba lagi</button></div>}
        {loading ? <LoadingState label="Memuat tryout…" /> : <>
          {items.length === 0 ? (
            <Card><EmptyState icon="clipboard" title="Belum ada tryout aktif" description="Tryout akan muncul di sini saat guru membuka periode pengerjaan." /></Card>
          ) : (
            <div className="tryout-list">{items.map((item) => (
              <Card className="tryout-card student-tryout-card" key={item.id}>
                <div className="tryout-card-head"><div><Badge tone="success">Sedang Dibuka</Badge><span className="tryout-subject"><Icon name={subjectIconName(item.subjects?.name)} size={14} />{item.subjects?.name ?? 'Mata pelajaran'}</span></div></div>
                <h3>{item.title}</h3><p className="tryout-description">{item.description || 'Tidak ada deskripsi.'}</p>
                <div className="tryout-meta"><span><Icon name="clock" size={15} />{item.duration} menit</span><span>{counts[item.id] === undefined ? '—' : counts[item.id]} soal</span><span>Hingga {formatDate(item.end_at)}</span></div>
                <div className="student-tryout-footer"><span>Periode: {formatDate(item.start_at)} – {formatDate(item.end_at)}</span><Link className="button button-primary" to={`/siswa/tryout/${item.id}`}>Lihat detail <Icon name="arrow" size={15} /></Link></div>
              </Card>
            ))}</div>
          )}

          {upcoming.length > 0 && (
            <section className="upcoming-tryout-section">
              <div className="section-heading"><div><span className="eyebrow">TERJADWAL</span><h2>Jadwal mendatang</h2><p>Tryout yang akan dibuka dalam waktu dekat.</p></div></div>
              <div className="tryout-list">{upcoming.map((item) => (
                <Card className="tryout-card student-tryout-card" key={item.id}>
                  <div className="tryout-card-head"><div><Badge tone="warning">Akan dibuka</Badge><span className="tryout-subject"><Icon name={subjectIconName(item.subjects?.name)} size={14} />{item.subjects?.name ?? 'Mata pelajaran'}</span></div></div>
                  <h3>{item.title}</h3><p className="tryout-description">{item.description || 'Tidak ada deskripsi.'}</p>
                  <div className="tryout-meta"><span><Icon name="clock" size={15} />{item.duration} menit</span><span>{counts[item.id] === undefined ? '—' : counts[item.id]} soal</span><span>Dibuka {formatDate(item.start_at)}</span></div>
                  <div className="student-tryout-footer"><span>Periode: {formatDate(item.start_at)} – {formatDate(item.end_at)}</span><Badge tone="neutral">Belum dimulai</Badge></div>
                </Card>
              ))}</div>
            </section>
          )}
        </>}
      </div>
    </DashboardLayout>
  );
}
