import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import editorialIllustration from '../assets/ruanguji-editorial.jpg';
import { BrandLogo, Button, Card, Icon } from '../components/ui';
import { useAuth } from '../contexts/auth-context';
import { useTheme } from '../lib/theme';
import './Landing.css';

const SAMPLE_OPTIONS = [
  { key: 'A', label: '7' },
  { key: 'B', label: '9' },
  { key: 'C', label: '11' },
  { key: 'D', label: '13' },
] as const;

export default function Landing() {
  const { user, profile, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [sampleChoice, setSampleChoice] = useState<string | null>(null);

  if (!loading && user && profile) {
    return <Navigate to={`/${profile.role}`} replace />;
  }

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Link to="/" className="landing-brand">
            <BrandLogo size={36} />
            <span>RuangUji</span>
          </Link>
          <div className="landing-nav-actions">
            <Button
              variant="ghost"
              className="theme-toggle-button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
            </Button>
            <Link to="/login" className="button button-secondary">Masuk</Link>
            <Link to="/register" className="button button-primary">Daftar</Link>
          </div>
        </div>
      </header>

      <main className="landing-container landing-main">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <span className="eyebrow">PLATFORM TRYOUT &amp; EVALUASI BELAJAR</span>
            <h1>
              Persiapkan diri,<br />
              <span>ukur capaian belajar.</span>
            </h1>
            <p>
              RuangUji membantu guru menyusun bank soal dan paket tryout terstruktur, sekaligus memberi siswa pengalaman ujian yang fokus, tenang, dan terukur.
            </p>
            <div className="landing-cta-row">
              <Link to="/register" className="button button-primary">
                Mulai Sekarang <Icon name="arrow" size={16} />
              </Link>
              <Link to="/login" className="button button-secondary">
                Sudah punya akun
              </Link>
            </div>
          </div>

          <div className="landing-hero-visual">
            <img src={editorialIllustration} alt="Ilustrasi belajar dan evaluasi RuangUji" />
          </div>
        </section>

        <section className="landing-features" aria-label="Fitur utama">
          <Card className="landing-feature-card">
            <span className="stat-icon stat-icon-violet"><Icon name="book" size={20} /></span>
            <h3>Bank Soal &amp; Rumus KaTeX</h3>
            <p>Kelola soal per mata pelajaran, unggah gambar ilustrasi, impor massal via CSV, dan tulis rumus matematika dengan rapi.</p>
          </Card>
          <Card className="landing-feature-card">
            <span className="stat-icon stat-icon-blue"><Icon name="clock" size={20} /></span>
            <h3>Mode Fokus &amp; Timer Real-Time</h3>
            <p>Tampilan ujian bebas distraksi dengan navigasi keyboard, penanda ragu-ragu, dan penyimpanan jawaban tahan putus koneksi.</p>
          </Card>
          <Card className="landing-feature-card">
            <span className="stat-icon stat-icon-peach"><Icon name="check" size={20} /></span>
            <h3>Analisis Hasil &amp; Peringkat</h3>
            <p>Siswa langsung melihat skor, peringkat kelas, dan pembahasan soal; guru memantau distribusi nilai serta ekspor laporan.</p>
          </Card>
        </section>

        <section className="landing-demo" aria-label="Simulasi mini interaktif">
          <div className="landing-demo-head">
            <div>
              <span className="eyebrow">PRATINJAU INTERAKTIF</span>
              <h2>Coba pengalaman mengerjakan soal</h2>
              <p>Pilih salah satu jawaban di bawah ini untuk melihat cara kerja evaluasi instan di RuangUji.</p>
            </div>
            {sampleChoice && (
              <Button type="button" variant="secondary" onClick={() => setSampleChoice(null)}>Ulangi contoh</Button>
            )}
          </div>

          <Card className="landing-demo-card">
            <div className="landing-demo-meta">
              <span className="question-number">CONTOH SOAL · MATEMATIKA</span>
              <span className="badge badge-primary">Bobot 1</span>
            </div>
            <p className="landing-demo-question">Jika 3x + 5 = 20, berapakah nilai dari 2x − 1?</p>
            <div className="landing-demo-options" role="group" aria-label="Pilihan contoh soal">
              {SAMPLE_OPTIONS.map((opt) => {
                const isSelected = sampleChoice === opt.key;
                const isCorrect = opt.key === 'B';
                const stateClass = sampleChoice
                  ? isCorrect
                    ? ' is-correct'
                    : isSelected
                      ? ' is-wrong'
                      : ''
                  : '';
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`landing-demo-option${stateClass}`}
                    onClick={() => setSampleChoice(opt.key)}
                    aria-pressed={isSelected}
                  >
                    <span className="question-option-key">{opt.key}</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {sampleChoice && (
              <div className={`landing-demo-feedback ${sampleChoice === 'B' ? 'is-ok' : 'is-err'}`} role="status">
                <strong>{sampleChoice === 'B' ? 'Benar!' : 'Belum tepat.'}</strong>
                <span> 3x = 15 → x = 5, sehingga 2(5) − 1 = 9 (pilihan B).</span>
              </div>
            )}
          </Card>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <span>RuangUji — Platform Tryout Online</span>
          <span>© 2026 RuangUji</span>
        </div>
      </footer>
    </div>
  );
}
