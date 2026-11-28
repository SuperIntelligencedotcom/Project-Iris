import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { Send, Mic, MicOff, Bot, User, AlertTriangle, CheckCircle, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AITriage({ onComplete }) {
  const { API } = useAuth();
  const [messages, setMessages] = useState([]); // [{role, content}]
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [summary, setSummary] = useState(null);
  const [isEmergency, setIsEmergency] = useState(false);
  const [listening, setListening] = useState(false);
  const [started, setStarted] = useState(false);
  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Speech recognition setup
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        setInput(transcript);
        setListening(false);
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recognitionRef.current = rec;
    }
  }, []);

  const startChat = async () => {
    setStarted(true);
    await sendToAI([]);
  };

  const sendToAI = async (history) => {
    setLoading(true);
    try {
      const { data } = await axios.post(`${API}/ai/triage`, { messages: history });

      if (data.reply.startsWith('EMERGENCY:')) {
        setIsEmergency(true);
        setMessages((prev) => [...prev, { role: 'assistant', content: data.reply.replace('EMERGENCY:', '').trim() }]);
        setLoading(false);
        return;
      }

      const assistantMsg = { role: 'assistant', content: data.reply };
      setMessages((prev) => [...prev, assistantMsg]);

      if (data.done || data.reply.includes('SUMMARY:')) {
        setDone(true);
        extractSummary([...history, assistantMsg]);
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'I\'m having trouble connecting. Please describe your symptoms in the box below and we\'ll pass them directly to your doctor.' }]);
    } finally {
      setLoading(false);
    }
  };

  const extractSummary = async (history) => {
    try {
      const { data } = await axios.post(`${API}/ai/summarize`, { messages: history });
      setSummary(data);
    } catch {
      // Extract from text if summarize fails
      const summaryMsg = history.find((m) => m.content.includes('SUMMARY:'));
      if (summaryMsg) {
        setSummary({ summary: summaryMsg.content.split('SUMMARY:')[1]?.trim(), triageLevel: 'routine' });
      }
    }
  };

  const send = async () => {
    if (!input.trim() || loading || done) return;
    const userMsg = { role: 'user', content: input.trim() };
    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInput('');
    await sendToAI(newHistory);
  };

  const toggleMic = () => {
    if (!recognitionRef.current) return;
    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      recognitionRef.current.start();
      setListening(true);
    }
  };

  const proceed = () => {
    if (onComplete) {
      onComplete({
        symptoms: summary?.symptoms || messages.filter((m) => m.role === 'user').map((m) => m.content).join('. '),
        summary: summary?.summary || '',
        triageLevel: summary?.triageLevel || 'routine',
        chiefComplaint: summary?.chiefComplaint || '',
        redFlags: summary?.redFlags || '',
        conversationHistory: messages,
      });
    }
  };

  // ── Emergency screen ──────────────────────────────────────────────────────
  if (isEmergency) {
    return (
      <div style={s.emergencyScreen}>
        <div style={s.emergencyIcon}><AlertTriangle size={40} color="#dc2626" /></div>
        <h2 style={s.emergencyTitle}>Seek immediate care</h2>
        <div style={s.emergencyMsg}>
          {messages[messages.length - 1]?.content}
        </div>
        <div style={s.emergencyNumber}>Call 999 · 112 · or your local emergency number now</div>
      </div>
    );
  }

  // ── Start screen ──────────────────────────────────────────────────────────
  if (!started) {
    return (
      <div style={s.startScreen}>
        <div style={s.aiAvatar}><Bot size={36} color="#fff" /></div>
        <h2 style={s.startTitle}>Talk to our AI health assistant first</h2>
        <p style={s.startDesc}>
          Before your doctor consultation, our AI will ask you a few questions about your symptoms. This helps the doctor understand your situation before you even speak.
        </p>
        <ul style={s.featureList}>
          <li style={s.featureItem}><CheckCircle size={16} color="#16a34a" /> Asks intelligent follow-up questions based on your answers</li>
          <li style={s.featureItem}><CheckCircle size={16} color="#16a34a" /> You can type or use your voice</li>
          <li style={s.featureItem}><CheckCircle size={16} color="#16a34a" /> Sends a summary directly to your doctor</li>
          <li style={s.featureItem}><CheckCircle size={16} color="#16a34a" /> Takes about 2–3 minutes</li>
        </ul>
        <button style={s.startBtn} onClick={startChat}>
          Start consultation <ChevronRight size={18} />
        </button>
      </div>
    );
  }

  // ── Summary complete ──────────────────────────────────────────────────────
  if (done && summary) {
    return (
      <div style={s.summaryScreen}>
        <div style={{ ...s.aiAvatar, background: '#16a34a' }}><CheckCircle size={28} color="#fff" /></div>
        <h2 style={s.summaryTitle}>Assessment complete</h2>
        <p style={s.summarySubtitle}>Here is what will be shared with your doctor:</p>

        <div style={s.summaryCard}>
          {summary.chiefComplaint && <SummaryRow label="Main concern" value={summary.chiefComplaint} />}
          {summary.duration && <SummaryRow label="Duration" value={summary.duration} />}
          {summary.severity && <SummaryRow label="Severity" value={`${summary.severity} / 10`} />}
          {summary.symptoms && <SummaryRow label="Symptoms" value={summary.symptoms} />}
          {summary.redFlags && <SummaryRow label="Red flags" value={summary.redFlags} highlight />}
          <SummaryRow
            label="Priority"
            value={summary.triageLevel?.charAt(0).toUpperCase() + summary.triageLevel?.slice(1) || 'Routine'}
            highlight={summary.triageLevel !== 'routine'}
          />
        </div>

        {summary.summary && (
          <div style={s.summaryNarrative}>
            <p style={s.summaryNarrativeLabel}>Doctor's briefing</p>
            <p style={s.summaryNarrativeText}>{summary.summary}</p>
          </div>
        )}

        <button style={s.proceedBtn} onClick={proceed}>
          Continue to book appointment <ChevronRight size={18} />
        </button>
      </div>
    );
  }

  // ── Chat ──────────────────────────────────────────────────────────────────
  return (
    <div style={s.chat}>
      <div style={s.chatHeader}>
        <div style={s.aiAvatarSmall}><Bot size={18} color="#fff" /></div>
        <div>
          <div style={s.chatHeaderName}>AI Health Assistant</div>
          <div style={s.chatHeaderSub}>Gathering information for your doctor</div>
        </div>
      </div>

      <div style={s.messages}>
        {messages.map((msg, i) => (
          <div key={i} style={{ ...s.msgRow, ...(msg.role === 'user' ? s.msgRowUser : s.msgRowAI) }}>
            {msg.role === 'assistant' && (
              <div style={s.msgAvatarSmall}><Bot size={14} color="#fff" /></div>
            )}
            <div style={{ ...s.bubble, ...(msg.role === 'user' ? s.userBubble : s.aiBubble) }}>
              {msg.content.replace('SUMMARY:', '').trim()}
            </div>
            {msg.role === 'user' && (
              <div style={s.msgAvatarUser}><User size={14} color="#fff" /></div>
            )}
          </div>
        ))}

        {loading && (
          <div style={s.msgRow}>
            <div style={s.msgAvatarSmall}><Bot size={14} color="#fff" /></div>
            <div style={s.typingBubble}>
              <span style={s.dot} /> <span style={{ ...s.dot, animationDelay: '0.2s' }} /> <span style={{ ...s.dot, animationDelay: '0.4s' }} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div style={s.inputRow}>
        <input
          style={s.input}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder={done ? 'Assessment complete' : 'Type your answer...'}
          disabled={done || loading}
          autoFocus
        />
        {recognitionRef.current && (
          <button
            style={{ ...s.micBtn, ...(listening ? s.micBtnActive : {}) }}
            onClick={toggleMic}
            disabled={done}
            title="Speak your answer"
          >
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button style={s.sendBtn} onClick={send} disabled={!input.trim() || loading || done}>
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}

function SummaryRow({ label, value, highlight }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #f1f5f9', gap: 12 }}>
      <span style={{ fontSize: 13, color: '#64748b', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: highlight ? '#dc2626' : '#1e293b', textAlign: 'right' }}>{value}</span>
    </div>
  );
}

const s = {
  // Start screen
  startScreen: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0 24px', textAlign: 'center' },
  aiAvatar: { width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20, boxShadow: '0 8px 24px rgba(30,58,95,0.25)' },
  startTitle: { fontSize: 20, fontWeight: 800, color: '#1e293b', margin: '0 0 10px' },
  startDesc: { fontSize: 14, color: '#64748b', lineHeight: 1.7, marginBottom: 20, maxWidth: 400 },
  featureList: { listStyle: 'none', padding: 0, margin: '0 0 28px', display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'stretch', maxWidth: 380 },
  featureItem: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#334155', textAlign: 'left' },
  startBtn: { background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', color: '#fff', border: 'none', borderRadius: 10, padding: '14px 28px', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 },

  // Emergency
  emergencyScreen: { textAlign: 'center', padding: '24px 0' },
  emergencyIcon: { margin: '0 auto 16px', width: 72, height: 72, borderRadius: '50%', background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  emergencyTitle: { fontSize: 20, fontWeight: 800, color: '#dc2626', marginBottom: 12 },
  emergencyMsg: { background: '#fee2e2', borderRadius: 10, padding: '16px', marginBottom: 16, color: '#7f1d1d', fontSize: 15, lineHeight: 1.6 },
  emergencyNumber: { fontWeight: 700, fontSize: 16, color: '#dc2626' },

  // Chat
  chat: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 400 },
  chatHeader: { display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0 16px', borderBottom: '1px solid #f1f5f9', marginBottom: 4 },
  aiAvatarSmall: { width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chatHeaderName: { fontWeight: 700, color: '#1e293b', fontSize: 14 },
  chatHeaderSub: { fontSize: 12, color: '#94a3b8' },
  messages: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 0 16px', minHeight: 320, maxHeight: 440 },
  msgRow: { display: 'flex', alignItems: 'flex-end', gap: 8 },
  msgRowUser: { flexDirection: 'row-reverse' },
  msgRowAI: { flexDirection: 'row' },
  msgAvatarSmall: { width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  msgAvatarUser: { width: 28, height: 28, borderRadius: '50%', background: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  bubble: { maxWidth: '78%', padding: '11px 14px', borderRadius: 16, fontSize: 14, lineHeight: 1.6 },
  aiBubble: { background: '#f1f5f9', color: '#1e293b', borderBottomLeftRadius: 4 },
  userBubble: { background: '#1e3a5f', color: '#fff', borderBottomRightRadius: 4 },
  typingBubble: { background: '#f1f5f9', borderRadius: 16, padding: '12px 16px', display: 'flex', gap: 5, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: '50%', background: '#94a3b8', display: 'inline-block', animation: 'bounce 1.2s infinite ease-in-out' },
  inputRow: { display: 'flex', gap: 8, paddingTop: 12, borderTop: '1px solid #f1f5f9', marginTop: 'auto' },
  input: { flex: 1, padding: '11px 14px', borderRadius: 10, border: '1.5px solid #e2e8f0', fontSize: 14, outline: 'none', background: '#fff' },
  micBtn: { width: 42, height: 42, borderRadius: 10, border: '1.5px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', flexShrink: 0 },
  micBtnActive: { background: '#fee2e2', borderColor: '#fca5a5', color: '#dc2626' },
  sendBtn: { width: 42, height: 42, borderRadius: 10, background: '#1e3a5f', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 },

  // Summary
  summaryScreen: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0 24px' },
  summaryTitle: { fontSize: 20, fontWeight: 800, color: '#1e293b', margin: '16px 0 6px' },
  summarySubtitle: { color: '#64748b', fontSize: 14, marginBottom: 20 },
  summaryCard: { background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '4px 16px', width: '100%', maxWidth: 440, marginBottom: 16 },
  summaryNarrative: { background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '14px 16px', width: '100%', maxWidth: 440, marginBottom: 24 },
  summaryNarrativeLabel: { fontSize: 11, fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 6px' },
  summaryNarrativeText: { fontSize: 14, color: '#1e293b', lineHeight: 1.6, margin: 0 },
  proceedBtn: { background: 'linear-gradient(135deg, #1e3a5f, #0d9488)', color: '#fff', border: 'none', borderRadius: 10, padding: '14px 28px', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 },
};
