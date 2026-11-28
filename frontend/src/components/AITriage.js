import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Send, Mic, MicOff, Bot, User, AlertTriangle,
  CheckCircle, ChevronRight, Volume2, VolumeX, MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// ─── Browser speech synthesis (free, no API key) ─────────────────────────────
function speak(text, onEnd) {
  if (!window.speechSynthesis) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 0.95;
  utter.pitch = 1;
  utter.volume = 1;
  // Prefer a clear English voice if available
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.find((v) =>
    v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Enhanced'))
  ) || voices.find((v) => v.lang.startsWith('en')) || voices[0];
  if (preferred) utter.voice = preferred;
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utter);
}

function stopSpeaking() {
  window.speechSynthesis?.cancel();
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function AITriage({ onComplete }) {
  const { API } = useAuth();

  // 'choose' | 'chat'
  const [mode, setMode] = useState('choose'); // 'voice' or 'type' — set on start screen
  const [started, setStarted] = useState(false);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [summary, setSummary] = useState(null);
  const [isEmergency, setIsEmergency] = useState(false);

  // Voice input
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const recognitionRef = useRef(null);

  // AI speaking (TTS)
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true); // user can toggle off

  const bottomRef = useRef(null);

  // ── Voice recognition setup ───────────────────────────────────────────────
  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    setVoiceSupported(true);
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setInput(transcript);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
  }, []);

  // ── Load voices (Chrome needs a tick) ────────────────────────────────────
  useEffect(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices(); // trigger load
      window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
    }
  }, []);

  // ── Auto-scroll ───────────────────────────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // ── Speak AI message ──────────────────────────────────────────────────────
  const speakAI = useCallback((text) => {
    if (!ttsEnabled) return;
    // Strip the SUMMARY block from spoken text
    const clean = text.replace(/SUMMARY:[\s\S]*/i, '').trim();
    if (!clean) return;
    setAiSpeaking(true);
    speak(clean, () => setAiSpeaking(false));
  }, [ttsEnabled]);

  // ── Send conversation to AI ───────────────────────────────────────────────
  const sendToAI = useCallback(async (history) => {
    setLoading(true);
    try {
      const { data } = await axios.post(`${API}/ai/triage`, { messages: history });
      const reply = data.reply;

      if (reply.startsWith('EMERGENCY:')) {
        const msg = reply.replace('EMERGENCY:', '').trim();
        setMessages((p) => [...p, { role: 'assistant', content: msg }]);
        setIsEmergency(true);
        speakAI('Your symptoms sound serious. Please call emergency services immediately.');
        return;
      }

      const assistantMsg = { role: 'assistant', content: reply };
      setMessages((p) => [...p, assistantMsg]);
      speakAI(reply);

      if (data.done || reply.includes('SUMMARY:')) {
        setDone(true);
        extractSummary([...history, assistantMsg]);
      }
    } catch {
      const fallback = "I'm having a little trouble right now. Please type your symptoms and I'll pass them to your doctor.";
      setMessages((p) => [...p, { role: 'assistant', content: fallback }]);
      speakAI(fallback);
    } finally {
      setLoading(false);
    }
  }, [API, speakAI]);

  const extractSummary = async (history) => {
    try {
      const { data } = await axios.post(`${API}/ai/summarize`, { messages: history });
      setSummary(data);
    } catch {
      const summaryMsg = history.find((m) => m.content.includes('SUMMARY:'));
      setSummary({
        summary: summaryMsg?.content.split('SUMMARY:')[1]?.trim() || '',
        triageLevel: 'routine',
      });
    }
  };

  // ── Start ─────────────────────────────────────────────────────────────────
  const start = async (chosenMode) => {
    setMode(chosenMode);
    setStarted(true);
    setTtsEnabled(chosenMode === 'voice'); // auto-enable TTS in voice mode
    await sendToAI([]);
  };

  // ── Send a user message ───────────────────────────────────────────────────
  const send = async () => {
    const text = input.trim();
    if (!text || loading || done) return;
    stopSpeaking();
    setAiSpeaking(false);
    const userMsg = { role: 'user', content: text };
    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInput('');
    await sendToAI(newHistory);
  };

  // ── Mic toggle ────────────────────────────────────────────────────────────
  const toggleMic = () => {
    if (!recognitionRef.current) return;
    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      stopSpeaking(); // stop AI speaking before patient talks
      setAiSpeaking(false);
      recognitionRef.current.start();
      setListening(true);
    }
  };

  // Auto-send when mic captures speech in voice mode
  useEffect(() => {
    if (mode === 'voice' && input && !listening && !loading) {
      const timer = setTimeout(() => send(), 400);
      return () => clearTimeout(timer);
    }
  }, [input, listening, mode, loading]);

  // ── Proceed to booking ────────────────────────────────────────────────────
  const proceed = () => {
    stopSpeaking();
    onComplete?.({
      symptoms: summary?.symptoms || messages.filter((m) => m.role === 'user').map((m) => m.content).join('. '),
      summary: summary?.summary || '',
      triageLevel: summary?.triageLevel || 'routine',
      chiefComplaint: summary?.chiefComplaint || '',
      redFlags: summary?.redFlags || '',
      character: summary?.character || '',
      duration: summary?.duration || '',
      aggravatingFactors: summary?.aggravatingFactors || '',
      relievingFactors: summary?.relievingFactors || '',
      impactOnLife: summary?.impactOnLife || '',
      conversationHistory: messages,
    });
  };

  // ── Emergency ─────────────────────────────────────────────────────────────
  if (isEmergency) {
    return (
      <div style={s.emergencyBox}>
        <div style={s.emergencyIconWrap}><AlertTriangle size={36} color="#131211" /></div>
        <h2 style={s.emergencyTitle}>Seek immediate care</h2>
        <div style={s.emergencyBody}>
          {messages[messages.length - 1]?.content}
        </div>
        <div style={s.emergencyCallout}>
          Call 999 · 112 · or your local emergency number now
        </div>
      </div>
    );
  }

  // ── Start screen — choose mode ────────────────────────────────────────────
  if (!started) {
    return (
      <div style={s.chooseScreen}>
        <div style={s.chooseAvatar}><Bot size={34} color="#fff" /></div>
        <h2 style={s.chooseTitle}>Speak with our AI health assistant</h2>
        <p style={s.chooseDesc}>
          Before seeing your doctor, our AI will ask you questions about your symptoms and prepare a summary. Choose how you would like to communicate.
        </p>

        <div style={s.modeCards}>
          <button style={s.modeCard} onClick={() => start('voice')} disabled={!voiceSupported}>
            <div style={s.modeIcon}><Mic size={28} color="#131211" /></div>
            <div style={s.modeLabel}>Speak</div>
            <div style={s.modeDesc}>
              {voiceSupported
                ? 'The AI will ask questions aloud and listen to your spoken answers'
                : 'Voice not supported in this browser'}
            </div>
            {!voiceSupported && <div style={s.unsupportedNote}>Use Chrome or Edge for voice</div>}
          </button>

          <button style={s.modeCard} onClick={() => start('type')}>
            <div style={s.modeIcon}><MessageSquare size={28} color="#3a3734" /></div>
            <div style={s.modeLabel}>Type</div>
            <div style={s.modeDesc}>Read the AI's questions and type your answers at your own pace</div>
          </button>
        </div>

        <p style={s.chooseNote}>Takes about 2–3 minutes · Your answers go directly to your doctor</p>
      </div>
    );
  }

  // ── Assessment complete ───────────────────────────────────────────────────
  if (done && summary) {
    return (
      <div style={s.summaryScreen}>
        <div style={s.summaryAvatar}><CheckCircle size={28} color="#fff" /></div>
        <h2 style={s.summaryTitle}>Assessment complete</h2>
        <p style={s.summarySubtitle}>This summary will be sent to your doctor before your appointment.</p>

        <div style={s.summaryCard}>
          {summary.chiefComplaint && <SRow label="Main concern" value={summary.chiefComplaint} />}
          {summary.duration && <SRow label="How long" value={summary.duration} />}
          {summary.character && <SRow label="Nature of symptom" value={summary.character} />}
          {summary.aggravatingFactors && <SRow label="Makes it worse" value={summary.aggravatingFactors} />}
          {summary.relievingFactors && <SRow label="Makes it better" value={summary.relievingFactors} />}
          {summary.associatedSymptoms && <SRow label="Other symptoms" value={summary.associatedSymptoms} />}
          {summary.impactOnLife && <SRow label="Impact on daily life" value={summary.impactOnLife} />}
          {summary.redFlags && <SRow label="Concerns noted" value={summary.redFlags} highlight />}
          <SRow
            label="Priority level"
            value={summary.triageLevel === 'urgent' ? 'Priority — prompt review needed' : summary.triageLevel === 'emergency' ? 'Emergency' : 'Routine appointment'}
            highlight={summary.triageLevel !== 'routine'}
          />
        </div>

        {summary.summary && (
          <div style={s.doctorNote}>
            <div style={s.doctorNoteLabel}>Doctor's briefing</div>
            <p style={s.doctorNoteText}>{summary.summary}</p>
          </div>
        )}

        <button style={s.proceedBtn} onClick={proceed}>
          Continue to book your appointment <ChevronRight size={18} />
        </button>
      </div>
    );
  }

  // ── Chat ──────────────────────────────────────────────────────────────────
  const isVoiceMode = mode === 'voice';

  return (
    <div style={s.chatWrap}>
      {/* Header */}
      <div style={s.chatHeader}>
        <div style={s.chatAvatarWrap}>
          <div style={s.chatAvatar}><Bot size={18} color="#fff" /></div>
          {aiSpeaking && <div style={s.speakingRing} />}
        </div>
        <div style={s.chatHeaderText}>
          <div style={s.chatHeaderName}>AI Health Assistant</div>
          <div style={s.chatHeaderSub}>
            {listening ? 'Listening...' : aiSpeaking ? 'Speaking...' : isVoiceMode ? 'Voice mode' : 'Text mode'}
          </div>
        </div>
        {/* TTS toggle — only show in type mode so user can optionally hear the AI */}
        {!isVoiceMode && (
          <button
            style={s.ttsToggle}
            onClick={() => { setTtsEnabled((v) => !v); if (ttsEnabled) stopSpeaking(); }}
            title={ttsEnabled ? 'Mute AI voice' : 'Unmute AI voice'}
          >
            {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        )}
      </div>

      {/* Messages */}
      <div style={s.messages}>
        {messages.map((msg, i) => (
          <div key={i} style={{ ...s.msgRow, ...(msg.role === 'user' ? s.msgRowUser : s.msgRowAI) }}>
            {msg.role === 'assistant' && (
              <div style={s.msgAvatarAI}><Bot size={13} color="#fff" /></div>
            )}
            <div style={{ ...s.bubble, ...(msg.role === 'user' ? s.userBubble : s.aiBubble) }}>
              {/* Strip the SUMMARY block from displayed content */}
              {msg.content.includes('SUMMARY:')
                ? msg.content.split('SUMMARY:')[0].trim()
                : msg.content}
            </div>
            {msg.role === 'user' && (
              <div style={s.msgAvatarUser}><User size={13} color="#fff" /></div>
            )}
          </div>
        ))}

        {loading && (
          <div style={s.msgRow}>
            <div style={s.msgAvatarAI}><Bot size={13} color="#fff" /></div>
            <div style={s.typingBubble}>
              <span style={s.dot} />
              <span style={{ ...s.dot, animationDelay: '0.2s' }} />
              <span style={{ ...s.dot, animationDelay: '0.4s' }} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      {isVoiceMode ? (
        // Voice mode — big central mic button
        <div style={s.voiceInputArea}>
          <div style={s.voiceHint}>
            {listening ? 'Listening — speak your answer' : aiSpeaking ? 'Please wait while I finish speaking' : 'Tap the microphone to answer'}
          </div>
          <button
            style={{ ...s.bigMicBtn, ...(listening ? s.bigMicBtnActive : {}) }}
            onClick={toggleMic}
            disabled={loading || aiSpeaking || done}
          >
            {listening ? <MicOff size={32} /> : <Mic size={32} />}
          </button>
          <div style={s.voiceOrType}>
            or <button style={s.switchModeBtn} onClick={() => setMode('type')}>switch to typing</button>
          </div>
          {/* Show what was heard */}
          {input && !listening && (
            <div style={s.heardBox}>
              <span style={s.heardLabel}>Heard:</span> {input}
            </div>
          )}
        </div>
      ) : (
        // Type mode — text input + optional mic
        <div style={s.typeInputArea}>
          <input
            style={s.textInput}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Type your answer here..."
            disabled={done || loading}
            autoFocus
          />
          {voiceSupported && (
            <button
              style={{ ...s.micBtn, ...(listening ? s.micBtnActive : {}) }}
              onClick={toggleMic}
              disabled={done || loading}
              title="Speak instead"
            >
              {listening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
          )}
          <button
            style={s.sendBtn}
            onClick={send}
            disabled={!input.trim() || loading || done}
          >
            <Send size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function SRow({ label, value, highlight }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid #f2f0ed', gap: 16 }}>
      <span style={{ fontSize: 13, color: '#6b6763', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: highlight ? '#131211' : '#1d1b1a', textAlign: 'right' }}>{value}</span>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = {
  // Choose mode screen
  chooseScreen: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 0 28px', textAlign: 'center' },
  chooseAvatar: { width: 68, height: 68, borderRadius: '50%', background: 'linear-gradient(145deg, #2e2c2a 0%, #000 55%, #1d1b1a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18, boxShadow: '0 6px 20px rgba(0,0,0,0.2)' },
  chooseTitle: { fontSize: 19, fontWeight: 800, color: '#1d1b1a', margin: '0 0 10px' },
  chooseDesc: { fontSize: 14, color: '#6b6763', lineHeight: 1.7, marginBottom: 24, maxWidth: 400 },
  modeCards: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, width: '100%', maxWidth: 420, marginBottom: 20 },
  modeCard: { background: '#fff', border: '2px solid #e2deda', borderRadius: 14, padding: '20px 16px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center', transition: 'all 0.15s' },
  modeIcon: { width: 54, height: 54, borderRadius: '50%', background: '#f2f0ed', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modeLabel: { fontWeight: 800, color: '#1d1b1a', fontSize: 16 },
  modeDesc: { fontSize: 12, color: '#6b6763', lineHeight: 1.5 },
  unsupportedNote: { fontSize: 11, color: '#131211', marginTop: 4 },
  chooseNote: { fontSize: 12, color: '#98938d' },

  // Emergency
  emergencyBox: { textAlign: 'center', padding: '20px 0' },
  emergencyIconWrap: { width: 68, height: 68, borderRadius: '50%', background: '#eae7e3', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' },
  emergencyTitle: { fontSize: 20, fontWeight: 800, color: '#131211', marginBottom: 12 },
  emergencyBody: { background: '#eae7e3', borderRadius: 10, padding: '14px 16px', marginBottom: 16, color: '#131211', fontSize: 14, lineHeight: 1.7 },
  emergencyCallout: { fontWeight: 800, fontSize: 16, color: '#131211' },

  // Chat wrapper
  chatWrap: { display: 'flex', flexDirection: 'column', minHeight: 420 },
  chatHeader: { display: 'flex', alignItems: 'center', gap: 12, padding: '0 0 14px', borderBottom: '1px solid #f2f0ed', marginBottom: 4, position: 'relative' },
  chatAvatarWrap: { position: 'relative', flexShrink: 0 },
  chatAvatar: { width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(145deg, #2e2c2a 0%, #000 55%, #1d1b1a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  speakingRing: { position: 'absolute', inset: -3, borderRadius: '50%', border: '2px solid #3a3734', animation: 'spin 1.5s linear infinite', opacity: 0.6 },
  chatHeaderText: { flex: 1 },
  chatHeaderName: { fontWeight: 700, color: '#1d1b1a', fontSize: 14 },
  chatHeaderSub: { fontSize: 12, color: '#98938d' },
  ttsToggle: { background: 'none', border: '1px solid #e2deda', borderRadius: 7, padding: '6px', cursor: 'pointer', color: '#6b6763', display: 'flex', alignItems: 'center' },

  // Messages
  messages: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0 12px', minHeight: 260, maxHeight: 380 },
  msgRow: { display: 'flex', alignItems: 'flex-end', gap: 8 },
  msgRowAI: { flexDirection: 'row' },
  msgRowUser: { flexDirection: 'row-reverse' },
  msgAvatarAI: { width: 26, height: 26, borderRadius: '50%', background: 'linear-gradient(145deg, #2e2c2a 0%, #000 55%, #1d1b1a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  msgAvatarUser: { width: 26, height: 26, borderRadius: '50%', background: '#4a4744', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  bubble: { maxWidth: '80%', padding: '11px 14px', borderRadius: 16, fontSize: 14, lineHeight: 1.65 },
  aiBubble: { background: '#f2f0ed', color: '#1d1b1a', borderBottomLeftRadius: 4 },
  userBubble: { background: '#131211', color: '#fff', borderBottomRightRadius: 4 },
  typingBubble: { background: '#f2f0ed', borderRadius: 16, padding: '12px 16px', display: 'flex', gap: 5, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: '50%', background: '#98938d', display: 'inline-block', animation: 'bounce 1.2s infinite ease-in-out' },

  // Voice input
  voiceInputArea: { paddingTop: 16, borderTop: '1px solid #f2f0ed', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 },
  voiceHint: { fontSize: 13, color: '#6b6763', textAlign: 'center' },
  bigMicBtn: { width: 80, height: 80, borderRadius: '50%', border: 'none', background: 'linear-gradient(145deg, #2e2c2a 0%, #000 55%, #1d1b1a 100%)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 20px rgba(0,0,0,0.3)', transition: 'all 0.15s' },
  bigMicBtnActive: { background: 'linear-gradient(145deg, #6b6763 0%, #1d1b1a 60%, #000 100%)', boxShadow: '0 6px 24px rgba(0,0,0,0.4)', transform: 'scale(1.07)' },
  voiceOrType: { fontSize: 12, color: '#98938d' },
  switchModeBtn: { background: 'none', border: 'none', color: '#131211', fontSize: 12, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' },
  heardBox: { background: '#f7f5f3', border: '1px solid #e2deda', borderRadius: 8, padding: '8px 14px', fontSize: 13, color: '#1d1b1a', maxWidth: 300, textAlign: 'center' },
  heardLabel: { fontWeight: 600, color: '#2e2c2a', marginRight: 4 },

  // Type input
  typeInputArea: { display: 'flex', gap: 8, paddingTop: 12, borderTop: '1px solid #f2f0ed' },
  textInput: { flex: 1, padding: '11px 14px', borderRadius: 10, border: '1.5px solid #e2deda', fontSize: 14, outline: 'none', background: '#fff' },
  micBtn: { width: 42, height: 42, borderRadius: 10, border: '1.5px solid #e2deda', background: '#faf9f7', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4a4744', flexShrink: 0 },
  micBtnActive: { background: '#eae7e3', borderColor: '#c7c2bc', color: '#131211' },
  sendBtn: { width: 42, height: 42, borderRadius: 10, background: '#131211', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 },

  // Summary
  summaryScreen: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0 24px' },
  summaryAvatar: { width: 60, height: 60, borderRadius: '50%', background: '#131211', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  summaryTitle: { fontSize: 19, fontWeight: 800, color: '#1d1b1a', margin: '0 0 6px' },
  summarySubtitle: { color: '#6b6763', fontSize: 14, marginBottom: 20, textAlign: 'center' },
  summaryCard: { background: '#faf9f7', border: '1px solid #e2deda', borderRadius: 12, padding: '4px 16px', width: '100%', maxWidth: 440, marginBottom: 16 },
  doctorNote: { background: '#f7f5f3', border: '1px solid #e2deda', borderRadius: 10, padding: '14px 16px', width: '100%', maxWidth: 440, marginBottom: 24 },
  doctorNoteLabel: { fontSize: 11, fontWeight: 700, color: '#2e2c2a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 },
  doctorNoteText: { fontSize: 14, color: '#1d1b1a', lineHeight: 1.6, margin: 0 },
  proceedBtn: { background: 'linear-gradient(145deg, #2e2c2a 0%, #000 55%, #1d1b1a 100%)', color: '#fff', border: 'none', borderRadius: 10, padding: '14px 28px', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 },
};
