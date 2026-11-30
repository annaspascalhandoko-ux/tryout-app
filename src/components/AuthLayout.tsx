import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../lib/theme';
import { BrandLogo, Button, Icon } from './ui';

export function AuthLayout({ title, description, children, footer }: { title: string; description: string; children: ReactNode; footer: ReactNode }) {
  const { theme, toggleTheme } = useTheme();

  return <main className="auth-layout">
    <section className="auth-showcase">
      <Link className="auth-brand" to="/login"><BrandLogo size={36} /><span>RuangUji</span></Link>
      <div className="showcase-copy">
        <span className="showcase-pill"><span className="live-dot" /> PLATFORM EVALUASI AKADEMIK</span>
        <h1>Persiapkan diri.<br /><span>Raih lebih.</span></h1>
        <p>Kelola bank soal, jalankan simulasi tryout berbatas waktu, dan evaluasi capaian belajar dalam satu ruang kerja yang terstruktur.</p>
        <div className="showcase-highlights" aria-label="Keunggulan platform">
          <div className="showcase-highlight-item">
            <span className="showcase-highlight-icon"><Icon name="book" size={17} /></span>
            <div><strong>Bank Soal Terstruktur</strong><span>Kelompokkan soal per mata pelajaran dengan bobot penilaian terukur.</span></div>
          </div>
          <div className="showcase-highlight-item">
            <span className="showcase-highlight-icon"><Icon name="clock" size={17} /></span>
            <div><strong>Simulasi Timer Real-Time</strong><span>Jawaban tersimpan otomatis selama ujian berlangsung.</span></div>
          </div>
          <div className="showcase-highlight-item">
            <span className="showcase-highlight-icon"><Icon name="check" size={17} /></span>
            <div><strong>Analisis Hasil &amp; Butir Soal</strong><span>Pantau skor siswa dan tingkat keberhasilan tiap pertanyaan.</span></div>
          </div>
        </div>
      </div>
      <div className="showcase-foot"><span>RuangUji — Sistem Tryout Online</span><span>© 2026 RuangUji</span></div>
    </section>
    <section className="auth-form-side">
      <Button
        variant="ghost"
        className="theme-toggle-button auth-theme-toggle"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
        aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
      </Button>
      <div className="auth-form-wrap">
        <span className="auth-mobile-brand"><BrandLogo size={33} />RuangUji</span>
        <div className="auth-form-heading"><span className="eyebrow">AKSES AKUN</span><h2>{title}</h2><p>{description}</p></div>
        {children}
        <div className="auth-footer">{footer}</div>
        <div className="auth-legal">Dengan melanjutkan, kamu menyetujui ketentuan penggunaan RuangUji.</div>
      </div>
    </section>
  </main>;
}
