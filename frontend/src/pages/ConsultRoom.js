import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { useConnectionQuality } from '../hooks/useConnectionQuality';
import { saveMessageOffline, getPendingMessages, markMessageSynced } from '../services/offline';
import PrescriptionForm from '../components/PrescriptionForm';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';

export default function ConsultRoom() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user, token, API } = useAuth();
  const navigate = useNavigate();
  const quality = useConnectionQuality();

  const [consultation, setConsultation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [mode, setMode] = useState('video'); // video | voice | text
  const [status, setStatus] = useState('connecting');
  const [showPrescription, setShowPrescription] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const socketRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // ─── Load consultation ────────────────────────────────────────────────────
  useEffect(() => {
    if (id === 'new') {
      createConsultation();
    } else {
      loadConsultation();
    }
  }, [id]);

  const createConsultation = async () => {
    try {
      const symptoms = sessionStorage.getItem('symptoms') || '';
      const res = await axios.post(`${API}/consultations`, { symptoms });
      setConsultation(res.data);
      setMessages(res.data.Messages || []);
      navigate(`/consult/${res.data.id}`, { replace: true });
    } catch (err) {
      alert('Could not start consultation: ' + (err.response?.data?.error || err.message));
    }
  };

  const loadConsultation = async () => {
    try {
      const res = await axios.get(`${API}/consultations/${id}`);
      setConsultation(res.data);
      setMessages(res.data.Messages || []);
    } catch (err) {
      console.error(err);
    }
  };

  // ─── Connection quality → mode ────────────────────────────────────────────
  useEffect(() => {
    if (quality === 'good') setMode('video');
    else if (quality === 'poor') setMode('voice');
    else setMode('text');
  }, [quality]);

  // ─── Mode → update server ─────────────────────────────────────────────────
  useEffect(() => {
    if (consultation?.id) {
      axios.patch(`${API}/consultations/${consultation.id}`, { mode }).catch(() => {});
      socketRef.current?.emit('connection-quality', { roomId: consultation.roomId, quality });
    }
  }, [mode, consultation]);

  // ─── Socket setup ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!consultation) return;
    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;

    socket.emit('join-room', { roomId: consultation.roomId });

    socket.on('peer-joined', () => {
      setStatus('connected');
      startCall();
    });

    socket.on('webrtc-offer', async ({ offer }) => {
      await setupPeer(false);
      await peerRef.current.setRemoteDescription(offer);
      const answer = await peerRef.current.createAnswer();
      await peerRef.current.setLocalDescription(answer);
      socket.emit('webrtc-answer', { roomId: consultation.roomId, answer });
      setStatus('connected');
    });

    socket.on('webrtc-answer', async ({ answer }) => {
      await peerRef.current?.setRemoteDescription(answer);
    });

    socket.on('webrtc-ice', ({ candidate }) => {
      peerRef.current?.addIceCandidate(candidate).catch(() => {});
    });

    socket.on('new-message', (msg) => {
      setMessages((prev) => [...prev, msg]);
      markMessageSynced(msg.offlineId);
    });

    socket.on('peer-typing', () => {
      setPeerTyping(true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => setPeerTyping(false), 2000);
    });

    socket.on('peer-quality-changed', ({ quality: peerQ }) => {
      if (peerQ === 'offline' || peerQ === 'poor') setMode((m) => m === 'video' ? 'voice' : m);
    });

    return () => {
      socket.disconnect();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
    };
  }, [consultation, token]);

  // ─── Sync offline messages ─────────────────────────────────────────────────
  useEffect(() => {
    const syncPending = async () => {
      const pending = await getPendingMessages();
      pending.forEach((msg) => {
        socketRef.current?.emit('send-message', msg);
      });
    };
    window.addEventListener('online', syncPending);
    return () => window.removeEventListener('online', syncPending);
  }, []);

  // ─── Auto-scroll ───────────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ─── WebRTC helpers ────────────────────────────────────────────────────────
  const setupPeer = async (isInitiator) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    peerRef.current = pc;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current));
    }

    pc.ontrack = (e) => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = e.streams[0];
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        socketRef.current?.emit('webrtc-ice', { roomId: consultation.roomId, candidate: e.candidate });
      }
    };

    return pc;
  };

  const startCall = useCallback(async () => {
    if (mode === 'text') return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: mode === 'video',
        audio: true,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = await setupPeer(true);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit('webrtc-offer', { roomId: consultation.roomId, offer });
    } catch (err) {
      console.error('Media error:', err);
      setMode('text');
    }
  }, [mode, consultation]);

  // ─── Send message ──────────────────────────────────────────────────────────
  const sendMessage = async () => {
    if (!text.trim()) return;
    const offlineId = `${Date.now()}-${Math.random()}`;
    const msg = { consultationId: consultation.id, content: text.trim(), type: 'text', offlineId };

    setMessages((prev) => [...prev, { ...msg, senderId: user.id, createdAt: new Date().toISOString(), pending: true }]);
    setText('');

    if (!navigator.onLine) {
      await saveMessageOffline(msg);
    } else {
      socketRef.current?.emit('send-message', msg);
    }
  };

  const handleTyping = (e) => {
    setText(e.target.value);
    socketRef.current?.emit('typing', { roomId: consultation?.roomId });
  };

  const endConsultation = async () => {
    await axios.patch(`${API}/consultations/${consultation.id}`, { status: 'completed' }).catch(() => {});
    navigate('/dashboard');
  };

  if (!consultation) return <LoadingScreen text={t('connecting')} />;

  const isDoctor = ['doctor', 'nurse', 'health_worker'].includes(user?.role);
  const other = isDoctor ? consultation.patient : consultation.doctor;

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div>
          <div style={styles.headerName}>{isDoctor ? '🧑 ' : '👨‍⚕️ Dr. '}{other?.name}</div>
          <div style={styles.modeTag}>
            {mode === 'video' && '📹 Video'}
            {mode === 'voice' && '📞 Voice'}
            {mode === 'text' && '💬 Text'}
            {' · '}
            {quality === 'good' ? '🟢 Good signal' : quality === 'poor' ? '🟡 Weak signal' : '🔴 Offline'}
          </div>
        </div>
        <button style={styles.endBtn} onClick={endConsultation}>{t('endCall')}</button>
      </div>

      {/* Quality degradation notice */}
      {quality !== 'good' && (
        <div style={styles.qualityBanner}>
          {quality === 'poor' ? `⚠️ ${t('switchToVoice')}` : `⚠️ ${t('switchToText')}`}
        </div>
      )}

      {/* Offline notice */}
      {isOffline && <div style={styles.offlineBanner}>📵 {t('offlineMode')}</div>}

      {/* Video */}
      {mode === 'video' && (
        <div style={styles.videoArea}>
          <video ref={remoteVideoRef} autoPlay playsInline style={styles.remoteVideo} />
          <video ref={localVideoRef} autoPlay playsInline muted style={styles.localVideo} />
          {status === 'connecting' && (
            <div style={styles.waitingOverlay}>
              <div style={styles.spinner} />
              <p style={{ color: '#fff', marginTop: 16 }}>{t('waitingForDoctor')}</p>
            </div>
          )}
        </div>
      )}

      {/* Voice only */}
      {mode === 'voice' && (
        <div style={styles.voiceArea}>
          <div style={styles.avatarCircle}>{isDoctor ? '🧑' : '👨‍⚕️'}</div>
          <p style={{ color: '#fff', marginTop: 12, fontWeight: 600 }}>{other?.name}</p>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>📞 Voice call active</p>
          <audio ref={remoteVideoRef} autoPlay />
        </div>
      )}

      {/* Chat */}
      <div style={styles.chatArea}>
        <div style={styles.messages}>
          {messages.map((msg, i) => (
            <div
              key={msg.id || i}
              style={{ ...styles.bubble, ...(msg.senderId === user?.id ? styles.myBubble : styles.theirBubble) }}
            >
              <div style={styles.bubbleText}>{msg.content}</div>
              {msg.pending && <div style={styles.pendingDot}>sending...</div>}
            </div>
          ))}
          {peerTyping && <div style={styles.typingIndicator}>✍️ typing...</div>}
          <div ref={messagesEndRef} />
        </div>

        <div style={styles.inputRow}>
          <input
            style={styles.chatInput}
            value={text}
            onChange={handleTyping}
            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
            placeholder={t('sendMessage')}
          />
          <button style={styles.sendBtn} onClick={sendMessage}>➤</button>
        </div>
      </div>

      {/* Doctor tools */}
      {isDoctor && (
        <div style={styles.doctorTools}>
          <button style={styles.toolBtn} onClick={() => setShowPrescription(true)}>💊 {t('addPrescription')}</button>
        </div>
      )}

      {/* Prescription modal */}
      {showPrescription && (
        <PrescriptionForm
          consultationId={consultation.id}
          onClose={() => setShowPrescription(false)}
        />
      )}
    </div>
  );
}

