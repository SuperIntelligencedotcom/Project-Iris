import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play, Pause, RotateCcw, Volume2, VolumeX, X, Sparkles, Mic,
  CheckCircle2, Stethoscope, AlertTriangle, Globe, Check, CalendarClock, Captions,
} from 'lucide-react';
import { createSpeaker, voicesReady, voiceLabel } from '../services/voice';
import { c, grad, iris, tone, radius, shadow } from '../theme';

/**
 * The Iris spot.
 *
 * A fifty-second narrated advertisement that plays in the page rather than
 * loading a video file: each scene is laid out in the same components the
 * product uses, and the narration is read by the best speech voice the
 * viewer's browser has installed. That means no hosting, no bandwidth, and a
 * voice that is free and — on any current browser — a neural one rather than
 * the flat synthesiser everyone recognises as a robot.
 *
 * Scene timing follows the narration: each scene ends when its line has
 * actually finished being read, with a floor duration so a muted viewer still
 * sees a properly paced ad. Captions are on by default, because a good number
 * of people will watch this with the sound off.
 */

const SCENES = [
  {
    id: 'problem',
    kicker: 'Monday, 6am',
    line: "Something is not right. And the first thing you are asked to do is pick a doctor from a list of strangers, and find a slot three weeks out.",
    floor: 7000,
    render: (t) => <SceneProblem t={t} />,
  },
  {
    id: 'listen',
    kicker: 'Iris',
    line: "So we built the other way round. You just say what is wrong, however it comes out. Iris listens to all of it, and it waits until you have actually finished.",
    floor: 7500,
    render: (t) => <SceneListen t={t} />,
  },
  {
    id: 'resolve',
    kicker: 'Most of the time',
    line: "And most of the time, that is the whole story. A plan you can act on today. No appointment, no queue, no fee.",
    floor: 6500,
    render: (t) => <SceneResolve t={t} />,
  },
  {
    id: 'escalate',
    kicker: 'When it matters',
    line: "But when it is beyond what advice can safely cover, Iris does not guess. It hands you to a real doctor, with every word you said already written up.",
    floor: 7500,
    render: (t) => <SceneEscalate t={t} />,
  },
  {
    id: 'queue',
    kicker: 'The doctor sees',
    line: "And a doctor opens a list ranked by who needs them most — red flags, failing vitals, and what is circulating in the world this week.",
    floor: 7500,
    render: (t) => <SceneQueue t={t} />,
  },
  {
    id: 'call',
    kicker: 'The call',
    line: "The doctor offers the time. If it does not suit you, say so, and a new one arrives on its own. You never chase anybody.",
    floor: 7000,
    render: (t) => <SceneCall t={t} />,
  },
  {
    id: 'close',
    kicker: '',
    line: "Iris. Care that starts with an answer.",
    floor: 4500,
    render: (t) => <SceneClose t={t} />,
  },
];

