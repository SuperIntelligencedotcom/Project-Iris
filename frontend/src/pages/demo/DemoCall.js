import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Mic, MicOff, Video as VideoIcon, VideoOff, PhoneOff, Phone,
  MessageSquare, Volume2, VolumeX, X, Send, ArrowLeft, Signal,
} from 'lucide-react';
import { c, grad, radius } from '../../theme';
import { createSpeaker, voicesReady } from '../../services/voice';
import { createCallTones } from '../../services/tones';

/**
 * Example call, a self-contained walkthrough of what a real consultation
 * looks and feels like. No camera, no microphone, no second device, no
 * network: the other person is scripted, so the screen can be demonstrated
 * to anyone, anywhere.
 *
 *   /demo          → pick video or phone
 *   /demo/video    → video consultation
 *   /demo/phone    → phone consultation
 */

const DOCTOR = {
  name: 'Dr. Amina Hassan',
  initial: 'A',
  specialty: 'General Practice',
};

// What the doctor says, and when (seconds from the start of the call).
const SCRIPT = [
  { at: 2,  from: 'doctor',  text: 'Hello James, can you hear me clearly?' },
  { at: 6,  from: 'patient', text: 'Yes doctor, I can hear you.' },
  { at: 10, from: 'doctor',  text: 'Good. Tell me about the dizziness in the mornings.' },
  { at: 16, from: 'patient', text: 'It happens when I stand up from bed. It lasts a minute.' },
  { at: 22, from: 'doctor',  text: 'Thank you. And your blood pressure readings at home?' },
  { at: 28, from: 'patient', text: '160 over 95 this week. Higher than usual.' },
  { at: 34, from: 'doctor',  text: 'I see. I am going to adjust your tablets slightly.' },
  { at: 41, from: 'doctor',  text: 'I will send the new prescription before you leave this call.' },
];

export default function DemoCall() {
  const { mode } = useParams();
  const navigate = useNavigate();

  if (mode !== 'video' && mode !== 'phone') return <Chooser />;

  return <CallScreen mode={mode} onExit={() => navigate('/demo')} />;
}

/* ─── Chooser, two buttons, nothing to get wrong ──────────────────────────── */

function Chooser() {
  const navigate = useNavigate();
  return (
    <div style={ch.page}>
      <div style={ch.card}>
        <button className="press" style={ch.back} onClick={() => navigate('/dashboard')}>
          <ArrowLeft size={17} /> Back
        </button>

        <h1 style={ch.title}>Example call</h1>
        <p style={ch.sub}>
          See exactly what an appointment looks like. The doctor speaks out
          loud, so turn your sound on. Nothing is recorded, and your camera
          and microphone stay off.
        </p>

        <button className="press" style={ch.option} onClick={() => navigate('/demo/video')}>
          <span style={ch.optIcon}><VideoIcon size={22} color="#fff" strokeWidth={1.9} /></span>
          <span style={{ textAlign: 'left' }}>
            <span style={ch.optTitle}>Video call</span>
            <span style={ch.optDesc}>You see and hear the doctor</span>
          </span>
        </button>

        <button className="press" style={ch.option} onClick={() => navigate('/demo/phone')}>
          <span style={ch.optIcon}><Phone size={22} color="#fff" strokeWidth={1.9} /></span>
          <span style={{ textAlign: 'left' }}>
            <span style={ch.optTitle}>Phone call</span>
            <span style={ch.optDesc}>Voice only, works on a weak signal</span>
          </span>
        </button>
      </div>
    </div>
  );
}

/* ─── The call itself ──────────────────────────────────────────────────────── */

