import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export default function SiswaDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return (
    <div className="app-container">
      <header className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="header-logo">Tryout App - Siswa</div>
        <button onClick={handleLogout} className="btn" style={{ padding: '0.5rem 1rem' }}>
          Logout
        </button>
      </header>
      
      <main className="main-content">
        <div className="hero-section" style={{ textAlign: 'left', alignItems: 'flex-start' }}>
          <h1 className="hero-title">Siswa Dashboard</h1>
          <p className="hero-subtitle">
            Selamat datang, {profile?.nama}!
          </p>
          <div className="status-card" style={{ marginTop: '2rem' }}>
            <p>Role: {profile?.role}</p>
            <p>Dashboard Siswa placeholder. Features coming soon!</p>
          </div>
        </div>
      </main>
    </div>
  );
}
