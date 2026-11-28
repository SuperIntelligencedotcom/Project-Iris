import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import {
  Send, Mic, Square, AlertTriangle, CheckCircle2, Volume2, VolumeX,
  MessageSquare, Stethoscope, Sparkles, RotateCcw, ChevronRight, Hand,
  Phone, MapPin, WifiOff, ShieldCheck, Check,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createSpeaker, createListener, speechRecognitionSupported, voicesReady, voiceLabel,
} from '../services/voice';
import { queueAgentTurn, syncAgentTurns } from '../services/offline';
import { c, grad, iris, tone, radius, shadow } from '../theme';

/**
 * The Iris agent, patient side.
 *
 * Two things this component exists to get right:
 *
 * 1. It does not interrupt. The microphone stays open through pauses, shows a
 *    live transcript so the patient can see they are being heard, and submits
 *    only after a long, visible, cancellable countdown, or when the patient
 *    presses the button themselves. While the agent is talking, there is an
 *    always-available "Let me speak" control that stops it mid-sentence.
 *
 * 2. It tries to finish the job. The agent resolves most problems on its own;
 *    a doctor is involved only when it escalates. The patient never picks a
 *    doctor and never picks a time.
 */

const SILENCE_MS = 3000;   // a pause this long might mean they have finished
const GRACE_MS   = 2000;   // then a visible countdown they can cancel

