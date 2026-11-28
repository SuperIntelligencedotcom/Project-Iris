import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Video, Phone, MessageSquare, Clock, Users, CheckCircle2, CalendarDays,
  ChevronRight, Stethoscope,
} from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { LiveDot } from '../../components/Card';
import { LineChart } from '../../components/charts/Charts';
import { useAuth } from '../../context/AuthContext';
import { c, grad, shadow, radius } from '../../theme';

const TYPE_ICON = { video: Video, voice: Phone, text: MessageSquare };

export default function DoctorDashboard() {
  const { user, API } = useAuth();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API}/doctors/me/appointments`)
      .then(({ data }) => setAppointments(data || []))
      .catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  }, [API]);

  const isToday = (d) => new Date(d).toDateString() === new Date().toDateString();

  const today = appointments
    .filter((a) => isToday(a.scheduledAt) && ['confirmed', 'pending', 'active'].includes(a.status))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  const later = appointments
    .filter((a) => new Date(a.scheduledAt) > new Date() && !isToday(a.scheduledAt) && ['confirmed', 'pending'].includes(a.status))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  const waiting = today.filter((a) => a.status === 'active').length;
  const completed = appointments.filter((a) => a.status === 'completed').length;
  const patients = new Set(appointments.map((a) => a.patientId)).size;

  // Eight weeks of workload, built from the appointments already loaded
  const weeks = [];
  for (let w = 7; w >= 0; w--) {
    const start = new Date(Date.now() - (w + 1) * 7 * 86400000);
    const end = new Date(Date.now() - w * 7 * 86400000);
    const inWeek = appointments.filter((a) => {
      const d = new Date(a.scheduledAt).getTime();
      return d >= start.getTime() && d < end.getTime();
    });
    weeks.push({
      label: `${start.getDate()}/${start.getMonth() + 1}`,
      seen: inWeek.filter((a) => a.status === 'completed').length,
      booked: inWeek.length,
    });
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const surname = user?.name?.replace(/^Dr\.?\s*/i, '') || '';

  return (
    <Layout title="Today">
      <div style={st.head}>
        <h1 style={st.hi}>{greeting}, Dr. {surname}</h1>
        <p style={st.hiSub}>
          {waiting > 0
            ? <><LiveDot /> {waiting} patient{waiting === 1 ? '' : 's'} waiting for you now</>
            : today.length > 0 ? `${today.length} appointment${today.length === 1 ? '' : 's'} today.` : 'Nothing booked today.'}
        </p>
      </div>

      {/* ── Headline numbers ──────────────────────────────────────────── */}
      <div style={st.kpis}>
        <Kpi Icon={Clock}        label="Today"     value={today.length} />
        <Kpi Icon={Stethoscope}  label="Waiting"   value={waiting} />
        <Kpi Icon={CheckCircle2} label="Completed" value={completed} />
        <Kpi Icon={Users}        label="Patients"  value={patients} />
      </div>

      {/* ── Today's list + what's coming ──────────────────────────────── */}
      <div style={st.grid2}>
        <Card padding={20}>
          <div style={st.panelHead}>
            <h2 style={st.panelTitle}>Today's list</h2>
            <button data-compact style={st.panelAction} onClick={() => navigate('/appointments')}>
              All visits <ChevronRight size={13} />
            </button>
          </div>
          {loading ? <div style={st.skel} /> : today.length === 0 ? (
            <p style={st.emptyText}>Nothing booked today.</p>
          ) : today.map((a) => (
            <PatientRow key={a.id} appt={a} onOpen={() => navigate(`/consult/${a.roomId || a.id}`)} />
          ))}
        </Card>

        <Card padding={20}>
          <div style={st.panelHead}>
            <h2 style={st.panelTitle}>Coming up</h2>
          </div>
          {loading ? <div style={st.skel} /> : later.length === 0 ? (
            <p style={st.emptyText}>Nothing scheduled yet.</p>
          ) : later.slice(0, 6).map((a) => (
            <div key={a.id} style={st.laterRow}>
              <span style={st.laterDate}>
                <span style={st.laterDay}>{new Date(a.scheduledAt).getDate()}</span>
                <span style={st.laterMon}>{new Date(a.scheduledAt).toLocaleDateString('en-GB', { month: 'short' })}</span>
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={st.laterName}>{a.patient?.name}</span>
                <span style={st.laterReason}>{a.reason || '—'}</span>
              </span>
              <span style={st.laterTime}>
                {new Date(a.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </Card>
      </div>

      {/* ── Workload ──────────────────────────────────────────────────── */}
      <Card padding={20}>
        <div style={st.panelHead}>
          <h2 style={st.panelTitle}>Your last 8 weeks</h2>
        </div>
        {loading ? <div style={st.skel} /> : (
          <LineChart
            data={weeks}
            series={[{ key: 'booked', label: 'Booked' }, { key: 'seen', label: 'Seen' }]}
            title="Appointments booked and seen per week"
            yLabel="per week"
          />
        )}
      </Card>
    </Layout>
  );
}

function Kpi({ Icon, label, value }) {
  return (
    <div style={st.kpi}>
      <div style={st.kpiTop}>
        <span style={st.kpiIcon}><Icon size={16} strokeWidth={1.9} color={c.ink} /></span>
        <span style={st.kpiLabel}>{label}</span>
      </div>
      <div style={st.kpiValue}>{value}</div>
    </div>
  );
}

function PatientRow({ appt, onOpen }) {
  const live = appt.status === 'active';
  const Icon = TYPE_ICON[appt.consultationType] || Video;
  const urgent = ['urgent', 'emergency'].includes(appt.triageLevel);

  return (
    <div style={{ ...st.row, ...(live ? st.rowLive : {}) }}>
      <span style={st.time}>
        {new Date(appt.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={st.name}>
          {appt.patient?.name}
          {urgent && <span style={st.urgentTag}>Urgent</span>}
        </span>
        <span style={st.reason}>{appt.reason || '—'}</span>
      </span>
      {live
        ? <button className="press" style={st.joinBtn} onClick={onOpen}><LiveDot dark /> Join</button>
        : <button className="press" style={st.startBtn} onClick={onOpen}><Icon size={13} strokeWidth={2} /> Start</button>}
    </div>
  );
}

const st = {
  head: { marginBottom: 18 },
  hi: { fontSize: 25, fontWeight: 800, color: c.ink, margin: 0, letterSpacing: '-0.025em' },
  hiSub: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, color: c.muted, margin: '5px 0 0' },

  kpis: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 },
  kpi: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '16px 18px', boxShadow: shadow.sm },
  kpiTop: { display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 },
  kpiIcon: { width: 32, height: 32, borderRadius: 9, background: c.canvasAlt, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  kpiLabel: { fontSize: 12.5, color: c.muted, fontWeight: 650 },
  kpiValue: { fontSize: 28, fontWeight: 800, color: c.ink, letterSpacing: '-0.03em', lineHeight: 1 },

  grid2: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 14, marginBottom: 14, alignItems: 'start' },

  panelHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: 700, color: c.ink, margin: 0, letterSpacing: '-0.01em' },
  panelAction: { display: 'flex', alignItems: 'center', gap: 2, background: 'none', border: 'none', color: c.muted, fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 },

  skel: { height: 130, background: c.canvasAlt, borderRadius: radius.sm },
  emptyText: { fontSize: 13, color: c.muted, textAlign: 'center', padding: '22px 0', margin: 0 },

  row: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 10px', margin: '0 -10px', borderBottom: `1px solid ${c.lineSoft}` },
  rowLive: { background: c.canvasAlt, borderRadius: radius.sm, borderBottomColor: 'transparent' },
  time: { fontSize: 14, fontWeight: 800, color: c.ink, width: 48, flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
  name: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 700, color: c.ink },
  urgentTag: { background: c.ink, color: '#fff', fontSize: 9.5, fontWeight: 700, padding: '2px 6px', borderRadius: radius.pill, textTransform: 'uppercase', letterSpacing: '0.04em' },
  reason: { display: 'block', fontSize: 12, color: c.muted, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

  joinBtn: { display: 'flex', alignItems: 'center', gap: 6, background: grad.inkDown, color: '#fff', border: '1px solid #000', borderRadius: radius.sm, padding: '9px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 700, flexShrink: 0 },
  startBtn: { display: 'flex', alignItems: 'center', gap: 5, background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '8px 14px', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, flexShrink: 0 },

  laterRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${c.lineSoft}` },
  laterDate: { width: 40, textAlign: 'center', flexShrink: 0, background: c.canvasAlt, borderRadius: radius.sm, padding: '5px 0' },
  laterDay: { display: 'block', fontSize: 15, fontWeight: 800, color: c.ink, lineHeight: 1 },
  laterMon: { display: 'block', fontSize: 9.5, color: c.muted, textTransform: 'uppercase', letterSpacing: '0.05em', marginTop: 2 },
  laterName: { display: 'block', fontSize: 13.5, fontWeight: 700, color: c.ink },
  laterReason: { display: 'block', fontSize: 12, color: c.muted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  laterTime: { fontSize: 12.5, fontWeight: 650, color: c.body, flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
};
