import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './ui';

export function AuthLayout({ title, description, children, footer }: { title: string; description: string; children: ReactNode; footer: ReactNode }) {
  return <main className="auth-layout">
    <section className="auth-showcase">
      <Link className="auth-brand" to="/login"><span className="brand-mark"><Icon name="sparkle" size={21} /></span><span>RuangUji</span></Link>
      <div className="showcase-copy"><span className="showcase-pill"><span className="live-dot" /> PLATFORM BELAJAR ONLINE</span><h1>Persiapkan diri.<br /><span>Raih lebih.</span></h1><p>Belajar lebih terarah dan jalani setiap tryout dengan percaya diri.</p>
        <div className="showcase-illustration" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="illustration-card illustration-card-main"><span className="illustration-icon"><Icon name="book" size={24} /></span><strong>Belajar terarah</strong><span>Langkah kecil, hasil besar.</span><div className="progress-track"><i /></div></div><div className="illustration-card illustration-card-float"><span className="float-check"><Icon name="check" size={15} /></span><span><strong>Siap menghadapi</strong><small>tryout berikutnya</small></span></div><span className="showcase-spark showcase-spark-a">✳</span><span className="showcase-spark showcase-spark-b">✦</span></div>
      </div>
      <div className="showcase-foot"><span>Belajar, berlatih, bertumbuh.</span><span>© RuangUji</span></div>
    </section>
    <section className="auth-form-side"><div className="auth-form-wrap"><span className="auth-mobile-brand"><span className="brand-mark"><Icon name="sparkle" size={19} /></span>RuangUji</span><div className="auth-form-heading"><span className="eyebrow">SELAMAT DATANG</span><h2>{title}</h2><p>{description}</p></div>{children}<div className="auth-footer">{footer}</div><div className="auth-legal">Dengan melanjutkan, kamu menyetujui ketentuan penggunaan RuangUji.</div></div></section>
  </main>;
}
