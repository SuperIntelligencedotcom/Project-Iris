import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from './Feedback';
import { PrimaryButton, Textarea, Input } from './Card';

export default function ClinicalAssessment({ consultationId, inline }) {
  const { API } = useAuth();
  const { notify } = useFeedback();
  const [findings, setFindings] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatment, setTreatment] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [outcome, setOutcome] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await axios.patch(`${API}/consultations/${consultationId}`, {
        examinationFindings: findings,
        diagnosis,
        treatmentPlan: treatment,
        clinicalNotes: notes,
        followUpDate,
        outcome,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      notify({ tone: 'error', title: 'Could not save assessment', message: err.response?.data?.error || 'Please try again in a moment.' });
    } finally {
      setSaving(false);
    }
  };

  const style = inline ? {} : { padding: 24, maxWidth: 600 };

  return (
    <div style={style}>
      <Textarea label="Examination findings" value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="Observations, vital signs, physical examination" rows={3} />
      <Textarea label="Diagnosis" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Primary diagnosis and any differential diagnoses" rows={2} />
      <Textarea label="Treatment plan" value={treatment} onChange={(e) => setTreatment(e.target.value)} placeholder="Recommended treatment, lifestyle advice, monitoring" rows={3} />
      <Textarea label="Clinical notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Additional notes for the record" rows={2} />
      <Input label="Follow-up date" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
      <Textarea label="Consultation outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} rows={2} />
      <PrimaryButton onClick={save} disabled={saving} fullWidth>
        {saving ? 'Saving...' : saved ? 'Saved!' : 'Save notes'}
      </PrimaryButton>
    </div>
  );
}
