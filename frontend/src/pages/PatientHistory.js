import { UserRound, Activity, ArrowLeft, ClipboardList, Droplet, Cake, TriangleAlert, Pill, FileText, ChevronUp, ChevronDown } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { downloadPrescriptionPDF } from '../services/pdf';

export default function PatientHistory() {
  const { patientId } = useParams();
  const { t } = useTranslation();
  const { API } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => { load(); }, [patientId]);

  const load = async () => {
    try {
      const res = await axios.get(`${API}/consultations/patient/${patientId}/history`);
      setData(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  if (!data) return <Loading />;

  const { patient, consultations } = data;
  const profile = patient?.Patient;

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <button style={{ ...styles.back, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => navigate(-1)}>
          <ArrowLeft size={15} strokeWidth={2.2} /> Back
        </button>
        <h2 style={{ ...styles.title, display: 'inline-flex', alignItems: 'center', gap: 9 }}>
          <ClipboardList size={20} strokeWidth={2} /> {t('patientHistory')}
        </h2>
      </div>

      {/* Patient card */}
      <div style={styles.patientCard}>
        <div style={styles.patientAvatar}><UserRound size={26} strokeWidth={1.8} /></div>
        <div style={styles.patientInfo}>
          <div style={styles.patientName}>{patient?.name}</div>
          <div style={styles.patientMeta}>{patient?.phone}</div>
          {profile && (
            <div style={styles.vitals}>
              {profile.bloodType && <Chip Icon={Droplet} label={profile.bloodType} />}
              {profile.gender && <Chip Icon={UserRound} label={profile.gender} />}
              {profile.dateOfBirth && <Chip Icon={Cake} label={new Date(profile.dateOfBirth).toLocaleDateString()} />}
            </div>
          )}
        </div>
      </div>

      {profile?.allergies && (
        <div style={styles.warningCard}>
          <TriangleAlert size={15} strokeWidth={2} style={{ verticalAlign: '-3px', marginRight: 6 }} />
          <strong>Allergies:</strong> {profile.allergies}
        </div>
      )}

      {profile?.chronicConditions && (
        <div style={styles.infoCard}>
          <Activity size={14} strokeWidth={2} style={{ verticalAlign: '-2px', marginRight: 4 }} /><strong>Chronic Conditions:</strong> {profile.chronicConditions}
        </div>
      )}

      {/* Consultation history */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Consultation History ({consultations.length})</h3>
        {consultations.length === 0 ? (
          <p style={styles.empty}>{t('noHistory')}</p>
        ) : (
          consultations.map((c) => (
            <div key={c.id} style={styles.consultCard}>
              <div
                style={styles.consultHeader}
                onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              >
                <div>
                  <div style={styles.consultDate}>{new Date(c.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
                  <div style={styles.doctorName}>Dr. {c.doctor?.name} · {c.doctor?.specialization || 'General'}</div>
                </div>
                <div style={styles.rightCol}>
                  <span style={{ ...styles.badge, background: c.status === 'completed' ? '#131211' : '#4a4744' }}>{c.status}</span>
                  {expanded === c.id
                    ? <ChevronUp size={17} strokeWidth={2.2} style={styles.arrow} />
                    : <ChevronDown size={17} strokeWidth={2.2} style={styles.arrow} />}
                </div>
              </div>

              {expanded === c.id && (
                <div style={styles.consultBody}>
                  {c.symptoms && <Detail label="Symptoms" value={c.symptoms} />}
                  {c.diagnosis && <Detail label="Diagnosis" value={c.diagnosis} />}
                  {c.notes && <Detail label="Doctor Notes" value={c.notes} />}

                  {c.Prescriptions?.length > 0 && (
                    <div style={styles.rxSection}>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                        <Pill size={15} strokeWidth={2.2} /> Prescriptions
                      </strong>
                      {c.Prescriptions.map((rx) => (
                        <div key={rx.id} style={styles.rxCard}>
                          {(Array.isArray(rx.medications) ? rx.medications : JSON.parse(rx.medications)).map((m, i) => (
                            <div key={i} style={styles.rxItem}>
                              <span style={styles.rxName}>{m.name}</span>
                              <span style={styles.rxDetail}>{m.dose} · {m.frequency} · {m.duration}</span>
                            </div>
                          ))}
                          <button
                            style={styles.pdfBtn}
                            onClick={() => downloadPrescriptionPDF(rx, c.doctor, patient)}
                          >
                            <FileText size={15} strokeWidth={2} style={{ verticalAlign: '-3px', marginRight: 5 }} />
                            {t('downloadPDF')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function Chip({ Icon, label }) {
  return (
    <span style={{ background: '#f7f5f3', color: '#131211', borderRadius: 20, padding: '4px 10px', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <Icon size={13} strokeWidth={2.2} /> {label}
    </span>
  );
}

function Detail({ label, value }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#6b6763', textTransform: 'uppercase', marginBottom: 2 }}>{label}</div>
      <div style={{ color: '#1d1b1a', fontSize: 14 }}>{value}</div>
    </div>
  );
}

function Loading() {
  return <div style={{ padding: 40, textAlign: 'center', color: '#98938d' }}>Loading...</div>;
}

const styles = {
  page: { minHeight: '100vh', background: '#f2f0ed', paddingBottom: 32 },
  header: { background: 'linear-gradient(100deg, #000 0%, #1a1817 42%, #3a3734 72%, #6b6763 100%)', padding: '20px', display: 'flex', alignItems: 'center', gap: 16 },
  back: { background: 'rgba(255,255,255,0.2)', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontWeight: 600 },
  title: { color: '#fff', margin: 0, fontSize: 18, fontWeight: 800 },
  patientCard: { background: '#fff', margin: '16px', borderRadius: 16, padding: '20px', display: 'flex', gap: 16, alignItems: 'flex-start', boxShadow: '0 2px 8px rgba(0,0,0,0.07)' },
  patientAvatar: { fontSize: 52, lineHeight: 1 },
  patientInfo: { flex: 1 },
  patientName: { fontSize: 20, fontWeight: 800, color: '#1d1b1a' },
  patientMeta: { color: '#6b6763', fontSize: 14, marginTop: 2 },
  vitals: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 },
  warningCard: { background: '#faf9f7', borderLeft: '4px solid #6b6763', margin: '0 16px 10px', padding: '12px 16px', borderRadius: 10, fontSize: 14 },
  infoCard: { background: '#f7f5f3', borderLeft: '4px solid #4a4744', margin: '0 16px 10px', padding: '12px 16px', borderRadius: 10, fontSize: 14 },
  section: { padding: '0 16px' },
  sectionTitle: { fontSize: 16, fontWeight: 700, color: '#1d1b1a', marginBottom: 12 },
  empty: { color: '#98938d', textAlign: 'center', padding: 24 },
  consultCard: { background: '#fff', borderRadius: 14, marginBottom: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' },
  consultHeader: { padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' },
  consultDate: { fontWeight: 700, color: '#1d1b1a', fontSize: 15 },
  doctorName: { color: '#6b6763', fontSize: 13, marginTop: 2 },
  rightCol: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 },
  badge: { color: '#fff', borderRadius: 20, padding: '3px 10px', fontSize: 12, fontWeight: 600 },
  arrow: { color: '#98938d', fontSize: 12 },
  consultBody: { padding: '0 16px 16px', borderTop: '1px solid #f2f0ed' },
  rxSection: { marginTop: 12 },
  rxCard: { background: '#faf9f7', borderRadius: 10, padding: '12px', marginTop: 8 },
  rxItem: { display: 'flex', flexDirection: 'column', marginBottom: 6 },
  rxName: { fontWeight: 700, color: '#1d1b1a', fontSize: 14 },
  rxDetail: { color: '#6b6763', fontSize: 13 },
  pdfBtn: { background: '#131211', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 600, marginTop: 8 },
};
