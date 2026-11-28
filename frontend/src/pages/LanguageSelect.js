import { Globe, ArrowLeft, Check } from 'lucide-react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyLanguage, configuredLanguages, currentLanguage } from '../services/language';

export default function LanguageSelect({ onSelect, onBack, languageContext }) {
  // Subscribing here means the checkmark and heading repaint as soon as the
  // language changes, instead of waiting for the picker to close.
  const { t } = useTranslation();
  const [hovered, setHovered] = useState(null);
  // Whatever is configured in i18next is selectable here. Hausa, for example,
  // already had translations but was missing from the old hard-coded list.
  const languages = configuredLanguages();

  const choose = async (code) => {
    await applyLanguage(code, languageContext);
    if (onSelect) onSelect(code);
  };

  return (
    <div style={styles.overlay}>
      {/* Back button — always shown, top-left */}
      {onBack && (
        <button style={styles.backBtn} onClick={onBack}>
          <ArrowLeft size={15} strokeWidth={2.2} /> {t('ui.back')}
        </button>
      )}

      <div style={styles.card}>
        <div style={styles.icon}><Globe size={30} color="#fff" strokeWidth={2} /></div>
        <h2 style={styles.title}>{t('chooseLanguage')}</h2>
        <p style={styles.sub}>Choisissez · Chagua · اختر · Выберите</p>

        <div style={styles.grid}>
          {languages.map((lang) => (
            <button
              key={lang.code}
              style={{
                ...styles.langBtn,
                ...(hovered === lang.code ? styles.langBtnHover : {}),
                ...(currentLanguage() === lang.code ? styles.langBtnActive : {}),
              }}
              onMouseEnter={() => setHovered(lang.code)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => choose(lang.code)}
            >
              <span style={styles.flag}>{lang.flag}</span>
              <span style={styles.langLabel}>{lang.label}</span>
              {currentLanguage() === lang.code && <Check size={15} strokeWidth={2.6} style={styles.checkmark} />}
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
    background: 'linear-gradient(145deg, #000 0%, #1a1a1a 35%, #5c5c5c 72%, #b4b4b4 100%)',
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
  icon: { width: 58, height: 58, borderRadius: 16, background: 'linear-gradient(145deg, #3a3734, #0b0a0a)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' },
  title: { fontSize: 22, fontWeight: 700, color: '#1d1b1a', marginBottom: 6 },
  sub: { fontSize: 13, color: '#98938d', marginBottom: 24 },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  langBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
    padding: '16px 12px',
    borderRadius: 12,
    border: '2px solid #e2deda',
    background: '#faf9f7',
    cursor: 'pointer',
    fontSize: 14,
    position: 'relative',
    transition: 'all 0.15s',
  },
  langBtnHover: {
    border: '2px solid #c7c2bc',
    background: '#f7f5f3',
    transform: 'translateY(-2px)',
  },
  langBtnActive: {
    border: '2px solid #131211',
    background: '#f7f5f3',
  },
  flag: { fontSize: 32 },
  langLabel: { fontWeight: 600, color: '#2e2c2a' },
  checkmark: {
    position: 'absolute',
    top: 8,
    right: 10,
    color: '#131211',
    fontWeight: 800,
    fontSize: 14,
  },
};
