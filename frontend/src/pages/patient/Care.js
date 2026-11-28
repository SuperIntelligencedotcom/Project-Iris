import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Sparkles, ArrowRight, ShieldCheck, Clock, Stethoscope } from 'lucide-react';
import Layout from '../../components/Layout';
import Card from '../../components/Card';
import IrisAgent from '../../components/IrisAgent';
import { useAuth } from '../../context/AuthContext';
import { c, grad, iris, radius, shadow, tone } from '../../theme';

/**
 * The patient's front door.
 *
 * There is no doctor list here and no calendar. You say what is wrong, Iris
 * works it, and a doctor gets involved only if Iris cannot finish the job.
 * Booking used to be a three-step wizard whose first step was picking a
 * stranger from a directory; this is one box.
 */
export default function Care() {
  const { API } = useAuth();
  const navigate = useNavigate();

  const [complaint, setComplaint] = useState('');
  const [careRequest, setCareRequest] = useState(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState(null);

  const open = async () => {
    const text = complaint.trim();
    if (text.length < 4) return setError('Tell me a little more than that and I can help.');
    setStarting(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/care-requests`, { complaint: text });
      setCareRequest(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not start that. Please try again.');
      setStarting(false);
    }
  };

  // ── In conversation ───────────────────────────────────────────────────────
  if (careRequest) {
    return (
      <Layout title="Iris" back="/dashboard">
        <Card padding={24}>
          <IrisAgent
            careRequestId={careRequest.id}
            initialComplaint={careRequest.complaint}
            onOutcome={setOutcome}
          />
        </Card>

        {outcome && (
          <div style={s.afterBar}>
            <button className="press" style={s.afterPrimary} onClick={() => navigate('/dashboard')}>
              Back to home <ArrowRight size={16} />
            </button>
            {outcome.outcome === 'resolved' && (
              <button
                className="press"
                style={s.afterSecondary}
                onClick={() => { setCareRequest(null); setComplaint(''); setOutcome(null); setStarting(false); }}
              >
                This did not help — tell Iris again
              </button>
            )}
          </div>
        )}
      </Layout>
    );
  }

  // ── Opening the complaint ─────────────────────────────────────────────────
  return (
    <Layout title="Get help" back="/dashboard">
      <div style={s.hero} className="fade-up">
        <span style={s.heroIcon}><Sparkles size={22} color="#fff" strokeWidth={2.1} /></span>
        <h1 style={s.heroTitle}>What is going on?</h1>
        <p style={s.heroText}>
          Write it however it comes out. Iris reads all of it — there is no word limit and
          nothing gets cut off. Most things get sorted here and then, without an appointment.
        </p>
      </div>

      <Card padding={22}>
        {error && <div style={s.error}>{error}</div>}

        <textarea
          style={s.box}
          value={complaint}
          onChange={(e) => { setComplaint(e.target.value); setError(''); }}
          placeholder="For example: I have had a headache for three days, it is worse in the afternoon, and I have not been drinking much water because I have been on long shifts…"
          rows={6}
          autoFocus
        />
        <div style={s.counter}>{complaint.trim().split(/\s+/).filter(Boolean).length} words — write as much as you want</div>

        <button
          className="press"
          style={{ ...s.go, opacity: complaint.trim().length > 3 && !starting ? 1 : 0.45 }}
          onClick={open}
          disabled={complaint.trim().length < 4 || starting}
        >
          {starting ? 'Opening…' : 'Talk to Iris'} <ArrowRight size={18} />
        </button>
      </Card>

      <div style={s.promises}>
        <Promise
          Icon={Sparkles}
          title="An answer first, not an appointment"
          text="Iris gives you a plan you can act on today. No booking, no queue, no fee."
        />
        <Promise
          Icon={Stethoscope}
          title="A doctor only when you need one"
          text="If this needs a clinician, Iris passes it on with everything you said and a doctor offers you a call."
        />
        <Promise
          Icon={Clock}
          title="You never chase a time"
          text="A doctor proposes the time. If it does not suit you, decline it and we find you another one automatically."
        />
        <Promise
          Icon={ShieldCheck}
          title="Nothing is guessed at"
          text="Anything urgent is flagged straight away. Iris never prescribes and never diagnoses."
        />
      </div>
    </Layout>
  );
}

function Promise({ Icon, title, text }) {
  return (
    <div style={s.promise}>
      <span style={s.promiseIcon}><Icon size={16} color={iris[600]} strokeWidth={2} /></span>
      <div>
        <div style={s.promiseTitle}>{title}</div>
        <div style={s.promiseText}>{text}</div>
      </div>
    </div>
  );
}

const s = {
  hero: { textAlign: 'center', padding: '4px 0 22px' },
  heroIcon: { width: 50, height: 50, borderRadius: 15, background: grad.accentDown, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14, boxShadow: shadow.accent },
  heroTitle: { fontSize: 27, fontWeight: 800, color: c.ink, margin: '0 0 8px', letterSpacing: '-0.028em' },
  heroText: { fontSize: 15, color: c.muted, lineHeight: 1.65, maxWidth: 470, margin: '0 auto' },

  error: { background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, color: tone.critical.text, borderRadius: radius.sm, padding: '11px 14px', fontSize: 13.5, marginBottom: 14 },
  box: { width: '100%', padding: '15px 17px', borderRadius: radius.md, border: `1.5px solid ${c.line}`, fontSize: 15.5, lineHeight: 1.65, outline: 'none', resize: 'vertical', fontFamily: 'inherit', color: c.body, boxSizing: 'border-box', minHeight: 140 },
  counter: { fontSize: 12, color: c.faint, margin: '8px 0 16px' },
  go: { width: '100%', background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.md, padding: '16px 24px', fontSize: 16.5, fontWeight: 750, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, boxShadow: shadow.accent },

  promises: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 18 },
  promise: { display: 'flex', gap: 12, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '16px 17px', boxShadow: shadow.sm },
  promiseIcon: { width: 34, height: 34, borderRadius: 10, background: c.accentWash, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  promiseTitle: { fontSize: 14, fontWeight: 750, color: c.ink, marginBottom: 3 },
  promiseText: { fontSize: 13, color: c.muted, lineHeight: 1.55 },

  afterBar: { display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 },
  afterPrimary: { background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.md, padding: '15px 24px', fontSize: 15.5, fontWeight: 750, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 },
  afterSecondary: { background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '14px 24px', fontSize: 14.5, fontWeight: 700, cursor: 'pointer' },
};
