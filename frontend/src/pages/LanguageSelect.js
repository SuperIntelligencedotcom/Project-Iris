import React from 'react';
import { useTranslation } from 'react-i18next';

const LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'sw', label: 'Kiswahili', flag: '🇰🇪' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'ha', label: 'Hausa', flag: '🇳🇬' },
  { code: 'yo', label: 'Yorùbá', flag: '🇳🇬' },
  { code: 'am', label: 'አማርኛ', flag: '🇪🇹' },
];

export default function LanguageSelect({ onSelect }) {
  const { t, i18n } = useTranslation();

  const choose = (code) => {
    i18n.changeLanguage(code);
    localStorage.setItem('tele_lang', code);
    if (onSelect) onSelect(code);
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.card}>
        <div style={styles.icon}>🌍</div>
        <h2 style={styles.title}>{t('chooseLanguage')}</h2>
        <div style={styles.grid}>
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              style={styles.langBtn}
              onClick={() => choose(lang.code)}
            >
              <span style={styles.flag}>{lang.flag}</span>
              <span style={styles.langLabel}>{lang.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: { minHeight: '100vh', background: 'linear-gradient(135deg, #1e40af 0%, #0d9488 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { background: '#fff', borderRadius: 20, padding: '40px 32px', maxWidth: 420, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.2)', textAlign: 'center' },
  icon: { fontSize: 56, marginBottom: 12 },
  title: { fontSize: 22, fontWeight: 700, color: '#1e293b', marginBottom: 28 },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  langBtn: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '16px 12px', borderRadius: 12, border: '2px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', transition: 'all 0.2s', fontSize: 14 },
  flag: { fontSize: 32 },
  langLabel: { fontWeight: 600, color: '#334155' },
};
