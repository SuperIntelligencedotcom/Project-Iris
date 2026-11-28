import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Home, Calendar, FileText, CreditCard, User, LogOut,
  Stethoscope, Users, ClipboardList, Settings, ChevronLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';

const PATIENT_NAV = [
  { path: '/dashboard',      icon: Home,         label: 'dashboard' },
  { path: '/book',           icon: Calendar,     label: 'bookConsultation' },
  { path: '/appointments',   icon: ClipboardList,label: 'myAppointments' },
  { path: '/records',        icon: FileText,     label: 'medicalRecords' },
  { path: '/prescriptions',  icon: Stethoscope,  label: 'prescriptions' },
  { path: '/payments',       icon: CreditCard,   label: 'payments' },
  { path: '/profile',        icon: User,         label: 'profile' },
];

const DOCTOR_NAV = [
  { path: '/dashboard',      icon: Home,         label: 'dashboard' },
  { path: '/appointments',   icon: Calendar,     label: 'appointments' },
  { path: '/patients',       icon: Users,        label: 'patients' },
  { path: '/availability',   icon: ClipboardList,label: 'availability' },
  { path: '/profile',        icon: User,         label: 'profile' },
];

export default function Layout({ children, title, back }) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const isDoctor = ['doctor','nurse','health_worker'].includes(user?.role);
  const nav = isDoctor ? DOCTOR_NAV : PATIENT_NAV;

  return (
    <div style={s.shell}>
      {/* Sidebar — hidden on mobile, shown on desktop */}
      <aside style={s.sidebar}>
        <div style={s.sidebarLogo}>
          <Stethoscope size={22} color="#fff" />
          <span style={s.sidebarLogoText}>Telemedicine</span>
        </div>
        <nav style={s.nav}>
          {nav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <button
                key={item.path}
                style={{ ...s.navItem, ...(active ? s.navItemActive : {}) }}
                onClick={() => navigate(item.path)}
              >
                <Icon size={18} />
                <span style={s.navLabel}>{t(item.label)}</span>
              </button>
            );
          })}
        </nav>
        <button style={s.logoutBtn} onClick={logout}>
          <LogOut size={16} />
          <span>{t('logout')}</span>
        </button>
      </aside>

      {/* Main area */}
      <div style={s.main}>
        {/* Top bar */}
        <header style={s.topBar}>
          <div style={s.topLeft}>
            {back && (
              <button style={s.backBtn} onClick={() => navigate(back === true ? -1 : back)}>
                <ChevronLeft size={20} />
              </button>
            )}
            <h1 style={s.pageTitle}>{title}</h1>
          </div>
          <div style={s.topRight}>
            <span style={s.userName}>{user?.name}</span>
            <div style={s.avatar}>{user?.name?.[0]?.toUpperCase()}</div>
          </div>
        </header>

        {/* Content */}
        <main style={s.content}>{children}</main>

        {/* Bottom nav — mobile only */}
        <nav style={s.bottomNav}>
          {nav.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <button
                key={item.path}
                style={{ ...s.bottomNavItem, ...(active ? s.bottomNavActive : {}) }}
                onClick={() => navigate(item.path)}
              >
                <Icon size={20} />
                <span style={s.bottomNavLabel}>{t(item.label)}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

const s = {
  shell: { display: 'flex', minHeight: '100vh', background: '#f8fafc' },
  sidebar: {
    width: 220, background: '#1e3a5f', display: 'flex', flexDirection: 'column',
    padding: '0 0 16px', flexShrink: 0,
    '@media (max-width: 768px)': { display: 'none' },
  },
  sidebarLogo: { display: 'flex', alignItems: 'center', gap: 10, padding: '20px 20px 24px', borderBottom: '1px solid rgba(255,255,255,0.1)' },
  sidebarLogoText: { color: '#fff', fontWeight: 800, fontSize: 15 },
  nav: { flex: 1, padding: '16px 10px', display: 'flex', flexDirection: 'column', gap: 2 },
  navItem: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 8, border: 'none', background: 'none', color: 'rgba(255,255,255,0.65)', cursor: 'pointer', fontSize: 13, fontWeight: 500, textAlign: 'left', transition: 'all 0.15s' },
  navItemActive: { background: 'rgba(255,255,255,0.12)', color: '#fff', fontWeight: 700 },
  navLabel: {},
  logoutBtn: { display: 'flex', alignItems: 'center', gap: 8, margin: '0 10px', padding: '10px 12px', borderRadius: 8, border: 'none', background: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 13 },
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 },
  topBar: { background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '0 24px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 },
  topLeft: { display: 'flex', alignItems: 'center', gap: 10 },
  backBtn: { background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex', padding: 4, borderRadius: 6 },
  pageTitle: { fontSize: 17, fontWeight: 700, color: '#1e293b', margin: 0 },
  topRight: { display: 'flex', alignItems: 'center', gap: 10 },
  userName: { fontSize: 13, color: '#64748b', fontWeight: 500 },
  avatar: { width: 34, height: 34, borderRadius: '50%', background: '#1e3a5f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 },
  content: { flex: 1, padding: '24px', overflowY: 'auto', paddingBottom: 80 },
  bottomNav: { position: 'fixed', bottom: 0, left: 0, right: 0, background: '#fff', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-around', padding: '8px 0 12px', zIndex: 100 },
  bottomNavItem: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '4px 12px', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 10, fontWeight: 500 },
  bottomNavActive: { color: '#1e3a5f' },
  bottomNavLabel: { fontSize: 10 },
};
