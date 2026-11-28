import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { User, Phone, Mail, MapPin, AlertCircle, Heart, Pill, Shield } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, Input, Textarea, PrimaryButton } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';

export default function PatientProfile() {
  const { user, updateUser, API } = useAuth();
  const [profile, setProfile] = useState(null);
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
      setProfile(p);
      setDob(p.dateOfBirth || '');
      setGender(p.gender || '');
      setAddress(p.address || '');
      setEcName(p.emergencyContact || '');
      setEcPhone(p.emergencyPhone || '');
      setBloodType(p.bloodType || '');
      setAllergies(p.allergies || '');
      setConditions(p.existingConditions || '');
      setMedications(p.currentMedications || '');
      setOperations(p.previousOperations || '');
      setHistory(p.relevantHistory || '');
      setInsurer(p.insuranceProvider || '');
      setInsuranceNo(p.insuranceNumber || '');
    });
  }, [API]);

  const save = async () => {
    setSaving(true);
    try {
      await axios.patch(`${API}/patients/me`, { name, email });
      await axios.patch(`${API}/patients/me/profile`, {
        dateOfBirth: dob, gender, address,
        emergencyContact: ecName, emergencyPhone: ecPhone,
        bloodType, allergies, existingConditions: conditions,
        currentMedications: medications, previousOperations: operations,
        relevantHistory: history, insuranceProvider: insurer, insuranceNumber: insuranceNo,
      });
      updateUser({ name, email });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'personal', label: 'Personal Details', icon: User },
    { id: 'medical', label: 'Medical History', icon: Heart },
    { id: 'insurance', label: 'Insurance', icon: Shield },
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
            </div>
            <Input label="Home Address" value={address} onChange={(e) => setAddress(e.target.value)} />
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
};