function LoadingScreen({ text }) {
  return (
    <div style={{ minHeight: '100vh', background: '#1e293b', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 48, height: 48, border: '4px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
      <p style={{ color: '#fff', marginTop: 20, fontSize: 16 }}>{text}</p>
    </div>
  );
}

const styles = {
  page: { minHeight: '100vh', background: '#0f172a', display: 'flex', flexDirection: 'column' },
  header: { background: '#1e293b', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  headerName: { color: '#fff', fontWeight: 700, fontSize: 17 },
  modeTag: { color: 'rgba(255,255,255,0.6)', fontSize: 13, marginTop: 2 },
  endBtn: { background: '#dc2626', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', cursor: 'pointer', fontWeight: 700, fontSize: 14 },
  qualityBanner: { background: '#92400e', color: '#fef3c7', padding: '10px 20px', fontSize: 13 },
  offlineBanner: { background: '#fef3c7', color: '#92400e', padding: '10px 20px', fontSize: 13 },
  videoArea: { position: 'relative', background: '#000', height: 260, overflow: 'hidden' },
  remoteVideo: { width: '100%', height: '100%', objectFit: 'cover' },
  localVideo: { position: 'absolute', bottom: 12, right: 12, width: 90, height: 120, objectFit: 'cover', borderRadius: 10, border: '2px solid #fff' },
  waitingOverlay: { position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' },
  spinner: { width: 40, height: 40, border: '3px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' },
  voiceArea: { background: 'linear-gradient(135deg, #1e40af, #0d9488)', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 40 },
  avatarCircle: { width: 100, height: 100, background: 'rgba(255,255,255,0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 48 },
  chatArea: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  messages: { flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 },
  bubble: { maxWidth: '75%', padding: '10px 14px', borderRadius: 16, fontSize: 15 },
  myBubble: { background: '#1e40af', color: '#fff', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  theirBubble: { background: '#1e293b', color: '#e2e8f0', alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  bubbleText: {},
  pendingDot: { fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  typingIndicator: { color: 'rgba(255,255,255,0.5)', fontSize: 13 },
  inputRow: { display: 'flex', gap: 10, padding: '12px 16px', background: '#1e293b' },
  chatInput: { flex: 1, padding: '14px 16px', borderRadius: 12, border: 'none', background: '#334155', color: '#fff', fontSize: 15, outline: 'none' },
  sendBtn: { background: '#1e40af', color: '#fff', border: 'none', borderRadius: 12, padding: '14px 18px', cursor: 'pointer', fontSize: 18 },
  doctorTools: { background: '#1e293b', padding: '12px 16px', display: 'flex', gap: 10 },
  toolBtn: { background: '#0d9488', color: '#fff', border: 'none', borderRadius: 10, padding: '12px 20px', cursor: 'pointer', fontWeight: 600, fontSize: 14 },
};
