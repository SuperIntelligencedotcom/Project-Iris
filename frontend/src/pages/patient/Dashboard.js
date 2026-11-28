import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Calendar, FileText, CreditCard, Stethoscope, AlertTriangle, CheckCircle, Clock, ArrowRight } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { Badge, SectionHeader } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';

const statusColor = { confirmed: 'blue', active: 'green', completed: 'gray', cancelled: 'red', pending: 'yellow', waiting: 'yellow' };

export default function PatientDashboard() {
  const { user, API } = useAuth();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/appointments`).catch(() => ({ data: [] })),
      axios.get(`${API}/patients/me/prescriptions`).catch(() => ({ data: [] })),
    ]).then(([appts, rxs]) => {
      setAppointments(appts.data.slice(0, 3));
      setPrescriptions(rxs.data.slice(0, 2));
      setLoading(false);
    });
  }, [API]);

  const upcoming = appointments.filter((a) => ['confirmed','pending'].includes(a.status));

  return (
    <Layout title="Dashboard">
      {/* Welcome */}
      <div style={s.hero}>
        <div>
          <div style={s.heroGreeting}>Good day,</div>
          <div style={s.heroName}>{user?.name}</div>
        </div>
        <button style={s.heroBtn} onClick={() => navigate('/book')}>
          Book Consultation <ArrowRight size={16} />
        </button>
      </div>

      {/* Stats row */}
      <div style={s.statsRow}>
        <StatCard icon={Calendar} label="Upcoming" value={upcoming.length} color="#1e3a5f" onClick={() => navigate('/appointments')} />
        <StatCard icon={Stethoscope} label="Prescriptions" value={prescriptions.length} color="#0d9488" onClick={() => navigate('/prescriptions')} />
        <StatCard icon={FileText} label="Records" value="View" color="#7c3aed" onClick={() => navigate('/records')} />
        <StatCard icon={CreditCard} label="Payments" value="View" color="#b45309" onClick={() => navigate('/payments')} />
      </div>

      {/* Upcoming appointments */}
      <Card style={{ marginBottom: 20 }}>
        <SectionHeader title="Upcoming Appointments" icon={Calendar} action={() => navigate('/appointments')} actionLabel="See all" />
        {loading ? <Skeleton /> : upcoming.length === 0 ? (
          <EmptyState icon={Calendar} message="No upcoming appointments" action={() => navigate('/book')} actionLabel="Book now" />
        ) : upcoming.map((a) => (
          <div key={a.id} style={s.apptRow} onClick={() => navigate(`/consult/${a.roomId || a.id}`)}>
            <div style={s.apptTime}>
              <div style={s.apptDate}>{new Date(a.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
              <div style={s.apptHour}>{new Date(a.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <div style={s.apptInfo}>
              <div style={s.apptDoctor}>Dr. {a.doctor?.name || '—'}</div>
              <div style={s.apptSpec}>{a.doctor?.doctorProfile?.specialization || 'General'} · {a.consultationType}</div>
            </div>
            <Badge label={a.status} color={statusColor[a.status] || 'gray'} />
          </div>
        ))}
      </Card>

      {/* Active prescriptions */}
      {prescriptions.length > 0 && (
        <Card>
          <SectionHeader title="Active Prescriptions" icon={Stethoscope} action={() => navigate('/prescriptions')} actionLabel="See all" />
          {prescriptions.map((rx) => {
            const meds = Array.isArray(rx.medications) ? rx.medications : JSON.parse(rx.medications || '[]');
            return (
              <div key={rx.id} style={s.rxRow}>
                <CheckCircle size={16} color="#16a34a" />
                <div>
                  <div style={s.rxName}>{meds[0]?.name}{meds.length > 1 ? ` +${meds.length - 1} more` : ''}</div>
                  {rx.validUntil && <div style={s.rxExpiry}>Expires {rx.validUntil}</div>}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </Layout>
  );
}

function StatCard({ icon: Icon, label, value, color, onClick }) {
  return (
    <div style={{ ...s.statCard, borderTop: `3px solid ${color}` }} onClick={onClick}>
      <Icon size={20} color={color} />
      <div style={s.statValue}>{value}</div>
      <div style={s.statLabel}>{label}</div>
    </div>
  );
}

function EmptyState({ icon: Icon, message, action, actionLabel }) {
  return (
    <div style={s.empty}>
      <Icon size={32} color="#cbd5e1" />
      <p style={{ color: '#94a3b8', margin: '8px 0 12px', fontSize: 14 }}>{message}</p>
      {action && <button style={s.emptyBtn} onClick={action}>{actionLabel}</button>}
    </div>
  );
}

function Skeleton() {
  return <div style={{ height: 60, background: '#f1f5f9', borderRadius: 8, margin: '8px 0' }} />;
}

const s = {
  hero: { background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', borderRadius: 14, padding: '24px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  heroGreeting: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  heroName: { color: '#fff', fontSize: 22, fontWeight: 800, marginTop: 2 },
  heroBtn: { background: '#fff', color: '#1e3a5f', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 },
  statCard: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '14px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 },
  statValue: { fontSize: 20, fontWeight: 800, color: '#1e293b' },
  statLabel: { fontSize: 12, color: '#64748b' },
  apptRow: { display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: '1px solid #f1f5f9', cursor: 'pointer' },
  apptTime: { width: 48, textAlign: 'center', flexShrink: 0 },
  apptDate: { fontSize: 13, fontWeight: 700, color: '#1e3a5f' },
  apptHour: { fontSize: 11, color: '#94a3b8' },
  apptInfo: { flex: 1 },
  apptDoctor: { fontWeight: 600, color: '#1e293b', fontSize: 14 },
  apptSpec: { fontSize: 12, color: '#64748b', marginTop: 2, textTransform: 'capitalize' },
  rxRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1px solid #f1f5f9' },
  rxName: { fontWeight: 600, color: '#1e293b', fontSize: 14 },
  rxExpiry: { fontSize: 12, color: '#64748b' },
  empty: { textAlign: 'center', padding: '32px 0' },
  emptyBtn: { background: '#1e3a5f', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 20px', cursor: 'pointer', fontWeight: 600, fontSize: 13 },
};