function CallScreen({ mode, onExit }) {
  const isVideo = mode === 'video';

  const [phase, setPhase]   = useState('ringing');   // ringing → connected → ended
  const [seconds, setSeconds] = useState(0);
  const [micOn, setMicOn]   = useState(true);
  const [camOn, setCamOn]   = useState(isVideo);
  const [sound, setSound] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [typed, setTyped] = useState('');
  const [signal, setSignal] = useState('strong');     // strong → weak, to show the fallback
  // Whether the doctor's voice is coming out of the speaker right now, and
  // whether this browser can produce one at all.
  const [speaking, setSpeaking] = useState(false);
  const [canSpeak, setCanSpeak] = useState(true);
  const chatEndRef = useRef(null);
  const speakerRef = useRef(null);
  const tonesRef = useRef(null);
  const chimed = useRef(false);

  // The other person is scripted, so her voice is the browser's. Without it
  // this is a silent film with subtitles, which is what it was.
  useEffect(() => {
    voicesReady();
    speakerRef.current = createSpeaker({ lang: 'en', rate: 0.95, pitch: 1.04 });
    tonesRef.current = createCallTones();
    return () => {
      speakerRef.current?.cancel();
      tonesRef.current?.close();
    };
  }, []);

  // A ringing line while it rings, and a short chime the moment it opens.
  useEffect(() => {
    const tones = tonesRef.current;
    if (!tones) return;
    if (phase !== 'ringing' || !sound) tones.stopRing();
    if (!sound) return;
    if (phase === 'ringing') tones.ring();
    else if (phase === 'connected' && !chimed.current) { chimed.current = true; tones.connected(); }
  }, [phase, sound]);

  // Ring for a moment, then connect, the real thing feels like this.
  useEffect(() => {
    const t = setTimeout(() => setPhase('connected'), 2600);
    return () => clearTimeout(t);
  }, []);

  // Call timer
  useEffect(() => {
    if (phase !== 'connected') return;
    const i = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(i);
  }, [phase]);

  // Play out the scripted conversation
  useEffect(() => {
    if (phase !== 'connected') return;
    const line = SCRIPT.find((l) => l.at === seconds);
    if (line) setTranscript((t) => [...t, { ...line, id: `${line.at}` }]);
  }, [seconds, phase]);

  // Around 48s the signal drops, this is how the real app explains itself
  useEffect(() => {
    if (seconds === 48) setSignal('weak');
  }, [seconds]);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [transcript, chatOpen]);

  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const lastSpoken = [...transcript].reverse().find((l) => l.from === 'doctor');
  // Video falls back to voice on a weak signal, exactly as the live room does
  const showVideo = isVideo && camOn && signal === 'strong';

  // Say each of the doctor's lines out loud as it arrives. Only hers: you do
  // not hear your own voice played back to you on a call.
  useEffect(() => {
    if (phase !== 'connected' || !lastSpoken || !sound) return undefined;
    let dropped = false;
    setSpeaking(true);
    speakerRef.current?.speak(lastSpoken.text).then((result) => {
      if (dropped) return;
      setSpeaking(false);
      // No speech synthesis on this browser. Say so rather than leaving
      // someone turning their volume up at a screen that cannot talk.
      if (result === 'unsupported') setCanSpeak(false);
    });
    return () => {
      dropped = true;
      speakerRef.current?.cancel();
      setSpeaking(false);
    };
  }, [lastSpoken?.id, sound, phase]);   // eslint-disable-line react-hooks/exhaustive-deps

  // The portrait pulses with the real voice where there is one, and falls
  // back to the script's timing where there is not.
  const voiceActive = phase === 'connected'
    && (speaking || (!!lastSpoken && seconds - Number(lastSpoken.at) < 4));

  const hangUp = () => {
    speakerRef.current?.cancel();
    tonesRef.current?.stopRing();
    if (sound) tonesRef.current?.ended();
    setPhase('ended');
  };

  if (phase === 'ended') return <Ended mode={mode} duration={clock} onExit={onExit} />;

  return (
    <div style={cs.page}>
      {/* Demo ribbon, nobody should mistake this for a real consultation */}
      <div style={cs.ribbon}>Example call · nothing is recorded</div>

      {/* ── Stage ─────────────────────────────────────────────────────────── */}
      <div style={cs.stage}>
        {/* The other person */}
        <div style={cs.remote}>
          <Portrait
            initial={DOCTOR.initial}
            speaking={voiceActive}
            large={!showVideo}
            framed={showVideo}
          />
          <div style={cs.remoteName}>{DOCTOR.name}</div>
          <div style={cs.remoteMeta}>
            {phase === 'ringing'
              ? 'Calling…'
              : showVideo ? DOCTOR.specialty : `${DOCTOR.specialty} · voice only`}
          </div>

          {/* Voice calls show a waveform so you can tell the line is alive */}
          {!showVideo && phase === 'connected' && <Waveform active={voiceActive} />}
        </div>

        {/* Live caption of the last thing said, accessible, and clear on a small screen */}
        {phase === 'connected' && lastSpoken && (
          <div key={lastSpoken.id} className="fade-up" style={cs.caption}>{lastSpoken.text}</div>
        )}

        {/* Said once, and only where it is true */}
        {phase === 'connected' && lastSpoken && !canSpeak && (
          <div style={cs.silentNote}>This browser has no voice, so her words appear here instead.</div>
        )}

        {/* Your own picture-in-picture */}
        {isVideo && (
          <div style={cs.selfView}>
            {camOn ? (
              <>
                <Portrait initial="J" small />
                <span style={cs.selfTag}>You</span>
              </>
            ) : (
              <div style={cs.selfOff}><VideoOff size={18} color="rgba(255,255,255,0.65)" /><span style={cs.selfOffText}>Camera off</span></div>
            )}
          </div>
        )}

        {/* Top status strip */}
        <div style={cs.topStrip}>
          <span style={cs.clock}>{phase === 'connected' ? clock : ', :'}</span>
          <span style={cs.signal}>
            <Signal size={13} strokeWidth={2.2} />
            {signal === 'strong' ? 'Good signal' : 'Weak signal'}
          </span>
        </div>

        {/* Plain-language explanation of the automatic fallback */}
        {signal === 'weak' && isVideo && (
          <div className="fade-up" style={cs.notice}>
            Your signal dropped, so the picture was turned off to keep the call going.
            You can still hear each other.
          </div>
        )}
      </div>

      {/* ── Controls, large, labelled, impossible to mis-tap ─────────────── */}
      <div style={cs.controls}>
        <Control label={micOn ? 'Mute' : 'Unmute'} active={micOn} onClick={() => setMicOn((v) => !v)}
                 icon={micOn ? Mic : MicOff} />
        {isVideo && (
          <Control label={camOn ? 'Camera' : 'Camera off'} active={camOn} onClick={() => setCamOn((v) => !v)}
                   icon={camOn ? VideoIcon : VideoOff} />
        )}
        {/* Sound is a real switch on both kinds of call now that there is
            something to switch off. */}
        <Control label={sound ? 'Sound' : 'Sound off'} active={sound} onClick={() => setSound((v) => !v)}
                 icon={sound ? Volume2 : VolumeX} />
        <Control label="Chat" active={chatOpen} onClick={() => setChatOpen((v) => !v)} icon={MessageSquare} />
        <Control label="End" icon={PhoneOff} end onClick={hangUp} />
      </div>

      {/* ── Chat panel ────────────────────────────────────────────────────── */}
      {chatOpen && (
        <div style={cs.chat}>
          <div style={cs.chatHead}>
            <span style={cs.chatTitle}>Messages</span>
            <button style={cs.chatClose} onClick={() => setChatOpen(false)}><X size={18} /></button>
          </div>
          <div style={cs.chatBody}>
            {transcript.length === 0 && <p style={cs.chatEmpty}>What you both say appears here.</p>}
            {transcript.map((l, i) => (
              <div key={i} style={{ ...cs.bubble, ...(l.from === 'patient' ? cs.mine : cs.theirs) }}>{l.text}</div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <div style={cs.chatInputRow}>
            <input
              style={cs.chatInput}
              value={typed}
              placeholder="Type a message…"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && typed.trim()) {
                  setTranscript((t) => [...t, { from: 'patient', text: typed.trim() }]);
                  setTyped('');
                }
              }}
            />
            <button
              style={cs.chatSend}
              onClick={() => {
                if (!typed.trim()) return;
                setTranscript((t) => [...t, { from: 'patient', text: typed.trim() }]);
                setTyped('');
              }}
            ><Send size={16} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Pieces ───────────────────────────────────────────────────────────────── */

/**
 * A stand-in for a person's video. Real footage would be colour, so instead
 * this is a soft monochrome sphere that brightens while they speak, it reads
 * as "someone is there" without pretending to be a photograph.
 */
function Portrait({ initial, speaking, large, small, framed }) {
  // The framed form stands in for a video tile, so it fills the stage the way
  // real footage would; the round form is the voice-call avatar.
  const size = small ? 76 : large ? 180 : 300;
  return (
    <div
      style={{
        width: framed ? 'min(420px, 78vw)' : size,
        height: framed ? 'min(290px, 42vh)' : size,
        borderRadius: framed ? radius.lg : '50%',
        background: 'linear-gradient(145deg, #4a4744 0%, #1d1b1a 48%, #000 100%)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#fff', fontSize: framed ? 64 : size * 0.34, fontWeight: 700,
        border: '1px solid rgba(255,255,255,0.14)',
        animation: speaking ? 'pulseRing 1.5s ease-out infinite' : 'none',
        flexShrink: 0,
        letterSpacing: '-0.02em',
      }}
    >
      {initial}
    </div>
  );
}

/** Voice-call waveform, the monochrome substitute for a "connected" light. */
function Waveform({ active }) {
  const bars = [0.5, 0.8, 0.35, 1, 0.6, 0.9, 0.45, 0.75, 0.55];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, height: 34, marginTop: 20 }}>
      {bars.map((h, i) => (
        <span
          key={i}
          style={{
            width: 4, height: 28 * h, borderRadius: 99,
            background: active ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.28)',
            transformOrigin: 'center',
            animation: active ? `wave 1s ease-in-out ${i * 0.09}s infinite` : 'none',
          }}
        />
      ))}
    </div>
  );
}

