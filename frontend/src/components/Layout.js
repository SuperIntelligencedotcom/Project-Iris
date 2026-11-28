import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Home, Calendar, FileText, CreditCard, User, LogOut,
  Users, ClipboardList, ChevronLeft, Menu, X, Pill, ShieldCheck, Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';

// Words people actually use. "Prescriptions" and "Records" are what the
// system calls them; "My medicines" and "My notes" are what you would say.
const PATIENT_NAV = [
  { path: '/dashboard',     icon: Home,          label: 'Home' },
  // "See a doctor" used to open a directory of strangers. The way in is now
  // the agent: you say what is wrong, and a doctor is brought in if needed.
  { path: '/care',          icon: Sparkles,      label: 'Get help' },
  { path: '/appointments',  icon: ClipboardList, label: 'My visits' },
  { path: '/prescriptions', icon: Pill,          label: 'My medicines' },
  { path: '/records',       icon: FileText,      label: 'My notes' },
  { path: '/payments',      icon: CreditCard,    label: 'Payments' },
  { path: '/profile',       icon: User,          label: 'My details' },
];

const ADMIN_NAV = [
  { path: '/dashboard', icon: Home,          label: 'Overview' },
  { path: '/admin',     icon: ShieldCheck,   label: 'Approvals' },
  { path: '/profile',   icon: User,          label: 'My details' },
];

const DOCTOR_NAV = [
  { path: '/dashboard',    icon: Home,          label: 'Today' },
  { path: '/appointments', icon: Calendar,      label: 'All visits' },
  { path: '/patients',     icon: Users,         label: 'My patients' },
  { path: '/availability', icon: ClipboardList, label: 'My hours' },
  { path: '/profile',      icon: User,          label: 'My details' },
];

export default function Layout({ children, title, back }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isDoctor = ['doctor', 'nurse', 'health_worker'].includes(user?.role);
  const isAdmin = user?.role === 'admin';
  // The admin was being shown the patient menu — "My medicines" and all.
  const nav = isAdmin ? ADMIN_NAV : isDoctor ? DOCTOR_NAV : PATIENT_NAV;

  const handleLogout = () => {
    if (window.confirm('Sign out? You can sign back in any time.')) logout();
  };

  const NavItems = ({ onClick }) => (
    <>
      {nav.map((item) => {
        const Icon = item.icon;
        const active = location.pathname === item.path;
        return (
          <button
            key={item.path}
            className="press"
            style={{ ...styles.navItem, ...(active ? styles.navItemActive : {}) }}
            onClick={() => { navigate(item.path); onClick?.(); }}
          >
            <Icon size={18} strokeWidth={active ? 2.5 : 1.8} />
            <span style={styles.navLabel}>{item.label}</span>
          </button>
        );
      })}
    </>
  );

  return (
    <div style={styles.shell}>
      {/* ── Desktop sidebar ───────────────────────────────────────────────── */}
      <aside className="sidebar-desktop" style={styles.sidebar}>
        {/* Logo */}
        <div style={styles.sidebarTop}>
          <Logo size={26} showName dark nameSize={16} />
        </div>

        {/* User chip */}
        <div style={styles.userChip}>
          <div style={styles.userInitial}>{user?.name?.[0]?.toUpperCase()}</div>
          <div style={{ overflow: 'hidden' }}>
            <div style={styles.userChipName}>{user?.name}</div>
            <div style={styles.userChipRole}>{user?.role?.replace('_', ' ')}</div>
          </div>
        </div>

        {/* Nav */}
        <nav style={styles.nav}>
          <NavItems />
        </nav>

        {/* Sign out — always at bottom, clearly labelled */}
        <button style={styles.signOutBtn} onClick={handleLogout}>
          <LogOut size={16} strokeWidth={1.8} />
          <span>Sign out</span>
        </button>
      </aside>

      {/* ── Mobile slide-out menu ─────────────────────────────────────────── */}
      {mobileMenuOpen && (
        <div style={styles.mobileOverlay} onClick={() => setMobileMenuOpen(false)}>
          <div style={styles.mobileDrawer} onClick={(e) => e.stopPropagation()}>
            <div style={styles.mobileDrawerTop}>
              <div style={styles.userChip}>
                <div style={styles.userInitial}>{user?.name?.[0]?.toUpperCase()}</div>
                <div>
                  <div style={styles.userChipName}>{user?.name}</div>
                  <div style={styles.userChipRole}>{user?.role?.replace('_', ' ')}</div>
                </div>
              </div>
              <button style={styles.closeDrawerBtn} onClick={() => setMobileMenuOpen(false)}>
                <X size={22} />
              </button>
            </div>
            <nav style={styles.mobileNav}>
              <NavItems onClick={() => setMobileMenuOpen(false)} />
            </nav>
            <button style={styles.mobileSignOut} onClick={handleLogout}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* ── Main content ──────────────────────────────────────────────────── */}
      <div style={styles.main}>
        {/* Top bar */}
        <header style={styles.topBar}>
          <div style={styles.topLeft}>
            {/* Hamburger — mobile only */}
            <button className="bottomnav-mobile" style={styles.hamburger} onClick={() => setMobileMenuOpen(true)}>
              <Menu size={22} />
            </button>

            {back && (
              <button style={styles.backBtn} onClick={() => navigate(back === true ? -1 : back)}>
                <ChevronLeft size={20} />
                <span style={styles.backLabel}>Back</span>
              </button>
            )}
            {title && <h1 style={styles.pageTitle}>{title}</h1>}
          </div>

          {/* Sign out also in top-right on desktop for discoverability */}
          <div style={styles.topRight}>
            <span style={styles.topUserName}>{user?.name}</span>
            <div style={styles.topAvatar}>{user?.name?.[0]?.toUpperCase()}</div>
            <button style={styles.topSignOut} onClick={handleLogout} title="Sign out">
              <LogOut size={16} strokeWidth={1.8} />
            </button>
          </div>
        </header>

        {/* Page content */}
        <main style={styles.content}>{children}</main>

        {/* ── Bottom nav — mobile only ──────────────────────────────────── */}
        <nav className="bottomnav-mobile" style={styles.bottomNav}>
          {nav.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <button
                key={item.path}
                style={{ ...styles.bottomItem, ...(active ? styles.bottomItemActive : {}) }}
                onClick={() => navigate(item.path)}
              >
                <Icon size={21} strokeWidth={active ? 2.5 : 1.8} />
                <span style={styles.bottomLabel}>{item.label}</span>
              </button>
            );
          })}
          {/* Sign out in bottom nav too */}
          <button style={styles.bottomItem} onClick={handleLogout}>
            <LogOut size={21} strokeWidth={1.8} />
            <span style={styles.bottomLabel}>Sign out</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

