import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Download, Pill } from 'lucide-react';
import Layout from '../components/Layout';
import Card, { SectionHeader, Badge, Field } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import { downloadPrescriptionPDF } from '../services/pdf';

export default function Prescriptions() {
  const { user, API } = useAuth();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    axios.get(`${API}/patients/me/prescriptions`)
      .then(({ data }) => { setPrescriptions(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [API]);

  const isActive = (rx) => !rx.validUntil || new Date(rx.validUntil) >= new Date();

  return (
    <Layout title="Prescriptions">
      <Card>
        <SectionHeader title="My Prescriptions" icon={Pill} />
        {loading ? <Skeleton /> : prescriptions.length === 0 ? (
          <p style={s.empty}>No prescriptions on record.</p>
        ) : prescriptions.map((rx) => {
          const meds = Array.isArray(rx.medications) ? rx.medications : JSON.parse(rx.medications || '[]');
          const active = isActive(rx);
          return (
            <div key={rx.id} style={s.rxCard}>
              <div style={s.rxHeader} onClick={() => setExpanded(expanded === rx.id ? null : rx.id)}>
                <div style={s.rxLeft}>
                  <div style={s.rxName}>{meds[0]?.name}{meds.length > 1 ? ` + ${meds.length - 1} more` : ''}</div>
                  <div style={s.rxDate}>Issued: {new Date(rx.createdAt).toLocaleDateString('en-GB')}</div>
                </div>
                <Badge label={active ? 'Active' : 'Expired'} color={active ? 'green' : 'gray'} />
              </div>

              {expanded === rx.id && (
                <div style={s.rxBody}>
                  <div style={s.medList}>
                    {meds.map((m, i) => (
                      <div key={i} style={s.medRow}>
                        <div style={s.medName}>{m.name}</div>
                        <div style={s.medDetail}>{m.dose} · {m.frequency} · {m.duration}{m.quantity ? ` · ${m.quantity}` : ''}</div>
                      </div>
                    ))}
                  </div>
                  {rx.instructions && <Field label="Instructions" value={rx.instructions} />}
                  {rx.validUntil && <Field label="Valid until" value={rx.validUntil} />}
                  {rx.pharmacyName && <Field label="Pharmacy" value={`${rx.pharmacyName}${rx.pharmacyAddress ? ' — ' + rx.pharmacyAddress : ''}`} />}
                  <button
                    style={s.downloadBtn}
                    onClick={() => downloadPrescriptionPDF(rx, { name: 'Your Doctor' }, { name: user?.name, phone: user?.phone })}
                  >
                    <Download size={14} /> Download PDF
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </Layout>
  );
}

function Skeleton() {
  return <div style={{ height: 60, background: '#f2f2f2', borderRadius: 8, margin: '8px 0' }} />;
}

const s = {
  empty: { color: '#9a9a9a', textAlign: 'center', padding: '32px 0', fontSize: 14 },
  rxCard: { borderBottom: '1px solid #f2f2f2' },
  rxHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', cursor: 'pointer' },
  rxLeft: {},
  rxName: { fontWeight: 700, color: '#1c1c1c', fontSize: 14 },
  rxDate: { color: '#9a9a9a', fontSize: 12, marginTop: 2 },
  rxBody: { padding: '0 0 16px' },
  medList: { background: '#fafafa', borderRadius: 8, padding: '10px 12px', marginBottom: 12 },
  medRow: { padding: '6px 0', borderBottom: '1px solid #e4e4e4' },
  medName: { fontWeight: 600, color: '#1c1c1c', fontSize: 14 },
  medDetail: { color: '#6b6b6b', fontSize: 13, marginTop: 2 },
  downloadBtn: { display: 'inline-flex', alignItems: 'center', gap: 6, background: '#111111', color: '#fff', border: 'none', borderRadius: 7, padding: '8px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600 },
};