/** A control: icon in a circle with the word underneath. Never icon-only. */
function Control({ icon: Icon, label, active, onClick, end }) {
  return (
    <button className="press" style={cs.ctrl} onClick={onClick}>
      <span style={{
        ...cs.ctrlCircle,
        ...(end ? cs.ctrlEnd : {}),
        ...(!end && !active ? cs.ctrlOff : {}),
      }}>
        <Icon size={21} strokeWidth={2} color={end ? '#000' : active ? '#000' : '#fff'} />
      </span>
      <span style={cs.ctrlLabel}>{label}</span>
    </button>
  );
}

function Ended({ mode, duration, onExit }) {
  const navigate = useNavigate();
  return (
    <div style={en.page}>
      <div style={en.card}>
        <div style={en.icon}><PhoneOff size={26} color="#fff" strokeWidth={1.8} /></div>
        <h2 style={en.title}>Call ended</h2>
        <p style={en.meta}>{mode === 'video' ? 'Video call' : 'Phone call'} · {duration}</p>

        <div className="hairline" style={{ margin: '22px 0' }} />

        <p style={en.note}>
          After a real appointment your prescription and notes appear in your
          records straight away.
        </p>

        <button className="press" style={en.primary} onClick={() => navigate(`/demo/${mode}`)}>Watch it again</button>
        <button className="press" style={en.secondary} onClick={onExit}>Back to examples</button>
      </div>
    </div>
  );
}

