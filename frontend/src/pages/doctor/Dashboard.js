import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Video, Phone, MessageSquare, Calendar } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, LiveDot } from '../../components/Card';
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
      .then(({ data }) => setAppointments(data))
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
  const surname = user?.name?.replace(/^Dr\.?\s*/i, '') || '';

  return (
    <Layout title="Home">
      {/* ── Greeting + the only two numbers worth showing ─────────────────── */}
      <div className="sheen" style={st.hero}>
        <div style={{ position: 'relative' }}>
          <div style={st.heroHi}>Good day,</div>
          <div style={st.heroName}>Dr. {surname}</div>
        </div>
        <div style={st.heroStats}>
          <div style={st.heroStat}>
            <div style={st.heroStatVal}>{today.length}</div>
            <div style={st.heroStatLabel}>today</div>
          </div>
          <div style={st.heroDivider} />
          <div style={st.heroStat}>
            <div style={st.heroStatVal}>{waiting}</div>
            <div style={st.heroStatLabel}>waiting</div>
          </div>
        </div>
      </div>

      {/* ── Today — the working list ──────────────────────────────────────── */}
      <Card style={{ marginBottom: 16 }}>
        <SectionHeader title="Today" icon={Calendar} action={() => navigate('/appointments')} actionLabel="All appointments" />
        {loading ? (
          <div style={st.skeleton} />
        ) : today.length === 0 ? (
          <p style={st.empty}>Nothing booked today.</p>
        ) : today.map((a) => (
          <PatientRow key={a.id} appt={a} onJoin={() => navigate(`/consult/${a.roomId || a.id}`)} />
        ))}
      </Card>

      {/* ── Coming up — names and times only ──────────────────────────────── */}
      {later.length > 0 && (
        <Card>
          <SectionHeader title="Coming up" />
          {later.slice(0, 4).map((a) => (
            <div key={a.id} style={st.laterRow}>
              <span style={st.laterWhen}>
                {new Date(a.scheduledAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                {' · '}
                {new Date(a.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <span style={st.laterName}>{a.patient?.name}</span>
            </div>
          ))}
        </Card>
      )}

      {/* Handy when walking a patient through what to expect */}
      <button className="press" style={st.demoLink} onClick={() => navigate('/demo')}>
        See an example call
      </button>
    </Layout>
  );
}

function PatientRow({ appt, onJoin }) {
  const live = appt.status === 'active';
  const Icon = TYPE_ICON[appt.consultationType] || Video;
  const urgent = ['urgent', 'emergency'].includes(appt.triageLevel);

  return (
    <div style={{ ...st.row, ...(live ? st.rowLive : {}) }}>
      <div style={st.time}>
        {new Date(appt.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>

      <div style={st.info}>
        <div style={st.name}>
          {appt.patient?.name}
          {/* No red available, so urgency is a solid black rule + label */}
          {urgent && <span style={st.urgentTag}>Urgent</span>}
        </div>
        <div style={st.reason}>{appt.reason || '—'}</div>
      </div>

      <div style={st.rowRight}>
        {live
          ? <button className="press" style={st.joinBtn} onClick={onJoin}><LiveDot dark /> Join</button>
          : <button className="press" style={st.startBtn} onClick={onJoin}><Icon size={14} strokeWidth={2} /> Start</button>}
      </div>
    </div>
  );
}

const st = {
  hero: { background: grad.inkAcross, borderRadius: radius.lg, padding: '24px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 18, boxShadow: shadow.md },
  heroHi: { color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  heroName: { color: '#fff', fontSize: 25, fontWeight: 800, marginTop: 2, letterSpacing: '-0.02em' },
  heroStats: { display: 'flex', alignItems: 'center', gap: 20, position: 'relative' },
  heroStat: { textAlign: 'center' },
  heroStatVal: { color: '#fff', fontSize: 30, fontWeight: 800, lineHeight: 1, letterSpacing: '-0.03em' },
  heroStatLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 5 },
  heroDivider: { width: 1, height: 34, background: 'rgba(255,255,255,0.22)' },

  skeleton: { height: 62, background: '#f2f0ed', borderRadius: radius.sm, margin: '8px 0' },
  empty: { color: c.muted, textAlign: 'center', padding: '26px 0', fontSize: 14 },

  row: { display: 'flex', alignItems: 'center', gap: 14, padding: '14px 12px', margin: '0 -12px', borderBottom: `1px solid ${c.lineSoft}` },
  rowLive: { background: c.canvasAlt, borderRadius: radius.sm, borderBottom: '1px solid transparent' },
  time: { width: 52, fontSize: 15, fontWeight: 800, color: c.ink, flexShrink: 0, letterSpacing: '-0.02em' },
  info: { flex: 1, minWidth: 0 },
  name: { display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: c.ink, fontSize: 15 },
  urgentTag: { background: c.ink, color: '#fff', fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: radius.pill, textTransform: 'uppercase', letterSpacing: '0.05em' },
  reason: { fontSize: 13, color: c.muted, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  rowRight: { flexShrink: 0 },

  joinBtn: { display: 'flex', alignItems: 'center', gap: 7, background: grad.inkDown, color: '#fff', border: '1px solid #000', borderRadius: radius.sm, padding: '10px 18px', cursor: 'pointer', fontSize: 14, fontWeight: 700 },
  startBtn: { display: 'flex', alignItems: 'center', gap: 6, background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '9px 15px', cursor: 'pointer', fontSize: 13, fontWeight: 700 },

  laterRow: { display: 'flex', alignItems: 'baseline', gap: 14, padding: '11px 0', borderBottom: `1px solid ${c.lineSoft}` },
  laterWhen: { fontSize: 12, color: c.muted, width: 150, flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
  laterName: { fontSize: 14, fontWeight: 600, color: c.body },

  demoLink: { display: 'block', width: '100%', background: 'none', border: 'none', color: c.muted, fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '20px 0 4px', textAlign: 'center', textDecoration: 'underline', textUnderlineOffset: 3 },
};
