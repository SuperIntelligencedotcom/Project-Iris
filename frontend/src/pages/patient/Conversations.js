import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Sparkles, MessageSquare, CheckCircle2, Stethoscope, ChevronRight,
  ArrowRight, RotateCcw, AlertTriangle, Clock,
} from 'lucide-react';
import Layout from '../../components/Layout';
import Card from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../components/Feedback';
import { c, grad, radius, shadow, tone } from '../../theme';

/**
 * The patient's own conversation history.
 *
 * A case is never thrown away when Iris finishes, and it is never turned into
 * a blank new form when someone taps "this did not help". Everything that was
 * said stays here, and every case can be picked up again from the exact point
 * it was left.
 */

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'resolved', label: 'Sorted' },
  { id: 'open', label: 'Open' },
  { id: 'doctor', label: 'With a doctor' },
  { id: 'emergency', label: 'Emergency' },
];

const statusOf = (r) => {
  if (r.triageLevel === 'emergency') return { label: 'Emergency', Icon: AlertTriangle, style: tone.critical };
  if (r.resolvedByAgent || r.status === 'resolved_by_agent') return { label: 'Sorted', Icon: CheckCircle2, style: tone.steady };
  if (r.status === 'agent_active') return { label: 'Open', Icon: MessageSquare, style: { wash: c.accentWash, line: c.accentLine, text: c.accentInk } };
  if (['awaiting_doctor', 'doctor_assigned'].includes(r.status)) return { label: 'With a doctor', Icon: Stethoscope, style: tone.high };
  return { label: 'Closed', Icon: CheckCircle2, style: { wash: '#f2f0ed', line: '#e2deda', text: '#6b6763' } };
};

const matches = (r, filter) => {
  if (filter === 'all') return true;
  if (filter === 'resolved') return !!r.resolvedByAgent || r.status === 'resolved_by_agent';
  if (filter === 'open') return r.status === 'agent_active';
  if (filter === 'doctor') return ['awaiting_doctor', 'doctor_assigned'].includes(r.status);
  if (filter === 'emergency') return r.triageLevel === 'emergency';
  return true;
};

