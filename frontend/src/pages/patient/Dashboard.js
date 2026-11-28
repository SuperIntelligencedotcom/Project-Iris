import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Video, Phone, MessageSquare, Pill, FileText, CreditCard, Calendar,
  ArrowRight, Stethoscope, FlaskConical, ShieldAlert, TrendingUp,
  TrendingDown, Minus, ChevronRight, Syringe,
} from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { LiveDot } from '../../components/Card';
import { Sparkline } from '../../components/charts/Charts';
import { useAuth } from '../../context/AuthContext';
import { c, grad, shadow, radius } from '../../theme';

const TYPE_ICON = { video: Video, voice: Phone, text: MessageSquare };
const TYPE_WORD = { video: 'Video call', voice: 'Phone call', text: 'Messages' };

const QUICK = [
  { label: 'See a doctor',  hint: 'Book a visit',      Icon: Calendar,    to: '/book' },
  { label: 'My medicines',  hint: 'Repeats & dosage',  Icon: Pill,        to: '/prescriptions' },
  { label: 'My notes',      hint: 'Visits & results',  Icon: FileText,    to: '/records' },
  { label: 'Payments',      hint: 'Bills & receipts',  Icon: CreditCard,  to: '/payments' },
];

export default function PatientDashboard() {
  const { user, API } = useAuth();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [vitals, setVitals] = useState([]);
  const [records, setRecords] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/appointments`).catch(() => ({ data: [] })),
      axios.get(`${API}/patients/me/prescriptions`).catch(() => ({ data: [] })),
      axios.get(`${API}/patients/me/vitals`).catch(() => ({ data: [] })),
      axios.get(`${API}/patients/me/records`).catch(() => ({ data: null })),
    ]).then(([a, p, v, r]) => {
      setAppointments(a.data || []);
      setPrescriptions(p.data || []);
      setVitals(v.data || []);
      setRecords(r.data);
      setLoading(false);
    });
  }, [API]);

  const live = appointments.find((a) => a.status === 'active');
  const next = live || appointments
    .filter((a) => ['confirmed', 'pending'].includes(a.status) && new Date(a.scheduledAt) > new Date(Date.now() - 36e5))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.name?.split(' ')[0] || '';

  // Newest prescription wins for a given drug, so a changed dose shows the
  // current one rather than both.
  const currentMeds = (() => {
    const seen = new Map();
    [...prescriptions]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .forEach((rx) => {
        const meds = Array.isArray(rx.medications) ? rx.medications : JSON.parse(rx.medications || '[]');
        meds.forEach((m) => {
          const key = (m.name || '').toLowerCase().trim();
          if (key && !seen.has(key)) seen.set(key, m);
        });
      });
    return [...seen.values()];
  })();

  const consults = records?.consultations?.length ?? 0;
  const results = records?.testResults?.length ?? 0;

  return (
    <Layout title="Home">
      {/* ── Greeting ──────────────────────────────────────────────────── */}
      <div style={st.head}>
        <div>
          <h1 style={st.hi}>{greeting}, {firstName}</h1>
          <p style={st.hiSub}>Here is everything in one place.</p>
        </div>
      </div>

      {/* ── Quick actions ─────────────────────────────────────────────── */}
      <div style={st.quickRow}>
        {QUICK.map(({ label, hint, Icon, to }) => (
          <button key={label} className="lift press" style={st.quick} onClick={() => navigate(to)}>
            <span style={st.quickIcon}><Icon size={19} strokeWidth={1.8} color={c.ink} /></span>
            <span style={st.quickLabel}>{label}</span>
            <span style={st.quickHint}>{hint}</span>
          </button>
        ))}
      </div>

      {/* ── Two columns: appointment + vitals ─────────────────────────── */}
      <div style={st.grid}>
        <Card padding={20}>
          <PanelHead title="Next appointment" action={() => navigate('/appointments')} label="See all" />
          {loading ? <div style={st.skel} /> : next ? (
            <NextAppointment appt={next} isLive={!!live} onJoin={() => navigate(`/consult/${next.roomId || next.id}`)} />
          ) : (
            <div style={st.empty}>
              <Calendar size={26} color={c.faint} strokeWidth={1.5} />
              <p style={st.emptyText}>Nothing booked.</p>
              <button className="press" style={st.emptyBtn} onClick={() => navigate('/book')}>See a doctor</button>
            </div>
          )}
        </Card>

        <Card padding={20}>
          <PanelHead title="Health summary" action={() => navigate('/records')} label="See all" />
          {loading ? <div style={st.skel} /> : vitals.length === 0 ? (
            <p style={st.emptyText}>No readings recorded yet.</p>
          ) : vitals.slice(0, 4).map((v) => <VitalRow key={v.kind} v={v} />)}
        </Card>
      </div>

      {/* ── Two columns: medicines + records ──────────────────────────── */}
      <div style={st.grid}>
        <Card padding={20}>
          <PanelHead title="My medicines" action={() => navigate('/prescriptions')} label="See all" />
          {loading ? <div style={st.skel} /> : currentMeds.length === 0 ? (
            <p style={st.emptyText}>Nothing prescribed yet.</p>
          ) : currentMeds.slice(0, 4).map((m, i) => (
            <div key={`${m.name}-${i}`} style={st.medRow}>
              <span style={st.medIcon}><Pill size={15} strokeWidth={1.9} color={c.ink} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={st.medName}>{m.name} {m.dose && <span style={st.medDose}>· {m.dose}</span>}</span>
                <span style={st.medFreq}>{m.frequency}</span>
              </span>
            </div>
          ))}
        </Card>

        <Card padding={20}>
          <PanelHead title="My notes" action={() => navigate('/records')} label="See all" />
          <div style={st.recordGrid}>
            <RecordTile Icon={Stethoscope}  n={consults}            label="Visits" />
            <RecordTile Icon={FlaskConical} n={results}             label="Test results" />
            <RecordTile Icon={Syringe}      n={prescriptions.length} label="Prescriptions" />
            <RecordTile Icon={ShieldAlert}  n={null}                label="Allergies"
              text={(records?.patient?.patientProfile?.allergies || 'None known').split('(')[0].trim()} />
          </div>
        </Card>
      </div>
    </Layout>
  );
}

function PanelHead({ title, action, label }) {
  return (
    <div style={st.panelHead}>
      <h2 style={st.panelTitle}>{title}</h2>
      {action && <button data-compact style={st.panelAction} onClick={action}>{label} <ChevronRight size={13} /></button>}
    </div>
  );
}

function NextAppointment({ appt, isLive, onJoin }) {
  const when = new Date(appt.scheduledAt);
  const Icon = TYPE_ICON[appt.consultationType] || Video;
  const today = when.toDateString() === new Date().toDateString();
  const joinable = isLive || (when - Date.now()) < 15 * 60000;

  return (
    <>
      <div style={st.apptTop}>
        <span style={st.apptAvatar}>{appt.doctor?.name?.[0]?.toUpperCase() || 'D'}</span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={st.apptName}>Dr. {appt.doctor?.name?.replace(/^Dr\.?\s*/i, '') || '—'}</span>
          <span style={st.apptSpec}>{appt.doctor?.doctorProfile?.specialization || 'General practice'}</span>
        </span>
        {isLive && <span style={st.liveChip}><LiveDot dark /> Live</span>}
      </div>

      <div style={st.apptMeta}>
        <span style={st.apptMetaItem}><Calendar size={13} strokeWidth={2} />
          {today ? 'Today' : when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
          {' · '}{when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        <span style={st.apptMetaItem}><Icon size={13} strokeWidth={2} /> {TYPE_WORD[appt.consultationType] || 'Video call'}</span>
      </div>

      <button className="press" style={{ ...st.joinBtn, opacity: joinable ? 1 : 0.4, cursor: joinable ? 'pointer' : 'not-allowed' }}
              disabled={!joinable} onClick={joinable ? onJoin : undefined}>
        <Icon size={17} strokeWidth={2} /> {isLive ? 'Join now' : 'Start appointment'}
      </button>
      {!joinable && <p style={st.joinHint}>Opens 15 minutes before your time.</p>}
    </>
  );
}

function VitalRow({ v }) {
  const Trend = v.direction === 'up' ? TrendingUp : v.direction === 'down' ? TrendingDown : Minus;
  // No colour to signal with, so the state is written as a word.
  const STATE = { normal: 'Normal', watch: 'Watch', high: 'High', low: 'Low' };
  const flagged = v.status !== 'normal';
  return (
    <div style={st.vitalRow}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={st.vitalLabel}>{v.label}</span>
        <span style={{ ...st.vitalState, ...(flagged ? st.vitalStateOn : {}) }}>
          <Trend size={11} strokeWidth={2.4} /> {STATE[v.status] || v.status}
        </span>
      </span>
      <Sparkline points={v.series.slice(-10)} />
      <span style={st.vitalValue}>
        {v.display}<span style={st.vitalUnit}>{v.unit}</span>
      </span>
    </div>
  );
}

function RecordTile({ Icon, n, label, text }) {
  return (
    <div style={st.recTile}>
      <Icon size={17} strokeWidth={1.8} color={c.ink} />
      <span style={st.recValue}>{text ?? n}</span>
      <span style={st.recLabel}>{label}</span>
    </div>
  );
}

const st = {
  head: { marginBottom: 18 },
  hi: { fontSize: 25, fontWeight: 800, color: c.ink, margin: 0, letterSpacing: '-0.025em' },
  hiSub: { fontSize: 14, color: c.muted, margin: '4px 0 0' },

  quickRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 },
  quick: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '16px 14px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3, boxShadow: shadow.sm, textAlign: 'left' },
  quickIcon: { width: 36, height: 36, borderRadius: 10, background: c.canvasAlt, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 7 },
  quickLabel: { fontSize: 14, fontWeight: 700, color: c.ink },
  quickHint: { fontSize: 12, color: c.muted },

  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 14, marginBottom: 14, alignItems: 'start' },

  panelHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: 700, color: c.ink, margin: 0, letterSpacing: '-0.01em' },
  panelAction: { display: 'flex', alignItems: 'center', gap: 2, background: 'none', border: 'none', color: c.muted, fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 },

  skel: { height: 92, background: c.canvasAlt, borderRadius: radius.sm },
  empty: { textAlign: 'center', padding: '18px 0' },
  emptyText: { fontSize: 13, color: c.muted, margin: '8px 0 12px' },
  emptyBtn: { background: c.ink, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '9px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' },

  apptTop: { display: 'flex', alignItems: 'center', gap: 11, marginBottom: 13 },
  apptAvatar: { width: 42, height: 42, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3734, #0b0a0a)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16, flexShrink: 0 },
  apptName: { display: 'block', fontSize: 15, fontWeight: 700, color: c.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  apptSpec: { display: 'block', fontSize: 12, color: c.muted, marginTop: 1 },
  liveChip: { display: 'flex', alignItems: 'center', gap: 5, background: c.ink, color: '#fff', fontSize: 10, fontWeight: 700, padding: '4px 9px', borderRadius: radius.pill, textTransform: 'uppercase', letterSpacing: '0.05em', flexShrink: 0 },

  apptMeta: { display: 'flex', flexWrap: 'wrap', gap: 14, padding: '11px 13px', background: c.canvasAlt, borderRadius: radius.sm, marginBottom: 13 },
  apptMetaItem: { display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: c.body, fontWeight: 600 },

  joinBtn: { width: '100%', background: grad.inkDown, color: '#fff', border: '1px solid #000', borderRadius: radius.sm, padding: '13px', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 },
  joinHint: { fontSize: 11.5, color: c.faint, textAlign: 'center', margin: '8px 0 0' },

  vitalRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${c.lineSoft}` },
  vitalLabel: { display: 'block', fontSize: 13.5, fontWeight: 650, color: c.ink },
  vitalState: { display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, color: c.muted, marginTop: 2, fontWeight: 600 },
  vitalStateOn: { color: c.ink, background: c.canvasAlt, padding: '1px 7px', borderRadius: radius.pill, border: `1px solid ${c.line}` },
  vitalValue: { fontSize: 15, fontWeight: 750, color: c.ink, fontVariantNumeric: 'tabular-nums', textAlign: 'right', flexShrink: 0 },
  vitalUnit: { fontSize: 10.5, color: c.faint, fontWeight: 600, marginLeft: 3 },

  medRow: { display: 'flex', alignItems: 'center', gap: 11, padding: '10px 0', borderBottom: `1px solid ${c.lineSoft}` },
  medIcon: { width: 32, height: 32, borderRadius: 9, background: c.canvasAlt, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  medName: { display: 'block', fontSize: 13.5, fontWeight: 700, color: c.ink },
  medDose: { fontWeight: 500, color: c.muted },
  medFreq: { display: 'block', fontSize: 12, color: c.muted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

  recordGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 },
  recTile: { background: c.canvasAlt, borderRadius: radius.sm, padding: '13px', display: 'flex', flexDirection: 'column', gap: 3 },
  recValue: { fontSize: 18, fontWeight: 800, color: c.ink, marginTop: 5, letterSpacing: '-0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  recLabel: { fontSize: 11.5, color: c.muted, fontWeight: 600 },
};
