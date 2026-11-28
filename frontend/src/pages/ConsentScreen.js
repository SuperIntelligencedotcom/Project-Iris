import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Shield, Lock, FileText, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ConsentScreen() {
  const { user, updateUser, API } = useAuth();
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);

  const accept = async () => {
    if (!agreed) return;
    setSaving(true);
    try {
      await axios.patch(`${API}/patients/me`, { consentGiven: true });
      updateUser({ consentGiven: true });
      navigate('/dashboard');
    } catch {
      navigate('/dashboard');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={s.page}>
      <div style={s.card}>
        <div style={s.iconRow}>
          <Shield size={40} color="#1e3a5f" />
        </div>
        <h1 style={s.title}>Privacy & Consent</h1>
        <p style={s.subtitle}>Before using Telemedicine, please read and accept the following.</p>

        <div style={s.points}>
          <Point icon={Lock} title="Your data is protected" desc="All medical records and personal information are encrypted and stored securely. Only authorised clinicians involved in your care can access them." />
          <Point icon={FileText} title="Consultation records" desc="Consultations, prescriptions, and clinical notes are recorded to support your ongoing care and may be accessed by your treating doctors." />
          <Point icon={Shield} title="Verified doctors only" desc="All medical professionals on this platform have their credentials verified before they can conduct consultations." />
        </div>

        <div style={s.checkRow}>
          <input id="consent-check" type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ width: 18, height: 18, cursor: 'pointer' }} />
          <label htmlFor="consent-check" style={s.checkLabel}>
            I understand and consent to the collection and use of my medical information for the purpose of receiving healthcare through this platform.
          </label>
        </div>

        <button style={{ ...s.btn, ...(agreed ? {} : s.btnDisabled) }} onClick={accept} disabled={!agreed || saving}>
          {saving ? 'Please wait...' : 'Accept and continue'} <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}

function Point({ icon: Icon, title, desc }) {
  return (
    <div style={s.point}>
      <Icon size={20} color="#1e3a5f" style={{ flexShrink: 0, marginTop: 2 }} />
      <div>
        <div style={s.pointTitle}>{title}</div>
        <div style={s.pointDesc}>{desc}</div>
      </div>
    </div>
  );
}

const s = {
  page: { minHeight: '100vh', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { background: '#fff', borderRadius: 16, padding: '36px 28px', maxWidth: 480, width: '100%', boxShadow: '0 4px 24px rgba(0,0,0,0.08)' },
  iconRow: { textAlign: 'center', marginBottom: 16 },
  title: { fontSize: 24, fontWeight: 800, color: '#1e293b', textAlign: 'center', margin: '0 0 8px' },
  subtitle: { color: '#64748b', fontSize: 14, textAlign: 'center', marginBottom: 28, lineHeight: 1.6 },
  points: { display: 'flex', flexDirection: 'column', gap: 20, marginBottom: 28 },
  point: { display: 'flex', gap: 14 },
  pointTitle: { fontWeight: 700, color: '#1e293b', fontSize: 14, marginBottom: 4 },
  pointDesc: { color: '#64748b', fontSize: 13, lineHeight: 1.6 },
  checkRow: { display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 24, padding: '16px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' },
  checkLabel: { fontSize: 13, color: '#334155', lineHeight: 1.6, cursor: 'pointer' },
  btn: { width: '100%', padding: '14px', background: '#1e3a5f', color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnDisabled: { background: '#94a3b8', cursor: 'not-allowed' },
};
