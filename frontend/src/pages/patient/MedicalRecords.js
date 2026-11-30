import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { FileText, Upload, ChevronDown, ChevronUp, Download } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, Badge, Field } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { downloadPrescriptionPDF } from '../../services/pdf';
import { assetUrl } from '../../config';

const statusColor = { completed: 'green', active: 'blue', cancelled: 'red', waiting: 'yellow' };

export default function MedicalRecords() {
  const { API, user } = useAuth();
  const [records, setRecords] = useState({ consultations: [], testResults: [] });
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useState('consultations');

  useEffect(() => {
    axios.get(`${API}/patients/me/records`)
      .then(({ data }) => { setRecords(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [API]);

  const uploadTestResult = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    form.append('testName', file.name.replace(/\.[^.]+$/, ''));
    form.append('date', new Date().toISOString().slice(0, 10));
    try {
      const { data } = await axios.post(`${API}/patients/me/test-results`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setRecords((r) => ({ ...r, testResults: [data, ...r.testResults] }));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Layout title="Medical Records">
      <div style={s.tabs}>
        <button style={{ ...s.tab, ...(tab === 'consultations' ? s.tabActive : {}) }} onClick={() => setTab('consultations')}>
          <FileText size={14} /> Consultations
        </button>
        <button style={{ ...s.tab, ...(tab === 'tests' ? s.tabActive : {}) }} onClick={() => setTab('tests')}>
          <Upload size={14} /> Test Results
        </button>
      </div>

      {tab === 'consultations' && (
        <Card>
          <SectionHeader title="Previous Consultations" icon={FileText} />
          {loading ? <Skeleton /> : records.consultations.length === 0 ? (
            <p style={s.empty}>No consultation records yet.</p>
          ) : records.consultations.map((c) => (
            <div key={c.id} style={s.consultCard}>
              <div style={s.consultHeader} onClick={() => setExpanded(expanded === c.id ? null : c.id)}>
                <div>
                  <div style={s.consultTitle}>Dr. {c.doctor?.name}</div>
                  <div style={s.consultDate}>{new Date(c.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Badge label={c.status} color={statusColor[c.status] || 'gray'} />
                  {expanded === c.id ? <ChevronUp size={16} color="#98938d" /> : <ChevronDown size={16} color="#98938d" />}
                </div>
              </div>

              {expanded === c.id && (
                <div style={s.consultBody}>
                  {c.symptoms && <Field label="Symptoms" value={c.symptoms} />}
                  {c.examinationFindings && <Field label="Examination Findings" value={c.examinationFindings} />}
                  {c.diagnosis && <Field label="Diagnosis" value={c.diagnosis} />}
                  {c.treatmentPlan && <Field label="Treatment Plan" value={c.treatmentPlan} />}
                  {c.clinicalNotes && <Field label="Doctor's Notes" value={c.clinicalNotes} />}
                  {c.followUpDate && <Field label="Follow-up Date" value={c.followUpDate} />}
                  {c.outcome && <Field label="Outcome" value={c.outcome} />}

                  {c.Prescriptions?.length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <div style={s.subheading}>Prescriptions</div>
                      {c.Prescriptions.map((rx) => {
                        const meds = Array.isArray(rx.medications) ? rx.medications : JSON.parse(rx.medications || '[]');
                        return (
                          <div key={rx.id} style={s.rxBlock}>
                            {meds.map((m, i) => (
                              <div key={i} style={s.rxMed}>{m.name}, {m.dose}, {m.frequency}, {m.duration}</div>
                            ))}
                            <button style={s.downloadBtn} onClick={() => downloadPrescriptionPDF(rx, c.doctor, { name: user?.name, phone: user?.phone })}>
                              <Download size={13} /> Download PDF
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {c.Referrals?.length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <div style={s.subheading}>Referrals</div>
                      {c.Referrals.map((r) => (
                        <div key={r.id} style={s.rxBlock}>
                          <div style={s.rxMed}>{r.referralType === 'specialist' ? `Referred to: ${r.specialistType}` : r.referralType === 'hospital' ? `Hospital: ${r.hospitalName}` : `Tests: ${r.recommendedTests}`}</div>
                          {r.reason && <div style={{ fontSize: 13, color: '#6b6763' }}>Reason: {r.reason}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </Card>
      )}

      {tab === 'tests' && (
        <Card>
          <SectionHeader title="Test Results" icon={Upload}
            action={() => document.getElementById('test-upload').click()}
            actionLabel={uploading ? 'Uploading...' : '+ Upload result'}
          />
          <input id="test-upload" type="file" accept="image/*.pdf.doc.docx" style={{ display: 'none' }} onChange={uploadTestResult} />

          {records.testResults.length === 0 ? (
            <div style={s.uploadArea} onClick={() => document.getElementById('test-upload').click()}>
              <Upload size={32} color="#c7c2bc" />
              <p style={{ color: '#98938d', margin: '8px 0 0', fontSize: 14 }}>Upload test results, lab reports or scans</p>
            </div>
          ) : (
            records.testResults.map((t) => (
              <div key={t.id} style={s.testRow}>
                <FileText size={18} color="#131211" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#1d1b1a', fontSize: 14 }}>{t.testName}</div>
                  <div style={{ color: '#98938d', fontSize: 12 }}>{t.date}</div>
                </div>
                {t.fileUrl && (
                  <a href={assetUrl(t.fileUrl)} target="_blank" rel="noreferrer" style={{ color: '#131211', fontSize: 13, fontWeight: 600, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Download size={14} /> View
                  </a>
                )}
              </div>
            ))
          )}
        </Card>
      )}
    </Layout>
  );
}

function Skeleton() {
  return <div style={{ height: 60, background: '#f2f0ed', borderRadius: 8, margin: '8px 0' }} />;
}

const s = {
  tabs: { display: 'flex', gap: 8, marginBottom: 20 },
  tab: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, border: '1.5px solid #e2deda', background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: '#6b6763' },
  tabActive: { background: '#131211', color: '#fff', border: '1.5px solid #131211' },
  empty: { color: '#98938d', textAlign: 'center', padding: '32px 0', fontSize: 14 },
  consultCard: { borderBottom: '1px solid #f2f0ed' },
  consultHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', cursor: 'pointer' },
  consultTitle: { fontWeight: 700, color: '#1d1b1a', fontSize: 14 },
  consultDate: { color: '#98938d', fontSize: 12, marginTop: 2 },
  consultBody: { padding: '0 0 16px' },
  subheading: { fontSize: 12, fontWeight: 700, color: '#6b6763', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 },
  rxBlock: { background: '#faf9f7', borderRadius: 8, padding: '10px 12px', marginBottom: 8 },
  rxMed: { fontSize: 14, color: '#1d1b1a', fontWeight: 500 },
  downloadBtn: { display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: '#131211', cursor: 'pointer', fontSize: 13, fontWeight: 600, marginTop: 6, padding: 0 },
  uploadArea: { border: '2px dashed #e2deda', borderRadius: 10, padding: '40px', textAlign: 'center', cursor: 'pointer', marginBottom: 16 },
  testRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid #f2f0ed' },
};
