import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Video, Phone, MessageSquare, Clock,
  ChevronRight, Stethoscope, AlertTriangle, Sparkles, Globe, PhoneOutgoing,
} from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { LiveDot } from '../../components/Card';
import { LineChart } from '../../components/charts/Charts';
import { useAuth } from '../../context/AuthContext';
import { c, grad, tone, band as BAND, shadow, radius } from '../../theme';

const TYPE_ICON = { video: Video, voice: Phone, text: MessageSquare };

export default function DoctorDashboard() {
  const { user, API } = useAuth();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [queue, setQueue] = useState([]);
  const [signals, setSignals] = useState([]);
  const [emergencies, setEmergencies] = useState([]);
  const [handoffs, setHandoffs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    Promise.all([
      axios.get(`${API}/doctors/me/appointments`).catch(() => ({ data: [] })),
      axios.get(`${API}/doctors/me/patients`).catch(() => ({ data: [] })),
      axios.get(`${API}/ai/signals`).catch(() => ({ data: [] })),
      axios.get(`${API}/care-requests/emergencies/pending`).catch(() => ({ data: [] })),
      axios.get(`${API}/calls/handoffs`).catch(() => ({ data: [] })),
    ]).then(([a, q, sg, em, ho]) => {
      setAppointments(a.data || []);
      setQueue(Array.isArray(q.data) ? q.data : []);
      setSignals(sg.data || []);
      setEmergencies(em.data || []);
      setHandoffs(ho.data || []);
      setLoading(false);
    });
  }, [API]);

  useEffect(() => { load(); }, [load]);

  const acknowledge = async (id) => {
    await axios.patch(`${API}/care-requests/${id}/emergency/ack`, {}).catch(() => {});
    setEmergencies((prev) => prev.filter((e) => e.id !== id));
  };

  const completeHandoff = async (id) => {
    await axios.patch(`${API}/calls/handoffs/${id}/done`, {}).catch(() => {});
    setHandoffs((prev) => prev.filter((h) => h.id !== id));
  };

  const isToday = (d) => new Date(d).toDateString() === new Date().toDateString();

  const today = appointments
    .filter((a) => isToday(a.scheduledAt) && ['confirmed', 'pending', 'active'].includes(a.status))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  const later = appointments
    .filter((a) => new Date(a.scheduledAt) > new Date() && !isToday(a.scheduledAt) && ['confirmed', 'pending'].includes(a.status))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  const waiting = today.filter((a) => a.status === 'active').length;

  // The queue, as the priority engine ranked it
  const needsAttention = queue.filter((q) => ['critical', 'high'].includes(q.priorityBand));
  const critical = queue.filter((q) => q.priorityBand === 'critical').length;
  const unclaimed = queue.filter((q) => q.openRequest?.status === 'awaiting_doctor').length;
  const closedByIris = queue.reduce((sum, q) => sum + (q.counts?.resolvedByAgent || 0), 0);
  const surging = signals.filter((sg) => sg.trend === 'surging' || sg.trend === 'rising');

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
            : critical > 0
              ? <><AlertTriangle size={14} color={tone.critical.fill} strokeWidth={2.4} /> {critical} case{critical === 1 ? '' : 's'} marked critical</>
              : today.length > 0 ? `${today.length} appointment${today.length === 1 ? '' : 's'} today.` : 'Nothing pressing today.'}
        </p>
      </div>

      {/* ── Emergencies: unmissable, ack-required ─────────────────────── */}
      {emergencies.length > 0 && (
        <Card padding={20} style={{ marginBottom: 14, borderColor: tone.critical.line, background: tone.critical.wash }}>
          <div style={st.panelHead}>
            <h2 style={{ ...st.panelTitle, color: tone.critical.text, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={17} /> {emergencies.length} unacknowledged emergency{emergencies.length === 1 ? '' : 's'}
            </h2>
          </div>
          {emergencies.map((e) => (
            <div key={e.id} style={st.emergencyRow}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={st.name}>{e.patient?.name || 'Patient'}</span>
                <span style={st.queueWhy}>{e.chiefComplaint || e.complaint}</span>
                <span style={st.queueReason}>
                  Call {e.emergencyNumber || '112'}{e.nearestHospital ? ` · ${e.nearestHospital}` : ''}
                </span>
              </span>
              <button className="press" style={st.ackBtn} onClick={() => acknowledge(e.id)}>
                Acknowledge
              </button>
            </div>
          ))}
        </Card>
      )}

      {/* ── Callback promises ─────────────────────────────────────────── */}
      {handoffs.length > 0 && (
        <Card padding={20} style={{ marginBottom: 14 }}>
          <div style={st.panelHead}>
            <h2 style={st.panelTitle}>Promised callbacks</h2>
            <span style={st.offeredTag}>{handoffs.length} open</span>
          </div>
          {handoffs.map((h) => (
            <div key={h.id} style={st.queueRow}>
              <PhoneOutgoing size={15} color={c.accent} strokeWidth={2.2} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={st.queueName}>{h.patient?.name || 'Patient'}</span>
                <span style={st.queueWhy}>
                  Due {new Date(h.dueAt).toLocaleString()} · {h.patient?.phone || 'no phone'}
                </span>
                {h.note && <span style={st.queueReason}>{h.note}</span>}
              </span>
              <button className="press" style={st.queueBtn} onClick={() => completeHandoff(h.id)}>Done</button>
            </div>
          ))}
        </Card>
      )}

      {/* ── Headline numbers ──────────────────────────────────────────── */}
      <div style={st.kpis}>
        <Kpi Icon={AlertTriangle} label="Need you today" value={needsAttention.length} alert={needsAttention.length > 0} />
        <Kpi Icon={Clock}         label="Today"          value={today.length} />
        <Kpi Icon={Stethoscope}   label="Unclaimed"      value={unclaimed} />
        <Kpi Icon={Sparkles}      label="Closed by Iris" value={closedByIris} />
      </div>

      {/* ── Who needs you first ───────────────────────────────────────── */}
      <Card padding={20} style={{ marginBottom: 14 }}>
        <div style={st.panelHead}>
          <h2 style={st.panelTitle}>Who needs you first</h2>
          <button data-compact style={st.panelAction} onClick={() => navigate('/patients')}>
            Full list <ChevronRight size={13} />
          </button>
        </div>

        {loading ? <div style={st.skel} /> : needsAttention.length === 0 ? (
          <p style={st.emptyText}>
            Nobody is in the critical or high band. Your full list is ranked by need.
          </p>
        ) : needsAttention.slice(0, 5).map((q) => {
          const meta = BAND[q.priorityBand];
          const top = q.priorityReasons?.[0];
          return (
            <div key={q.patient.id} style={{ ...st.queueRow, borderLeft: `3px solid ${meta.tone.fill}` }}>
              <span style={{ ...st.queueScore, background: meta.tone.wash, color: meta.tone.text }}>
                {Math.round(q.priorityScore)}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={st.queueName}>
                  {q.patient.name}
                  {q.pendingOffer && <span style={st.offeredTag}><PhoneOutgoing size={9} strokeWidth={2.6} /> offered</span>}
                </span>
                <span style={st.queueWhy}>
                  {q.openRequest?.chiefComplaint || q.openRequest?.complaint || '—'}
                </span>
                {top && <span style={st.queueReason}>{top.label}</span>}
              </span>
              <button className="press" style={st.queueBtn} onClick={() => navigate('/patients')}>
                Open <ChevronRight size={13} />
              </button>
            </div>
          );
        })}

        {surging.length > 0 && (
          <div style={st.signalRow}>
            <Globe size={12} strokeWidth={2.2} />
            <span>
              Factored into the ranking: {surging.slice(0, 3).map((sg) => sg.condition).join(' · ')}
            </span>
          </div>
        )}
      </Card>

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

function Kpi({ Icon, label, value, alert }) {
  return (
    <div style={{ ...st.kpi, ...(alert ? { borderColor: tone.critical.line, background: tone.critical.wash } : {}) }}>
      <div style={st.kpiTop}>
        <span style={{ ...st.kpiIcon, ...(alert ? { background: '#fff' } : {}) }}>
          <Icon size={16} strokeWidth={1.9} color={alert ? tone.critical.fill : c.ink} />
        </span>
        <span style={st.kpiLabel}>{label}</span>
      </div>
      <div style={{ ...st.kpiValue, ...(alert ? { color: tone.critical.text } : {}) }}>{value}</div>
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

  queueRow: { display: 'flex', alignItems: 'center', gap: 12, background: c.canvas, borderRadius: radius.sm, padding: '11px 13px', marginBottom: 8 },
  queueScore: { width: 34, textAlign: 'center', borderRadius: 9, padding: '4px 0', fontSize: 13, fontWeight: 800, flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
  queueName: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 750, color: c.ink },
  offeredTag: { display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.05em', background: c.accentWash, color: c.accentInk, borderRadius: radius.pill, padding: '2px 7px' },
  queueWhy: { display: 'block', fontSize: 12.5, color: c.muted, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  queueReason: { display: 'block', fontSize: 11.5, color: c.faint, marginTop: 2, fontWeight: 600 },
  queueBtn: { display: 'flex', alignItems: 'center', gap: 3, background: '#fff', border: `1.5px solid ${c.line}`, color: c.ink, borderRadius: radius.sm, padding: '8px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0 },
  signalRow: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 11.5, color: c.faint, fontWeight: 600, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${c.lineSoft}` },
  emergencyRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${tone.critical.line}` },
  ackBtn: { background: tone.critical.fill, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '10px 16px', fontSize: 12.5, fontWeight: 750, cursor: 'pointer', flexShrink: 0 },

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
