import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Calendar, Users, CheckCircle, Clock, ArrowRight, Video } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { Badge, SectionHeader } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';

const statusColor = { confirmed: 'blue', active: 'green', completed: 'gray', cancelled: 'red', pending: 'yellow' };

export default function DoctorDashboard() {
  const { user, API } = useAuth();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API}/doctors/me/appointments`).then(({ data }) => {
      setAppointments(data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [API]);

  const today = appointments.filter((a) => {
    const d = new Date(a.scheduledAt);
    const now = new Date();
    return d.toDateString() === now.toDateString() && ['confirmed','pending','active'].includes(a.status);
  });
  const upcoming = appointments.filter((a) => new Date(a.scheduledAt) > new Date() && ['confirmed','pending'].includes(a.status));
  const completed = appointments.filter((a) => a.status === 'completed').length;

  return (
    <Layout title="Doctor Dashboard">
      <div style={s.hero}>
        <div>
          <div style={s.heroSub}>Welcome back,</div>
          <div style={s.heroName}>Dr. {user?.name}</div>
        </div>
        <button style={s.heroBtn} onClick={() => navigate('/availability')}>
          Manage Availability <ArrowRight size={16} />
        </button>
      </div>

      <div style={s.stats}>
        <StatCard icon={Clock} label="Today" value={today.length} color="#1e3a5f" />
        <StatCard icon={Calendar} label="Upcoming" value={upcoming.length} color="#0d9488" />
        <StatCard icon={CheckCircle} label="Completed" value={completed} color="#7c3aed" />
        <StatCard icon={Users} label="Patients" value={appointments.length} color="#b45309" />
      </div>

      {/* Today's appointments */}
      <Card style={{ marginBottom: 20 }}>
        <SectionHeader title="Today's Appointments" icon={Calendar} action={() => navigate('/appointments')} actionLabel="All appointments" />
        {loading ? <Skeleton /> : today.length === 0 ? (
          <p style={s.empty}>No appointments scheduled for today.</p>
        ) : today.map((a) => (
          <div key={a.id} style={s.apptRow}>
            <div style={s.apptTime}>
              <div style={s.apptHour}>{new Date(a.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
              <div style={s.apptDur}>{a.durationMinutes}m</div>
            </div>
            <div style={s.apptInfo}>
              <div style={s.apptPatient}>{a.patient?.name}</div>
              <div style={s.apptReason}>{a.reason || '—'}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <Badge label={a.status} color={statusColor[a.status] || 'gray'} />
              {['confirmed','active'].includes(a.status) && (
                <button style={s.joinBtn} onClick={() => navigate(`/consult/${a.roomId || a.id}`)}>
                  <Video size={13} /> Join
                </button>
              )}
            </div>
          </div>
        ))}
      </Card>

      {/* Upcoming */}
      <Card>
        <SectionHeader title="Upcoming Appointments" icon={Clock} />
        {loading ? <Skeleton /> : upcoming.slice(0, 5).map((a) => (
          <div key={a.id} style={s.apptRow}>
            <div style={s.apptTime}>
              <div style={s.apptDate}>{new Date(a.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
              <div style={s.apptHour}>{new Date(a.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <div style={s.apptInfo}>
              <div style={s.apptPatient}>{a.patient?.name}</div>
              <div style={s.apptReason}>{a.reason || '—'}</div>
            </div>
            <Badge label={a.status} color={statusColor[a.status] || 'gray'} />
          </div>
        ))}
      </Card>
    </Layout>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div style={{ ...s.statCard, borderTop: `3px solid ${color}` }}>
      <Icon size={18} color={color} />
      <div style={s.statVal}>{value}</div>
      <div style={s.statLabel}>{label}</div>
    </div>
  );
}

function Skeleton() {
  return <div style={{ height: 60, background: '#f1f5f9', borderRadius: 8, margin: '8px 0' }} />;
}

const s = {
  hero: { background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', borderRadius: 14, padding: '24px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  heroSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  heroName: { color: '#fff', fontSize: 22, fontWeight: 800, marginTop: 2 },
  heroBtn: { background: '#fff', color: '#1e3a5f', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 },
  statCard: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '14px', display: 'flex', flexDirection: 'column', gap: 4 },
  statVal: { fontSize: 20, fontWeight: 800, color: '#1e293b' },
  statLabel: { fontSize: 12, color: '#64748b' },
  empty: { color: '#94a3b8', textAlign: 'center', padding: '24px 0', fontSize: 14 },
  apptRow: { display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: '1px solid #f1f5f9' },
  apptTime: { width: 52, textAlign: 'center', flexShrink: 0 },
  apptDate: { fontSize: 12, fontWeight: 700, color: '#1e3a5f' },
  apptHour: { fontSize: 13, fontWeight: 700, color: '#1e293b' },
  apptDur: { fontSize: 11, color: '#94a3b8' },
  apptInfo: { flex: 1 },
  apptPatient: { fontWeight: 600, color: '#1e293b', fontSize: 14 },
  apptReason: { fontSize: 12, color: '#64748b', marginTop: 2 },
  joinBtn: { display: 'flex', alignItems: 'center', gap: 4, background: '#1e3a5f', color: '#fff', border: 'none', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 12, fontWeight: 600 },
};