export default function IrisAgent({ careRequestId, initialComplaint, initialMessages, onOutcome }) {
  const { API, user } = useAuth();
  const { t } = useTranslation();

  const [mode, setMode] = useState(null);           // 'voice' | 'type'
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [outcome, setOutcome] = useState(null);     // 'resolved' | 'escalated' | 'emergency'
  const [escalationReason, setEscalationReason] = useState('');
  const [summary, setSummary] = useState(null);
  // The structured resolution: the advice with its basis, and what was ruled
  // out. Rendered as its own section rather than buried in the prose, because
  // "why you do not need a doctor" is the part a patient wants to weigh.
  const [resolution, setResolution] = useState(null);
  const [showEvidence, setShowEvidence] = useState(false);
  const [saving, setSaving] = useState(false);
  const [queued, setQueued] = useState(false);
  const [profile, setProfile] = useState(null);
  const [emergencyInfo, setEmergencyInfo] = useState(null);
  const [acknowledged, setAcknowledged] = useState(false);

  const language = user?.language || 'en';
  const emergencyNumber = profile?.emergencyNumber || '112';

  // Voice state
  const [listening, setListening] = useState(false);
  const [heardFinal, setHeardFinal] = useState('');
  const [heardInterim, setHeardInterim] = useState('');
  const [countdown, setCountdown] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [ttsOn, setTtsOn] = useState(true);
  const [voiceName, setVoiceName] = useState('');
  const [micError, setMicError] = useState('');

  const speakerRef = useRef(null);
  const listenerRef = useRef(null);
  const bottomRef = useRef(null);
  const messagesRef = useRef([]);
  messagesRef.current = messages;

  const voiceAvailable = speechRecognitionSupported();

  // ── Speaker ───────────────────────────────────────────────────────────────
  useEffect(() => {
    voicesReady().then(() => setVoiceName(voiceLabel(language)));
    speakerRef.current = createSpeaker({ lang: language, rate: 0.96 });
    return () => speakerRef.current?.cancel();
  }, [language]);

  // Emergency details are read from the patient's own profile — never guessed.
  useEffect(() => {
    axios.get(`${API}/patients/me`).then(({ data }) => setProfile(data.patientProfile || null)).catch(() => {});
  }, [API]);

  const say = useCallback(async (text) => {
    if (!ttsOn || !speakerRef.current) return;
    const spoken = text
      .replace(/^(RESOLVED|ESCALATE|EMERGENCY):/gm, '')
      .replace(/\n(RESOLVED|ESCALATE|EMERGENCY):[\s\S]*/i, '')
      .trim();
    if (!spoken) return;
    setSpeaking(true);
    await speakerRef.current.speak(spoken, { onEnd: () => setSpeaking(false) });
    setSpeaking(false);
  }, [ttsOn]);

  /** Stop the agent talking. Available at all times, this is the barge-in. */
  const hush = useCallback(() => {
    speakerRef.current?.cancel();
    setSpeaking(false);
  }, []);

  // Re-send anything the patient said while the signal was gone.
  const flushTurns = useCallback(async () => {
    try {
      const any = await syncAgentTurns(API, (reply, history) => {
        const next = [...history, { role: 'assistant', content: reply.reply || '' }];
        setMessages(next);
        say(reply.reply || '');
        if (reply.phase === 'emergency') { setOutcome('emergency'); setQueued(false); }
        else if (reply.escalate) { setOutcome('escalated'); setQueued(false); }
        else if (reply.resolved) { setOutcome('resolved'); setQueued(false); }
      });
      if (any > 0) setQueued(false);
    } catch {
      // A stale offline store should not break a live conversation.
    }
  }, [API, say]);

  useEffect(() => {
    flushTurns();
    window.addEventListener('online', flushTurns);
    return () => window.removeEventListener('online', flushTurns);
  }, [flushTurns]);

  // ── Talking to the agent ──────────────────────────────────────────────────
  const send = useCallback(async (history) => {
    setThinking(true);
    try {
      const { data } = await axios.post(`${API}/ai/agent`, {
        messages: history,
        language,
        careRequestId,
      });
      const reply = data.reply || '';
      const next = [...history, { role: 'assistant', content: reply }];
      setMessages(next);
      say(reply);

      if (data.phase === 'emergency') {
        setOutcome('emergency');
        setEscalationReason(data.escalationReason || '');
        persist(next, { escalate: true, escalationReason: data.escalationReason, triageLevel: 'emergency' });
      } else if (data.escalate) {
        setOutcome('escalated');
        setEscalationReason(data.escalationReason || '');
        finishUp(next, {
          escalate: true,
          escalationReason: data.escalationReason,
          triageLevel: data.triageLevel,
          // Why it was escalated, and whether a check vetoed it, so the
          // clinician sees the reasoning and not just the outcome.
          verification: data.verification || null,
          safetyBlockers: data.blockers || [],
          agentCategory: data.category || '',
          adviceIds: data.vetoedAdviceIds || [],
        });
      } else if (data.resolved) {
        setOutcome('resolved');
        setResolution({
          evidence: data.evidence || [],
          proof: data.proof || [],
          expect: data.expect || '',
          comeBack: data.comeBack || [],
          category: data.category || '',
          adviceIds: data.adviceIds || [],
        });
        finishUp(next, {
          resolve: true,
          triageLevel: 'routine',
          adviceIds: data.adviceIds || [],
          adviceEvidence: data.evidence || [],
          rulingOut: data.proof || [],
          agentCategory: data.category || '',
          verification: data.verification || null,
        });
      }
    } catch {
      // A server error is not the same as no signal: keep the turn local
      // either way, so nothing the patient already said is ever lost.
      await queueAgentTurn({ messages: history, language, careRequestId }).catch(() => {});
      setQueued(true);
      axios.post(`${API}/metrics`, {
        kind: 'offline_queued', careRequestId, data: { type: 'agent_turn' },
      }).catch(() => {});
      if (navigator.onLine) {
        const fallback = t('flow.agent.error');
        setMessages([...history, { role: 'assistant', content: fallback }]);
        say(fallback);
      }
    } finally {
      setThinking(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [API, say, language, careRequestId, t]);

  /** Write the conversation and its outcome back to the care request. */
  const persist = useCallback(async (conversation, extra = {}) => {
    if (!careRequestId) return null;
    try {
      const { data } = await axios.patch(`${API}/care-requests/${careRequestId}`, {
        conversation, ...extra,
      });
      return data;
    } catch {
      return null;
    }
  }, [API, careRequestId]);

  /** On an outcome: get the clinical briefing, then save everything. */
  const finishUp = useCallback(async (conversation, extra = {}) => {
    setSaving(true);
    let brief = null;
    try {
      const { data } = await axios.post(`${API}/ai/summarize`, { messages: conversation });
      brief = data;
      setSummary(data);
    } catch { /* the conversation is still saved without it */ }

    await persist(conversation, {
      ...extra,
      agentSummary: brief?.summary || '',
      agentAdvice: brief?.adviceGiven || '',
      chiefComplaint: brief?.chiefComplaint || '',
      triageLevel: brief?.triageLevel || extra.triageLevel || 'routine',
      escalationReason: extra.escalationReason || brief?.escalationReason || '',
    });
    setSaving(false);
    onOutcome?.({ outcome: extra.escalate ? 'escalated' : 'resolved', summary: brief });
  }, [API, persist, onOutcome]);

  // ── Start ─────────────────────────────────────────────────────────────────
  const begin = async (chosen) => {
    setMode(chosen);
    setTtsOn(chosen === 'voice');
    // A reopened case keeps its transcript. Iris picks up mid-conversation
    // instead of asking the patient to start from the beginning again.
    const opening = Array.isArray(initialMessages) && initialMessages.length
      ? initialMessages.filter((m) => m.role !== 'system')
      : initialComplaint
        ? [{ role: 'user', content: initialComplaint }]
        : [];
    setMessages(opening);
    await send(opening);
  };

  // ── Submitting the patient's turn ─────────────────────────────────────────
  const submit = useCallback((text) => {
    const trimmed = (text || '').trim();
    if (!trimmed || thinking || outcome) return;
    hush();
    listenerRef.current?.stop();
    setListening(false);
    setHeardFinal('');
    setHeardInterim('');
    setCountdown(null);
    setInput('');
    const history = [...messagesRef.current, { role: 'user', content: trimmed }];
    setMessages(history);
    send(history);
  }, [thinking, outcome, hush, send]);

  // ── Listener ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!voiceAvailable) return undefined;

    listenerRef.current = createListener({
      lang: `${user?.language || 'en'}-US`.replace('en-US-US', 'en-US'),
      silenceMs: SILENCE_MS,
      graceMs: GRACE_MS,
      onTranscript: (final, interim) => { setHeardFinal(final); setHeardInterim(interim); },
      onSilence: setCountdown,
      onFinish: (text) => submit(text),
      onSpeechStart: hush,          // they started talking: the agent stops
      onError: (code) => {
        setListening(false);
        setMicError(
          code === 'not-allowed'
            ? 'The microphone is blocked. Allow microphone access in your browser, or type instead.'
            : 'The microphone stopped working. You can carry on by typing.');
      }
    });

    return () => listenerRef.current?.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceAvailable, user?.language, submit, hush]);

  const startListening = () => {
    setMicError('');
    hush();
    listenerRef.current?.start();
    setListening(true);
  };

  const stopListening = () => {
    const text = listenerRef.current?.transcript;
    listenerRef.current?.stop();
    setListening(false);
    setCountdown(null);
    if (text) submit(text);
  };

  /** "I have not finished", cancel the countdown and keep the mic open. */
  const keepTalking = () => {
    setCountdown(null);
    listenerRef.current?.start({ reset: false });
    setListening(true);
  };

  const scrapTurn = () => {
    listenerRef.current?.clear();
    setHeardFinal('');
    setHeardInterim('');
    setCountdown(null);
  };

  // ── Emergency escape action ───────────────────────────────────────────────
  // Always available, even mid-conversation. It stops everything else, shows
  // local instructions immediately, and raises an alert a clinician must ack.
  const raiseEmergency = async () => {
    hush();
    listenerRef.current?.stop();
    setListening(false);
    setCountdown(null);
    const flag = { role: 'user', content: 'I think this is an emergency — I need help now.' };
    const next = [...messagesRef.current, flag];
    setMessages(next);
    setOutcome('emergency');
    try {
      const { data } = await axios.post(`${API}/care-requests/${careRequestId}/emergency`, {
        emergencyNumber,
      });
      setEmergencyInfo(data);
      persist(next, { escalate: true, triageLevel: 'emergency' });
    } catch {
      // The advice on screen does not depend on the network.
      setEmergencyInfo({ emergencyNumber, nearestHospital: profile?.nearestHospital || null });
    }
  };

  // Watch for the clinician's acknowledgement so the patient knows it landed.
  useEffect(() => {
    if (outcome !== 'emergency' || !careRequestId) return undefined;
    const check = () => axios.get(`${API}/care-requests/${careRequestId}`)
      .then(({ data }) => { if (data.emergencyAckAt) setAcknowledged(true); })
      .catch(() => {});
    check();
    const interval = setInterval(check, 5000);
    return () => clearInterval(interval);
  }, [outcome, careRequestId, API]);

  // ── Auto-listen in voice mode once the agent stops talking ────────────────
  useEffect(() => {
    if (mode !== 'voice' || outcome || thinking || speaking || listening) return;
    if (!messages.length || messages[messages.length - 1].role !== 'assistant') return;
    const t = setTimeout(() => { if (!speakerRef.current?.speaking) startListening(); }, 400);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, outcome, thinking, speaking, messages]);

  useEffect(() => {
    // Guarded: scrollIntoView is missing in jsdom and in a few older mobile
    // browsers, and a transcript that fails to scroll must not take the
    // conversation down with it.
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages, thinking, heardInterim]);

  // ── Strip the machine markers from anything shown or spoken ───────────────
  const display = (text) => text
    .replace(/^(RESOLVED|ESCALATE|EMERGENCY):.*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // ═══ Emergency ════════════════════════════════════════════════════════════
  if (outcome === 'emergency') {
    const last = display(messages[messages.length - 1]?.content || '');
    const number = emergencyInfo?.emergencyNumber || emergencyNumber;
    const facility = emergencyInfo?.nearestHospital || profile?.nearestHospital;
    const contact = profile?.emergencyPhone;
    const smsBody = encodeURIComponent('I need emergency help. Please come / call an ambulance. Location: ' + (facility || 'see me'));
    return (
      <div style={s.emergency} className="fade-up">
        <div style={s.emergencyIcon}><AlertTriangle size={30} color="#fff" strokeWidth={2.2} /></div>
        <h2 style={s.emergencyTitle}>{t('flow.agent.emergencyTitle')}</h2>
        <p style={s.emergencyBody}>{last || t('flow.agent.emergencyText')}</p>


        <div style={s.emergencyNumbers}>
          <a style={s.emergencyCall} href={`tel:${number}`}>
            <Phone size={17} /> {t('flow.agent.call')} · {number}
          </a>
        </div>

        {contact && (
          <a style={s.emergencySms} href={`sms:${contact}?body=${smsBody}`}>
            Message emergency contact ({contact})
          </a>
        )}

        {facility && (
          <div style={s.emergencyFacility}>
            <MapPin size={16} /> <span>{t('flow.agent.nearest')}: <strong>{facility}</strong></span>
          </div>
        )}

        {escalationReason && (
          <p style={s.emergencyWhy}>What I noticed: {escalationReason}</p>
        )}

        <p style={s.emergencyFoot}>
          {acknowledged
            ? 'A clinician on Iris has acknowledged your alert.'
            : t('flow.agent.sent')}
        </p>
      </div>
    );
  }

  // ═══ Resolved, or handed to a doctor ══════════════════════════════════════
  if (outcome) {
    const resolved = outcome === 'resolved';
    const last = display(messages[messages.length - 1]?.content || '');
    return (
      <div style={s.result} className="fade-up">
        <div style={{ ...s.resultIcon, background: resolved ? tone.steady.fill : iris[500] }}>
          {resolved ? <CheckCircle2 size={26} color="#fff" /> : <Stethoscope size={26} color="#fff" />}
        </div>
        <h2 style={s.resultTitle}>
          {resolved ? 'Sorted, no doctor needed' : 'Passing you to a doctor'}
        </h2>
        <p style={s.resultSub}>
          {resolved
            ? 'Here is your plan. Keep this, you can come back to it any time.'
            : 'This one does need a clinician. You do not have to book anything or explain it again.'}
        </p>

        {/* Why you do not need a doctor. This is the part that has to be
            convincing, so it leads rather than sitting at the bottom. */}
        {resolved && resolution?.proof?.length > 0 && (
          <div style={s.proofCard}>
            <div style={s.proofHead}>
              <ShieldCheck size={15} strokeWidth={2.2} />
              What I checked, and why I am not worried
            </div>
            {resolution.proof.map((line, i) => (
              <p key={i} style={s.proofLine}>{line}</p>
            ))}
          </div>
        )}

        {/* The advice, each item with its basis. Collapsed by default so the
            plan reads cleanly, but one tap away, because a patient told they
            do not need a doctor is entitled to see the reasoning. */}
        {resolved && resolution?.evidence?.length > 0 ? (
          <div style={s.resultCard}>
            {resolution.evidence.map((item) => (
              <div key={item.id} style={s.adviceItem}>
                <div style={s.adviceClaim}>
                  <Check size={14} color={tone.steady.fill} strokeWidth={3} style={{ flexShrink: 0, marginTop: 3 }} />
                  <span>{item.claim}</span>
                </div>
                {showEvidence && (
                  <div style={s.adviceWhy}>
                    <p style={s.whyLine}><span style={s.whyLabel}>Why</span> {item.because}</p>
                    <p style={s.whyLine}>
                      <span style={s.whyLabel}>Basis</span> {item.strengthWord}
                      {item.source?.verified && (
                        <>
                          {' '}
                          {item.source.url ? (
                            <a href={item.source.url} target="_blank" rel="noreferrer" style={s.citation}>
                              {item.source.body}: {item.source.ref}
                            </a>
                          ) : (
                            <span style={s.citationPlain}>{item.source.body}: {item.source.ref}</span>
                          )}
                        </>
                      )}
                    </p>
                    {item.caveat && (
                      <p style={s.caveat}><AlertTriangle size={11} strokeWidth={2.4} /> {item.caveat}</p>
                    )}
                  </div>
                )}
              </div>
            ))}

            <button data-compact style={s.evidenceToggle} onClick={() => setShowEvidence((v) => !v)}>
              {showEvidence ? 'Hide the reasoning' : 'Show me why, and what this is based on'}
            </button>

            {resolution.expect && (
              <div style={s.expectBox}>
                <span style={s.expectLabel}>What to expect</span>
                {resolution.expect}
              </div>
            )}

            {resolution.comeBack?.length > 0 && (
              <div style={s.netBox}>
                <span style={s.netLabel}>Come back if any of this happens</span>
                {resolution.comeBack.map((n, i) => (
                  <p key={i} style={s.netLine}>{n}</p>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={s.resultCard}>
            {last.split('\n').filter(Boolean).map((line, i) => (
              <p key={i} style={line.trim().startsWith('•') ? s.bullet : s.resultLine}>
                {line.replace(/^•\s*/, '')}
              </p>
            ))}
          </div>
        )}

        {!resolved && (
          <div style={s.handover}>
            <div style={s.handoverLabel}>What happens next</div>
            <ol style={s.steps}>
              <li style={s.step}>A doctor sees your case in their list, ranked by how urgent it is.</li>
              <li style={s.step}>They read everything you told me before they call, you will not repeat yourself.</li>
              <li style={s.step}>They send you a call invitation. Accept it, or decline and we will find another time for you.</li>
            </ol>
            {escalationReason && <p style={s.handoverWhy}>Reason passed on: {escalationReason}</p>}
          </div>
        )}

        {summary?.summary && (
          <div style={s.brief}>
            <div style={s.briefLabel}>Summary sent with your case</div>
            <p style={s.briefText}>{summary.summary}</p>
          </div>
        )}

        {saving && <p style={s.saving}>Saving…</p>}
      </div>
    );
  }

  // ═══ Choose how to talk ═══════════════════════════════════════════════════
  if (!mode) {
    return (
      <div style={s.choose} className="fade-up">
        <div style={s.chooseIcon}><Sparkles size={26} color="#fff" strokeWidth={2} /></div>
        <h2 style={s.chooseTitle}>Talk to Iris first</h2>
        <p style={s.chooseText}>
          Iris is a clinical AI agent. Most problems it can sort out with you there and then, no appointment, no waiting. If yours needs a doctor, it will pass you straight to one
          with everything you have said, and a doctor will offer you a call.
        </p>

        <div style={s.chooseCards}>
          <button
            className="lift press"
            style={{ ...s.chooseCard, ...(voiceAvailable ? {} : s.chooseCardOff) }}
            onClick={() => voiceAvailable && begin('voice')}
            disabled={!voiceAvailable}
          >
            <span style={s.chooseCardIcon}><Mic size={22} color={iris[600]} strokeWidth={2} /></span>
            <span style={s.chooseCardLabel}>Speak to it</span>
            <span style={s.chooseCardHint}>
              {voiceAvailable
                ? 'It listens while you talk and waits until you have finished. You can cut in any time.'
                : 'Your browser does not support speech. Use Chrome or Edge, or type instead.'}
            </span>
          </button>

          <button className="lift press" style={s.chooseCard} onClick={() => begin('type')}>
            <span style={s.chooseCardIcon}><MessageSquare size={22} color={iris[600]} strokeWidth={2} /></span>
            <span style={s.chooseCardLabel}>Type to it</span>
            <span style={s.chooseCardHint}>Write as much as you like, at your own pace. Nothing is cut short.</span>
          </button>
        </div>

        <p style={s.chooseFoot}>
          Iris never prescribes and never diagnoses. Anything serious goes to a doctor immediately.
        </p>
      </div>
    );
  }

  // ═══ The conversation ═════════════════════════════════════════════════════
  const isVoice = mode === 'voice';
  const liveText = `${heardFinal} ${heardInterim}`.trim();

  return (
    <div style={s.wrap}>
      {/* Header */}
      <div style={s.header}>
        <div style={s.avatarWrap}>
          <div style={s.avatar}><Sparkles size={15} color="#fff" strokeWidth={2.2} /></div>
          {(speaking || listening) && <span style={s.avatarHalo} className="halo" />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={s.headerName}>Iris</div>
          <div style={s.headerState}>
            {listening ? 'Listening, take your time'
              : speaking ? 'Speaking'
              : thinking ? 'Thinking'
              : isVoice ? 'Ready when you are' : 'Type whenever you are ready'}
          </div>
        </div>

        {/* Barge-in. Deliberately always present while it is talking. */}
        {speaking && (
          <button data-compact className="press" style={s.bargeIn} onClick={isVoice ? () => { hush(); startListening(); } : hush}>
            <Hand size={13} /> {t('flow.agent.letMeSpeak')}
          </button>
        )}

        {/* Emergency escape — always present, never buried in a menu. */}
        <button
          data-compact
          className="press"
          style={s.escapebtn}
          onClick={raiseEmergency}
          title={t('flow.agent.emergencyButton')}
        >
          <AlertTriangle size={13} /> <span className="escape-label">{t('flow.agent.emergencyButton')}</span>
        </button>

        <button
          data-compact
          style={s.ttsBtn}
          onClick={() => { if (ttsOn) hush(); setTtsOn((v) => !v); }}
          title={ttsOn ? 'Turn the voice off' : 'Turn the voice on'}
        >
          {ttsOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>
      </div>

      {queued && (
        <div style={s.queued}><WifiOff size={14} /> {t('flow.agent.savedOffline')}</div>
      )}

      {/* Transcript */}
      <div style={s.messages}>
        {messages.map((m, i) => {
          const text = display(m.content);
          if (!text) return null;
          return (
            <div key={i} style={{ ...s.row, justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
              <div style={{ ...s.bubble, ...(m.role === 'user' ? s.mine : s.theirs) }}>
                {text.split('\n').filter(Boolean).map((line, j) => (
                  <p key={j} style={line.trim().startsWith('•')
                    ? { ...s.bubbleLine, paddingLeft: 14, textIndent: -14 }
                    : s.bubbleLine}>
                    {line}
                  </p>
                ))}
              </div>
            </div>
          );
        })}

        {thinking && (
          <div style={s.row}>
            <div style={{ ...s.bubble, ...s.theirs, display: 'flex', gap: 5, padding: '14px 16px' }}>
              <span style={s.dot} />
              <span style={{ ...s.dot, animationDelay: '0.2s' }} />
              <span style={{ ...s.dot, animationDelay: '0.4s' }} />
            </div>
          </div>
        )}

        {/* What is being heard, live, so nobody wonders if it is listening */}
        {isVoice && liveText && (
          <div style={{ ...s.row, justifyContent: 'flex-end' }}>
            <div style={{ ...s.bubble, ...s.live }}>
              {liveText}
              {heardInterim && <span style={s.cursor} />}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {micError && (
        <div style={s.micError}>
          {micError}
          <button data-compact style={s.micErrorBtn} onClick={() => setMode('type')}>Switch to typing</button>
        </div>
      )}

      {/* Controls */}
      {isVoice ? (
        <div style={s.voiceBar}>
          {countdown !== null ? (
            <div style={s.countdown}>
              <div style={s.countdownText}>
                Sending in {countdown}… <strong>still talking?</strong>
              </div>
              <div style={s.countdownBtns}>
                <button className="press" style={s.keepBtn} onClick={keepTalking}>
                  I have not finished
                </button>
                <button className="press" style={s.sendNowBtn} onClick={stopListening}>
                  Send it now <ChevronRight size={15} />
                </button>
              </div>
            </div>
          ) : (
            <>
              <div style={s.voiceHint}>
                {listening
                  ? 'Say as much as you want. Pauses are fine. I will wait.'
                  : speaking
                    ? 'Tap "Let me speak" above to cut in at any point.'
                    : 'Tap the microphone when you are ready.'}
              </div>
              <div style={s.voiceBtns}>
                {liveText && !listening && (
                  <button className="press" style={s.scrapBtn} onClick={scrapTurn} title="Start that answer again">
                    <RotateCcw size={16} />
                  </button>
                )}
                <button
                  className={`press ${listening ? 'pulse-ring' : ''}`}
                  style={{ ...s.mic, ...(listening ? s.micOn : {}) }}
                  onClick={listening ? stopListening : startListening}
                  disabled={thinking}
                >
                  {listening ? <Square size={26} fill="#fff" /> : <Mic size={28} />}
                </button>
              </div>
              <div style={s.voiceFoot}>
                {listening ? (
                  <button data-compact style={s.linkBtn} onClick={stopListening}>I have finished, send it</button>
                ) : (
                  <button data-compact style={s.linkBtn} onClick={() => { listenerRef.current?.stop(); setListening(false); setMode('type'); }}>
                    or type instead
                  </button>
                )}
              </div>
              {voiceName && !listening && <div style={s.voiceMeta}>Voice: {voiceName}</div>}
            </>
          )}
        </div>
      ) : (
        <div style={s.typeBar}>
          <textarea
            style={s.textarea}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, shift+enter makes a new line, and a half-written
              // thought is never submitted by the app's own timer.
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(input); }
            }}
            placeholder="Write as much as you like, there is no limit and nothing gets cut off…"
            rows={3}
            disabled={thinking}
            autoFocus
          />
          <div style={s.typeActions}>
            {voiceAvailable && (
              <button data-compact style={s.switchVoice} onClick={() => { setMode('voice'); setTtsOn(true); }}>
                <Mic size={15} /> Speak instead
              </button>
            )}
            <button
              className="press"
              style={{ ...s.sendBtn, opacity: input.trim() && !thinking ? 1 : 0.4 }}
              onClick={() => submit(input)}
              disabled={!input.trim() || thinking}
            >
              Send <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = {
  // Choose
  choose: { display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '6px 0 18px' },
  chooseIcon: { width: 58, height: 58, borderRadius: 18, background: grad.accentDown, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16, boxShadow: shadow.accent },
  chooseTitle: { fontSize: 22, fontWeight: 800, color: c.ink, margin: '0 0 8px', letterSpacing: '-0.02em' },
  chooseText: { fontSize: 14.5, color: c.muted, lineHeight: 1.65, maxWidth: 460, margin: '0 0 24px' },
  chooseCards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, width: '100%', maxWidth: 480, marginBottom: 18 },
  chooseCard: { background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '20px 16px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7, textAlign: 'center' },
  chooseCardOff: { opacity: 0.5, cursor: 'not-allowed' },
  chooseCardIcon: { width: 46, height: 46, borderRadius: 13, background: c.accentWash, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  chooseCardLabel: { fontSize: 15.5, fontWeight: 750, color: c.ink },
  chooseCardHint: { fontSize: 12.5, color: c.muted, lineHeight: 1.5 },
  chooseFoot: { fontSize: 12, color: c.faint, maxWidth: 420, lineHeight: 1.5 },

  // Conversation shell
  wrap: { display: 'flex', flexDirection: 'column', minHeight: 440 },
  header: { display: 'flex', alignItems: 'center', gap: 11, paddingBottom: 13, borderBottom: `1px solid ${c.lineSoft}` },
  avatarWrap: { position: 'relative', flexShrink: 0, width: 34, height: 34 },
  avatar: { width: 34, height: 34, borderRadius: 11, background: grad.accentDown, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  avatarHalo: { position: 'absolute', inset: 0, borderRadius: 11, border: `2px solid ${iris[400]}`, pointerEvents: 'none' },
  headerName: { fontSize: 14.5, fontWeight: 750, color: c.ink, letterSpacing: '-0.01em' },
  headerState: { fontSize: 12, color: c.muted },
  bargeIn: { display: 'flex', alignItems: 'center', gap: 5, background: c.ink, color: '#fff', border: 'none', borderRadius: radius.pill, padding: '7px 13px', fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0 },
  escapebtn: { display: 'flex', alignItems: 'center', gap: 5, background: tone.critical.wash, color: tone.critical.text, border: `1.5px solid ${tone.critical.line}`, borderRadius: radius.pill, padding: '7px 12px', fontSize: 11.5, fontWeight: 750, cursor: 'pointer', flexShrink: 0 },
  queued: { display: 'flex', alignItems: 'center', gap: 7, marginTop: 10, background: tone.high.wash, border: `1px solid ${tone.high.line}`, color: tone.high.text, borderRadius: radius.sm, padding: '9px 12px', fontSize: 12.5 },
  ttsBtn: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, background: '#fff', border: `1px solid ${c.line}`, borderRadius: 9, cursor: 'pointer', color: c.muted, flexShrink: 0 },

  messages: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, padding: '14px 0', minHeight: 230, maxHeight: 420 },
  row: { display: 'flex' },
  bubble: { maxWidth: '86%', padding: '12px 15px', borderRadius: 18, fontSize: 14.5, lineHeight: 1.6 },
  theirs: { background: c.canvasAlt, color: c.body, borderBottomLeftRadius: 5 },
  mine: { background: grad.accentDown, color: '#fff', borderBottomRightRadius: 5 },
  live: { background: '#fff', border: `1.5px dashed ${iris[300]}`, color: c.body, borderBottomRightRadius: 5, fontStyle: 'italic' },
  bubbleLine: { margin: '0 0 6px', ':lastChild': { marginBottom: 0 } },
  cursor: { display: 'inline-block', width: 2, height: 15, background: iris[500], marginLeft: 3, verticalAlign: 'text-bottom', animation: 'pulseDot 1s infinite' },
  dot: { width: 7, height: 7, borderRadius: '50%', background: c.faint, display: 'inline-block', animation: 'bounce 1.2s infinite ease-in-out' },

  micError: { background: tone.high.wash, border: `1px solid ${tone.high.line}`, color: tone.high.text, borderRadius: radius.sm, padding: '11px 14px', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 },
  micErrorBtn: { background: 'none', border: 'none', color: tone.high.text, fontWeight: 700, fontSize: 13, textDecoration: 'underline', cursor: 'pointer' },

  // Voice controls
  voiceBar: { borderTop: `1px solid ${c.lineSoft}`, paddingTop: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 11 },
  voiceHint: { fontSize: 13, color: c.muted, textAlign: 'center', maxWidth: 340, lineHeight: 1.5 },
  voiceBtns: { display: 'flex', alignItems: 'center', gap: 12 },
  mic: { width: 76, height: 76, borderRadius: '50%', border: 'none', background: grad.accentDown, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: shadow.accent },
  micOn: { background: `linear-gradient(165deg, ${tone.critical.fill} 0%, #b8374e 100%)`, boxShadow: '0 6px 22px rgba(214,69,93,0.34)' },
  scrapBtn: { width: 42, height: 42, borderRadius: '50%', border: `1.5px solid ${c.line}`, background: '#fff', color: c.muted, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  voiceFoot: { minHeight: 20 },
  linkBtn: { background: 'none', border: 'none', color: c.accent, fontSize: 13, fontWeight: 650, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 },
  voiceMeta: { fontSize: 11, color: c.faint },

  countdown: { width: '100%', maxWidth: 420, background: c.accentWash, border: `1.5px solid ${c.accentLine}`, borderRadius: radius.md, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 11, alignItems: 'center' },
  countdownText: { fontSize: 14, color: c.accentInk },
  countdownBtns: { display: 'flex', gap: 9, width: '100%' },
  keepBtn: { flex: 1, background: '#fff', border: `1.5px solid ${iris[300]}`, color: c.accentInk, borderRadius: radius.sm, padding: '11px 14px', fontSize: 13.5, fontWeight: 750, cursor: 'pointer' },
  sendNowBtn: { flex: 1, background: grad.accentDown, border: 'none', color: '#fff', borderRadius: radius.sm, padding: '11px 14px', fontSize: 13.5, fontWeight: 750, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 },

  // Type controls
  typeBar: { borderTop: `1px solid ${c.lineSoft}`, paddingTop: 14 },
  textarea: { width: '100%', padding: '13px 15px', borderRadius: radius.md, border: `1.5px solid ${c.line}`, fontSize: 15, lineHeight: 1.6, outline: 'none', resize: 'vertical', fontFamily: 'inherit', color: c.body, boxSizing: 'border-box' },
  typeActions: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10 },
  switchVoice: { display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: c.muted, fontSize: 13, fontWeight: 650, cursor: 'pointer', padding: 0 },
  sendBtn: { display: 'flex', alignItems: 'center', gap: 7, background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '12px 22px', fontSize: 14.5, fontWeight: 750, cursor: 'pointer', boxShadow: shadow.sm },

  // Emergency
  emergency: { textAlign: 'center', padding: '10px 0 16px' },
  emergencyIcon: { width: 62, height: 62, borderRadius: 18, background: tone.critical.fill, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', boxShadow: '0 8px 24px rgba(214,69,93,0.3)' },
  emergencyTitle: { fontSize: 22, fontWeight: 800, color: tone.critical.text, margin: '0 0 12px', letterSpacing: '-0.02em' },
  emergencyBody: { background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, borderRadius: radius.md, padding: '15px 18px', fontSize: 14.5, lineHeight: 1.65, color: c.body, textAlign: 'left', margin: '0 0 16px' },
  emergencyNumbers: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 },
  emergencyCall: { display: 'inline-flex', alignItems: 'center', gap: 9, background: tone.critical.fill, color: '#fff', borderRadius: radius.md, padding: '14px 26px', fontSize: 16, fontWeight: 800, textDecoration: 'none', boxShadow: '0 6px 20px rgba(214,69,93,0.3)' },
  emergencySms: { display: 'block', width: 'fit-content', margin: '0 auto 12px', color: c.accent, fontSize: 13.5, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 },
  emergencyFacility: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontSize: 13.5, color: c.body, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.sm, padding: '11px 14px', marginBottom: 12 },
  emergencyWhy: { fontSize: 13, color: c.muted, margin: '0 0 8px' },
  emergencyFoot: { fontSize: 13, color: c.muted, margin: 0 },

  // Outcome
  result: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 0 10px' },
  resultIcon: { width: 54, height: 54, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  resultTitle: { fontSize: 21, fontWeight: 800, color: c.ink, margin: '0 0 6px', letterSpacing: '-0.02em', textAlign: 'center' },
  resultSub: { fontSize: 14, color: c.muted, textAlign: 'center', maxWidth: 420, margin: '0 0 20px', lineHeight: 1.6 },
  resultCard: { width: '100%', background: c.canvas, border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '18px 20px', marginBottom: 16 },

  proofCard: { width: '100%', background: tone.steady.wash, border: `1px solid ${tone.steady.line}`, borderRadius: radius.md, padding: '16px 19px', marginBottom: 14 },
  proofHead: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 750, color: tone.steady.text, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 11 },
  proofLine: { fontSize: 14, color: c.body, lineHeight: 1.6, margin: '0 0 8px', paddingLeft: 13, position: 'relative' },

  adviceItem: { paddingBottom: 13, marginBottom: 13, borderBottom: `1px solid ${c.lineSoft}` },
  adviceClaim: { display: 'flex', gap: 9, fontSize: 14.5, color: c.ink, fontWeight: 600, lineHeight: 1.55 },
  adviceWhy: { marginTop: 9, marginLeft: 23, paddingLeft: 12, borderLeft: `2px solid ${c.accentLine}` },
  whyLine: { fontSize: 13, color: c.muted, lineHeight: 1.6, margin: '0 0 5px' },
  whyLabel: { display: 'inline-block', fontSize: 10, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: c.accentInk, marginRight: 6 },
  citation: { color: c.accent, fontWeight: 650, textDecoration: 'underline', textUnderlineOffset: 2 },
  citationPlain: { color: c.inkSoft, fontWeight: 650 },
  caveat: { display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12.5, color: tone.high.text, background: tone.high.wash, border: `1px solid ${tone.high.line}`, borderRadius: radius.sm, padding: '8px 11px', lineHeight: 1.5, margin: '7px 0 0' },

  evidenceToggle: { background: 'none', border: 'none', color: c.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: '4px 0', textDecoration: 'underline', textUnderlineOffset: 3 },

  expectBox: { marginTop: 14, padding: '12px 14px', background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.sm, fontSize: 13.5, color: c.body, lineHeight: 1.6 },
  expectLabel: { display: 'block', fontSize: 10, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: c.faint, marginBottom: 5 },
  netBox: { marginTop: 10, padding: '12px 14px', background: tone.critical.wash, border: `1px solid ${tone.critical.line}`, borderRadius: radius.sm },
  netLabel: { display: 'block', fontSize: 10, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: tone.critical.text, marginBottom: 6 },
  netLine: { fontSize: 13, color: c.body, lineHeight: 1.55, margin: '0 0 5px' },
  resultLine: { fontSize: 14.5, color: c.body, lineHeight: 1.65, margin: '0 0 10px' },
  bullet: { fontSize: 14.5, color: c.body, lineHeight: 1.65, margin: '0 0 9px', paddingLeft: 18, position: 'relative' },
  handover: { width: '100%', background: c.accentWash, border: `1px solid ${c.accentLine}`, borderRadius: radius.md, padding: '16px 20px', marginBottom: 14 },
  handoverLabel: { fontSize: 11, fontWeight: 750, color: c.accentInk, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 },
  steps: { margin: 0, paddingLeft: 18 },
  step: { fontSize: 14, color: c.body, lineHeight: 1.6, marginBottom: 7 },
  handoverWhy: { fontSize: 12.5, color: c.muted, margin: '8px 0 0' },
  brief: { width: '100%', background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '14px 18px' },
  briefLabel: { fontSize: 11, fontWeight: 750, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 },
  briefText: { fontSize: 13.5, color: c.body, lineHeight: 1.6, margin: 0 },
  saving: { fontSize: 12, color: c.faint, marginTop: 12 },
};
