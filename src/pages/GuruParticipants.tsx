import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Feedback, Input, LoadingState } from '../components/ui';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import { segmentParticipants, type ParticipantSegmentLevel } from '../lib/participant-segmentation-ml';
import './GuruParticipants.css';

interface TryoutSummary { tryout_id: number; title: string; completed_count: number }
interface TryoutResult {
  student_name: string;
  score: number | null;
  is_graded: boolean;
  status: 'submitted' | 'auto_submitted';
  started_at: string;
  submitted_at: string | null;
  duration: string | null;
}
interface ParticipantActivity extends TryoutResult { tryout_id: number; tryout_title: string }

const dateTime = (value: string | null) => value
  ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';
const scoreText = (value: number | null) => value === null
  ? '—'
  : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Number(value));

const csvCell = (value: string | number | null) => {
  const text = String(value ?? '');
  const safeText = /^[\s\uFEFF]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
};

export default function GuruParticipants() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [activities, setActivities] = useState<ParticipantActivity[]>([]);
  const [tryoutCount, setTryoutCount] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedTryout, setSelectedTryout] = useState('all');
  const [segmentFilter, setSegmentFilter] = useState<'Semua' | ParticipantSegmentLevel>('Semua');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: statsError } = await supabase.rpc('get_guru_tryout_statistics');
    if (statsError) {
      setActivities([]);
      setTryoutCount(0);
      setError('Data peserta belum dapat dimuat. Coba lagi.');
      setLoading(false);
      return;
    }

    const tryouts = (data ?? []) as TryoutSummary[];
    setTryoutCount(tryouts.length);
    try {
      const responses = await Promise.all(tryouts.map(async (tryout) => {
        const response = await supabase.rpc('get_guru_tryout_results', { p_tryout_id: tryout.tryout_id });
        if (response.error) throw response.error;
        return ((response.data ?? []) as TryoutResult[]).map((result) => ({
          ...result,
          tryout_id: tryout.tryout_id,
          tryout_title: tryout.title,
        }));
      }));
      setActivities(responses.flat().sort((a, b) =>
        new Date(b.submitted_at ?? b.started_at).getTime() - new Date(a.submitted_at ?? a.started_at).getTime(),
      ));
    } catch {
      setActivities([]);
      setError('Riwayat peserta belum dapat dimuat. Coba lagi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => { active = false; };
  }, [load]);

  const availableTryouts = useMemo(() => {
    const tryouts = new Map(activities.map((activity) => [activity.tryout_id, activity.tryout_title]));
    return Array.from(tryouts, ([id, title]) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title, 'id'));
  }, [activities]);

  const segments = useMemo(() => segmentParticipants(activities), [activities]);

  const segmentSummary = useMemo(() => {
    const levels: ParticipantSegmentLevel[] = ['Unggul', 'Berkembang', 'Perlu Pendampingan'];
    const allSegments = Array.from(segments.values());
    return levels.map((level) => {
      const members = allSegments.filter((s) => s.level === level);
      const avg = members.length
        ? Math.round((members.reduce((sum, s) => sum + s.avgScore, 0) / members.length) * 10) / 10
        : 0;
      return { level, count: members.length, avg };
    });
  }, [segments]);

  const filteredActivities = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id');
    return activities.filter((activity) => {
      const matchesTryout = selectedTryout === 'all' || String(activity.tryout_id) === selectedTryout;
      const seg = segments.get(activity.student_name);
      const matchesSegment = segmentFilter === 'Semua' || seg?.level === segmentFilter;
      const matchesSearch = !query
        || activity.student_name.toLocaleLowerCase('id').includes(query)
        || activity.tryout_title.toLocaleLowerCase('id').includes(query);
      return matchesTryout && matchesSegment && matchesSearch;
    });
  }, [activities, search, segmentFilter, segments, selectedTryout]);

  const exportCsv = () => {
    const rows = [
      ['Nama Peserta', 'Paket Tryout', 'Nilai', 'Status', 'Dikumpulkan', 'Durasi'],
      ...filteredActivities.map((activity) => [
        activity.student_name,
        activity.tryout_title,
        activity.is_graded ? scoreText(activity.score) : 'Menunggu penilaian',
        activity.status === 'auto_submitted' ? 'Auto-submit' : 'Manual',
        dateTime(activity.submitted_at),
        activity.duration ?? '—',
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `peserta-tryout-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleLogout = async () => { await supabase.auth.signOut(); navigate('/login'); };

  return <DashboardLayout role="guru" name={profile?.nama} title="Peserta" onLogout={() => void handleLogout()}>
    <div className="dashboard-page guru-participants-page">
      <div className="guru-participants-heading"><div><span className="eyebrow">AKTIVITAS TRYOUT</span><h2>Peserta tryout</h2><p>Siswa yang sudah mengumpulkan paket tryout milikmu.</p></div></div>

      <section className="guru-participants-summary" aria-label="Ringkasan peserta">
        <Card><span>Total penyelesaian</span><strong>{loading ? '—' : activities.length}</strong><small>Entri pengerjaan yang sudah dikumpulkan</small></Card>
        <Card><span>Paket tryout</span><strong>{loading ? '—' : tryoutCount}</strong><small>Paket milik akun Guru ini</small></Card>
      </section>

      {error && <Feedback>{error} <button type="button" onClick={() => void load()}>Coba lagi</button></Feedback>}
      {loading ? <LoadingState label="Memuat peserta…" /> : error ? null : activities.length === 0
        ? <Card><EmptyState icon="users" title={tryoutCount === 0 ? 'Belum ada paket tryout' : 'Belum ada peserta selesai'} description={tryoutCount === 0 ? 'Buat dan publikasikan paket tryout agar peserta dapat mulai mengerjakan.' : 'Hasil peserta akan muncul setelah mereka mengumpulkan tryout.'} /></Card>
        : <>
          {segments.size > 0 && (
            <section className="guru-participants-ml-section" aria-label="Segmentasi peserta K-Means">
              <div className="guru-participants-ml-head">
                <div>
                  <span className="eyebrow">MACHINE LEARNING · K-MEANS</span>
                  <h3>Segmentasi profil peserta</h3>
                  <p>Mengelompokkan {segments.size} peserta berdasarkan rata-rata skor dan konsistensi penyelesaian tepat waktu.</p>
                </div>
                {segmentFilter !== 'Semua' && (
                  <Button type="button" variant="secondary" onClick={() => setSegmentFilter('Semua')}>
                    Tampilkan semua
                  </Button>
                )}
              </div>
              <div className="guru-participants-ml-grid">
                {segmentSummary.map((item) => {
                  const tone = item.level === 'Unggul' ? 'success' : item.level === 'Berkembang' ? 'primary' : 'warning';
                  const active = segmentFilter === item.level;
                  return (
                    <button
                      type="button"
                      key={item.level}
                      className={`guru-ml-segment-card${active ? ' is-active' : ''}`}
                      onClick={() => setSegmentFilter((prev) => (prev === item.level ? 'Semua' : item.level))}
                    >
                      <div className="guru-ml-segment-top">
                        <Badge tone={tone}>ML · {item.level}</Badge>
                        <span>{item.count} siswa</span>
                      </div>
                      <strong>Rata-rata skor {item.avg}</strong>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          <section className="guru-participants-section">
          <div className="guru-participants-toolbar"><div><h3>Riwayat penyelesaian</h3><p>Satu siswa dapat muncul beberapa kali jika menyelesaikan beberapa paket.</p></div><div className="guru-participants-controls"><Input label="Cari peserta atau tryout" id="participant-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ketik nama atau judul tryout" /><div className="field guru-participants-filter"><label htmlFor="participant-tryout-filter">Paket tryout</label><select id="participant-tryout-filter" value={selectedTryout} onChange={(event) => setSelectedTryout(event.target.value)}><option value="all">Semua paket</option>{availableTryouts.map((tryout) => <option key={tryout.id} value={tryout.id}>{tryout.title}</option>)}</select></div><Button type="button" variant="secondary" onClick={exportCsv} disabled={filteredActivities.length === 0}>Unduh CSV</Button></div></div>
          {filteredActivities.length === 0 ? <Card><EmptyState icon="search" title="Tidak ada hasil pencarian" description="Coba kata kunci lain untuk mencari peserta atau paket tryout." /></Card>
            : <Card className="guru-participants-table-wrap"><table className="guru-participants-table"><thead><tr><th>Peserta</th><th>Segmen ML</th><th>Paket tryout</th><th>Nilai</th><th>Status</th><th>Dikumpulkan</th></tr></thead><tbody>{filteredActivities.map((activity) => {
              const seg = segments.get(activity.student_name);
              return <tr key={`${activity.tryout_id}-${activity.student_name}-${activity.started_at}`}><td>{activity.student_name}</td><td>{seg ? <Badge tone={seg.tone}>{seg.level}</Badge> : <span className="guru-pending-score">—</span>}</td><td>{activity.tryout_title}</td><td>{activity.is_graded ? scoreText(activity.score) : <span className="guru-pending-score">Menunggu penilaian</span>}</td><td><Badge tone={activity.status === 'auto_submitted' ? 'warning' : 'success'}>{activity.status === 'auto_submitted' ? 'Auto-submit' : 'Manual'}</Badge></td><td>{dateTime(activity.submitted_at)}</td></tr>;
            })}</tbody></table></Card>}
        </section>
        </>}
    </div>
  </DashboardLayout>;
}

