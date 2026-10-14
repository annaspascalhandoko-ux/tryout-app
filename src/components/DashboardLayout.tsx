import { Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Badge, Button, Icon, type IconName } from './ui';

type Role = 'guru' | 'siswa';
type NavItem = { label: string; icon: IconName; href?: string; available?: boolean; badge?: string };

const guruNav: NavItem[] = [
  { label: 'Dashboard', icon: 'grid', href: '/guru', available: true },
  { label: 'Bank Soal', icon: 'book', href: '/guru/bank-soal', available: true },
  { label: 'Paket Try Out', icon: 'clipboard', href: '/guru/paket-tryout', available: true },
  { label: 'Statistik', icon: 'check', href: '/guru/statistik', available: true },
  { label: 'Mata Pelajaran', icon: 'book', href: '/guru#subjects', available: true },
  { label: 'Peserta', icon: 'users', href: '/guru/peserta', available: true },
  { label: 'Pengaturan', icon: 'settings', href: '/guru/pengaturan', available: true },
];

const siswaNav: NavItem[] = [
  { label: 'Beranda', icon: 'grid', href: '/siswa', available: true },
  { label: 'Tryout', icon: 'clipboard', href: '/siswa/tryout', available: true },
  { label: 'Hasil', icon: 'check', href: '/siswa/hasil', available: true },
];

export function DashboardLayout({ role, name, title, onLogout, children }: { role: Role; name?: string; title: string; onLogout: () => void; children: ReactNode }) {
  const location = useLocation();
  const items = role === 'guru' ? guruNav : siswaNav;
  const initial = (name?.trim().charAt(0) || (role === 'guru' ? 'G' : 'S')).toUpperCase();

  return <div className="dashboard-shell">
    <aside className="sidebar">
      <Link to={role === 'guru' ? '/guru' : '/siswa'} className="brand" aria-label="Tryout App beranda">
        <span className="brand-mark"><Icon name="sparkle" size={21} /></span>
        <span className="brand-copy"><strong>RuangUji</strong><small>Learning platform</small></span>
      </Link>

      <div className="sidebar-workspace"><span className="workspace-avatar">R</span><span><strong>Ruang belajar</strong><small>Personal workspace</small></span><Icon name="chevron" size={15} /></div>

      <nav className="side-nav" aria-label={`Navigasi ${role}`}>
        <p className="nav-caption">MENU UTAMA</p>
        {items.map((item) => {
          const active = item.available && (
            item.label === 'Mata Pelajaran'
              ? location.pathname === '/guru' && location.hash === '#subjects'
              : item.href === '/guru/bank-soal'
                ? location.pathname === '/guru/bank-soal'
              : item.href === '/guru/statistik'
                ? location.pathname.startsWith('/guru/statistik')
              : item.href === '/siswa/tryout'
                ? location.pathname.startsWith('/siswa/tryout')
              : item.href === '/siswa/hasil'
                ? location.pathname.startsWith('/siswa/hasil')
                : location.pathname === item.href && !location.hash
          );
          const contents = <><Icon name={item.icon} size={19} /><span>{item.label}</span>{item.badge && <Badge>{item.badge}</Badge>}</>;
          return item.available && item.href
            ? <Link key={item.label} className={`nav-link${active ? ' is-active' : ''}`} to={item.href} aria-current={active ? 'page' : undefined}>{contents}</Link>
            : <button key={item.label} className="nav-link nav-link-disabled" type="button" disabled title="Fitur segera hadir">{contents}</button>;
        })}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-tip"><span className="tip-spark"><Icon name="sparkle" size={16} /></span><strong>Terus berkembang</strong><p>Ruang untuk belajar dan bertumbuh, satu langkah setiap hari.</p></div>
        <div className="sidebar-account">
          <span className="avatar avatar-small">{initial}</span>
          <span className="account-copy"><strong>{name || (role === 'guru' ? 'Guru' : 'Siswa')}</strong><small>{role === 'guru' ? 'Pengajar' : 'Peserta'}</small></span>
          <Button variant="ghost" className="logout-button" onClick={onLogout} title="Logout" aria-label="Logout"><Icon name="logout" size={18} /></Button>
        </div>
      </div>
    </aside>

    <div className="dashboard-main">
      <header className="topbar">
        <div className="topbar-title"><span className="breadcrumb">{role === 'guru' ? 'Guru' : 'Siswa'} <Icon name="chevron" size={14} /></span><h1>{title}</h1></div>
        <div className="topbar-actions"><span className="topbar-date">Platform tryout online</span><span className="avatar">{initial}</span><div className="topbar-user"><strong>{name || (role === 'guru' ? 'Guru' : 'Siswa')}</strong><small>{role === 'guru' ? 'Pengajar' : 'Peserta'}</small></div><Button variant="ghost" className="mobile-logout-button" onClick={onLogout} title="Keluar dari akun" aria-label="Keluar dari akun"><Icon name="logout" size={16} /><span>Keluar</span></Button></div>
      </header>
      <main className="page-content">{children}</main>
    </div>
  </div>;
}

