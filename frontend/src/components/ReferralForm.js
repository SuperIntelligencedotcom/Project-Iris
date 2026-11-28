import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from './Feedback';
import { PrimaryButton, Input, Textarea, Select } from './Card';

export default function ReferralForm({ consultationId, patientId, onClose, inline }) {
  const { API } = useAuth();
  const { notify } = useFeedback();
  const [type, setType] = useState('specialist');
  const [specialistType, setSpecialistType] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [reason, setReason] = useState('');
  const [urgency, setUrgency] = useState('routine');
  const [letter, setLetter] = useState('');
  const [tests, setTests] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/referrals`, {
        consultationId,
        patientId,
        referralType: type,
        specialistType,
        hospitalName,
        reason,
        urgency,
        letterContent: letter,
        recommendedTests: tests,
      });
      setSaved(true);
      setTimeout(() => { setSaved(false); if (onClose) onClose(); }, 1500);
    } catch (err) {
      notify({ tone: 'error', title: 'Could not send referral', message: err.response?.data?.error || 'Please try again in a moment.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <Select
        label="Referral type"
        value={type}
        onChange={(e) => setType(e.target.value)}
        options={[
          { value: 'specialist', label: 'Specialist referral' },
          { value: 'hospital', label: 'Hospital referral' },
          { value: 'test', label: 'Recommended tests' },
        ]}
      />
      <Select
        label="Urgency"
        value={urgency}
        onChange={(e) => setUrgency(e.target.value)}
        options={[
          { value: 'routine', label: 'Routine' },
          { value: 'urgent', label: 'Urgent (within a week)' },
          { value: 'emergency', label: 'Emergency (immediate)' },
        ]}
      />
      {type === 'specialist' && <Input label="Specialist type" value={specialistType} onChange={(e) => setSpecialistType(e.target.value)} placeholder="e.g. Cardiologist, Oncologist" />}
      {type === 'hospital' && <Input label="Hospital name" value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} />}
      {type === 'test' && <Textarea label="Recommended tests" value={tests} onChange={(e) => setTests(e.target.value)} placeholder="e.g. Full blood count, chest X-ray, ECG" />}
      <Textarea label="Reason for referral" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      <Textarea label="Referral letter content" value={letter} onChange={(e) => setLetter(e.target.value)} placeholder="To whom it may concern..." rows={5} />
      <PrimaryButton onClick={save} disabled={saving} fullWidth>
        {saving ? 'Saving...' : saved ? 'Referral saved!' : 'Issue referral'}
      </PrimaryButton>
    </div>
  );
}
