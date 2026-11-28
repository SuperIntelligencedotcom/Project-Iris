import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { Sparkles, ArrowRight, ShieldCheck, Clock, Stethoscope, WifiOff } from 'lucide-react';
import Layout from '../../components/Layout';
import Card from '../../components/Card';
import IrisAgent from '../../components/IrisAgent';
import { useAuth } from '../../context/AuthContext';
import { queueCareRequest, syncCareRequests } from '../../services/offline';
import { c, grad, iris, radius, shadow, tone } from '../../theme';

/**
 * The patient's front door — now offline-first.
 *
 * There is no doctor list and no calendar. You say what is wrong, Iris works
 * it, and a clinician becomes involved only if Iris cannot finish the job.
 * If the phone has no signal, the complaint is saved locally and sent when
 * the device reconnects, so the first sentence is never lost on 2G.
 */
export default function Care() {
  const { t } = useTranslation();
  const { API } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const incomingCase = location.state?.careRequest;

  const [complaint, setComplaint] = useState('');
  const [careRequest, setCareRequest] = useState(incomingCase || null);
  const [initialMessages, setInitialMessages] = useState(incomingCase?.conversation || null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [savedOffline, setSavedOffline] = useState(false);
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    const flush = async () => {
      try {
        const created = await syncCareRequests(API);
        if (created.length) {
          const latest = created[created.length - 1];
          setCareRequest((prev) => prev || latest);
          setInitialMessages((prev) => prev || latest.conversation || null);
          setSavedOffline(false);
        }
      } catch {
        // Offline sync is best-effort. A broken/older IndexedDB store must
        // never stop someone from asking Iris for help.
      }
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [API]);

  const open = async () => {
    const text = complaint.trim();
    if (text.length < 4) return setError(t('flow.care.short'));
    setStarting(true);
    setError('');
    try {
      if (!navigator.onLine) {
        await queueCareRequest({ complaint: text });
        axios.post(`${API}/metrics`, { kind: 'offline_queued', data: { type: 'care_request' } }).catch(() => {});
        setSavedOffline(true);
        setStarting(false);
        return;
      }
      const { data } = await axios.post(`${API}/care-requests`, { complaint: text });
      setCareRequest(data);
      setStarting(false);
    } catch {
      setError(t('flow.care.error'));
      setStarting(false);
    }
  };

  const reopen = async () => {
    try {
      const { data } = await axios.post(`${API}/care-requests/${careRequest.id}/reopen`, {});
      setInitialMessages(data.conversation || []);
      setCareRequest(data);
      setOutcome(null);
      setComplaint('');
    } catch {
      setError(t('flow.care.error'));
    }
  };

  // ── In conversation ───────────────────────────────────────────────────────
  if (careRequest) {
    return (
      <Layout title={t('flow.agent.title')} back="/dashboard">
        <Card padding={24}>
          <IrisAgent
            careRequestId={careRequest.id}
            initialComplaint={careRequest.complaint}
            initialMessages={initialMessages}
            onOutcome={setOutcome}
          />
        </Card>

        {savedOffline && <p style={s.offline}>{t('flow.care.savedOffline')}</p>}
        {error && <div style={s.error}>{error}</div>}

        {outcome && (
          <div style={s.afterBar}>
            <button className="press" style={s.afterPrimary} onClick={() => navigate('/dashboard')}>
              {t('flow.care.back')} <ArrowRight size={16} />
            </button>
            {outcome.outcome === 'resolved' && (
              <button className="press" style={s.afterSecondary} onClick={reopen}>
                {t('flow.care.notHelped')}
              </button>
            )}
            {outcome.outcome !== 'resolved' && (
              <p style={s.escalated}>{t('flow.care.escalated')}</p>
            )}
          </div>
        )}
      </Layout>
    );
  }

  // ── Opening the complaint ─────────────────────────────────────────────────
  return (
    <Layout title={t('flow.care.title')} back="/dashboard">
      <div style={s.hero} className="fade-up">
        <span style={s.heroIcon}><Sparkles size={22} color="#fff" strokeWidth={2.1} /></span>
        <h1 style={s.heroTitle}>{t('flow.care.hero')}</h1>
        <p style={s.heroText}>{t('flow.care.heroText')}</p>
      </div>

      <Card padding={22}>
        {error && <div style={s.error}>{error}</div>}
        {savedOffline && (
          <div style={s.offline}><WifiOff size={15} /> {t('flow.care.savedOffline')}</div>
        )}

        <textarea
          style={s.box}
          value={complaint}
          onChange={(e) => { setComplaint(e.target.value); setError(''); }}
          placeholder={t('flow.care.placeholder')}
          rows={6}
          autoFocus
        />
        <div style={s.counter}>
          {complaint.trim().split(/\s+/).filter(Boolean).length} {t('flow.care.words')}
        </div>

        <button
          className="press"
          style={{ ...s.go, opacity: complaint.trim().length > 3 && !starting ? 1 : 0.45 }}
          onClick={open}
          disabled={complaint.trim().length < 4 || starting}
        >
          {starting ? t('flow.care.opening') : t('flow.care.talk')} <ArrowRight size={18} />
        </button>
      </Card>

      <div style={s.promises}>
        <Promise Icon={Sparkles} title={t('flow.promise1')} text={t('flow.promise1Text')} />
        <Promise Icon={Stethoscope} title={t('flow.promise2')} text={t('flow.promise2Text')} />
        <Promise Icon={Clock} title={t('flow.promise3')} text={t('flow.promise3Text')} />
        <Promise Icon={ShieldCheck} title={t('flow.promise4')} text={t('flow.promise4Text')} />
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
  offline: { display: 'flex', alignItems: 'center', gap: 8, background: tone.high.wash, border: `1px solid ${tone.high.line}`, color: tone.high.text, borderRadius: radius.sm, padding: '11px 14px', fontSize: 13.5, marginBottom: 14 },
  escalated: { fontSize: 13.5, color: c.muted, lineHeight: 1.55 },
  box: { width: '100%', padding: '15px 17px', borderRadius: radius.md, border: `1.5px solid ${c.line}`, fontSize: 15.5, lineHeight: 1.65, outline: 'none', resize: 'vertical', fontFamily: 'inherit', color: c.body, boxSizing: 'border-box', minHeight: 140 },
  counter: { fontSize: 12, color: c.faint, margin: '8px 0 16px' },
  go: { width: '100%', background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.md, padding: '16px 24px', fontSize: 16.5, fontWeight: 750, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, boxShadow: shadow.accent },
  promises: { gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 18, display: 'grid' },
  promise: { display: 'flex', gap: 12, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '16px 17px', boxShadow: shadow.sm },
  promiseIcon: { width: 34, height: 34, borderRadius: 10, background: c.accentWash, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  promiseTitle: { fontSize: 14, fontWeight: 750, color: c.ink, marginBottom: 3 },
  promiseText: { fontSize: 13, color: c.muted, lineHeight: 1.55 },
  afterBar: { display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 },
  afterPrimary: { background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.md, padding: '15px 24px', fontSize: 15.5, fontWeight: 750, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 },
  afterSecondary: { background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '14px 24px', fontSize: 14.5, fontWeight: 700, cursor: 'pointer' },
};
