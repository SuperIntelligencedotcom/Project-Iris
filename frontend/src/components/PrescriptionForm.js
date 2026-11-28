import React, { useState } from 'react';
import { Plus, Trash2, Download } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { downloadPrescriptionPDF } from '../services/pdf';
import { PrimaryButton, Input, Textarea } from './Card';

export default function PrescriptionForm({ consultationId, onClose, inline }) {
  const { user, API } = useAuth();
  const [medications, setMedications] = useState([{ name: '', dose: '', frequency: '', duration: '', quantity: '' }]);
  const [instructions, setInstructions] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [pharmacyName, setPharmacyName] = useState('');
  const [pharmacyAddress, setPharmacyAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');

  const updateMed = (i, field, val) => {
    const updated = [...medications];
    updated[i][field] = val;
    setMedications(updated);
  };
  const addMed = () => setMedications([...medications, { name: '', dose: '', frequency: '', duration: '', quantity: '' }]);
  const removeMed = (i) => setMedications(medications.filter((_, idx) => idx !== i));

  const save = async () => {
    setError('');
    if (medications.some((m) => !m.name || !m.dose)) return setError('Each medication needs a name and dose.');
    setSaving(true);
    try {
      const { data } = await axios.post(`${API}/prescriptions`, {
        consultationId, medications, instructions, validUntil, pharmacyName, pharmacyAddress,
      });
      setSaved(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const download = () => {
    if (!saved) return;
    downloadPrescriptionPDF(saved, { name: user.name, specialization: user.specialization, licenseNumber: user.licenseNumber }, { name: 'Patient', phone: '' });
  };

  if (saved) {
    return (
      <div style={{ textAlign: 'center', padding: '24px 0' }}>
        <div style={{ width: 48, height: 48, background: '#eaeaea', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
          <Download size={22} color="#111111" />
        </div>
        <p style={{ fontWeight: 700, color: '#111111', marginBottom: 16 }}>Prescription saved</p>
        <PrimaryButton onClick={download} fullWidth variant="primary"><Download size={15} /> Download PDF</PrimaryButton>
        {!inline && <PrimaryButton onClick={onClose} fullWidth variant="secondary" style={{ marginTop: 8 }}>Close</PrimaryButton>}
      </div>
    );
  }

  return (
    <div>
      {error && <div style={{ background: '#eaeaea', color: '#111111', borderRadius: 8, padding: '10px 12px', marginBottom: 12, fontSize: 13 }}>{error}</div>}

      {medications.map((med, i) => (
        <div key={i} style={{ background: '#fafafa', borderRadius: 10, padding: '12px', marginBottom: 10, border: '1px solid #e4e4e4' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontWeight: 700, color: '#111111', fontSize: 13 }}>Medication {i + 1}</span>
            {medications.length > 1 && (
              <button onClick={() => removeMed(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#111111', display: 'flex', alignItems: 'center' }}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
          <Input label="Medication name" value={med.name} onChange={(e) => updateMed(i, 'name', e.target.value)} required />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <Input label="Dose" value={med.dose} onChange={(e) => updateMed(i, 'dose', e.target.value)} placeholder="e.g. 500mg" />
            <Input label="Frequency" value={med.frequency} onChange={(e) => updateMed(i, 'frequency', e.target.value)} placeholder="e.g. Twice daily" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <Input label="Duration" value={med.duration} onChange={(e) => updateMed(i, 'duration', e.target.value)} placeholder="e.g. 7 days" />
            <Input label="Quantity" value={med.quantity} onChange={(e) => updateMed(i, 'quantity', e.target.value)} placeholder="e.g. 14 tablets" />
          </div>
        </div>
      ))}

      <button onClick={addMed} style={{ width: '100%', border: '1.5px dashed #c9c9c9', borderRadius: 8, padding: '10px', background: 'none', cursor: 'pointer', color: '#111111', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 14 }}>
        <Plus size={15} /> Add another medication
      </button>

      <Textarea label="Patient instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. Take after meals. Avoid alcohol." />
      <Input label="Valid until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
      <Input label="Pharmacy name (optional)" value={pharmacyName} onChange={(e) => setPharmacyName(e.target.value)} />
      <Input label="Pharmacy address (optional)" value={pharmacyAddress} onChange={(e) => setPharmacyAddress(e.target.value)} />

      <PrimaryButton onClick={save} disabled={saving} fullWidth size="lg">
        {saving ? 'Saving...' : 'Issue prescription'}
      </PrimaryButton>
    </div>
  );
}