export default function DemoAd({ onClose, embedded }) {
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);       // 0–1 within the scene
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [voiceName, setVoiceName] = useState('');
  const [finished, setFinished] = useState(false);

  const speakerRef = useRef(null);
  const rafRef = useRef(null);
  const sceneStart = useRef(0);
  const cancelled = useRef(false);

  useEffect(() => {
    voicesReady().then(() => setVoiceName(voiceLabel('en')));
    speakerRef.current = createSpeaker({ lang: 'en', rate: 0.94, pitch: 1.02 });
    return () => {
      cancelled.current = true;
      speakerRef.current?.cancel();
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  /** Drive the within-scene progress bar off the clock, not off the speech. */
  const tick = useCallback((floor) => {
    const step = () => {
      const elapsed = Date.now() - sceneStart.current;
      setProgress(Math.min(1, elapsed / floor));
      if (elapsed < floor) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  /** Play from `from` to the end, scene by scene. */
  const run = useCallback(async (from) => {
    cancelled.current = false;
    setPlaying(true);
    setFinished(false);

    for (let i = from; i < SCENES.length; i++) {
      if (cancelled.current) return;
      const scene = SCENES[i];
      setIndex(i);
      setProgress(0);
      sceneStart.current = Date.now();
      tick(scene.floor);

      // The narration and the floor duration race; the scene lasts as long as
      // the slower of the two, so the words are never cut off and a muted
      // viewer still gets a watchable pace.
      const narration = muted
        ? Promise.resolve()
        : speakerRef.current.speak(scene.line);
      const floor = new Promise((resolve) => setTimeout(resolve, scene.floor));
      await Promise.all([narration, floor]);
    }

    if (cancelled.current) return;
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
    setFinished(true);
  }, [muted, tick]);

  const play = () => run(index);

  const pause = () => {
    cancelled.current = true;
    speakerRef.current?.cancel();
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
  };

  const restart = () => {
    cancelled.current = true;
    speakerRef.current?.cancel();
    cancelAnimationFrame(rafRef.current);
    setIndex(0);
    setProgress(0);
    setTimeout(() => run(0), 60);
  };

  const scene = SCENES[index];
  const t = progress;

  return (
    <div style={embedded ? s.embedded : s.modal} onClick={embedded ? undefined : onClose}>
      <div style={s.frame} onClick={(e) => e.stopPropagation()}>
        {/* Scene */}
        <div style={s.stage}>
          <div style={s.stageInner} key={scene.id} className="fade-in">
            {scene.render(t)}
          </div>

          {scene.kicker && (
            <div style={s.kicker}>{scene.kicker}</div>
          )}

          {!playing && !finished && index === 0 && (
            <button className="press" style={s.bigPlay} onClick={play}>
              <Play size={30} fill="#fff" style={{ marginLeft: 4 }} />
              <span style={s.bigPlayLabel}>Watch — 50 seconds</span>
            </button>
          )}

          {finished && (
            <div style={s.endCard} className="fade-up">
              <button className="press" style={s.endPrimary} onClick={restart}>
                <RotateCcw size={16} /> Watch again
              </button>
              {!embedded && (
                <button className="press" style={s.endSecondary} onClick={onClose}>Close</button>
              )}
            </div>
          )}

          {captions && playing && (
            <div style={s.captions}>{scene.line}</div>
          )}

          {!embedded && (
            <button data-compact style={s.closeBtn} onClick={onClose}><X size={20} /></button>
          )}
        </div>

        {/* Controls */}
        <div style={s.controls}>
          <button data-compact className="press" style={s.ctrlBtn} onClick={playing ? pause : play}>
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button data-compact className="press" style={s.ctrlBtn} onClick={restart}>
            <RotateCcw size={16} />
          </button>

          {/* Scene markers, like chapters */}
          <div style={s.track}>
            {SCENES.map((sc, i) => (
              <button
                key={sc.id}
                data-compact
                style={s.segment}
                onClick={() => { pause(); setIndex(i); setProgress(0); setTimeout(() => run(i), 60); }}
                title={sc.kicker || 'Closing'}
              >
                <span style={{
                  ...s.segmentFill,
                  width: i < index ? '100%' : i === index ? `${t * 100}%` : '0%',
                }} />
              </button>
            ))}
          </div>

          <button
            data-compact
            className="press"
            style={{ ...s.ctrlBtn, ...(captions ? s.ctrlOn : {}) }}
            onClick={() => setCaptions((v) => !v)}
            title="Captions"
          >
            <Captions size={16} />
          </button>
          <button
            data-compact
            className="press"
            style={{ ...s.ctrlBtn, ...(muted ? {} : s.ctrlOn) }}
            onClick={() => { if (!muted) speakerRef.current?.cancel(); setMuted((v) => !v); }}
            title={muted ? 'Turn the narration on' : 'Mute the narration'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>

        <div style={s.voiceNote}>
          Narrated live by your browser's own speech voice{voiceName ? ` — ${voiceName}` : ''}. No file to download.
        </div>
      </div>
    </div>
  );
}

// ─── Scenes ───────────────────────────────────────────────────────────────────
// Each takes `t`, 0 to 1 through the scene, and animates off it. They are
// built from the same primitives as the product, so the ad cannot drift away
// from what the thing actually looks like.

const rise = (t, at, over = 0.18) => Math.max(0, Math.min(1, (t - at) / over));

function SceneProblem({ t }) {
  const DOCTORS = ['Dr. A. Hassan', 'Dr. K. Mensah', 'Dr. T. Nkosi', 'Dr. S. Okeke', 'Dr. Y. Tesfaye'];
  return (
    <div style={sc.wrap}>
      <div style={{ ...sc.headline, opacity: rise(t, 0) }}>Something is not right.</div>
      <div style={{ ...sc.oldWay, opacity: rise(t, 0.28) }}>
        <div style={sc.oldLabel}>Choose a doctor</div>
        {DOCTORS.map((d, i) => (
          <div key={d} style={{
            ...sc.oldRow,
            opacity: rise(t, 0.3 + i * 0.05),
            transform: `translateY(${(1 - rise(t, 0.3 + i * 0.05)) * 6}px)`,
          }}>
            <span style={sc.oldAvatar}>{d.split(' ').pop()[0]}</span>
            <span style={sc.oldName}>{d}</span>
            <span style={sc.oldSlot}>Next: 19 Dec</span>
          </div>
        ))}
        <div style={{ ...sc.strike, opacity: rise(t, 0.72), width: `${rise(t, 0.72) * 100}%` }} />
      </div>
    </div>
  );
}

function SceneListen({ t }) {
  const full = 'I have had a headache for three days, it is worse in the afternoon, and I have not been drinking much water because I have been on long shifts';
  const chars = Math.floor(rise(t, 0.05, 0.55) * full.length);
  return (
    <div style={sc.wrap}>
      <div style={sc.phone}>
        <div style={sc.phoneTop}>
          <span style={sc.irisDot}><Sparkles size={11} color="#fff" strokeWidth={2.4} /></span>
          <span style={sc.phoneTitle}>Iris</span>
          <span style={{ ...sc.phoneState, opacity: t < 0.68 ? 1 : 0 }}>Listening — take your time</span>
        </div>
        <div style={sc.bubbleMine}>
          {full.slice(0, chars)}
          {chars < full.length && <span style={sc.caret} />}
        </div>
        <div style={{ ...sc.micRow, opacity: t < 0.72 ? 1 : 0.25 }}>
          <span style={sc.micCircle} className="pulse-ring"><Mic size={17} color="#fff" /></span>
          <span style={sc.micHint}>Pauses are fine — it waits.</span>
        </div>
        <div style={{ ...sc.bubbleTheirs, opacity: rise(t, 0.74) }}>
          Thank you — the long shifts and low fluids are almost certainly part of it.
        </div>
      </div>
    </div>
  );
}

function SceneResolve({ t }) {
  const PLAN = [
    'A large glass of water now, then keep sipping',
    'Twenty minutes somewhere quiet and dim',
    'Paracetamol 1g with food, four times a day at most',
    'Not more than three days in a row',
  ];
  return (
    <div style={sc.wrap}>
      <div style={{ ...sc.resolveBadge, opacity: rise(t, 0) }}>
        <CheckCircle2 size={16} strokeWidth={2.4} /> Sorted — no doctor needed
      </div>
      <div style={sc.planCard}>
        {PLAN.map((p, i) => (
          <div key={p} style={{
            ...sc.planRow,
            opacity: rise(t, 0.14 + i * 0.12),
            transform: `translateX(${(1 - rise(t, 0.14 + i * 0.12)) * -8}px)`,
          }}>
            <Check size={14} color={tone.steady.fill} strokeWidth={3} />
            <span>{p}</span>
          </div>
        ))}
        <div style={{ ...sc.planFoot, opacity: rise(t, 0.68) }}>
          Settles within 24–48 hours. Come back if it does not.
        </div>
      </div>
      <div style={{ ...sc.stat, opacity: rise(t, 0.8) }}>
        <span style={sc.statBig}>No appointment</span>
        <span style={sc.statSmall}>No queue · No fee</span>
      </div>
    </div>
  );
}

function SceneEscalate({ t }) {
  return (
    <div style={sc.wrap}>
      <div style={{ ...sc.escBadge, opacity: rise(t, 0) }}>
        <Stethoscope size={16} strokeWidth={2.3} /> This one needs a clinician
      </div>
      <div style={sc.escCard}>
        <div style={{ ...sc.escLine, opacity: rise(t, 0.14) }}>
          <AlertTriangle size={14} color={tone.high.fill} strokeWidth={2.4} />
          <span>Headache with visual change and readings at 150/95</span>
        </div>
        <div style={{ ...sc.escDivider, opacity: rise(t, 0.3) }} />
        <div style={{ ...sc.escHandover, opacity: rise(t, 0.36) }}>
          <div style={sc.escHandoverLabel}>Written up for the doctor</div>
          <p style={sc.escHandoverText}>
            47-year-old man, known hypertension on amlodipine. Home readings ~150/95 for seven days.
            New persistent headache, postural visual blurring 24 hours. No chest pain, no focal weakness.
            Needs same-day review and probable dose adjustment.
          </p>
        </div>
        <div style={{ ...sc.escFoot, opacity: rise(t, 0.74) }}>
          You will not have to explain any of it again.
        </div>
      </div>
    </div>
  );
}

function SceneQueue({ t }) {
  const QUEUE = [
    { name: 'Hawa S.', band: 'critical', score: 84, why: 'Child under 5 · fever and new rash · measles rising' },
    { name: 'James M.', band: 'high',    score: 58, why: 'BP 150/95 seven days · visual change' },
    { name: 'Moussa T.', band: 'high',   score: 44, why: 'Oxygen 93% · COPD · waiting 34h' },
    { name: 'Ngozi O.', band: 'medium',  score: 31, why: 'Asthma control lost · reliever 5x daily' },
    { name: 'Chipo B.', band: 'low',     score: 18, why: 'Fourth UTI this year' },
  ];
  const TONES = { critical: tone.critical, high: tone.high, medium: tone.calm, low: tone.steady };
  return (
    <div style={sc.wrap}>
      <div style={{ ...sc.queueHead, opacity: rise(t, 0) }}>
        <span style={sc.queueTitle}>My patients</span>
        <span style={sc.queueSort}>Ranked by clinical need</span>
      </div>
      <div style={sc.queueList}>
        {QUEUE.map((q, i) => {
          const tn = TONES[q.band];
          const appear = rise(t, 0.08 + i * 0.1);
          return (
            <div key={q.name} style={{
              ...sc.queueRow,
              borderLeft: `3px solid ${tn.fill}`,
              opacity: appear,
              transform: `translateY(${(1 - appear) * 8}px)`,
            }}>
              <span style={{ ...sc.queueScore, background: tn.wash, color: tn.text }}>{q.score}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={sc.queueName}>{q.name}</span>
                <span style={sc.queueWhy}>{q.why}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ ...sc.worldRow, opacity: rise(t, 0.68) }}>
        <Globe size={13} strokeWidth={2.2} />
        <span>Dengue <em style={sc.surging}>surging</em> · Measles <em style={sc.surging}>rising</em> · Flu season</span>
      </div>
    </div>
  );
}

function SceneCall({ t }) {
  const declined = t > 0.42;
  const replaced = t > 0.62;
  return (
    <div style={sc.wrap}>
      <div style={{
        ...sc.callCard,
        opacity: declined ? 0.28 : rise(t, 0),
        transform: `scale(${declined ? 0.96 : 1})`,
      }}>
        <div style={sc.callBadge}>A doctor has offered you a call</div>
        <div style={sc.callWho}>
          <span style={sc.callAvatar}>H</span>
          <span>
            <span style={sc.callName}>Dr. Amina Hassan</span>
            <span style={sc.callSpec}>General practice</span>
          </span>
        </div>
        <div style={sc.callTime}><CalendarClock size={14} strokeWidth={2.2} /> Today at 16:30</div>
        <div style={sc.callBtns}>
          <span style={sc.callAccept}>That works</span>
          <span style={{ ...sc.callDecline, ...(declined ? sc.callDeclineOn : {}) }}>Not then</span>
        </div>
      </div>

      {replaced && (
        <div style={sc.callNew} className="fade-up">
          <div style={sc.callNewBadge}>New time for you — sent automatically</div>
          <div style={sc.callNewTime}>Tomorrow at 18:00</div>
          <div style={sc.callNewFoot}>You did not have to find it.</div>
        </div>
      )}
    </div>
  );
}

function SceneClose({ t }) {
  return (
    <div style={{ ...sc.wrap, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ ...sc.closeMark, opacity: rise(t, 0), transform: `scale(${0.9 + rise(t, 0) * 0.1})` }}>
        <span style={sc.closeIris}>
          <span style={sc.closeRing} />
          <span style={sc.closePupil} />
        </span>
        <span style={sc.closeName}>Iris</span>
      </div>
      <div style={{ ...sc.closeLine, opacity: rise(t, 0.34) }}>Care that starts with an answer.</div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = {
  modal: { position: 'fixed', inset: 0, background: 'rgba(10,12,26,0.74)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, backdropFilter: 'blur(4px)' },
  embedded: { width: '100%' },
  frame: { width: '100%', maxWidth: 760, background: '#fff', borderRadius: radius.lg, overflow: 'hidden', boxShadow: shadow.lg, border: `1px solid ${c.line}` },

  stage: { position: 'relative', aspectRatio: '16 / 10', minHeight: 320, background: grad.hero, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stageInner: { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '34px 28px 62px' },
  kicker: { position: 'absolute', top: 16, left: 20, fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.12em', color: iris[600], background: 'rgba(255,255,255,0.78)', borderRadius: radius.pill, padding: '4px 11px' },
  closeBtn: { position: 'absolute', top: 12, right: 12, background: 'rgba(255,255,255,0.84)', border: 'none', borderRadius: 10, width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c.inkSoft, cursor: 'pointer' },

  bigPlay: { position: 'absolute', inset: 0, margin: 'auto', width: 'fit-content', height: 'fit-content', background: 'rgba(25,29,51,0.9)', border: 'none', borderRadius: radius.pill, padding: '16px 28px 16px 22px', display: 'flex', alignItems: 'center', gap: 13, cursor: 'pointer', color: '#fff', boxShadow: '0 12px 34px rgba(17,20,39,0.3)' },
  bigPlayLabel: { fontSize: 15, fontWeight: 700 },

  captions: { position: 'absolute', left: 20, right: 20, bottom: 16, background: 'rgba(17,20,39,0.88)', color: '#fff', fontSize: 13.5, lineHeight: 1.5, borderRadius: radius.sm, padding: '9px 14px', textAlign: 'center' },

  endCard: { position: 'absolute', inset: 0, margin: 'auto', width: 'fit-content', height: 'fit-content', display: 'flex', gap: 10, background: 'rgba(255,255,255,0.93)', padding: 14, borderRadius: radius.md, boxShadow: shadow.lg },
  endPrimary: { display: 'flex', alignItems: 'center', gap: 7, background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '12px 20px', fontSize: 14, fontWeight: 750, cursor: 'pointer' },
  endSecondary: { background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '12px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' },

  controls: { display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderTop: `1px solid ${c.line}`, background: '#fff' },
  ctrlBtn: { width: 34, height: 34, borderRadius: 9, border: `1px solid ${c.line}`, background: '#fff', color: c.muted, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  ctrlOn: { background: c.accentWash, borderColor: c.accentLine, color: c.accentInk },
  track: { flex: 1, display: 'flex', gap: 4, alignItems: 'center', minWidth: 0 },
  segment: { flex: 1, height: 5, minHeight: 5, background: c.canvasAlt, borderRadius: 99, border: 'none', padding: 0, cursor: 'pointer', overflow: 'hidden', position: 'relative' },
  segmentFill: { display: 'block', height: '100%', background: iris[500], borderRadius: 99, transition: 'width 0.1s linear' },

  voiceNote: { padding: '0 16px 12px', fontSize: 11.5, color: c.faint, background: '#fff' },
};

const sc = {
  wrap: { width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 12 },

  // Problem
  headline: { fontSize: 26, fontWeight: 800, color: c.ink, letterSpacing: '-0.03em', textAlign: 'center', marginBottom: 4 },
  oldWay: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '14px 16px', position: 'relative', boxShadow: shadow.sm },
  oldLabel: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.08em', color: c.faint, marginBottom: 9 },
  oldRow: { display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: `1px solid ${c.lineSoft}` },
  oldAvatar: { width: 24, height: 24, borderRadius: '50%', background: c.canvasAlt, color: c.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 750, flexShrink: 0 },
  oldName: { flex: 1, fontSize: 12.5, color: c.body, fontWeight: 600 },
  oldSlot: { fontSize: 11, color: tone.critical.text, fontWeight: 650 },
  strike: { position: 'absolute', left: 16, right: 16, top: '54%', height: 2, background: tone.critical.fill, borderRadius: 2 },

  // Listen
  phone: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.lg, padding: '14px 16px 16px', boxShadow: shadow.md },
  phoneTop: { display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 10, borderBottom: `1px solid ${c.lineSoft}`, marginBottom: 11 },
  irisDot: { width: 22, height: 22, borderRadius: 7, background: grad.accentDown, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  phoneTitle: { fontSize: 13, fontWeight: 750, color: c.ink },
  phoneState: { marginLeft: 'auto', fontSize: 11, color: iris[600], fontWeight: 650, transition: 'opacity 0.3s' },
  bubbleMine: { background: grad.accentDown, color: '#fff', borderRadius: 14, borderBottomRightRadius: 4, padding: '11px 14px', fontSize: 13, lineHeight: 1.55, marginLeft: 'auto', maxWidth: '92%', minHeight: 44 },
  caret: { display: 'inline-block', width: 2, height: 13, background: '#fff', marginLeft: 2, verticalAlign: 'text-bottom', animation: 'pulseDot 0.9s infinite' },
  micRow: { display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', padding: '12px 0 8px', transition: 'opacity 0.4s' },
  micCircle: { width: 34, height: 34, borderRadius: '50%', background: grad.accentDown, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  micHint: { fontSize: 11.5, color: c.muted },
  bubbleTheirs: { background: c.canvasAlt, color: c.body, borderRadius: 14, borderBottomLeftRadius: 4, padding: '10px 13px', fontSize: 12.5, lineHeight: 1.55, maxWidth: '92%' },

  // Resolve
  resolveBadge: { display: 'inline-flex', alignItems: 'center', gap: 7, alignSelf: 'center', background: tone.steady.fill, color: '#fff', borderRadius: radius.pill, padding: '7px 15px', fontSize: 13, fontWeight: 750 },
  planCard: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '15px 17px', boxShadow: shadow.sm },
  planRow: { display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 12.5, color: c.body, lineHeight: 1.5, padding: '5px 0' },
  planFoot: { fontSize: 11.5, color: c.muted, marginTop: 9, paddingTop: 9, borderTop: `1px solid ${c.lineSoft}` },
  stat: { textAlign: 'center' },
  statBig: { display: 'block', fontSize: 19, fontWeight: 800, color: iris[600], letterSpacing: '-0.025em' },
  statSmall: { display: 'block', fontSize: 12, color: c.muted, marginTop: 2 },

  // Escalate
  escBadge: { display: 'inline-flex', alignItems: 'center', gap: 7, alignSelf: 'center', background: grad.accentDown, color: '#fff', borderRadius: radius.pill, padding: '7px 15px', fontSize: 13, fontWeight: 750 },
  escCard: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '15px 17px', boxShadow: shadow.sm },
  escLine: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: c.body, fontWeight: 650 },
  escDivider: { height: 1, background: c.lineSoft, margin: '11px 0' },
  escHandover: {},
  escHandoverLabel: { fontSize: 10, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.08em', color: c.faint, marginBottom: 6 },
  escHandoverText: { fontSize: 11.5, color: c.muted, lineHeight: 1.55, margin: 0 },
  escFoot: { fontSize: 12, color: iris[600], fontWeight: 650, marginTop: 11, textAlign: 'center' },

  // Queue
  queueHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  queueTitle: { fontSize: 17, fontWeight: 800, color: c.ink, letterSpacing: '-0.02em' },
  queueSort: { fontSize: 11.5, color: c.muted, fontWeight: 650 },
  queueList: { display: 'flex', flexDirection: 'column', gap: 6 },
  queueRow: { display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.sm, padding: '9px 12px', boxShadow: shadow.sm },
  queueScore: { width: 30, textAlign: 'center', borderRadius: 8, padding: '3px 0', fontSize: 12, fontWeight: 800, flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
  queueName: { display: 'block', fontSize: 12.5, fontWeight: 750, color: c.ink },
  queueWhy: { display: 'block', fontSize: 11, color: c.muted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  worldRow: { display: 'flex', alignItems: 'center', gap: 7, justifyContent: 'center', fontSize: 11.5, color: c.muted, fontWeight: 600 },
  surging: { color: tone.critical.text, fontStyle: 'normal', fontWeight: 750 },

  // Call
  callCard: { background: '#fff', border: `1.5px solid ${iris[200]}`, borderRadius: radius.md, padding: '15px 17px', boxShadow: shadow.sm, transition: 'opacity 0.45s, transform 0.45s' },
  callBadge: { fontSize: 10, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#fff', background: grad.accentDown, borderRadius: radius.pill, padding: '4px 10px', display: 'inline-block', marginBottom: 11 },
  callWho: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 11 },
  callAvatar: { width: 34, height: 34, borderRadius: '50%', background: grad.inkDown, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 750, fontSize: 13, flexShrink: 0 },
  callName: { display: 'block', fontSize: 13.5, fontWeight: 750, color: c.ink },
  callSpec: { display: 'block', fontSize: 11.5, color: c.muted },
  callTime: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 750, color: c.ink, background: c.canvas, borderRadius: radius.sm, padding: '9px 12px', marginBottom: 11 },
  callBtns: { display: 'flex', gap: 8 },
  callAccept: { flex: 1, textAlign: 'center', background: grad.accentDown, color: '#fff', borderRadius: radius.sm, padding: '10px', fontSize: 12.5, fontWeight: 750 },
  callDecline: { flex: 1, textAlign: 'center', background: '#fff', color: c.inkSoft, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '10px', fontSize: 12.5, fontWeight: 700, transition: 'all 0.3s' },
  callDeclineOn: { background: c.ink, color: '#fff', borderColor: c.ink },

  callNew: { background: tone.steady.wash, border: `1.5px solid ${tone.steady.line}`, borderRadius: radius.md, padding: '14px 17px', textAlign: 'center' },
  callNewBadge: { fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.07em', color: tone.steady.text, marginBottom: 7 },
  callNewTime: { fontSize: 20, fontWeight: 800, color: c.ink, letterSpacing: '-0.025em' },
  callNewFoot: { fontSize: 11.5, color: c.muted, marginTop: 4 },

  // Close
  closeMark: { display: 'flex', alignItems: 'center', gap: 14, transition: 'opacity 0.5s, transform 0.5s' },
  closeIris: { position: 'relative', width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  closeRing: { position: 'absolute', inset: 0, borderRadius: '50%', background: grad.accentDown },
  closePupil: { position: 'relative', width: 15, height: 15, borderRadius: '50%', background: '#fff' },
  closeName: { fontSize: 40, fontWeight: 800, color: c.ink, letterSpacing: '-0.04em' },
  closeLine: { fontSize: 15, color: c.muted, marginTop: 14, transition: 'opacity 0.5s' },
};
