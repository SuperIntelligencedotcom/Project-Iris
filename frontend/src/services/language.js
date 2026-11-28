import axios from 'axios';
import i18n from '../i18n';

/**
 * One place that owns "which languages can this app speak?".
 *
 * The list is read from the languages actually configured in i18next, so a
 * newly configured translation appears everywhere (login, navbar, profile)
 * without someone remembering to add it to three hard-coded arrays.
 */
const META = {
  en: { label: 'English', flag: '🇬🇧' },
  sw: { label: 'Kiswahili', flag: '🇰🇪' },
  fr: { label: 'Français', flag: '🇫🇷' },
  ha: { label: 'Hausa', flag: '🇳🇬' },
  yo: { label: 'Yorùbá', flag: '🇳🇬' },
  am: { label: 'አማርኛ', flag: '🇪🇹' },
  zu: { label: 'isiZulu', flag: '🇿🇦' },
};

export function configuredLanguages() {
  const resources = i18n.options?.resources || {};
  return Object.keys(resources)
    .filter((code) => resources[code]?.translation)
    .map((code) => ({
      code,
      label: META[code]?.label || code.toUpperCase(),
      flag: META[code]?.flag || '🌐',
    }));
}

export function currentLanguage() {
  return (i18n.language || localStorage.getItem('tele_lang') || 'en').split('-')[0];
}

/**
 * Change the interface and keep the account in step. The agent replies in
 * `user.language`, so a UI-only change would leave patients answered in a
 * language they can no longer read.
 */
export function applyLanguage(code, { user, updateUser, API } = {}) {
  if (!code) return Promise.resolve();
  const changed = i18n.changeLanguage(code);
  localStorage.setItem('tele_lang', code);
  window.dispatchEvent(new CustomEvent('language-changed', { detail: { code } }));
  // Only patient accounts carry the language the agent replies in. Clinicians
  // get the interface change without a pointless call to a patient endpoint.
  if (user?.role === 'patient' && updateUser && API && user.language !== code) {
    updateUser({ language: code });
    axios.patch(`${API}/patients/me`, { language: code }).catch(() => {});
  }
  return changed;
}
