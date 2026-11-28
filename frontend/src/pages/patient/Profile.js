import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { User, AlertCircle, Heart, Shield, Globe, Users, Trash2, Info } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, Input, Textarea, PrimaryButton } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../components/Feedback';
import { applyLanguage, configuredLanguages, currentLanguage } from '../../services/language';

export default function PatientProfile() {
  const { t } = useTranslation();
  const { user, updateUser, API } = useAuth();
  const { notify } = useFeedback();
  const [tab, setTab] = useState('personal');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Personal
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');
  const [address, setAddress] = useState('');
  const [ecName, setEcName] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [hospital, setHospital] = useState('');
  const [emergencyNumber, setEmergencyNumber] = useState('');
  const [caregiverPhone, setCaregiverPhone] = useState('');
  const [caregivers, setCaregivers] = useState([]);
  const [caregiverError, setCaregiverError] = useState('');

  // Medical
  const [bloodType, setBloodType] = useState('');
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [medications, setMedications] = useState('');
  const [operations, setOperations] = useState('');
  const [history, setHistory] = useState('');

  // Insurance
  const [insurer, setInsurer] = useState('');
  const [insuranceNo, setInsuranceNo] = useState('');

  useEffect(() => {
    axios.get(`${API}/patients/me`).then(({ data }) => {
      setName(data.name || '');
      setEmail(data.email || '');
      const p = data.patientProfile || {};
      setDob(p.dateOfBirth || '');
      setGender(p.gender || '');
      setAddress(p.address || '');
      setEcName(p.emergencyContact || '');
      setEcPhone(p.emergencyPhone || '');
      setHospital(p.nearestHospital || '');
      setEmergencyNumber(p.emergencyNumber || '');
      setBloodType(p.bloodType || '');
      setAllergies(p.allergies || '');
      setConditions(p.existingConditions || '');
      setMedications(p.currentMedications || '');
      setOperations(p.previousOperations || '');
      setHistory(p.relevantHistory || '');
      setInsurer(p.insuranceProvider || '');
      setInsuranceNo(p.insuranceNumber || '');
    });
    axios.get(`${API}/patients/caregivers/mine`).then(({ data }) => setCaregivers(data)).catch(() => {});
  }, [API]);

  const addCaregiver = async () => {
    setCaregiverError('');
    try {
      const { data } = await axios.post(`${API}/patients/caregivers`, { phone: caregiverPhone });
      setCaregivers((prev) => [...prev.filter((c) => c.id !== data.link.id), data.link]);
      setCaregiverPhone('');
    } catch (err) {
      setCaregiverError(err.response?.data?.error || 'Could not link that number');
    }
  };

  const revokeCaregiver = async (id) => {
    await axios.delete(`${API}/patients/caregivers/${id}`).catch(() => {});
    setCaregivers((prev) => prev.filter((c) => c.id !== id));
  };

  const chooseLanguage = async (code) => {
    const lang = configuredLanguages().find((l) => l.code === code);
    await applyLanguage(code, { user, updateUser, API });
    notify({
      tone: 'success',
      title: t('ui.languageChanged'),
      message: t('ui.nowSpeaks', { lang: lang?.label || code }),
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      await axios.patch(`${API}/patients/me`, { name, email });
      await axios.patch(`${API}/patients/me/profile`, {
        dateOfBirth: dob, gender, address,
        emergencyContact: ecName, emergencyPhone: ecPhone, emergencyNumber, nearestHospital: hospital,
        bloodType, allergies, existingConditions: conditions,
        currentMedications: medications, previousOperations: operations,
        relevantHistory: history, insuranceProvider: insurer, insuranceNumber: insuranceNo,
      });
      updateUser({ name, email });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      notify({ tone: 'error', title: 'Could not save your details', message: err.response?.data?.error || 'Please try again in a moment.' });
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'personal', label: 'Personal Details', icon: User },
    { id: 'medical', label: 'Medical History', icon: Heart },
    { id: 'insurance', label: 'Insurance', icon: Shield },
    { id: 'caregivers', label: 'Trusted helpers', icon: Users },
  ];

  return (
    <Layout title="My Profile">
      {/* Tab bar */}
      <div style={s.tabs}>
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} style={{ ...s.tab, ...(tab === t.id ? s.tabActive : {}) }} onClick={() => setTab(t.id)}>
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      <Card>
        {tab === 'personal' && (
          <>
            <SectionHeader title="Personal Details" icon={User} />
            <div style={s.grid2}>
              <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input label="Date of Birth" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
              <Input label="Phone Number" value={user?.phone || ''} onChange={() => {}} hint="Phone cannot be changed" />
              <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#6e7590', marginBottom: 2 }}>
                <Globe size={15} />
                <span style={{ flex: 1 }}>{t('ui.changeLanguage')}</span>
                <select value={currentLanguage()} onChange={(e) => chooseLanguage(e.target.value)} style={s.langBtn}>
                  {configuredLanguages().map((lang) => (
                    <option key={lang.code} value={lang.code}>{lang.flag} {lang.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <Input label="Home Address" value={address} onChange={(e) => setAddress(e.target.value)} />
            <Input label="Nearest hospital / clinic" value={hospital} onChange={(e) => setHospital(e.target.value)} hint="Shown to the clinician who answers an emergency" />
            <Input label="Local emergency number" value={emergencyNumber} onChange={(e) => setEmergencyNumber(e.target.value)} placeholder="e.g. 999, 112, 911" hint="The number Iris tells you to call first" />
            <div style={{ marginBottom: 14 }}>
              <label style={s.label}>Gender</label>
              <div style={s.radioGroup}>
                {['Male','Female','Other','Prefer not to say'].map((g) => (
                  <label key={g} style={s.radioLabel}>
                    <input type="radio" value={g} checked={gender === g} onChange={() => setGender(g)} /> {g}
                  </label>
                ))}
              </div>
            </div>
            <SectionHeader title="Emergency Contact" icon={AlertCircle} />
            <div style={s.grid2}>
              <Input label="Contact Name" value={ecName} onChange={(e) => setEcName(e.target.value)} />
              <Input label="Contact Phone" type="tel" value={ecPhone} onChange={(e) => setEcPhone(e.target.value)} />
            </div>
          </>
        )}

        {tab === 'medical' && (
          <>
            <SectionHeader title="Medical History" icon={Heart} />
            <div style={s.grid2}>
              <div style={{ marginBottom: 14 }}>
                <label style={s.label}>Blood Type</label>
                <select value={bloodType} onChange={(e) => setBloodType(e.target.value)} style={s.select}>
                  <option value="">Unknown</option>
                  {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map((b) => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div />
            </div>
            <Textarea label="Known Allergies" value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. Penicillin, peanuts, latex" />
            <Textarea label="Existing Conditions" value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder="e.g. Hypertension, Diabetes Type 2" />
            <Textarea label="Current Medications" value={medications} onChange={(e) => setMedications(e.target.value)} placeholder="e.g. Metformin 500mg daily" />
            <Textarea label="Previous Operations / Surgeries" value={operations} onChange={(e) => setOperations(e.target.value)} placeholder="e.g. Appendectomy 2018" />
            <Textarea label="Relevant Medical History" value={history} onChange={(e) => setHistory(e.target.value)} placeholder="Family history, past illnesses, vaccinations, etc." rows={4} />
          </>
        )}

        {tab === 'insurance' && (
          <>
            <SectionHeader title="Insurance Details" icon={Shield} />
            <Input label="Insurance Provider" value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder="e.g. NHIF, AXA, Jubilee" />
            <Input label="Insurance / Member Number" value={insuranceNo} onChange={(e) => setInsuranceNo(e.target.value)} />
          </>
        )}

        {tab === 'caregivers' && (
          <>
            <SectionHeader title="Trusted helpers" icon={Users} />
            <p style={s.note}>
              On a shared phone, nobody can see your record unless you add them here. You can
              remove them at any time. A helper can see your history but cannot change it.
            </p>
            <div style={s.linkRow}>
              <Input label="Helper's phone number" value={caregiverPhone} onChange={(e) => setCaregiverPhone(e.target.value)} placeholder="with country code" />
              <button style={s.linkBtn} onClick={addCaregiver} disabled={!caregiverPhone.trim()}>Add</button>
            </div>
            {caregiverError && <p style={s.err}>{caregiverError}</p>}
            {caregivers.length === 0 ? (
              <p style={s.note}>No trusted helpers yet.</p>
            ) : caregivers.map((c) => (
              <div key={c.id} style={s.linkRow}>
                <span style={{ flex: 1, fontSize: 14 }}>
                  <strong>{c.caregiver?.name || 'Helper'}</strong> · {c.caregiver?.phone}
                </span>
                <button style={s.revokeBtn} onClick={() => revokeCaregiver(c.id)}>
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            ))}
          </>
        )}

        <div style={s.disclosure}>
          <Info size={15} />
          <span>
            Iris gives guidance, not a diagnosis. It never prescribes medicine. In an emergency,
            call your local emergency number first — Iris alerts a clinician as well, but it is
            not a substitute for emergency services.
          </span>
        </div>

        <div style={{ marginTop: 8 }}>
          <PrimaryButton onClick={save} disabled={saving} size="lg">
            {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
          </PrimaryButton>
        </div>
      </Card>
    </Layout>
  );
}

const s = {
  tabs: { display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' },
  tab: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, border: '1.5px solid #e2deda', background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: '#6b6763', transition: 'all 0.15s' },
  tabActive: { background: '#131211', color: '#fff', border: '1.5px solid #131211' },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' },
  label: { display: 'block', fontSize: 13, fontWeight: 600, color: '#2e2c2a', marginBottom: 6 },
  select: { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1.5px solid #e2deda', fontSize: 14, outline: 'none', background: '#fff', boxSizing: 'border-box' },
  radioGroup: { display: 'flex', gap: 16, flexWrap: 'wrap' },
  radioLabel: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, cursor: 'pointer', color: '#2e2c2a' },
  langBtn: { padding: '9px 11px', borderRadius: 8, border: '1.5px solid #e2deda', background: '#faf9f7', cursor: 'pointer', fontSize: 13, color: '#2e2c2a', maxWidth: 190 },
  note: { fontSize: 13, color: '#6b6763', lineHeight: 1.6, margin: '0 0 14px' },
  linkRow: { display: 'flex', alignItems: 'flex-end', gap: 10, marginBottom: 12 },
  linkBtn: { padding: '10px 18px', borderRadius: 8, border: 'none', background: '#131211', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: 13.5 },
  revokeBtn: { display: 'flex', alignItems: 'center', gap: 5, padding: '8px 12px', borderRadius: 8, border: '1.5px solid #e2deda', background: '#fff', cursor: 'pointer', fontSize: 12.5, color: '#6b6763' },
  err: { fontSize: 12.5, color: '#b8374e', margin: '-6px 0 12px' },
  disclosure: { display: 'flex', gap: 9, alignItems: 'flex-start', background: '#faf9f7', border: '1px solid #e2deda', borderRadius: 8, padding: '12px 14px', fontSize: 12.5, color: '#6b6763', lineHeight: 1.55, marginTop: 18 },
};