const when = (value) => value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export default function Conversations() {
  const { API } = useAuth();
  const { notify } = useFeedback();
  const navigate = useNavigate();
  const location = useLocation();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(location.state?.careRequestId || null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let mounted = true;
    axios.get(`${API}/care-requests/mine`)
      .then(({ data }) => {
        if (!mounted) return;
        const rows = Array.isArray(data) ? data : [];
        setRequests(rows);
        setSelectedId((current) => current && rows.some((r) => r.id === current)
          ? current : (location.state?.careRequestId || rows[0]?.id || null));
      })
      .catch(() => { if (mounted) setError('Your conversations could not be loaded. Check your connection and try again.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [API, location.state?.careRequestId]);

  const visible = useMemo(() => requests.filter((r) => matches(r, filter)), [requests, filter]);
  const selected = visible.find((r) => r.id === selectedId) || visible[0] || null;
  const transcript = Array.isArray(selected?.conversation) ? selected.conversation.filter((m) => m.role !== 'system') : [];

  const continueCase = async (request) => {
    if (!request) return;
    setBusy(request.id);
    setError('');
    try {
      let target = request;
      // A finished case is reopened into the SAME record, so the transcript
      // and the clinical handover travel with it.
      if (['resolved_by_agent', 'closed'].includes(request.status)) {
        const { data } = await axios.post(`${API}/care-requests/${request.id}/reopen`, {});
        target = data;
      }
      navigate('/care', { state: { careRequest: target } });
    } catch (err) {
      const message = err.response?.data?.error || 'Please try again.';
      setError(message);
      notify({ tone: 'error', title: 'Could not open this conversation', message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Layout title="My conversations" back="/dashboard">
      <div style={st.head}>
        <div>
          <h1 style={st.title}>Everything you told Iris</h1>
          <p style={st.sub}>Pick up where you left off, or read what was advised before.</p>
        </div>
        <button className="press" style={st.newBtn} onClick={() => navigate('/care')}>
          <Sparkles size={15} /> New question <ArrowRight size={15} />
        </button>
      </div>

      {error && <div style={st.error}><AlertTriangle size={15} /> {error}</div>}

      <div style={st.filters}>
        {FILTERS.map((f) => (
          <button key={f.id} className="press" style={{ ...st.filter, ...(filter === f.id ? st.filterActive : {}) }} onClick={() => setFilter(f.id)}>
            {f.label}
            <span style={st.count}>{requests.filter((r) => matches(r, f.id)).length}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <Card padding={24}><div style={st.skel} /></Card>
      ) : visible.length === 0 ? (
        <Card padding={24}>
          <div style={st.empty}>
            <MessageSquare size={28} color={c.faint} strokeWidth={1.6} />
            <p style={st.emptyText}>
              {requests.length === 0
                ? 'No conversations yet. Tell Iris what is on your mind and it will be kept here.'
                : 'Nothing in this group. Try another filter.'}
            </p>
            <button className="press" style={st.smallBtn} onClick={() => navigate('/care')}>Tell Iris</button>
          </div>
        </Card>
      ) : (
        <div style={st.layout}>
          {/* ── List ─────────────────────────────────────────────────────── */}
          <Card padding={10} style={st.listCard}>
            {visible.map((r) => {
              const meta = statusOf(r);
              const Icon = meta.Icon;
              const last = transcript.length ? transcript[transcript.length - 1] : null;
              return (
                <button
                  key={r.id}
                  style={{ ...st.item, ...(r.id === selectedId ? st.itemActive : {}) }}
                  onClick={() => setSelectedId(r.id)}
                >
                  <span style={{ ...st.itemIcon, background: meta.style.wash, color: meta.style.text }}>
                    <Icon size={16} strokeWidth={2.2} />
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={st.itemTop}>
                      <span style={st.itemTag}>{meta.label}</span>
                      <span style={st.itemWhen}>{when(r.createdAt)}</span>
                    </span>
                    <span style={st.itemTitle}>{r.chiefComplaint || r.complaint}</span>
                    <span style={st.itemSnippet}>{last?.content || 'No messages yet'}</span>
                  </span>
                  <ChevronRight size={15} color={c.faint} style={{ flexShrink: 0 }} />
                </button>
              );
            })}
          </Card>

          {/* ── Detail ───────────────────────────────────────────────────── */}
          {selected && (
            <Card padding={20} style={st.detailCard}>
              <Detail request={selected} transcript={transcript} onContinue={continueCase} busy={busy === selected.id} />
            </Card>
          )}
        </div>
      )}
    </Layout>
  );
}

function Detail({ request, transcript, onContinue, busy }) {
  const meta = statusOf(request);
  const MetaIcon = meta.Icon;
  const finished = ['resolved_by_agent', 'closed'].includes(request.status);

  return (
    <div className="fade-up">
      <div style={st.detailHead}>
        <span style={{ ...st.itemIcon, background: meta.style.wash, color: meta.style.text }}>
          <MetaIcon size={17} strokeWidth={2.2} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={st.detailTitle}>{request.chiefComplaint || request.complaint}</div>
          <div style={st.detailMeta}>
            {when(request.createdAt)}
            {request.assignedDoctor?.name && ` · Dr. ${request.assignedDoctor.name.replace(/^Dr\.?\s*/i, '')}`}
            {(request.reopenCount || 0) > 0 && ` · picked up ${request.reopenCount}×`}
          </div>
        </div>
      </div>

      <div style={{ ...st.statusPill, background: meta.style.wash, color: meta.style.text, borderColor: meta.style.line }}>
        <MetaIcon size={12} /> {meta.label}
      </div>

      {request.escalationReason && (
        <div style={st.reason}><Stethoscope size={14} /> {request.escalationReason}</div>
      )}
      {request.agentSummary && (
        <div style={st.summary}>
          <div style={st.summaryLabel}>Summary for the clinician</div>
          {request.agentSummary}
        </div>
      )}

      <div style={st.transcriptHead}>
        <MessageSquare size={14} /> Conversation
        <span style={st.transcriptCount}>{transcript.length} messages</span>
      </div>

      {transcript.length === 0 ? (
        <p style={st.emptyText}>This case was saved before the conversation started.</p>
      ) : (
        <div style={st.transcript}>
          {transcript.map((m, i) => (
            <div key={m.at || i} style={{ ...st.bubble, ...(m.role === 'user' ? st.mine : st.theirs) }}>
              <span style={st.bubbleWho}>{m.role === 'user' ? 'You' : 'Iris'}</span>
              {m.content}
            </div>
          ))}
        </div>
      )}

      <button className="press" style={st.continueBtn} disabled={busy} onClick={() => onContinue(request)}>
        {busy ? <Clock size={16} /> : finished ? <RotateCcw size={16} /> : <ArrowRight size={16} />}
        {finished ? 'Reopen this conversation' : 'Continue this conversation'}
      </button>
      <p style={st.footnote}>
        {finished
          ? 'Reopening keeps everything above. If it does not help a second time, Iris brings a doctor in.'
          : 'Iris already knows what you said — you will not have to start again.'}
      </p>
    </div>
  );
}

const st = {
  head: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 18 },
  title: { fontSize: 24, fontWeight: 800, color: c.ink, margin: '0 0 5px', letterSpacing: '-0.025em' },
  sub: { fontSize: 13.5, color: c.muted, margin: 0 },
  newBtn: { display: 'flex', alignItems: 'center', gap: 8, background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.md, padding: '11px 16px', fontSize: 13, fontWeight: 750, cursor: 'pointer', boxShadow: shadow.accent },
  error: { display: 'flex', alignItems: 'center', gap: 8, background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, color: tone.critical.text, borderRadius: radius.sm, padding: '11px 14px', fontSize: 13, marginBottom: 14 },
  filters: { display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14 },
  filter: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 99, border: `1px solid ${c.line}`, background: '#fff', color: c.muted, cursor: 'pointer', fontSize: 12.5, fontWeight: 650 },
  filterActive: { background: c.ink, borderColor: c.ink, color: '#fff' },
  count: { fontSize: 10.5, fontWeight: 750, opacity: 0.75, background: 'rgba(127,127,127,0.16)', borderRadius: 99, padding: '1px 6px' },
  layout: { display: 'grid', gridTemplateColumns: 'minmax(280px, 0.9fr) minmax(320px, 1.1fr)', gap: 14, alignItems: 'start' },
  listCard: { maxHeight: 620, overflowY: 'auto' },
  detailCard: { maxHeight: 620, overflowY: 'auto' },
  item: { display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '12px 11px', borderRadius: radius.sm, border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', color: c.body, marginBottom: 4 },
  itemActive: { background: c.accentWash },
  itemIcon: { width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  itemTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  itemTag: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em', color: c.muted },
  itemWhen: { fontSize: 10.5, color: c.faint, whiteSpace: 'nowrap' },
  itemTitle: { display: 'block', fontSize: 13.5, fontWeight: 700, color: c.ink, margin: '3px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  itemSnippet: { display: 'block', fontSize: 12, color: c.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 },
  detailHead: { display: 'flex', alignItems: 'center', gap: 11, marginBottom: 12 },
  detailTitle: { fontSize: 15, fontWeight: 750, color: c.ink },
  detailMeta: { fontSize: 11.5, color: c.faint, marginTop: 2 },
  statusPill: { display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid', borderRadius: 99, padding: '4px 10px', fontSize: 11.5, fontWeight: 750, marginBottom: 12 },
  reason: { display: 'flex', gap: 7, alignItems: 'flex-start', background: tone.high.wash, border: `1px solid ${tone.high.line}`, color: tone.high.text, borderRadius: radius.sm, padding: '10px 12px', fontSize: 12.5, lineHeight: 1.5, marginBottom: 12 },
  summary: { background: '#faf9f7', border: `1px solid ${c.line}`, borderRadius: radius.sm, padding: '11px 13px', fontSize: 12.5, color: c.body, lineHeight: 1.6, marginBottom: 16 },
  summaryLabel: { fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: c.faint, marginBottom: 4 },
  transcriptHead: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 750, color: c.muted, marginBottom: 10 },
  transcriptCount: { marginLeft: 'auto', color: c.faint, fontWeight: 600 },
  transcript: { display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 18 },
  bubble: { borderRadius: radius.md, padding: '10px 13px', fontSize: 13, lineHeight: 1.6, maxWidth: '90%', whiteSpace: 'pre-wrap' },
  mine: { background: c.accentWash, color: c.ink, alignSelf: 'flex-end' },
  theirs: { background: '#f6f5f3', color: c.body, alignSelf: 'flex-start' },
  bubbleWho: { display: 'block', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.6, marginBottom: 3 },
  continueBtn: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: c.ink, color: '#fff', border: 'none', borderRadius: radius.md, padding: '13px 18px', fontSize: 14, fontWeight: 750, cursor: 'pointer' },
  footnote: { fontSize: 11.5, color: c.faint, lineHeight: 1.5, textAlign: 'center', margin: '9px 0 0' },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '22px 10px', gap: 10 },
  emptyText: { fontSize: 13, color: c.muted, lineHeight: 1.6, margin: 0, maxWidth: 380 },
  smallBtn: { background: c.ink, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '9px 15px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' },
  skel: { height: 180, borderRadius: radius.sm, background: 'linear-gradient(90deg,#f2f0ed,#e9e6e2,#f2f0ed)', backgroundSize: '200% 100%', animation: 'shimmer 1.4s infinite' },
};
