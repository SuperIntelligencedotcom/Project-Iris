import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { downloadPrescriptionPDF } from '../services/pdf';

export default function PrescriptionForm({ consultationId, onClose }) {
  const { t } = useTranslation();
  const { user, API } = useAuth();

  const [medications, setMedications] = useState([{ name: '', dose: '', frequency: '', duration: '' }]);
  const [instructions, setInstructions] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');

  const updateMed = (index, field, value) => {
    const updated = [...medications];
    updated[index][field] = value;
    setMedications(updated);
  };

  const addMed = () => setMedications([...medications, { name: '', dose: '', frequency: '', duration: '' }]);
  const removeMed = (i) => setMedications(medications.filter((_, idx) => idx !== i));

  const save = async () => {
    setError('');
    const incomplete = medications.some((m) => !m.name || !m.dose);
    if (incomplete) return setError('Each medication needs a name and dose.');
    setLoading(true);
    try {
      const res = await axios.post(`${API}/prescriptions`, {
        consultationId,
        medications,
        instructions,
        validUntil,
      });
      setSaved(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save');
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = () => {
    if (!saved) return;
    downloadPrescriptionPDF(
      saved,
      { name: user.name, specialization: user.specialization, licenseNumber: user.licenseNumber },
      { name: 'Patient', phone: '' }
    );
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ fontSize: 22 }}>💊</span>
          <h3 style={styles.title}>{t('addPrescription')}</h3>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {error && <div style={styles.error}>{error}</div>}

        {!saved ? (
          <>
            {medications.map((med, i) => (
              <div key={i} style={styles.medCard}>
                <div style={styles.medHeader}>
                  <span style={{ fontWeight: 700, color: '#1e40af' }}>Medication {i + 1}</span>
                  {medications.length > 1 && (
                    <button style={styles.removeBtn} onClick={() => removeMed(i)}>✕ Remove</button>
                  )}
                </div>
                <Field label={t('medicationName')} value={med.name} onChange={(v) => updateMed(i, 'name', v)} />
                <div style={styles.row}>
                  <Field label={t('dose')} value={med.dose} onChange={(v) => updateMed(i, 'dose', v)} />
                  <Field label={t('frequency')} value={med.frequency} onChange={(v) => updateMed(i, 'frequency', v)} />
                </div>
                <Field label={t('duration')} value={med.duration} onChange={(v) => updateMed(i, 'duration', v)} placeholder="e.g. 7 days" />
              </div>
            ))}

            <button style={styles.addBtn} onClick={addMed}>{t('addMedication')}</button>

            <div style={styles.fieldGroup}>
              <label style={styles.label}>{t('instructions')}</label>
              <textarea
                style={{ ...styles.input, height: 70, resize: 'none' }}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Take after meals, avoid alcohol"
              />
            </div>

            <div style={styles.fieldGroup}>
              <label style={styles.label}>{t('validUntil')}</label>
              <input style={styles.input} type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </div>

            <button style={styles.saveBtn} onClick={save} disabled={loading}>
              {loading ? 'Saving...' : '💾 Save Prescription'}
            </button>
          </>
        ) : (
          <div style={styles.successArea}>
            <div style={{ fontSize: 48 }}>✅</div>
            <p style={{ fontWeight: 700, color: '#16a34a', fontSize: 16 }}>Prescription saved!</p>
            <button style={styles.pdfBtn} onClick={downloadPDF}>📄 {t('downloadPDF')}</button>
            <button style={styles.doneBtn} onClick={onClose}>Done</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <div style={{ marginBottom: 10, flex: 1 }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>{label}</label>
      <input
        style={{ padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e2e8f0', fontSize: 14, width: '100%', boxSizing: 'border-box', outline: 'none' }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

const styles = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 1000 },
  modal: { background: '#fff', borderRadius: '20px 20px 0 0', padding: '24px 20px', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto' },
  header: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 },
  title: { flex: 1, margin: 0, fontSize: 18, fontWeight: 700, color: '#1e293b' },
  closeBtn: { background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#94a3b8' },
  error: { background: '#fee2e2', color: '#dc2626', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 13 },
  medCard: { background: '#f8fafc', borderRadius: 12, padding: '16px', marginBottom: 12, border: '1px solid #e2e8f0' },
  medHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  removeBtn: { background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 13 },
  row: { display: 'flex', gap: 10 },
  fieldGroup: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 },
  input: { padding: '11px 14px', borderRadius: 10, border: '1.5px solid #e2e8f0', fontSize: 14, width: '100%', boxSizing: 'border-box', outline: 'none' },
  addBtn: { background: 'none', border: '2px dashed #cbd5e1', borderRadius: 10, padding: '12px', width: '100%', cursor: 'pointer', color: '#1e40af', fontWeight: 600, marginBottom: 14 },
  saveBtn: { background: 'linear-gradient(135deg, #1e40af, #0d9488)', color: '#fff', border: 'none', borderRadius: 12, padding: '16px', width: '100%', fontSize: 16, fontWeight: 700, cursor: 'pointer' },
  successArea: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '20px 0' },
  pdfBtn: { background: '#1e40af', color: '#fff', border: 'none', borderRadius: 12, padding: '14px 28px', fontSize: 15, fontWeight: 700, cursor: 'pointer', width: '100%' },
  doneBtn: { background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: 12, padding: '14px 28px', fontSize: 15, fontWeight: 600, cursor: 'pointer', width: '100%' },
};
