import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Search, X, Phone, Video, MessageSquare, AlertTriangle, Activity, Globe,
  FileText, Pill, FlaskConical, Stethoscope, ChevronRight, Clock, PhoneOutgoing,
  Sparkles, CalendarClock, RefreshCw,
} from 'lucide-react';
import Layout from '../../components/Layout';
import Card from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { c, grad, tone, band as BAND, BANDS, radius, shadow } from '../../theme';

/**
 * The clinician's patient list.
 *
 * This is the view that replaced patients browsing doctors, and it is ordered
 * by need rather than by when something arrived: the priority engine scores
 * every open case from red flags, vitals, vulnerability, waiting time and what
 * is circulating in the world this week, and this list reads top to bottom.
 *
 * The brief panel is the other half of the job, the full medical history,
 * the agent's transcript and the reasoning behind the ranking, available
 * before the call starts and still open during it.
 */

const SCOPES = [
  { key: 'all',  label: 'Everyone waiting', hint: 'Includes escalations no clinician has taken yet' },
  { key: 'mine', label: 'My patients',      hint: 'People you have seen or been assigned' },
];

export default function DoctorPatients() {
  const { API } = useAuth();
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [bandFilter, setBandFilter] = useState(null);
  const [scope, setScope] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [signals, setSignals] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ scope });
    if (query.trim()) params.set('q', query.trim());
    if (bandFilter) params.set('band', bandFilter);
    try {
      const { data } = await axios.get(`${API}/doctors/me/patients?${params}`);
      setRows(Array.isArray(data) ? data : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [API, scope, query, bandFilter]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    axios.get(`${API}/ai/signals`).then(({ data }) => setSignals(data || [])).catch(() => {});
  }, [API]);

  const counts = BANDS.reduce((acc, b) => {
    acc[b] = rows.filter((r) => r.priorityBand === b).length;
    return acc;
  }, {});
  const needingAttention = (counts.critical || 0) + (counts.high || 0);

  return (
    <Layout title="My patients">
      {/* ── What matters right now ─────────────────────────────────────── */}
      <div style={s.head}>
        <div>
          <h1 style={s.title}>My patients</h1>
          <p style={s.sub}>
            {loading ? 'Ranking by clinical need…'
              : needingAttention > 0
                ? <>Ranked by need. <strong style={{ color: tone.critical.text }}>{needingAttention}</strong> need you today.</>
                : `Ranked by need. ${rows.length} on your list, nothing pressing.`}
          </p>
        </div>
        <button
          data-compact
          className="press"
          style={s.refresh}
          onClick={() => { setRefreshing(true); load(); }}
          title="Re-score and reload"
        >
          <RefreshCw size={14} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          Re-score
        </button>
      </div>

      {/* ── Band counters, which are also the filter ───────────────────── */}
      <div style={s.bands}>
        {BANDS.map((b) => {
          const on = bandFilter === b;
          const meta = BAND[b];
          return (
            <button
              key={b}
              className="lift press"
              style={{
                ...s.bandCard,
                borderColor: on ? meta.tone.fill : c.line,
                background: on ? meta.tone.wash : '#fff',
              }}
              onClick={() => setBandFilter(on ? null : b)}
            >
              <span style={{ ...s.bandDot, background: meta.tone.fill }} />
              <span style={s.bandCount}>{counts[b] ?? 0}</span>
              <span style={s.bandLabel}>{meta.label}</span>
              <span style={s.bandBlurb}>{meta.blurb}</span>
            </button>
          );
        })}
      </div>

      {/* ── Search and scope ───────────────────────────────────────────── */}
      <div style={s.controls}>
        <div style={s.searchWrap}>
          <Search size={16} color={c.faint} style={{ flexShrink: 0 }} />
          <input
            style={s.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, phone, complaint or condition…"
          />
          {query && (
            <button data-compact style={s.clear} onClick={() => setQuery('')}><X size={15} /></button>
          )}
        </div>
        <div style={s.scopeRow}>
          {SCOPES.map((sc) => (
            <button
              key={sc.key}
              data-compact
              style={{ ...s.scope, ...(scope === sc.key ? s.scopeOn : {}) }}
              onClick={() => setScope(sc.key)}
              title={sc.hint}
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── What the system is watching in the world ───────────────────── */}
      {signals.length > 0 && (
        <div style={s.signals}>
          <span style={s.signalsLabel}><Globe size={13} strokeWidth={2.1} /> Circulating now, factored into the ranking</span>
          <div style={s.signalChips}>
            {signals.slice(0, 5).map((sig) => (
              <span key={sig.condition} style={s.signalChip} title={sig.note}>
                {sig.condition}
                <span style={{ ...s.trend, color: sig.trend === 'surging' ? tone.critical.text : sig.trend === 'rising' ? tone.high.text : c.muted }}>
                  {sig.trend}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── The list ───────────────────────────────────────────────────── */}
      {loading ? (
        <div style={s.skeleton} />
      ) : rows.length === 0 ? (
        <Card padding={38}>
          <div style={s.empty}>
            <Stethoscope size={28} color={c.faint} strokeWidth={1.6} />
            <p style={s.emptyText}>
              {query || bandFilter
                ? 'Nobody matches that.'
                : 'Nobody is waiting. Escalations from Iris will appear here, most urgent first.'}
            </p>
          </div>
        </Card>
      ) : (
        <div style={s.list}>
          {rows.map((row, i) => (
            <PatientRow
              key={row.patient.id}
              row={row}
              rank={i + 1}
              onOpen={() => setOpenId(row.patient.id)}
            />
          ))}
        </div>
      )}

      {openId && (
        <Brief
          row={rows.find((r) => r.patient.id === openId)}
          onClose={() => setOpenId(null)}
          onChanged={load}
          onJoin={(roomId) => navigate(`/consult/${roomId}`)}
        />
      )}
    </Layout>
  );
}

// ─── A row ────────────────────────────────────────────────────────────────────

function PatientRow({ row, rank, onOpen }) {
  const meta = BAND[row.priorityBand] || BAND.low;
  const req = row.openRequest;
  const waited = req ? Math.round((Date.now() - new Date(req.createdAt)) / 36e5) : null;

  return (
    <div className="lift" style={{ ...s.row, borderLeft: `4px solid ${meta.tone.fill}` }}>
      <div style={s.rowRank}>{rank}</div>

      <div style={s.rowMain}>
        <div style={s.rowTop}>
          <span style={s.rowName}>{row.patient.name}</span>
          <span style={{ ...s.rowBand, background: meta.tone.wash, color: meta.tone.text, borderColor: meta.tone.line }}>
            {meta.label} · {Math.round(row.priorityScore)}
          </span>
          {req?.resolvedByAgent === false && req?.status === 'awaiting_doctor' && !row.openRequest?.assignedDoctorId && (
            <span style={s.rowNew}>Unclaimed</span>
          )}
          {row.pendingOffer && <span style={s.rowOffered}>Call offered</span>}
        </div>

        <p style={s.rowComplaint}>
          {req?.chiefComplaint || req?.complaint || 'No open complaint, history only'}
        </p>

        {row.priorityReasons?.length > 0 && (
          <div style={s.reasons}>
            {row.priorityReasons.slice(0, 3).map((r, i) => (
              <span key={i} style={{
                ...s.reason,
                ...(r.kind === 'red_flag' ? { background: tone.critical.wash, color: tone.critical.text, borderColor: tone.critical.line } : {}),
                ...(r.kind === 'world' ? { background: tone.high.wash, color: tone.high.text, borderColor: tone.high.line } : {}),
              }}>
                {r.kind === 'red_flag' && <AlertTriangle size={11} strokeWidth={2.4} />}
                {r.kind === 'vital' && <Activity size={11} strokeWidth={2.4} />}
                {r.kind === 'world' && <Globe size={11} strokeWidth={2.4} />}
                {r.label}
              </span>
            ))}
          </div>
        )}

        <div style={s.rowMeta}>
          {waited !== null && (
            <span style={s.metaItem}><Clock size={12} strokeWidth={2.1} />
              {waited < 1 ? 'Just now' : waited < 48 ? `Waiting ${waited}h` : `Waiting ${Math.round(waited / 24)}d`}
            </span>
          )}
          <span style={s.metaItem}><Sparkles size={12} strokeWidth={2.1} /> {row.counts.resolvedByAgent} closed by Iris</span>
          <span style={s.metaItem}><Stethoscope size={12} strokeWidth={2.1} /> {row.counts.consultations} consults</span>
          {row.counts.flaggedVitals > 0 && (
            <span style={{ ...s.metaItem, color: tone.high.text }}>
              <Activity size={12} strokeWidth={2.1} /> {row.counts.flaggedVitals} flagged readings
            </span>
          )}
          {row.upcomingAppointment && (
            <span style={s.metaItem}><CalendarClock size={12} strokeWidth={2.1} />
              {new Date(row.upcomingAppointment.scheduledAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      <button className="press" style={s.rowBtn} onClick={onOpen}>
        Open brief <ChevronRight size={15} />
      </button>
    </div>
  );
}

// ─── The brief ────────────────────────────────────────────────────────────────

function Brief({ row, onClose, onChanged, onJoin }) {
  const { API } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('now');
  const [offering, setOffering] = useState(false);
  const [offerMode, setOfferMode] = useState('video');
  const [offerNote, setOfferNote] = useState('');
  const [offerTime, setOfferTime] = useState('');
  const [sent, setSent] = useState(null);
  const [error, setError] = useState('');

  const requestId = row?.openRequest?.id;

  useEffect(() => {
    if (!requestId) {
      // No open request, fall back to the medical record alone.
      axios.get(`${API}/patients/${row.patient.id}/full-history`)
        .then(({ data: h }) => setData({
          careRequest: null,
          priority: { reasons: [], score: 0, band: 'low' },
          history: { consultations: h.consultations, testResults: h.testResults, vitals: [], prescriptions: [], priorRequests: [] },
          patient: h.patient,
        }))
        .catch(() => setData(null))
        .finally(() => setLoading(false));
      return;
    }
    axios.get(`${API}/care-requests/${requestId}/brief`)
      .then(({ data: d }) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [API, requestId, row?.patient?.id]);

  const sendOffer = async () => {
    setOffering(true); setError('');
    try {
      const { data: offer } = await axios.post(`${API}/calls`, {
        patientId: row.patient.id,
        careRequestId: requestId || undefined,
        mode: offerMode,
        note: offerNote || undefined,
        proposedAt: offerTime ? new Date(offerTime).toISOString() : undefined,
      });
      setSent(offer);
      onChanged?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not send that offer.');
    } finally {
      setOffering(false);
    }
  };

  const claim = async () => {
    if (!requestId) return;
    try { await axios.post(`${API}/care-requests/${requestId}/claim`); onChanged?.(); } catch { /* already claimed */ }
  };

  if (!row) return null;
  const profile = data?.careRequest?.patient?.patientProfile || data?.patient?.patientProfile || row.patient.patientProfile;
  const meta = BAND[row.priorityBand] || BAND.low;
  const history = data?.history;

  const TABS = [
    { key: 'now',      label: 'Why now' },
    { key: 'iris',     label: 'Iris transcript' },
    { key: 'history',  label: 'Medical history' },
    { key: 'record',   label: 'Visits & results' },
  ];

  return (
    <div style={s.overlay} onClick={onClose}>
      <aside style={s.panel} onClick={(e) => e.stopPropagation()} className="fade-up">
        {/* Header */}
        <div style={s.panelHead}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={s.panelName}>{row.patient.name}</div>
            <div style={s.panelMeta}>
              {profile?.gender || ''}
              {profile?.dateOfBirth && ` · ${Math.floor((Date.now() - new Date(profile.dateOfBirth)) / 3.15576e10)} years`}
              {profile?.bloodType && ` · ${profile.bloodType}`}
              {row.patient.phone && ` · ${row.patient.phone}`}
            </div>
          </div>
          <span style={{ ...s.panelBand, background: meta.tone.fill }}>
            {meta.label} · {Math.round(row.priorityScore)}
          </span>
          <button data-compact style={s.close} onClick={onClose}><X size={20} /></button>
        </div>

        {/* Allergies come first, always visible, this is the one thing that
            must never be buried behind a tab. */}
        {profile?.allergies && profile.allergies.toLowerCase() !== 'none known' && (
          <div style={s.allergy}>
            <AlertTriangle size={15} strokeWidth={2.3} style={{ flexShrink: 0 }} />
            <span><strong>Allergies:</strong> {profile.allergies}</span>
          </div>
        )}

        <div style={s.tabs}>
          {TABS.map((t) => (
            <button
              key={t.key}
              data-compact
              style={{ ...s.tab, ...(tab === t.key ? s.tabOn : {}) }}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={s.panelBody}>
          {loading ? <div style={s.skeleton} /> : (
            <>
              {/* ── Why now ─────────────────────────────────────────── */}
              {tab === 'now' && (
                <>
                  {row.openRequest ? (
                    <>
                      <Section title="What they said">
                        <p style={s.quote}>“{row.openRequest.complaint}”</p>
                      </Section>

                      {row.openRequest.agentSummary && (
                        <Section title="Iris handover">
                          <p style={s.body}>{row.openRequest.agentSummary}</p>
                        </Section>
                      )}

                      {row.openRequest.escalationReason && (
                        <Section title="Why Iris escalated">
                          <p style={{ ...s.body, ...s.escalation }}>{row.openRequest.escalationReason}</p>
                        </Section>
                      )}

                      {/* What the safety gate found, in the patient's own
                          words. A clinician should be able to see the cue
                          that triggered this, not just a category. */}
                      {data?.careRequest?.safetyBlockers?.length > 0 && (
                        <Section title="What stopped this being closed with advice">
                          {data.careRequest.safetyBlockers.map((b, i) => (
                            <div key={i} style={s.blockerRow}>
                              <span style={s.blockerLabel}>{b.label}</span>
                              {b.cues?.length > 0 && (
                                <span style={s.blockerCues}>
                                  patient said {b.cues.slice(0, 3).map((q) => `"${q}"`).join(', ')}
                                </span>
                              )}
                              {b.why && <span style={s.blockerWhy}>{b.why}</span>}
                            </div>
                          ))}
                        </Section>
                      )}

                      {data?.careRequest?.verification && (
                        <Section title="Independent safety check">
                          <div style={{
                            ...s.verifyBox,
                            ...(data.careRequest.verification.cleared ? {} : s.verifyBoxVetoed),
                          }}>
                            <div style={s.verifyTop}>
                              <span style={s.verifyVerdict}>
                                {data.careRequest.verification.cleared ? 'Cleared for self-care' : 'Vetoed'}
                              </span>
                              <span style={s.verifySource}>
                                {data.careRequest.verification.source}
                                {data.careRequest.verification.confidence
                                  ? ` · ${data.careRequest.verification.confidence} confidence`
                                  : ''}
                              </span>
                            </div>
                            {data.careRequest.verification.reason && (
                              <p style={s.verifyReason}>{data.careRequest.verification.reason}</p>
                            )}
                            {data.careRequest.verification.concerns?.length > 0 && (
                              <ul style={s.verifyConcerns}>
                                {data.careRequest.verification.concerns.map((cn, i) => (
                                  <li key={i} style={s.verifyConcern}>{cn}</li>
                                ))}
                              </ul>
                            )}
                            {data.careRequest.adviceIds?.length > 0
                              && !data.careRequest.verification.cleared && (
                              <p style={s.verifyNearly}>
                                Advice the agent was about to give, and did not:{' '}
                                {data.careRequest.adviceIds.join(', ')}
                              </p>
                            )}
                          </div>
                        </Section>
                      )}

                      <Section title={`How this was ranked, ${Math.round(row.priorityScore)} of 100`}>
                        <div style={s.scoreBar}>
                          <div style={{ ...s.scoreFill, width: `${row.priorityScore}%`, background: meta.tone.fill }} />
                        </div>
                        {(data?.priority?.reasons || row.priorityReasons || []).map((r, i) => (
                          <div key={i} style={s.reasonRow}>
                            <span style={s.reasonLabel}>{r.label}</span>
                            <span style={s.reasonPoints}>+{Math.round(r.points)}</span>
                          </div>
                        ))}
                      </Section>

                      {row.worldContext && (
                        <Section title="What is circulating">
                          <p style={{ ...s.body, ...s.world }}>
                            <Globe size={14} strokeWidth={2.1} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                            {row.worldContext}
                          </p>
                        </Section>
                      )}
                    </>
                  ) : (
                    <p style={s.body}>
                      No open complaint. This patient is on your list from previous care, their history is in the other tabs.
                    </p>
                  )}
                </>
              )}

              {/* ── Iris transcript ─────────────────────────────────── */}
              {tab === 'iris' && (
                <>
                  {(data?.careRequest?.conversation || []).length === 0 ? (
                    <p style={s.body}>No Iris conversation on this case.</p>
                  ) : (
                    <div style={s.transcript}>
                      {data.careRequest.conversation.map((m, i) => (
                        <div key={i} style={{ ...s.turn, ...(m.role === 'user' ? s.turnPatient : s.turnAgent) }}>
                          <div style={s.turnWho}>{m.role === 'user' ? row.patient.name.split(' ')[0] : 'Iris'}</div>
                          <div style={s.turnText}>
                            {m.content.replace(/^(RESOLVED|ESCALATE|EMERGENCY):.*$/gm, '').trim()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {data?.careRequest?.rulingOut?.length > 0 && (
                    <Section title="What Iris ruled out, and on what grounds">
                      {data.careRequest.rulingOut.map((line, i) => (
                        <p key={i} style={s.ruleOutLine}>{line}</p>
                      ))}
                    </Section>
                  )}

                  {data?.careRequest?.adviceEvidence?.length > 0 && (
                    <Section title="Advice already given, with its basis. Do not repeat it">
                      {data.careRequest.adviceEvidence.map((item, i) => (
                        <div key={item.id || i} style={s.evidenceRow}>
                          <div style={s.evidenceClaim}>{item.claim}</div>
                          <div style={s.evidenceMeta}>
                            <span style={{
                              ...s.strengthTag,
                              ...(item.source?.verified ? s.strengthTagCited : {}),
                            }}>
                              {item.strengthWord || item.strength}
                            </span>
                            {item.source?.verified && (
                              item.source.url
                                ? <a href={item.source.url} target="_blank" rel="noreferrer" style={s.evidenceCite}>
                                    {item.source.body}: {item.source.ref}
                                  </a>
                                : <span style={s.evidenceCitePlain}>{item.source.body}: {item.source.ref}</span>
                            )}
                          </div>
                          {item.caveat && <div style={s.evidenceCaveat}>{item.caveat}</div>}
                        </div>
                      ))}
                    </Section>
                  )}

                  {data?.careRequest?.agentAdvice && !data?.careRequest?.adviceEvidence?.length && (
                    <Section title="Advice Iris already gave, do not repeat it">
                      <p style={s.body}>{data.careRequest.agentAdvice}</p>
                    </Section>
                  )}
                </>
              )}

              {/* ── Medical history ────────────────────────────────── */}
              {tab === 'history' && (
                <>
                  <Field label="Existing conditions" value={profile?.existingConditions} />
                  <Field label="Current medications" value={profile?.currentMedications} />
                  <Field label="Allergies" value={profile?.allergies} />
                  <Field label="Previous operations" value={profile?.previousOperations} />
                  <Field label="Relevant history" value={profile?.relevantHistory} />
                  <Field label="Blood type" value={profile?.bloodType} />
                  <Field label="Nearest hospital" value={profile?.nearestHospital} />
                  <Field label="Emergency contact" value={profile?.emergencyContact && `${profile.emergencyContact} · ${profile.emergencyPhone || ''}`} />
                  <Field label="Insurance" value={profile?.insuranceProvider && `${profile.insuranceProvider} · ${profile.insuranceNumber || ''}`} />

                  {history?.vitals?.length > 0 && (
                    <Section title="Latest readings">
                      {Object.values(
                        history.vitals.reduce((acc, v) => {
                          if (!acc[v.kind] || new Date(v.recordedAt) > new Date(acc[v.kind].recordedAt)) acc[v.kind] = v;
                          return acc;
                        }, {})).map((v) => (
                        <div key={v.kind} style={s.vitalRow}>
                          <span style={s.vitalName}>{v.kind.replace(/_/g, ' ')}</span>
                          <span style={{
                            ...s.vitalValue,
                            color: v.status === 'normal' ? c.ink
                              : v.status === 'watch' ? tone.high.text : tone.critical.text,
                          }}>
                            {v.display}{v.unit} {v.status !== 'normal' && `· ${v.status}`}
                          </span>
                          <span style={s.vitalWhen}>{new Date(v.recordedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                        </div>
                      ))}
                    </Section>
                  )}

                  {history?.priorRequests?.length > 0 && (
                    <Section title="Previous times they came to Iris">
                      {history.priorRequests.map((p) => (
                        <div key={p.id} style={s.priorRow}>
                          <span style={{ ...s.priorTag, background: p.resolvedByAgent ? tone.steady.wash : c.accentWash, color: p.resolvedByAgent ? tone.steady.text : c.accentInk }}>
                            {p.resolvedByAgent ? 'Closed by Iris' : 'Escalated'}
                          </span>
                          <span style={s.priorText}>{p.chiefComplaint || p.complaint}</span>
                          <span style={s.priorWhen}>{new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                        </div>
                      ))}
                    </Section>
                  )}
                </>
              )}

              {/* ── Visits & results ───────────────────────────────── */}
              {tab === 'record' && (
                <>
                  <Section title={`Consultations (${history?.consultations?.length || 0})`}>
                    {(history?.consultations || []).length === 0 ? <p style={s.body}>None recorded.</p>
                      : history.consultations.map((cs) => (
                        <div key={cs.id} style={s.recordRow}>
                          <div style={s.recordTop}>
                            <span style={s.recordDate}>{new Date(cs.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                            <span style={s.recordDoctor}>{cs.doctor?.name || ''}</span>
                          </div>
                          {cs.diagnosis && <p style={s.recordText}><strong>Diagnosis:</strong> {cs.diagnosis}</p>}
                          {cs.treatmentPlan && <p style={s.recordText}><strong>Plan:</strong> {cs.treatmentPlan}</p>}
                        </div>
                      ))}
                  </Section>

                  <Section title={`Prescriptions (${history?.prescriptions?.length || 0})`}>
                    {(history?.prescriptions || []).length === 0 ? <p style={s.body}>None recorded.</p>
                      : history.prescriptions.slice(0, 8).map((rx) => {
                        const meds = Array.isArray(rx.medications) ? rx.medications : [];
                        return (
                          <div key={rx.id} style={s.recordRow}>
                            <div style={s.recordTop}>
                              <span style={s.recordDate}><Pill size={12} strokeWidth={2.2} /> {new Date(rx.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                            </div>
                            {meds.map((m, i) => (
                              <p key={i} style={s.recordText}>{m.name} {m.dose}, {m.frequency}</p>
                            ))}
                          </div>
                        );
                      })}
                  </Section>

                  <Section title={`Test results (${history?.testResults?.length || 0})`}>
                    {(history?.testResults || []).length === 0 ? <p style={s.body}>None recorded.</p>
                      : history.testResults.map((tr) => (
                        <div key={tr.id} style={s.recordRow}>
                          <div style={s.recordTop}>
                            <span style={s.recordDate}><FlaskConical size={12} strokeWidth={2.2} /> {tr.testName}</span>
                            <span style={s.recordDoctor}>{tr.date}</span>
                          </div>
                          {tr.result && <p style={s.recordText}>{tr.result}</p>}
                          {tr.fileUrl && <a href={tr.fileUrl} style={s.recordLink}><FileText size={12} /> Open file</a>}
                        </div>
                      ))}
                  </Section>
                </>
              )}
            </>
          )}
        </div>

        {/* ── Offer a call. Only this side of the app can. ─────────────── */}
        <div style={s.panelFoot}>
          {sent ? (
            <div style={s.sentBox}>
              <div style={s.sentTitle}>Call offered</div>
              <p style={s.sentText}>
                {row.patient.name.split(' ')[0]} has been sent{' '}
                {new Date(sent.proposedAt).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.
                If they decline, the system offers your next free slot automatically.
              </p>
              <button className="press" style={s.joinBtn} onClick={() => onJoin(sent.roomId)}>
                <Video size={16} /> Open the room now
              </button>
            </div>
          ) : (
            <>
              {error && <div style={s.offerError}>{error}</div>}
              {row.pendingOffer ? (
                <div style={s.pendingBox}>
                  <PhoneOutgoing size={15} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                  <span>
                    Already offered{' '}
                    <strong>{new Date(row.pendingOffer.proposedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</strong>
                    {row.pendingOffer.attempt > 1 && ` (offer ${row.pendingOffer.attempt})`}, waiting on them.
                  </span>
                </div>
              ) : (
                <>
                  <div style={s.offerRow}>
                    {[
                      { v: 'video', Icon: Video, label: 'Video' },
                      { v: 'voice', Icon: Phone, label: 'Voice' },
                      { v: 'text',  Icon: MessageSquare, label: 'Messages' },
                    ].map(({ v, Icon, label }) => (
                      <button
                        key={v}
                        data-compact
                        style={{ ...s.modeBtn, ...(offerMode === v ? s.modeBtnOn : {}) }}
                        onClick={() => setOfferMode(v)}
                      >
                        <Icon size={14} /> {label}
                      </button>
                    ))}
                    <input
                      type="datetime-local"
                      style={s.timeInput}
                      value={offerTime}
                      onChange={(e) => setOfferTime(e.target.value)}
                      title="Leave empty and the system uses your next free slot"
                    />
                  </div>
                  <input
                    style={s.noteInput}
                    value={offerNote}
                    onChange={(e) => setOfferNote(e.target.value)}
                    placeholder="A line for the patient, e.g. To review your blood pressure readings"
                  />
                  <div style={s.footBtns}>
                    {row.openRequest?.status === 'awaiting_doctor' && (
                      <button data-compact className="press" style={s.claimBtn} onClick={claim}>Take this case</button>
                    )}
                    <button
                      className="press"
                      style={{ ...s.offerBtn, opacity: offering ? 0.6 : 1 }}
                      onClick={sendOffer}
                      disabled={offering}
                    >
                      <PhoneOutgoing size={16} /> {offering ? 'Sending…' : offerTime ? 'Offer this time' : 'Offer my next free slot'}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={s.section}>
      <div style={s.sectionTitle}>{title}</div>
      {children}
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div style={s.field}>
      <div style={s.fieldLabel}>{label}</div>
      <div style={{ ...s.fieldValue, color: value ? c.body : c.faint }}>{value || ''}</div>
    </div>
  );
}

const s = {
  head: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, marginBottom: 16 },
  title: { fontSize: 25, fontWeight: 800, color: c.ink, margin: 0, letterSpacing: '-0.028em' },
  sub: { fontSize: 14, color: c.muted, margin: '4px 0 0' },
  refresh: { display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.sm, padding: '8px 13px', fontSize: 12.5, fontWeight: 650, color: c.muted, cursor: 'pointer', flexShrink: 0 },

  bands: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: 10, marginBottom: 14 },
  bandCard: { border: '1.5px solid', borderRadius: radius.md, padding: '13px 15px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, boxShadow: shadow.sm, textAlign: 'left' },
  bandDot: { width: 8, height: 8, borderRadius: '50%', marginBottom: 6 },
  bandCount: { fontSize: 24, fontWeight: 800, color: c.ink, letterSpacing: '-0.03em', lineHeight: 1 },
  bandLabel: { fontSize: 13, fontWeight: 750, color: c.ink, marginTop: 4 },
  bandBlurb: { fontSize: 11.5, color: c.muted },

  controls: { display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' },
  searchWrap: { flex: 1, minWidth: 240, display: 'flex', alignItems: 'center', gap: 9, background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '0 13px' },
  search: { flex: 1, border: 'none', outline: 'none', padding: '13px 0', fontSize: 14.5, color: c.body, background: 'transparent', minWidth: 0 },
  clear: { background: 'none', border: 'none', color: c.faint, cursor: 'pointer', display: 'flex', padding: 2 },
  scopeRow: { display: 'flex', gap: 6, background: c.canvasAlt, borderRadius: radius.sm, padding: 4 },
  scope: { background: 'none', border: 'none', borderRadius: 9, padding: '9px 14px', fontSize: 13, fontWeight: 650, color: c.muted, cursor: 'pointer', whiteSpace: 'nowrap' },
  scopeOn: { background: '#fff', color: c.ink, fontWeight: 750, boxShadow: shadow.sm },

  signals: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '13px 16px', marginBottom: 14 },
  signalsLabel: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 750, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 9 },
  signalChips: { display: 'flex', flexWrap: 'wrap', gap: 7 },
  signalChip: { display: 'inline-flex', alignItems: 'center', gap: 6, background: c.canvas, border: `1px solid ${c.line}`, borderRadius: radius.pill, padding: '5px 11px', fontSize: 12, fontWeight: 650, color: c.body },
  trend: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em' },

  skeleton: { height: 180, background: c.canvasAlt, borderRadius: radius.md },
  empty: { textAlign: 'center' },
  emptyText: { fontSize: 14, color: c.muted, margin: '12px auto 0', maxWidth: 380, lineHeight: 1.6 },

  list: { display: 'flex', flexDirection: 'column', gap: 10 },
  row: { display: 'flex', alignItems: 'flex-start', gap: 14, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '15px 17px', boxShadow: shadow.sm },
  rowRank: { width: 22, fontSize: 13, fontWeight: 800, color: c.faint, flexShrink: 0, paddingTop: 2, fontVariantNumeric: 'tabular-nums' },
  rowMain: { flex: 1, minWidth: 0 },
  rowTop: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 5 },
  rowName: { fontSize: 15.5, fontWeight: 750, color: c.ink, letterSpacing: '-0.01em' },
  rowBand: { fontSize: 11, fontWeight: 750, border: '1px solid', borderRadius: radius.pill, padding: '2px 9px', letterSpacing: '0.01em' },
  rowNew: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.05em', background: c.ink, color: '#fff', borderRadius: radius.pill, padding: '3px 8px' },
  rowOffered: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.05em', background: c.accentWash, color: c.accentInk, border: `1px solid ${c.accentLine}`, borderRadius: radius.pill, padding: '2px 8px' },
  rowComplaint: { fontSize: 13.5, color: c.body, lineHeight: 1.5, margin: '0 0 8px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },

  reasons: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  reason: { display: 'inline-flex', alignItems: 'center', gap: 4, background: c.canvasAlt, border: `1px solid ${c.line}`, color: c.muted, borderRadius: radius.pill, padding: '3px 9px', fontSize: 11.5, fontWeight: 650 },

  rowMeta: { display: 'flex', flexWrap: 'wrap', gap: 13 },
  metaItem: { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: c.faint, fontWeight: 600 },

  rowBtn: { display: 'flex', alignItems: 'center', gap: 4, background: '#fff', border: `1.5px solid ${c.line}`, color: c.ink, borderRadius: radius.sm, padding: '10px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0 },

  // Brief panel
  overlay: { position: 'fixed', inset: 0, background: 'rgba(17,20,39,0.42)', zIndex: 300, display: 'flex', justifyContent: 'flex-end', backdropFilter: 'blur(2px)' },
  panel: { width: 'min(560px, 100%)', background: c.canvas, height: '100%', display: 'flex', flexDirection: 'column', boxShadow: '-12px 0 40px rgba(17,20,39,0.2)' },
  panelHead: { display: 'flex', alignItems: 'flex-start', gap: 10, padding: '18px 20px 14px', background: '#fff', borderBottom: `1px solid ${c.line}` },
  panelName: { fontSize: 18.5, fontWeight: 800, color: c.ink, letterSpacing: '-0.02em' },
  panelMeta: { fontSize: 12.5, color: c.muted, marginTop: 2 },
  panelBand: { fontSize: 11, fontWeight: 750, color: '#fff', borderRadius: radius.pill, padding: '4px 11px', flexShrink: 0, whiteSpace: 'nowrap' },
  close: { background: 'none', border: 'none', color: c.muted, cursor: 'pointer', display: 'flex', padding: 2, flexShrink: 0 },

  allergy: { display: 'flex', alignItems: 'flex-start', gap: 9, background: tone.critical.wash, borderBottom: `1px solid ${tone.critical.line}`, color: tone.critical.text, padding: '11px 20px', fontSize: 13, lineHeight: 1.5 },

  tabs: { display: 'flex', gap: 4, padding: '10px 20px 0', background: '#fff', borderBottom: `1px solid ${c.line}`, overflowX: 'auto' },
  tab: { background: 'none', border: 'none', borderBottom: '2px solid transparent', padding: '9px 11px', fontSize: 13, fontWeight: 650, color: c.muted, cursor: 'pointer', whiteSpace: 'nowrap' },
  tabOn: { color: c.accentInk, borderBottomColor: c.accent, fontWeight: 750 },

  panelBody: { flex: 1, overflowY: 'auto', padding: '18px 20px 24px' },
  section: { marginBottom: 22 },
  sectionTitle: { fontSize: 11, fontWeight: 750, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 9 },
  body: { fontSize: 14, color: c.body, lineHeight: 1.65, margin: 0 },
  quote: { fontSize: 14.5, color: c.body, lineHeight: 1.65, margin: 0, padding: '13px 16px', background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, fontStyle: 'italic' },
  escalation: { padding: '12px 15px', background: tone.high.wash, border: `1px solid ${tone.high.line}`, borderRadius: radius.md, color: tone.high.text },
  world: { padding: '12px 15px', background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md },

  scoreBar: { height: 7, background: c.canvasAlt, borderRadius: 99, overflow: 'hidden', marginBottom: 12 },
  scoreFill: { height: '100%', borderRadius: 99 },
  reasonRow: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: `1px solid ${c.lineSoft}` },
  reasonLabel: { fontSize: 13.5, color: c.body, flex: 1 },
  reasonPoints: { fontSize: 13, fontWeight: 750, color: c.ink, fontVariantNumeric: 'tabular-nums', flexShrink: 0 },

  transcript: { display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 },
  turn: { borderRadius: radius.md, padding: '12px 15px' },
  turnPatient: { background: '#fff', border: `1px solid ${c.line}` },
  turnAgent: { background: c.accentWash, border: `1px solid ${c.accentLine}` },
  turnWho: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: c.faint, marginBottom: 5 },
  turnText: { fontSize: 13.5, color: c.body, lineHeight: 1.6, whiteSpace: 'pre-wrap' },

  blockerRow: { display: 'flex', flexDirection: 'column', gap: 3, background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, borderRadius: radius.sm, padding: '10px 13px', marginBottom: 8 },
  blockerLabel: { fontSize: 13.5, fontWeight: 750, color: tone.critical.text },
  blockerCues: { fontSize: 12.5, color: c.body, fontStyle: 'italic' },
  blockerWhy: { fontSize: 12, color: c.muted, lineHeight: 1.5 },

  verifyBox: { background: tone.steady.wash, border: `1px solid ${tone.steady.line}`, borderRadius: radius.md, padding: '13px 15px' },
  verifyBoxVetoed: { background: tone.high.wash, borderColor: tone.high.line },
  verifyTop: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 6 },
  verifyVerdict: { fontSize: 13.5, fontWeight: 750, color: c.ink },
  verifySource: { fontSize: 11.5, color: c.muted, fontWeight: 650 },
  verifyReason: { fontSize: 13, color: c.body, lineHeight: 1.6, margin: '0 0 6px' },
  verifyConcerns: { margin: '0 0 6px', paddingLeft: 18 },
  verifyConcern: { fontSize: 12.5, color: c.body, lineHeight: 1.5 },
  verifyNearly: { fontSize: 12, color: c.muted, margin: '6px 0 0', paddingTop: 6, borderTop: `1px solid ${c.lineSoft}` },

  ruleOutLine: { fontSize: 13.5, color: c.body, lineHeight: 1.6, margin: '0 0 7px', paddingLeft: 12, borderLeft: `2px solid ${tone.steady.line}` },

  evidenceRow: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.sm, padding: '11px 13px', marginBottom: 8 },
  evidenceClaim: { fontSize: 13.5, color: c.ink, fontWeight: 650, lineHeight: 1.5, marginBottom: 6 },
  evidenceMeta: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  strengthTag: { fontSize: 10.5, fontWeight: 700, color: c.muted, background: c.canvasAlt, border: `1px solid ${c.line}`, borderRadius: radius.pill, padding: '2px 9px' },
  strengthTagCited: { color: tone.steady.text, background: tone.steady.wash, borderColor: tone.steady.line },
  evidenceCite: { fontSize: 11.5, color: c.accent, fontWeight: 650, textDecoration: 'underline', textUnderlineOffset: 2 },
  evidenceCitePlain: { fontSize: 11.5, color: c.muted, fontWeight: 650 },
  evidenceCaveat: { fontSize: 12, color: tone.high.text, lineHeight: 1.5, marginTop: 6, paddingTop: 6, borderTop: `1px solid ${c.lineSoft}` },

  field: { marginBottom: 15 },
  fieldLabel: { fontSize: 11, fontWeight: 750, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 },
  fieldValue: { fontSize: 14, lineHeight: 1.6 },

  vitalRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderBottom: `1px solid ${c.lineSoft}` },
  vitalName: { flex: 1, fontSize: 13.5, color: c.body, textTransform: 'capitalize' },
  vitalValue: { fontSize: 13.5, fontWeight: 750, fontVariantNumeric: 'tabular-nums' },
  vitalWhen: { fontSize: 11.5, color: c.faint, width: 56, textAlign: 'right' },

  priorRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: `1px solid ${c.lineSoft}` },
  priorTag: { fontSize: 10.5, fontWeight: 750, borderRadius: radius.pill, padding: '3px 8px', whiteSpace: 'nowrap', flexShrink: 0 },
  priorText: { flex: 1, fontSize: 13, color: c.body, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  priorWhen: { fontSize: 11.5, color: c.faint, flexShrink: 0 },

  recordRow: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '12px 15px', marginBottom: 9 },
  recordTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 },
  recordDate: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 750, color: c.ink },
  recordDoctor: { fontSize: 12, color: c.muted },
  recordText: { fontSize: 13, color: c.body, lineHeight: 1.55, margin: '0 0 4px' },
  recordLink: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: c.accent, fontWeight: 650, textDecoration: 'none' },

  panelFoot: { padding: '14px 20px 18px', background: '#fff', borderTop: `1px solid ${c.line}` },
  offerError: { background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, color: tone.critical.text, borderRadius: radius.sm, padding: '9px 12px', fontSize: 12.5, marginBottom: 10 },
  offerRow: { display: 'flex', gap: 7, marginBottom: 9, flexWrap: 'wrap' },
  modeBtn: { display: 'flex', alignItems: 'center', gap: 5, background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '9px 12px', fontSize: 12.5, fontWeight: 650, color: c.muted, cursor: 'pointer' },
  modeBtnOn: { background: c.accentWash, borderColor: c.accent, color: c.accentInk, fontWeight: 750 },
  timeInput: { flex: 1, minWidth: 180, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '9px 11px', fontSize: 13, color: c.body, outline: 'none', background: '#fff' },
  noteInput: { width: '100%', border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '11px 13px', fontSize: 13.5, color: c.body, outline: 'none', marginBottom: 11, boxSizing: 'border-box' },
  footBtns: { display: 'flex', gap: 9 },
  claimBtn: { background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '13px 16px', fontSize: 13.5, fontWeight: 700, color: c.ink, cursor: 'pointer', flexShrink: 0 },
  offerBtn: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '13px 18px', fontSize: 14.5, fontWeight: 750, cursor: 'pointer', boxShadow: shadow.sm },

  sentBox: { background: tone.steady.wash, border: `1px solid ${tone.steady.line}`, borderRadius: radius.md, padding: '14px 16px' },
  sentTitle: { fontSize: 14, fontWeight: 750, color: tone.steady.text, marginBottom: 5 },
  sentText: { fontSize: 13, color: c.body, lineHeight: 1.6, margin: '0 0 12px' },
  joinBtn: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: grad.inkDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '12px', fontSize: 14, fontWeight: 750, cursor: 'pointer' },
  pendingBox: { display: 'flex', alignItems: 'center', gap: 9, background: c.accentWash, border: `1px solid ${c.accentLine}`, color: c.accentInk, borderRadius: radius.md, padding: '13px 15px', fontSize: 13, lineHeight: 1.5 },
};
