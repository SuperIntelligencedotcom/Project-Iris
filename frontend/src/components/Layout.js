import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Home, Calendar, FileText, CreditCard, User, LogOut,
  Users, ClipboardList, ChevronLeft, Menu, X, Pill, ShieldCheck, Sparkles,
  Globe, History, Check,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from './Feedback';
import { applyLanguage, configuredLanguages, currentLanguage } from '../services/language';
import Logo from './Logo';

// Words people actually use. "Prescriptions" and "Records" are what the
// system calls them; "My medicines" and "My notes" are what you would say.
// Labels are i18next keys, not English text. A language switch therefore
// repaints the navigation and top bar immediately, on every route.
const PATIENT_NAV = [
  { path: '/dashboard',     icon: Home,          label: 'ui.nav.home' },
  // "See a doctor" used to open a directory of strangers. The way in is now
  // the agent: you say what is wrong, and a doctor is brought in if needed.
  { path: '/care',          icon: Sparkles,      label: 'ui.nav.getHelp' },
  { path: '/conversations', icon: History,       label: 'ui.nav.conversations' },
  { path: '/appointments',  icon: ClipboardList, label: 'ui.nav.appointments' },
  { path: '/prescriptions', icon: Pill,          label: 'ui.nav.medicines' },
  { path: '/records',       icon: FileText,      label: 'ui.nav.notes' },
  { path: '/payments',      icon: CreditCard,    label: 'ui.nav.payments' },
  { path: '/profile',       icon: User,          label: 'ui.nav.profile' },
];

const ADMIN_NAV = [
  { path: '/dashboard', icon: Home,          label: 'ui.nav.overview' },
  { path: '/admin',     icon: ShieldCheck,   label: 'ui.nav.approvals' },
  { path: '/profile',   icon: User,          label: 'ui.nav.profile' },
];

const DOCTOR_NAV = [
  { path: '/dashboard',    icon: Home,          label: 'ui.nav.today' },
  { path: '/appointments', icon: Calendar,      label: 'ui.nav.allVisits' },
  { path: '/patients',     icon: Users,         label: 'ui.nav.patients' },
  { path: '/availability', icon: ClipboardList, label: 'ui.nav.hours' },
  { path: '/profile',      icon: User,          label: 'ui.nav.profile' },
];

// Pages still pass plain English titles; map the common ones so the top bar
// visibly changes too. Anything unmapped falls back to its original text.
const TITLE_KEYS = {
  'Home': 'ui.title.Home',
  'My conversations': 'ui.title.My conversations',
  'Appointments': 'ui.title.Appointments',
  'My Appointments': 'ui.title.My Appointments',
  'My notes': 'ui.title.My notes',
  'Payments': 'ui.title.Payments',
  'My details': 'ui.title.My details',
  'Get help': 'ui.title.Get help',
  'Overview': 'ui.title.Overview',
  'Today': 'ui.title.Today',
  'All visits': 'ui.title.All visits',
  'My patients': 'ui.title.My patients',
  'My hours': 'ui.title.My hours',
};