const styles = {
  shell: { display: 'flex', minHeight: '100vh', background: '#f6f7fb' },

  // Sidebar
  sidebar: { width: 232, background: 'linear-gradient(185deg, #191d33 0%, #15182c 55%, #111427 100%)', display: 'flex', flexDirection: 'column', flexShrink: 0, position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' },
  sidebarTop: { display: 'flex', alignItems: 'center', padding: '22px 20px 18px', borderBottom: '1px solid rgba(255,255,255,0.08)' },
  logoText: { color: '#fff', fontWeight: 800, fontSize: 15, letterSpacing: '-0.01em' },
  userChip: { display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', margin: '10px', background: 'rgba(255,255,255,0.07)', borderRadius: 10 },
  userInitial: { width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,0.15)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15, flexShrink: 0 },
  userChipName: { color: '#fff', fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  userChipRole: { color: 'rgba(255,255,255,0.5)', fontSize: 11, textTransform: 'capitalize' },
  nav: { flex: 1, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 1 },
  navItem: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 8, border: 'none', background: 'none', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', fontSize: 14, fontWeight: 500, textAlign: 'left', width: '100%', transition: 'background 0.12s, color 0.12s' },
  navItemActive: { background: '#fff', color: '#191d33', fontWeight: 700 },
  navLabel: { whiteSpace: 'nowrap' },
  signOutBtn: { display: 'flex', alignItems: 'center', gap: 10, margin: '8px 10px 16px', padding: '11px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.65)', cursor: 'pointer', fontSize: 13, fontWeight: 600, transition: 'all 0.15s' },

  // Mobile overlay + drawer
  mobileOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 200, display: 'flex' },
  mobileDrawer: { width: 260, background: 'linear-gradient(185deg, #191d33 0%, #15182c 55%, #111427 100%)', height: '100%', display: 'flex', flexDirection: 'column', overflowY: 'auto' },
  mobileDrawerTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 14px 0' },
  closeDrawerBtn: { background: 'none', border: 'none', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', padding: 6 },
  mobileNav: { flex: 1, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 1 },
  mobileSignOut: { display: 'flex', alignItems: 'center', gap: 10, margin: '8px 10px 20px', padding: '12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.65)', cursor: 'pointer', fontSize: 14, fontWeight: 600 },

  // Top bar
  topBar: { background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #e9ebf4', padding: '0 20px', height: 58, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, position: 'sticky', top: 0, zIndex: 50 },
  topLeft: { display: 'flex', alignItems: 'center', gap: 8 },
  hamburger: { background: 'none', border: 'none', cursor: 'pointer', color: '#4e5570', display: 'flex', padding: 4, borderRadius: 6, marginRight: 4 },
  backBtn: { display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', color: '#4e5570', padding: '4px 6px', borderRadius: 6, fontSize: 14, fontWeight: 600 },
  backLabel: { fontSize: 14 },
  pageTitle: { fontSize: 16, fontWeight: 700, color: '#191d33', margin: 0 },
  topRight: { display: 'flex', alignItems: 'center', gap: 8 },
  topUserName: { fontSize: 13, color: '#6e7590', fontWeight: 500, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  topAvatar: { width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(165deg, #6b72f8, #474ddb)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 },
  topSignOut: { display: 'flex', alignItems: 'center', padding: '7px', borderRadius: 8, border: '1px solid #dfe2ee', background: '#fafbfd', cursor: 'pointer', color: '#6e7590', flexShrink: 0 },

  // Main
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' },
  content: { flex: 1, padding: '24px 22px 96px', overflowY: 'auto', maxWidth: 940, width: '100%', margin: '0 auto' },

  // Bottom nav
  bottomNav: { position: 'fixed', bottom: 0, left: 0, right: 0, background: '#fff', borderTop: '1px solid #dfe2ee', display: 'flex', justifyContent: 'space-around', alignItems: 'center', padding: '8px 4px 14px', zIndex: 100 },
  bottomItem: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '4px 8px', background: 'none', border: 'none', cursor: 'pointer', color: '#9aa0bb', minWidth: 48 },
  bottomItemActive: { color: '#474ddb' },
  bottomLabel: { fontSize: 10, fontWeight: 600 },
};
