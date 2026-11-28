import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Calendar, Video, Phone, MessageSquare, X, Plus } from 'lucide-react';
import Layout from '../components/Layout';
import Card, { SectionHeader, Badge, PrimaryButton } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../components/Feedback';

const statusColor = { confirmed: 'blue', active: 'green', completed: 'gray', cancelled: 'red', pending: 'yellow', no_show: 'gray' };
const typeIcon = { video: Video, voice: Phone, text: MessageSquare };

export default function Appointments() {
  const { user, API } = useAuth();
  const { confirm, notify } = useFeedback();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('upcoming');
  const [cancelling, setCancelling] = useState(null);

  const isDoctor = ['doctor','nurse','health_worker'].includes(user?.role);

  useEffect(() => {
    const url = isDoctor ? `${API}/doctors/me/appointments` : `${API}/appointments`;
    axios.get(url).then(({ data }) => { setAppointments(data); setLoading(false); }).catch(() => setLoading(false));
  }, [API, isDoctor]);

  const cancel = async (id) => {
    const ok = await confirm({
      title: 'Cancel this appointment?',
      message: 'The clinician who offered this visit will be told it is no longer needed.',
      confirmLabel: 'Cancel appointment',
      cancelLabel: 'Keep it',
    });
    if (!ok) return;
    setCancelling(id);
    try {
      await axios.patch(`${API}/appointments/${id}`, { status: 'cancelled', cancellationNote: 'Cancelled by user' });
      setAppointments((prev) => prev.map((a) => a.id === id ? { ...a, status: 'cancelled' } : a));
      notify({ tone: 'success', title: 'Appointment cancelled', message: 'You can ask Iris for help again any time.' });
    } finally {
      setCancelling(null);
    }
  };

  const now = new Date();
  const filtered = appointments.filter((a) => {
    const d = new Date(a.scheduledAt);
    if (filter === 'upcoming') return d >= now && ['confirmed','pending'].includes(a.status);
    if (filter === 'today') return d.toDateString() === now.toDateString();
    if (filter === 'past') return a.status === 'completed' || d < now;
    if (filter === 'cancelled') return a.status === 'cancelled';
    return true;
  });

  return (
    <Layout title={isDoctor ? 'Appointments' : 'My Appointments'}>
      <div style={s.filterRow}>
        {['upcoming','today','past','cancelled'].map((f) => (
          <button key={f} style={{ ...s.filterBtn, ...(filter === f ? s.filterActive : {}) }} onClick={() => setFilter(f)}>
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <Card>
        {!isDoctor && filter === 'upcoming' && (
          <div style={{ marginBottom: 16 }}>
            <PrimaryButton onClick={() => navigate('/book')}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Plus size={17} strokeWidth={2.2} /> Book new appointment
              </span>
            </PrimaryButton>
          </div>
        )}
        <SectionHeader title={`${filtered.length} appointment${filtered.length !== 1 ? 's' : ''}`} icon={Calendar} />

        {loading ? <Skeleton /> : filtered.length === 0 ? (
          <p style={s.empty}>No appointments in this category.</p>
        ) : filtered.map((a) => {
          const TypeIcon = typeIcon[a.consultationType] || Video;
          const isJoinable = ['confirmed','active'].includes(a.status) && new Date(a.scheduledAt) <= new Date(now.getTime() + 15 * 60 * 1000);
          return (
            <div key={a.id} style={s.apptCard}>
              <div style={s.apptLeft}>
                <div style={s.apptDateBlock}>
                  <div style={s.apptDay}>{new Date(a.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
                  <div style={s.apptTime}>{new Date(a.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                </div>
                <div style={s.apptInfo}>
                  <div style={s.apptPerson}>
                    {isDoctor ? a.patient?.name : `Dr. ${a.doctor?.name || '—'}`}
                  </div>
                  {!isDoctor && <div style={s.apptSpec}>{a.doctor?.doctorProfile?.specialization || 'General'}</div>}
                  <div style={s.apptDetails}>
                    <TypeIcon size={12} /> {a.consultationType}
                    {a.reason && <> · {a.reason}</>}
                    {a.triageLevel !== 'routine' && <span style={{ color: a.triageLevel === 'emergency' ? '#131211' : '#4a4744', fontWeight: 600 }}> · {a.triageLevel}</span>}
                  </div>
                </div>
              </div>
              <div style={s.apptRight}>
                <Badge label={a.status} color={statusColor[a.status] || 'gray'} />
                <div style={s.apptActions}>
                  {isJoinable && (
                    <button style={s.joinBtn} onClick={() => navigate(`/consult/${a.roomId || a.id}`)}>
                      <Video size={13} /> Join
                    </button>
                  )}
                  {['confirmed','pending'].includes(a.status) && (
                    <button style={s.cancelBtn} onClick={() => cancel(a.id)} disabled={cancelling === a.id}>
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </Card>
    </Layout>
  );
}

function Skeleton() {
  return <div style={{ height: 72, background: '#f2f0ed', borderRadius: 8, margin: '8px 0' }} />;
}

const s = {
  filterRow: { display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' },
  filterBtn: { padding: '7px 14px', borderRadius: 7, border: '1.5px solid #e2deda', background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: '#6b6763' },
  filterActive: { background: '#131211', color: '#fff', border: '1.5px solid #131211', fontWeight: 700 },
  empty: { color: '#98938d', textAlign: 'center', padding: '32px 0', fontSize: 14 },
  apptCard: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '14px 0', borderBottom: '1px solid #f2f0ed', gap: 10 },
  apptLeft: { display: 'flex', gap: 14, flex: 1, minWidth: 0 },
  apptDateBlock: { width: 52, flexShrink: 0, textAlign: 'center' },
  apptDay: { fontSize: 12, fontWeight: 700, color: '#131211' },
  apptTime: { fontSize: 13, fontWeight: 700, color: '#1d1b1a' },
  apptInfo: { flex: 1, minWidth: 0 },
  apptPerson: { fontWeight: 700, color: '#1d1b1a', fontSize: 14 },
  apptSpec: { color: '#6b6763', fontSize: 12, marginTop: 1 },
  apptDetails: { display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#6b6763', marginTop: 3, flexWrap: 'wrap' },
  apptRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 },
  apptActions: { display: 'flex', gap: 6 },
  joinBtn: { display: 'flex', alignItems: 'center', gap: 4, background: '#131211', color: '#fff', border: 'none', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 12, fontWeight: 600 },
  cancelBtn: { display: 'flex', alignItems: 'center', background: '#eae7e3', color: '#131211', border: 'none', borderRadius: 6, padding: '5px 8px', cursor: 'pointer' },
};
