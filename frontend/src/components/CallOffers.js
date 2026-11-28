import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Video, Phone, MessageSquare, Check, X, CalendarClock, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { c, grad, iris, radius, shadow, tone } from '../theme';

const MODE = {
  video: { Icon: Video, word: 'Video call' },
  voice: { Icon: Phone, word: 'Phone call' },
  text:  { Icon: MessageSquare, word: 'Messages' },
};

const when = (iso) => {
  const d = new Date(iso);
  const today = d.toDateString() === new Date().toDateString();
  const tomorrow = d.toDateString() === new Date(Date.now() + 864e5).toDateString();
  const day = today ? 'Today' : tomorrow ? 'Tomorrow'
    : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${day} at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
};

/**
 * Call invitations, patient side.
 *
 * A patient cannot request a call — the two buttons here are the whole of
 * their control over it. Declining does not open a calendar: the system comes
 * straight back with another time. After four declines, a tracked callback
 * task is created and the patient is told exactly when to expect the call.
 */
export default function CallOffers({ offers, onChange, compact }) {
  const { API } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState('');
  const [reasons, setReasons] = useState({});

  const pending = (offers || []).filter((o) => o.status === 'pending');
  const accepted = (offers || []).filter(
    (o) => o.status === 'accepted' && new Date(o.proposedAt) > new Date(Date.now() - 36e5));

  const accept = async (offer) => {
    setBusy(offer.id); setError('');
    try {
      await axios.patch(`${API}/calls/${offer.id}/accept`);
      setNotice({ kind: 'accepted', text: `${t('flow.call.confirmed')} — ${when(offer.proposedAt)}.` });
      onChange?.();
    } catch (err) {
      setError(err.response?.data?.error || t('flow.care.error'));
    } finally { setBusy(null); }
  };

  const decline = async (offer) => {
    setBusy(offer.id); setError('');
    try {
      const { data } = await axios.patch(`${API}/calls/${offer.id}/decline`, {
        reason: (reasons[offer.id] || '').trim() || null,
      });
      setNotice({
        kind: data.replacement ? 'rescheduled' : 'handed-back',
        text: data.message,
        newTime: data.replacement ? when(data.replacement.proposedAt) : null,
        due: data.handoff?.dueAt ? when(data.handoff.dueAt) : null,
      });
      onChange?.();
    } catch (err) {
      setError(err.response?.data?.error || t('flow.care.error'));
    } finally { setBusy(null); }
  };

  if (!pending.length && !accepted.length && !notice) {
    return compact ? null : <p style={s.none}>{t('flow.call.none')}</p>;
  }

  return (
    <div style={s.wrap}>
      {error && <div style={s.error}>{error}</div>}

      {notice && (
        <div style={{ ...s.notice, ...(notice.kind === 'handed-back' ? s.noticeWarn : {}) }} className="fade-up">
          <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <div style={s.noticeText}>{notice.text}</div>
            {(notice.newTime || notice.due) && (
              <div style={s.noticeTime}>{notice.newTime || notice.due}</div>
            )}
          </div>
        </div>
      )}

      {pending.map((offer) => {
        const { Icon, word } = MODE[offer.mode] || MODE.video;
        return (
          <div key={offer.id} style={s.card} className="fade-up">
            <div style={s.top}>
              <span style={s.badge}>
                {offer.autoProposed ? t('flow.call.newTime') : t('flow.call.offered')}
              </span>
              {offer.attempt > 1 && <span style={s.attempt}>{t('flow.call.offer')} {offer.attempt}</span>}
            </div>

            <div style={s.who}>
              <span style={s.avatar}>{offer.doctor?.name?.replace(/^Dr\.?\s*/i, '')?.[0]?.toUpperCase() || 'D'}</span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={s.name}>Dr. {offer.doctor?.name?.replace(/^Dr\.?\s*/i, '') || '—'}</span>
                <span style={s.spec}>{offer.doctor?.doctorProfile?.specialization || 'General practice'}</span>
              </span>
            </div>

            <div style={s.timeRow}>
              <span style={s.timeMain}><CalendarClock size={15} strokeWidth={2.1} /> {when(offer.proposedAt)}</span>
              <span style={s.timeMode}><Icon size={14} strokeWidth={2} /> {word}</span>
            </div>

            {offer.note && <p style={s.note}>“{offer.note}”</p>}

            <input
              style={s.reason}
              value={reasons[offer.id] || ''}
              onChange={(e) => setReasons((r) => ({ ...r, [offer.id]: e.target.value }))}
              placeholder={t('flow.call.declinedReason')}
              aria-label={t('flow.call.declinedReason')}
            />

            <div style={s.actions}>
              <button
                className="press"
                style={{ ...s.accept, opacity: busy === offer.id ? 0.6 : 1 }}
                onClick={() => accept(offer)}
                disabled={busy === offer.id}
              >
                <Check size={17} strokeWidth={2.6} /> {t('flow.call.works')}
              </button>
              <button
                className="press"
                style={{ ...s.decline, opacity: busy === offer.id ? 0.6 : 1 }}
                onClick={() => decline(offer)}
                disabled={busy === offer.id}
              >
                <X size={17} strokeWidth={2.4} /> {t('flow.call.notThen')}
              </button>
            </div>
            <p style={s.reassure}>{t('flow.call.reassure')}</p>
          </div>
        );
      })}

      {accepted.map((offer) => {
        const { Icon, word } = MODE[offer.mode] || MODE.video;
        const soon = new Date(offer.proposedAt) - Date.now() < 15 * 60000;
        return (
          <div key={offer.id} style={{ ...s.card, ...s.cardConfirmed }}>
            <div style={s.top}><span style={{ ...s.badge, ...s.badgeDone }}>{t('flow.call.confirmed')}</span></div>
            <div style={s.who}>
              <span style={{ ...s.avatar, background: tone.steady.fill }}>
                {offer.doctor?.name?.replace(/^Dr\.?\s*/i, '')?.[0]?.toUpperCase() || 'D'}
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={s.name}>Dr. {offer.doctor?.name?.replace(/^Dr\.?\s*/i, '') || '—'}</span>
                <span style={s.spec}>{when(offer.proposedAt)} · {word}</span>
              </span>
            </div>
            <button
              className="press"
              style={{ ...s.join, opacity: soon ? 1 : 0.45, cursor: soon ? 'pointer' : 'not-allowed' }}
              disabled={!soon}
              onClick={() => navigate(`/consult/${offer.roomId}`)}
            >
              <Icon size={17} strokeWidth={2} /> {soon ? t('flow.call.join') : t('flow.call.opens')}
            </button>
          </div>
        );
      })}
    </div>
  );
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 12 },
  none: { fontSize: 13, color: c.muted, margin: 0 },
  error: { background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, color: tone.critical.text, borderRadius: radius.sm, padding: '10px 13px', fontSize: 13 },

  notice: { display: 'flex', gap: 10, background: c.accentWash, border: `1px solid ${c.accentLine}`, color: c.accentInk, borderRadius: radius.md, padding: '13px 15px' },
  noticeWarn: { background: tone.high.wash, border: `1px solid ${tone.high.line}`, color: tone.high.text },
  noticeText: { fontSize: 13.5, lineHeight: 1.55 },
  noticeTime: { fontSize: 15, fontWeight: 750, marginTop: 5 },

  card: { background: '#fff', border: `1.5px solid ${iris[200]}`, borderRadius: radius.md, padding: '16px 18px', boxShadow: shadow.sm },
  cardConfirmed: { borderColor: tone.steady.line },
  top: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  badge: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#fff', background: grad.accentDown, borderRadius: radius.pill, padding: '4px 11px' },
  badgeDone: { background: tone.steady.fill },
  attempt: { fontSize: 11, color: c.faint, fontWeight: 650 },

  who: { display: 'flex', alignItems: 'center', gap: 11, marginBottom: 12 },
  avatar: { width: 40, height: 40, borderRadius: '50%', background: grad.inkDown, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 750, fontSize: 15, flexShrink: 0 },
  name: { display: 'block', fontSize: 15, fontWeight: 750, color: c.ink },
  spec: { display: 'block', fontSize: 12.5, color: c.muted, marginTop: 1 },

  timeRow: { display: 'flex', flexWrap: 'wrap', gap: 14, padding: '11px 13px', background: c.canvas, borderRadius: radius.sm, marginBottom: 12 },
  timeMain: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 750, color: c.ink },
  timeMode: { display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: c.muted, fontWeight: 650 },
  note: { fontSize: 13.5, color: c.body, fontStyle: 'italic', margin: '0 0 13px', lineHeight: 1.55 },

  reason: { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: radius.sm, border: `1.5px solid ${c.line}`, fontSize: 13, fontFamily: 'inherit', color: c.body, outline: 'none', marginBottom: 10 },
  actions: { display: 'flex', gap: 9 },
  accept: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '13px 16px', fontSize: 14.5, fontWeight: 750, cursor: 'pointer' },
  decline: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: '#fff', color: c.inkSoft, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '13px 16px', fontSize: 14.5, fontWeight: 700, cursor: 'pointer' },
  reassure: { fontSize: 12, color: c.faint, textAlign: 'center', margin: '10px 0 0', lineHeight: 1.5 },

  join: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: grad.inkDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '13px', fontSize: 14.5, fontWeight: 750 },
};