export default function Layout({ children, title, back }) {
  const { t } = useTranslation();
  const { user, logout, updateUser, API } = useAuth();
  const { notify, confirm } = useFeedback();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef(null);

  const isDoctor = ['doctor', 'nurse', 'health_worker'].includes(user?.role);
  const isAdmin = user?.role === 'admin';
  // The admin was being shown the patient menu — "My medicines" and all.
  const nav = isAdmin ? ADMIN_NAV : isDoctor ? DOCTOR_NAV : PATIENT_NAV;

  useEffect(() => {
    if (!langOpen) return undefined;
    const onOutside = (e) => { if (langRef.current && !langRef.current.contains(e.target)) setLangOpen(false); };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [langOpen]);

  const handleLogout = async () => {
    const ok = await confirm({
      title: t('ui.signOutTitle'),
      message: t('ui.signOutBody'),
      confirmLabel: t('ui.nav.signOut'),
      cancelLabel: t('ui.stayHere'),
    });
    if (ok) logout();
  };

  const switchLanguage = async (code) => {
    const lang = configuredLanguages().find((l) => l.code === code);
    // Wait for i18next to commit the new language, then close and confirm.
    // The useTranslation subscription repaints this Layout during the await.
    await applyLanguage(code, { user, updateUser, API });
    setLangOpen(false);
    notify({
      tone: 'success',
      title: t('ui.languageChanged'),
      message: t('ui.nowSpeaks', { lang: lang?.label || code }),
    });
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
            <span style={styles.navLabel}>{t(item.label)}</span>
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
          <span>{t('ui.nav.signOut')}</span>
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
              {t('ui.nav.signOut')}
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
                <span style={styles.backLabel}>{t('ui.back')}</span>
              </button>
            )}
            {title && <h1 style={styles.pageTitle}>{t(TITLE_KEYS[title] || title)}</h1>}
          </div>

          {/* Language switcher lives next to the name so it is reachable
              from every screen, on every device, without a settings hunt. */}
          <div style={styles.topRight}>
            <div ref={langRef} style={styles.langWrap}>
              <button className="press" style={styles.langBtn} onClick={() => setLangOpen((v) => !v)} title={t('ui.changeLanguage')} aria-label={t('ui.changeLanguage')}>
                <Globe size={15} strokeWidth={2.1} />
                <span style={styles.langCode}>{currentLanguage().toUpperCase()}</span>
              </button>
              {langOpen && (
                <div style={styles.langMenu}>
                  <div style={styles.langMenuHead}>{t('ui.chooseLanguage')}</div>
                  {configuredLanguages().map((lang) => {
                    const active = currentLanguage() === lang.code;
                    return (
                      <button
                        key={lang.code}
                        style={{ ...styles.langItem, ...(active ? styles.langItemActive : {}) }}
                        onClick={() => switchLanguage(lang.code)}
                      >
                        <span style={{ fontSize: 16 }}>{lang.flag}</span>
                        <span style={{ flex: 1, textAlign: 'left' }}>{lang.label}</span>
                        {active && <Check size={15} strokeWidth={2.6} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <span style={styles.topUserName}>{user?.name}</span>
            <div style={styles.topAvatar}>{user?.name?.[0]?.toUpperCase()}</div>
            <button style={styles.topSignOut} onClick={handleLogout} title={t('ui.nav.signOut')}>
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
                <span style={styles.bottomLabel}>{t(item.label)}</span>
              </button>
            );
          })}
          {/* Sign out in bottom nav too */}
          <button style={styles.bottomItem} onClick={handleLogout}>
            <LogOut size={21} strokeWidth={1.8} />
            <span style={styles.bottomLabel}>{t('ui.nav.signOut')}</span>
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
  langWrap: { position: 'relative' },
  langBtn: { display: 'flex', alignItems: 'center', gap: 5, padding: '7px 9px', borderRadius: 8, border: '1px solid #dfe2ee', background: '#fafbfd', color: '#4e5570', cursor: 'pointer' },
  langCode: { fontSize: 11.5, fontWeight: 750, textTransform: 'uppercase' },
  langMenu: { position: 'absolute', top: 44, right: 0, width: 218, maxHeight: 'min(70vh, 380px)', overflowY: 'auto', background: '#fff', border: '1px solid #dfe2ee', borderRadius: 12, boxShadow: '0 18px 46px rgba(17,20,39,0.16)', padding: 6, zIndex: 120 },
  langMenuHead: { fontSize: 11, fontWeight: 750, color: '#9aa0bb', textTransform: 'uppercase', letterSpacing: '0.05em', padding: '8px 10px 6px' },
  langItem: { display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '9px 10px', borderRadius: 8, border: 'none', background: 'none', cursor: 'pointer', fontSize: 13, color: '#4e5570' },
  langItemActive: { background: '#eef0fd', color: '#39408c', fontWeight: 700 },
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
