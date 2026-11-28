import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Stethoscope, UserRound, HeartPulse, Home } from 'lucide-react';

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

  // The seeded cast, offered as one-tap sign-in so nobody has to type a
  // phone number correctly to see the app with data in it.
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [showDemo, setShowDemo] = useState(false);
  const [signingInAs, setSigningInAs] = useState(null);

  useEffect(() => {
    axios.get(`${API}/auth/demo-accounts`)
      .then(({ data }) => setDemoAccounts(Array.isArray(data) ? data : []))
      .catch(() => setDemoAccounts([]));
  }, [API]);

  // Sign straight in as one of them — no typing, no code.
  const signInAs = async (account) => {
    setError('');
    setSigningInAs(account.phone);
    try {
      await axios.post(`${API}/auth/request-otp`, { phone: account.phone });
      const { data } = await axios.post(`${API}/auth/verify-otp`, { phone: account.phone, otp: DEMO_OTP });
      login(data.token, data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not open that account.');
      setSigningInAs(null);
    }
  };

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
          <span style={styles.logo}><Stethoscope size={30} color="#fff" strokeWidth={2} /></span>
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

            {/* One tap into any demo account — the reliable way in */}
            {demoAccounts.length > 0 && (
              <>
                <div style={styles.orRow}>
                  <span style={styles.orLine} />
                  <span style={styles.orText}>or open a demo account</span>
                  <span style={styles.orLine} />
                </div>

                {!showDemo ? (
                  <button type="button" className="press" style={styles.demoToggle} onClick={() => setShowDemo(true)}>
                    Show {demoAccounts.length} demo accounts
                  </button>
                ) : (
                  <div style={styles.demoList}>
                    {['patient', 'doctor', 'admin'].map((group) => {
                      const rows = demoAccounts.filter((a) =>
                        group === 'patient' ? a.role === 'patient'
                        : group === 'admin' ? a.role === 'admin'
                        : ['doctor', 'nurse', 'health_worker'].includes(a.role));
                      if (!rows.length) return null;
                      return (
                        <div key={group}>
                          <div style={styles.demoGroup}>
                            {group === 'patient' ? 'Patients' : group === 'admin' ? 'Admin' : 'Doctors & staff'}
                          </div>
                          {rows.map((a) => (
                            <button
                              key={a.phone}
                              type="button"
                              className="press"
                              style={styles.demoRow}
                              disabled={!!signingInAs}
                              onClick={() => signInAs(a)}
                            >
                              <span style={styles.demoAvatar}>{a.name?.[0]?.toUpperCase()}</span>
                              <span style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                                <span style={styles.demoName}>
                                  {a.name}
                                  {a.pending && <span style={styles.demoTag}>awaiting approval</span>}
                                </span>
                                <span style={styles.demoDetail}>{a.detail || a.role}</span>
                              </span>
                              <span style={styles.demoGo}>
                                {signingInAs === a.phone ? '…' : '→'}
                              </span>
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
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
                { value: 'patient',      label: t('patient'),      Icon: UserRound },
                { value: 'doctor',       label: t('doctor'),       Icon: Stethoscope },
                { value: 'nurse',        label: t('nurse'),        Icon: HeartPulse },
                { value: 'health_worker',label: t('healthWorker'), Icon: Home },
              ].map((r) => (
                <button
                  key={r.value}
                  type="button"
                  style={{ ...styles.roleBtn, ...(role === r.value ? styles.roleBtnActive : {}) }}
                  onClick={() => setRole(r.value)}
                >
                  <r.Icon size={24} strokeWidth={1.8} color={role === r.value ? '#000' : '#6b6b6b'} />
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
                    <span style={{ color: '#111111', fontWeight: 600 }}>✅ {credentialFile.name}</span>
                  ) : (
                    <>
                      <span style={{ fontSize: 32 }}>📄</span>
                      <span style={{ marginTop: 8, color: '#6b6b6b' }}>{t('tapToUpload')}</span>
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

        {/* Anyone can see what an appointment looks like before signing in */}
        <button type="button" className="press" style={styles.demoLink} onClick={() => navigate('/demo')}>
          See an example call first
        </button>
      </div>
    </div>
  );
}

const styles = {
  bg: { minHeight: '100vh', background: 'linear-gradient(145deg, #000 0%, #1a1a1a 35%, #5c5c5c 72%, #b4b4b4 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { background: '#fff', borderRadius: 24, padding: '36px 28px', maxWidth: 420, width: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.18)' },
  demoLink: { display: 'block', width: '100%', background: 'none', border: 'none', color: '#6b6b6b', fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '22px 0 0', textAlign: 'center', textDecoration: 'underline', textUnderlineOffset: 3 },
  orRow: { display: 'flex', alignItems: 'center', gap: 12, margin: '22px 0 14px' },
  orLine: { flex: 1, height: 1, background: '#e4e4e4' },
  orText: { fontSize: 12, color: '#9a9a9a', fontWeight: 600, whiteSpace: 'nowrap' },
  demoToggle: { width: '100%', background: '#fff', border: '1.5px solid #e4e4e4', borderRadius: 10, padding: '13px', fontSize: 14, fontWeight: 700, color: '#111111', cursor: 'pointer' },
  demoList: { maxHeight: 290, overflowY: 'auto', margin: '0 -4px', padding: '0 4px' },
  demoGroup: { fontSize: 11, fontWeight: 700, color: '#9a9a9a', textTransform: 'uppercase', letterSpacing: '0.07em', margin: '14px 0 7px' },
  demoRow: { display: 'flex', alignItems: 'center', gap: 11, width: '100%', background: '#fff', border: '1px solid #e4e4e4', borderRadius: 10, padding: '10px 12px', cursor: 'pointer', marginBottom: 6 },
  demoAvatar: { width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3a3a, #000)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 },
  demoName: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: '#111111' },
  demoTag: { background: '#f2f2f2', color: '#6b6b6b', fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 99, textTransform: 'uppercase', letterSpacing: '0.04em' },
  demoDetail: { display: 'block', fontSize: 12, color: '#6b6b6b', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  demoGo: { color: '#9a9a9a', fontSize: 16, flexShrink: 0 },
  logoWrap: { textAlign: 'center', marginBottom: 28 },
  logo: { width: 58, height: 58, borderRadius: 16, background: 'linear-gradient(145deg, #3a3a3a, #000)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
  appName: { fontSize: 26, fontWeight: 800, color: '#111111', margin: '8px 0 4px' },
  tagline: { color: '#6b6b6b', fontSize: 14, margin: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: 14 },
  label: { fontWeight: 600, color: '#2e2e2e', fontSize: 14 },
  input: { padding: '14px 16px', borderRadius: 12, border: '2px solid #e4e4e4', fontSize: 16, outline: 'none', width: '100%', boxSizing: 'border-box' },
  phoneRow: { display: 'flex', alignItems: 'center', gap: 8 },
  phonePrefix: { fontSize: 20, fontWeight: 700, color: '#111111', paddingLeft: 4 },
  btn: { background: 'linear-gradient(160deg, #000 0%, #1c1c1c 48%, #4a4a4a 100%)', color: '#fff', border: 'none', borderRadius: 12, padding: '16px', fontSize: 16, fontWeight: 700, cursor: 'pointer', marginTop: 4 },
  backLink: { background: 'none', border: 'none', color: '#111111', cursor: 'pointer', fontSize: 14, padding: '0 0 4px', textAlign: 'left', fontWeight: 600 },
  error: { background: '#eaeaea', color: '#111111', borderRadius: 10, padding: '12px 16px', marginBottom: 4, fontSize: 14 },
  hint: { color: '#9a9a9a', fontSize: 12, margin: 0 },
  roleGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  roleBtn: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 8px', borderRadius: 12, border: '2px solid #e4e4e4', background: '#fafafa', cursor: 'pointer', transition: 'all 0.2s' },
  roleBtnActive: { border: '2px solid #111111', background: '#f5f5f5' },
  uploadBox: { border: '2px dashed #c9c9c9', borderRadius: 12, padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', background: '#fafafa' },
};
