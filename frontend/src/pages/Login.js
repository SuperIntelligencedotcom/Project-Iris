import React, { useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const STEPS = { PHONE: 'phone', PROFILE: 'profile' };
const DEMO_OTP = '123456';

export default function Login() {
  const { t } = useTranslation();
  const { login, API } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(STEPS.PHONE);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('patient');
  const [specialization, setSpecialization] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [credentialFile, setCredentialFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isMedical = ['doctor', 'nurse', 'health_worker'].includes(role);

  // Phone submit → request OTP silently → auto-verify with demo code
  const handlePhone = async (e) => {
    e.preventDefault();
    setError('');
    if (!phone.trim()) return setError(t('enterPhone'));
    setLoading(true);
    try {
      const { data: reqData } = await axios.post(`${API}/auth/request-otp`, { phone: phone.trim() });
      const { data: verData } = await axios.post(`${API}/auth/verify-otp`, { phone: phone.trim(), otp: DEMO_OTP });

      if (reqData.isNewUser || !verData.user.name || verData.user.name === 'New User') {
        setStep(STEPS.PROFILE);
      } else {
        login(verData.token, verData.user);
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const completeProfile = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError(t('yourName'));
    if (isMedical && !credentialFile) return setError(t('uploadCredential'));
    setLoading(true);
    try {
      const form = new FormData();
      form.append('phone', phone.trim());
      form.append('name', name.trim());
      form.append('role', role);
      form.append('language', localStorage.getItem('tele_lang') || 'en');
      if (specialization) form.append('specialization', specialization);
      if (licenseNumber) form.append('licenseNumber', licenseNumber);
      if (credentialFile) form.append('credential', credentialFile);

      const { data } = await axios.post(`${API}/auth/complete-profile`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      login(data.token, data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.bg}>
      <div style={styles.card}>
        <div style={styles.logoWrap}>
          <span style={styles.logo}>🏥</span>
          <h1 style={styles.appName}>{t('appName')}</h1>
          <p style={styles.tagline}>{t('tagline')}</p>
        </div>

        {error && <div style={styles.error}>{error}</div>}

        {/* Step 1: Phone number only */}
        {step === STEPS.PHONE && (
          <form onSubmit={handlePhone} style={styles.form}>
            <label style={styles.label}>{t('enterPhone')}</label>
            <div style={styles.phoneRow}>
              <span style={styles.phonePrefix}>+</span>
              <input
                style={styles.input}
                type="tel"
                placeholder="e.g. 254712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoFocus
              />
            </div>
            <p style={styles.hint}>{t('phoneHint')}</p>
            <button style={styles.btn} type="submit" disabled={loading}>
              {loading ? '...' : t('continue')}
            </button>
          </form>
        )}

        {/* Step 2: Name + role */}
        {step === STEPS.PROFILE && (
          <form onSubmit={completeProfile} style={styles.form}>
            <button type="button" style={styles.backLink} onClick={() => { setStep(STEPS.PHONE); setError(''); }}>
              ← {t('back')}
            </button>

            <label style={styles.label}>{t('yourName')}</label>
            <input
              style={styles.input}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />

            <label style={styles.label}>{t('yourRole')}</label>
            <div style={styles.roleGrid}>
              {[
                { value: 'patient',      label: t('patient'),      icon: '🧑' },
                { value: 'doctor',       label: t('doctor'),       icon: '👨‍⚕️' },
                { value: 'nurse',        label: t('nurse'),        icon: '👩‍⚕️' },
                { value: 'health_worker',label: t('healthWorker'), icon: '🏥' },
              ].map((r) => (
                <button
                  key={r.value}
                  type="button"
                  style={{ ...styles.roleBtn, ...(role === r.value ? styles.roleBtnActive : {}) }}
                  onClick={() => setRole(r.value)}
                >
                  <span style={{ fontSize: 28 }}>{r.icon}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, marginTop: 4 }}>{r.label}</span>
                </button>
              ))}
            </div>

            {isMedical && (
              <>
                <label style={styles.label}>{t('specialization')}</label>
                <input
                  style={styles.input}
                  type="text"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder={t('specializationPlaceholder')}
                />

                <label style={styles.label}>{t('licenseNumber')}</label>
                <input
                  style={styles.input}
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                />

                <label style={styles.label}>{t('uploadCredential')}</label>
                <div
                  style={styles.uploadBox}
                  onClick={() => document.getElementById('cred-upload').click()}
                >
                  {credentialFile ? (
                    <span style={{ color: '#16a34a', fontWeight: 600 }}>✅ {credentialFile.name}</span>
                  ) : (
                    <>
                      <span style={{ fontSize: 32 }}>📄</span>
                      <span style={{ marginTop: 8, color: '#64748b' }}>{t('tapToUpload')}</span>
                    </>
                  )}
                  <input
                    id="cred-upload"
                    type="file"
                    accept="image/*,.pdf"
                    style={{ display: 'none' }}
                    onChange={(e) => setCredentialFile(e.target.files[0])}
                  />
                </div>
                <p style={styles.hint}>{t('credentialHint')}</p>
              </>
            )}

            <button style={styles.btn} type="submit" disabled={loading}>
              {loading ? '...' : t('continue')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

const styles = {
  bg: { minHeight: '100vh', background: 'linear-gradient(135deg, #1e40af 0%, #0d9488 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { background: '#fff', borderRadius: 24, padding: '36px 28px', maxWidth: 420, width: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.18)' },
  logoWrap: { textAlign: 'center', marginBottom: 28 },
  logo: { fontSize: 52 },
  appName: { fontSize: 26, fontWeight: 800, color: '#1e40af', margin: '8px 0 4px' },
  tagline: { color: '#64748b', fontSize: 14, margin: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: 14 },
  label: { fontWeight: 600, color: '#334155', fontSize: 14 },
  input: { padding: '14px 16px', borderRadius: 12, border: '2px solid #e2e8f0', fontSize: 16, outline: 'none', width: '100%', boxSizing: 'border-box' },
  phoneRow: { display: 'flex', alignItems: 'center', gap: 8 },
  phonePrefix: { fontSize: 20, fontWeight: 700, color: '#1e40af', paddingLeft: 4 },
  btn: { background: 'linear-gradient(135deg, #1e40af, #0d9488)', color: '#fff', border: 'none', borderRadius: 12, padding: '16px', fontSize: 16, fontWeight: 700, cursor: 'pointer', marginTop: 4 },
  backLink: { background: 'none', border: 'none', color: '#1e40af', cursor: 'pointer', fontSize: 14, padding: '0 0 4px', textAlign: 'left', fontWeight: 600 },
  error: { background: '#fee2e2', color: '#dc2626', borderRadius: 10, padding: '12px 16px', marginBottom: 4, fontSize: 14 },
  hint: { color: '#94a3b8', fontSize: 12, margin: 0 },
  roleGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  roleBtn: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 8px', borderRadius: 12, border: '2px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', transition: 'all 0.2s' },
  roleBtnActive: { border: '2px solid #1e40af', background: '#eff6ff' },
  uploadBox: { border: '2px dashed #cbd5e1', borderRadius: 12, padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', background: '#f8fafc' },
};
