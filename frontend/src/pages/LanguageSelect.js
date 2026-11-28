import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

const LANGUAGES = [
  { code: 'en', label: 'English',   flag: '🇬🇧' },
  { code: 'sw', label: 'Kiswahili', flag: '🇰🇪' },
  { code: 'fr', label: 'Français',  flag: '🇫🇷' },
  { code: 'ha', label: 'Hausa',     flag: '🇳🇬' },
  { code: 'yo', label: 'Yorùbá',    flag: '🇳🇬' },
  { code: 'am', label: 'አማርኛ',     flag: '🇪🇹' },
];

export default function LanguageSelect({ onSelect, onBack }) {
  const { i18n } = useTranslation();
  const [hovered, setHovered] = useState(null);

  const choose = (code) => {
    i18n.changeLanguage(code);
    localStorage.setItem('tele_lang', code);
    if (onSelect) onSelect(code);
  };

  return (
    <div style={styles.overlay}>
      {/* Back button — always shown, top-left */}
      {onBack && (
        <button style={styles.backBtn} onClick={onBack}>
          ← Back
        </button>
      )}

      <div style={styles.card}>
        <div style={styles.icon}>🌍</div>
        <h2 style={styles.title}>Choose your language</h2>
        <p style={styles.sub}>Choisissez · Chagua · اختر · Выберите</p>

        <div style={styles.grid}>
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              style={{
                ...styles.langBtn,
                ...(hovered === lang.code ? styles.langBtnHover : {}),
                ...(i18n.language === lang.code ? styles.langBtnActive : {}),
              }}
              onMouseEnter={() => setHovered(lang.code)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => choose(lang.code)}
            >
              <span style={styles.flag}>{lang.flag}</span>
              <span style={styles.langLabel}>{lang.label}</span>
              {i18n.language === lang.code && <span style={styles.checkmark}>✓</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #1e40af 0%, #0d9488 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    position: 'relative',
  },
  backBtn: {
    position: 'absolute',
    top: 20,
    left: 20,
    background: 'rgba(255,255,255,0.2)',
    color: '#fff',
    border: 'none',
    borderRadius: 10,
    padding: '10px 16px',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 15,
    backdropFilter: 'blur(4px)',
  },
  card: {
    background: '#fff',
    borderRadius: 20,
    padding: '40px 32px',
    maxWidth: 420,
    width: '100%',
    boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
    textAlign: 'center',
  },
  icon: { fontSize: 56, marginBottom: 12 },
  title: { fontSize: 22, fontWeight: 700, color: '#1e293b', marginBottom: 6 },
  sub: { fontSize: 13, color: '#94a3b8', marginBottom: 24 },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  langBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
    padding: '16px 12px',
    borderRadius: 12,
    border: '2px solid #e2e8f0',
    background: '#f8fafc',
    cursor: 'pointer',
    fontSize: 14,
    position: 'relative',
    transition: 'all 0.15s',
  },
  langBtnHover: {
    border: '2px solid #93c5fd',
    background: '#eff6ff',
    transform: 'translateY(-2px)',
  },
  langBtnActive: {
    border: '2px solid #1e40af',
    background: '#eff6ff',
  },
  flag: { fontSize: 32 },
  langLabel: { fontWeight: 600, color: '#334155' },
  checkmark: {
    position: 'absolute',
    top: 8,
    right: 10,
    color: '#1e40af',
    fontWeight: 800,
    fontSize: 14,
  },
};
