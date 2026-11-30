import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { User, Award, Camera } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, Input, Textarea, PrimaryButton } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../components/Feedback';
import { assetUrl } from '../../config';

export default function DoctorProfile() {
  const { user, updateUser, API } = useAuth();
  const { notify } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [spec, setSpec] = useState('');
  const [quals, setQuals] = useState('');
  const [regNo, setRegNo] = useState('');
  const [exp, setExp] = useState('');
  const [bio, setBio] = useState('');
  const [fee, setFee] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [langs, setLangs] = useState('');

  useEffect(() => {
    axios.get(`${API}/doctors/me`).then(({ data }) => {
      setName(data.name || '');
      setEmail(data.email || '');
      const p = data.doctorProfile || {};
      setSpec(p.specialization || '');
      setQuals(p.qualifications || '');
      setRegNo(p.registrationNo || '');
      setExp(p.experience?.toString() || '');
      setBio(p.bio || '');
      setFee(p.consultationFee?.toString() || '');
      setCurrency(p.currency || 'USD');
      setLangs(p.languages || '');
    });
  }, [API]);

  const save = async () => {
    setSaving(true);
    try {
      const form = new FormData();
      form.append('name', name);
      form.append('email', email);
      form.append('specialization', spec);
      form.append('qualifications', quals);
      form.append('registrationNo', regNo);
      form.append('experience', exp);
      form.append('bio', bio);
      form.append('consultationFee', fee);
      form.append('currency', currency);
      form.append('languages', langs);
      if (photoFile) form.append('profilePhoto', photoFile);

      await axios.patch(`${API}/doctors/me/profile`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      updateUser({ name, email });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      notify({ tone: 'error', title: 'Could not save your profile', message: err.response?.data?.error || 'Please try again in a moment.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="Professional Profile">
      <Card style={{ marginBottom: 16 }}>
        {/* Photo */}
        <div style={s.photoSection}>
          <div style={s.photoCircle}>
            {user?.profilePhoto ? (
              <img src={assetUrl(user.profilePhoto)} alt="profile" style={s.photoImg} />
            ) : (
              <User size={40} color="#98938d" />
            )}
          </div>
          <div>
            <button style={s.photoBtn} onClick={() => document.getElementById('photo-upload').click()}>
              <Camera size={14} /> {photoFile ? photoFile.name : 'Upload photo'}
            </button>
            <p style={s.photoHint}>JPG or PNG, max 5 MB</p>
          </div>
          <input id="photo-upload" type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setPhotoFile(e.target.files[0])} />
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <SectionHeader title="Personal Information" icon={User} />
        <div style={s.grid2}>
          <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div style={s.grid2}>
          <Input label="Phone Number" value={user?.phone || ''} onChange={() => {}} hint="Cannot be changed" />
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <SectionHeader title="Medical Qualifications" icon={Award} />
        <div style={s.grid2}>
          <Input label="Specialisation" value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="e.g. Cardiology" />
          <Input label="Registration / Licence Number" value={regNo} onChange={(e) => setRegNo(e.target.value)} required />
        </div>
        <Textarea label="Qualifications" value={quals} onChange={(e) => setQuals(e.target.value)} placeholder="e.g. MBChB (Nairobi), MRCP (London), Fellowship in Cardiology" />
        <div style={s.grid2}>
          <Input label="Years of Experience" type="number" value={exp} onChange={(e) => setExp(e.target.value)} />
          <Input label="Languages Spoken" value={langs} onChange={(e) => setLangs(e.target.value)} placeholder="e.g. English, Swahili, French" />
        </div>
        <Textarea label="Professional Bio" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Brief description of your experience and areas of focus" rows={3} />
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <SectionHeader title="Consultation Fee" icon={Award} />
        <div style={s.grid2}>
          <div>
            <label style={s.label}>Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={s.select}>
              {['USD','KES','NGN','GHS','UGX','TZS','ETB','ZAR','XOF','EUR','GBP'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <Input label="Fee per consultation" type="number" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0 = free" />
        </div>
      </Card>

      <PrimaryButton onClick={save} disabled={saving} size="lg" fullWidth>
        {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Profile'}
      </PrimaryButton>
    </Layout>
  );
}

const s = {
  photoSection: { display: 'flex', alignItems: 'center', gap: 20 },
  photoCircle: { width: 80, height: 80, borderRadius: '50%', background: '#f2f0ed', border: '2px solid #e2deda', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  photoImg: { width: '100%', height: '100%', objectFit: 'cover' },
  photoBtn: { display: 'flex', alignItems: 'center', gap: 6, background: '#f2f0ed', border: '1.5px solid #e2deda', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontWeight: 600, fontSize: 13, color: '#2e2c2a' },
  photoHint: { fontSize: 12, color: '#98938d', margin: '4px 0 0' },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' },
  label: { display: 'block', fontSize: 13, fontWeight: 600, color: '#2e2c2a', marginBottom: 6 },
  select: { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1.5px solid #e2deda', fontSize: 14, outline: 'none', background: '#fff', boxSizing: 'border-box', marginBottom: 14 },
};
