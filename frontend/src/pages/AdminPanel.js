import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Users, Stethoscope, CalendarDays, Wallet, TrendingUp, TrendingDown,
  ShieldCheck, Check, X, Clock,
} from 'lucide-react';
import Layout from '../components/Layout';
import Card, { LiveDot } from '../components/Card';
import { Donut, LineChart } from '../components/charts/Charts';
import { useAuth } from '../context/AuthContext';
import { c, grad, shadow, radius } from '../theme';

export default function AdminPanel() {
  const { API } = useAuth();
  const [stats, setStats] = useState(null);
  const [pending, setPending] = useState([]);
  const [busy, setBusy] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => Promise.all([
    axios.get(`${API}/admin/stats`).catch(() => ({ data: null })),
    axios.get(`${API}/admin/pending-credentials`).catch(() => ({ data: [] })),
  ]).then(([s, p]) => {
    setStats(s.data);
    setPending(p.data || []);
    setLoading(false);
  });

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [API]);

  const decide = async (userId, status) => {
    setBusy(userId);
    try {
      await axios.patch(`${API}/admin/verify/${userId}`, { status });
      await load();
    } catch { /* surfaced by the list not changing */ }
    setBusy(null);
  };

  const t = stats?.totals;

  return (
    <Layout title="Overview">
      <div style={st.head}>
        <div>
          <h1 style={st.hi}>Platform overview</h1>
          <p style={st.hiSub}>
            {stats?.activeNow > 0
              ? <><LiveDot /> {stats.activeNow} consultation{stats.activeNow === 1 ? '' : 's'} in progress right now</>
              : 'No consultations in progress.'}
          </p>
        </div>
      </div>

      {/* ── Headline numbers ──────────────────────────────────────────── */}
      <div style={st.kpis}>
        <Kpi Icon={Stethoscope}  label="Doctors & staff" value={t?.doctors.value}      change={t?.doctors.change}      loading={loading} />
        <Kpi Icon={Users}        label="Patients"        value={t?.patients.value}     change={t?.patients.change}     loading={loading} />
        <Kpi Icon={CalendarDays} label="Appointments"    value={t?.appointments.value} change={t?.appointments.change} loading={loading} />
        <Kpi Icon={Wallet}       label="Collected"       value={t?.revenue.value}      change={t?.revenue.change}      prefix="$" loading={loading} />
      </div>

      {/* ── Approvals + department split ──────────────────────────────── */}
      <div style={st.grid2}>
        <Card padding={20}>
          <div style={st.panelHead}>
            <h2 style={st.panelTitle}>Waiting for approval</h2>
            {pending.length > 0 && <span style={st.countChip}>{pending.length}</span>}
          </div>

          {loading ? <div style={st.skel} /> : pending.length === 0 ? (
            <div style={st.empty}>
              <ShieldCheck size={26} color={c.faint} strokeWidth={1.5} />
              <p style={st.emptyText}>Everyone is verified.</p>
            </div>
          ) : pending.map((u) => (
            <div key={u.id} style={st.pendRow}>
              <span style={st.pendAvatar}>{u.name?.[0]?.toUpperCase()}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={st.pendName}>{u.name}</span>
                <span style={st.pendMeta}>{u.role?.replace('_', ' ')} · {u.phone}</span>
              </span>
              <span style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button data-compact className="press" style={st.approve} disabled={busy === u.id}
                        onClick={() => decide(u.id, 'approved')} title="Approve">
                  <Check size={15} strokeWidth={2.6} />
                </button>
                <button data-compact className="press" style={st.reject} disabled={busy === u.id}
                        onClick={() => decide(u.id, 'rejected')} title="Reject">
                  <X size={15} strokeWidth={2.6} />
                </button>
              </span>
            </div>
          ))}
        </Card>

        <Card padding={20}>
          <div style={st.panelHead}><h2 style={st.panelTitle}>Visits by department</h2></div>
          {loading || !stats?.departments?.length
            ? <div style={st.skel} />
            : <Donut data={stats.departments} title="Visits by department" />}
        </Card>
      </div>

      {/* ── Trend over time ───────────────────────────────────────────── */}
      <Card padding={20}>
        <div style={st.panelHead}>
          <h2 style={st.panelTitle}>Appointments over the last 8 weeks</h2>
        </div>
        {loading || !stats?.weeks?.length ? <div style={st.skel} /> : (
          <LineChart
            data={stats.weeks}
            series={[{ key: 'booked', label: 'Booked' }, { key: 'completed', label: 'Completed' }]}
            title="Appointments booked and completed per week"
            yLabel="per week"
          />
        )}
      </Card>
    </Layout>
  );
}

function Kpi({ Icon, label, value, change, prefix = '', loading }) {
  const up = (change ?? 0) >= 0;
  const Trend = up ? TrendingUp : TrendingDown;
  return (
    <div style={st.kpi}>
      <div style={st.kpiTop}>
        <span style={st.kpiIcon}><Icon size={16} strokeWidth={1.9} color={c.ink} /></span>
        <span style={st.kpiLabel}>{label}</span>
      </div>
      <div style={st.kpiValue}>
        {loading ? '—' : `${prefix}${(value ?? 0).toLocaleString()}`}
      </div>
      {!loading && change !== undefined && change !== null && (
        // No red or green available, so the direction is stated in words.
        <div style={st.kpiChange}>
          <Trend size={12} strokeWidth={2.4} />
          {up ? '+' : ''}{change}% <span style={st.kpiChangeWord}>{up ? 'up' : 'down'} on last week</span>
        </div>
      )}
    </div>
  );
}

const st = {
  head: { marginBottom: 18 },
  hi: { fontSize: 25, fontWeight: 800, color: c.ink, margin: 0, letterSpacing: '-0.025em' },
  hiSub: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, color: c.muted, margin: '5px 0 0' },

  kpis: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 14 },
  kpi: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '16px 18px', boxShadow: shadow.sm },
  kpiTop: { display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 },
  kpiIcon: { width: 32, height: 32, borderRadius: 9, background: c.canvasAlt, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  kpiLabel: { fontSize: 12.5, color: c.muted, fontWeight: 650 },
  kpiValue: { fontSize: 28, fontWeight: 800, color: c.ink, letterSpacing: '-0.03em', lineHeight: 1 },
  kpiChange: { display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: c.body, marginTop: 8, fontWeight: 650 },
  kpiChangeWord: { color: c.faint, fontWeight: 500 },

  grid2: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 14, marginBottom: 14, alignItems: 'start' },

  panelHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: 700, color: c.ink, margin: 0, letterSpacing: '-0.01em' },
  countChip: { background: c.ink, color: '#fff', fontSize: 11, fontWeight: 700, borderRadius: radius.pill, padding: '2px 9px' },

  skel: { height: 150, background: c.canvasAlt, borderRadius: radius.sm },
  empty: { textAlign: 'center', padding: '26px 0' },
  emptyText: { fontSize: 13, color: c.muted, margin: '9px 0 0' },

  pendRow: { display: 'flex', alignItems: 'center', gap: 11, padding: '11px 0', borderBottom: `1px solid ${c.lineSoft}` },
  pendAvatar: { width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3734, #0b0a0a)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 },
  pendName: { display: 'block', fontSize: 14, fontWeight: 700, color: c.ink },
  pendMeta: { display: 'block', fontSize: 12, color: c.muted, marginTop: 1, textTransform: 'capitalize' },
  approve: { width: 34, height: 34, borderRadius: 9, background: c.ink, color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  reject: { width: 34, height: 34, borderRadius: 9, background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
};