/* ─── Styles ───────────────────────────────────────────────────────────────── */

const ch = {
  page: { minHeight: '100vh', background: 'linear-gradient(145deg, #000 0%, #1a1a1a 35%, #5c5c5c 72%, #b4b4b4 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { background: '#fff', borderRadius: radius.xl, padding: '26px 24px 24px', width: '100%', maxWidth: 420, boxShadow: '0 24px 60px rgba(0,0,0,0.3)' },
  back: { display: 'flex', alignItems: 'center', gap: 5, background: 'none', border: 'none', color: c.muted, fontSize: 14, fontWeight: 600, cursor: 'pointer', padding: 0, marginBottom: 18 },
  title: { margin: 0, fontSize: 24, fontWeight: 800, color: c.ink, letterSpacing: '-0.02em' },
  sub: { margin: '8px 0 22px', fontSize: 14, color: c.muted, lineHeight: 1.6 },
  option: { display: 'flex', alignItems: 'center', gap: 15, width: '100%', background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '16px', cursor: 'pointer', marginBottom: 12, textAlign: 'left' },
  optIcon: { width: 48, height: 48, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3734, #000)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  optTitle: { display: 'block', fontSize: 16, fontWeight: 700, color: c.ink },
  optDesc: { display: 'block', fontSize: 13, color: c.muted, marginTop: 2 },
};

const cs = {
  page: { height: '100vh', background: '#000', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' },
  ribbon: { background: '#fff', color: '#000', textAlign: 'center', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '6px 10px', flexShrink: 0 },

  stage: { flex: 1, position: 'relative', background: grad.stage, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  remote: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 20 },
  remoteName: { color: '#fff', fontSize: 19, fontWeight: 700, marginTop: 18, letterSpacing: '-0.01em' },
  remoteMeta: { color: 'rgba(255,255,255,0.55)', fontSize: 13, marginTop: 4 },

  silentNote: { position: 'absolute', bottom: 0, left: 16, right: 16, maxWidth: 560, margin: '0 auto', color: 'rgba(255,255,255,0.5)', fontSize: 12, textAlign: 'center', paddingBottom: 4 },
  caption: { position: 'absolute', bottom: 22, left: 16, right: 16, maxWidth: 560, margin: '0 auto', background: 'rgba(0,0,0,0.72)', border: '1px solid rgba(255,255,255,0.14)', color: '#fff', fontSize: 15, lineHeight: 1.5, padding: '12px 16px', borderRadius: radius.md, textAlign: 'center', backdropFilter: 'blur(6px)' },

  selfView: { position: 'absolute', top: 54, right: 14, width: 92, height: 112, borderRadius: radius.md, background: 'linear-gradient(160deg, #2e2c2a, #000)', border: '1px solid rgba(255,255,255,0.18)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  selfTag: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: 600 },
  selfOff: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 },
  selfOffText: { color: 'rgba(255,255,255,0.55)', fontSize: 10, fontWeight: 600 },

  topStrip: { position: 'absolute', top: 14, left: 16, display: 'flex', alignItems: 'center', gap: 14 },
  clock: { color: '#fff', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  signal: { display: 'flex', alignItems: 'center', gap: 5, color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: 600 },

  notice: { position: 'absolute', top: 54, left: 16, right: 120, maxWidth: 380, background: '#fff', color: '#000', fontSize: 13, lineHeight: 1.5, padding: '11px 14px', borderRadius: radius.sm, fontWeight: 500 },

  controls: { background: 'linear-gradient(0deg, #000 0%, #1a1817 100%)', borderTop: '1px solid #272523', padding: '16px 12px 22px', display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, flexShrink: 0 },
  ctrl: { background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7, minWidth: 68, padding: 0 },
  ctrlCircle: { width: 54, height: 54, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  ctrlOff: { background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.25)' },
  ctrlEnd: { background: '#fff', border: '3px solid #fff', boxShadow: '0 0 0 3px #000, 0 0 0 5px #fff' },
  ctrlLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 12, fontWeight: 600 },

  chat: { position: 'absolute', right: 0, bottom: 0, top: 28, width: 330, maxWidth: '100%', background: '#fff', borderLeft: `1px solid ${c.line}`, display: 'flex', flexDirection: 'column', zIndex: 20 },
  chatHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: `1px solid ${c.line}` },
  chatTitle: { fontSize: 15, fontWeight: 700, color: c.ink },
  chatClose: { background: 'none', border: 'none', cursor: 'pointer', color: c.muted, display: 'flex', padding: 4 },
  chatBody: { flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 },
  chatEmpty: { color: c.faint, fontSize: 13, textAlign: 'center', marginTop: 20 },
  bubble: { maxWidth: '82%', padding: '10px 13px', borderRadius: 14, fontSize: 14, lineHeight: 1.5 },
  mine: { background: c.ink, color: '#fff', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  theirs: { background: c.canvasAlt, color: c.body, alignSelf: 'flex-start', borderBottomLeftRadius: 4, border: `1px solid ${c.line}` },
  chatInputRow: { display: 'flex', gap: 8, padding: 12, borderTop: `1px solid ${c.line}` },
  chatInput: { flex: 1, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '11px 13px', fontSize: 14, outline: 'none' },
  chatSend: { background: c.ink, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '0 14px', cursor: 'pointer', display: 'flex', alignItems: 'center' },
};

const en = {
  page: { minHeight: '100vh', background: 'linear-gradient(145deg, #000 0%, #1a1a1a 35%, #5c5c5c 72%, #b4b4b4 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { background: '#fff', borderRadius: radius.xl, padding: '30px 26px', width: '100%', maxWidth: 400, textAlign: 'center', boxShadow: '0 24px 60px rgba(0,0,0,0.3)' },
  icon: { width: 60, height: 60, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3734, #000)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' },
  title: { margin: 0, fontSize: 23, fontWeight: 800, color: c.ink, letterSpacing: '-0.02em' },
  meta: { margin: '6px 0 0', fontSize: 14, color: c.muted },
  note: { fontSize: 14, color: c.muted, lineHeight: 1.6, margin: '0 0 22px' },
  primary: { width: '100%', background: grad.inkDown, color: '#fff', border: '1px solid #000', borderRadius: radius.sm, padding: '15px', fontSize: 15, fontWeight: 700, cursor: 'pointer', marginBottom: 10 },
  secondary: { width: '100%', background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '14px', fontSize: 15, fontWeight: 700, cursor: 'pointer' },
};
