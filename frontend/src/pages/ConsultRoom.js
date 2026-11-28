import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { io } from 'socket.io-client';
import { Send, PhoneOff, Mic, MicOff, Video, VideoOff, Paperclip, FileText, X, Signal, SignalLow, SignalZero } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConnectionQuality } from '../hooks/useConnectionQuality';
import { saveMessageOffline, markMessageSynced } from '../services/offline';
import PrescriptionForm from '../components/PrescriptionForm';
import ReferralForm from '../components/ReferralForm';
import ClinicalAssessment from '../components/ClinicalAssessment';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5001';

export default function ConsultRoom() {
  const { id } = useParams();
  const { user, token, API } = useAuth();
  const navigate = useNavigate();
  const quality = useConnectionQuality();

  const [consultation, setConsultation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [mode, setMode] = useState('video');
  const [status, setStatus] = useState('waiting');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [peerTyping, setPeerTyping] = useState(false);
  const [panel, setPanel] = useState(null); // 'prescription' | 'referral' | 'assessment' | 'history'
  const [patientHistory, setPatientHistory] = useState(null);

  const socketRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingRef = useRef(null);
  const fileInputRef = useRef(null);
  // Socket handlers stay mounted for the whole call. These refs let them use
  // the latest callbacks without reconnecting every time the mode changes.
  const startCallRef = useRef(null);
  const setupPeerRef = useRef(null);

  const isDoctor = ['doctor','nurse','health_worker'].includes(user?.role);

  // ─── Load consultation ────────────────────────────────────────────────────
  const loadPatientHistory = useCallback(async (patientId) => {
    try {
      const { data } = await axios.get(`${API}/patients/${patientId}/full-history`);
      setPatientHistory(data);
    } catch {}
  }, [API]);

  const loadOrCreate = useCallback(async () => {
    try {
      // id may be a roomId (UUID from appointment) or a consultation id
      let res;
      try {
        res = await axios.get(`${API}/consultations/${id}`);
      } catch {
        // Try to find appointment by roomId and create consultation
        const apptRes = await axios.get(`${API}/appointments`);
        const appt = apptRes.data.find((a) => a.roomId === id || a.id === id);
        if (!appt) return navigate('/appointments');
        res = await axios.post(`${API}/consultations`, {
          appointmentId: appt.id,
          patientId: appt.patientId,
          doctorId: appt.doctorId,
          symptoms: appt.symptoms,
          roomId: appt.roomId || id,
        });
      }
      setConsultation(res.data);
      setMessages(res.data.Messages || []);
      if (isDoctor && res.data.patientId) loadPatientHistory(res.data.patientId);
    } catch (err) {
      console.error(err);
      navigate('/appointments');
    }
  }, [API, id, navigate, isDoctor, loadPatientHistory]);

  useEffect(() => { loadOrCreate(); }, [loadOrCreate]);

  // ─── Connection quality → mode ────────────────────────────────────────────
  useEffect(() => {
    if (quality === 'good') setMode('video');
    else if (quality === 'poor') setMode('voice');
    else setMode('text');
  }, [quality]);

  // ─── Socket setup ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!consultation) return;
    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;

    socket.emit('join-room', { roomId: consultation.roomId || id });

    socket.on('peer-joined', () => { setStatus('connected'); startCallRef.current?.(); });
    socket.on('webrtc-offer', async ({ offer }) => {
      await setupPeerRef.current?.();
      await peerRef.current.setRemoteDescription(offer);
      const answer = await peerRef.current.createAnswer();
      await peerRef.current.setLocalDescription(answer);
      socket.emit('webrtc-answer', { roomId: consultation.roomId || id, answer });
      setStatus('connected');
    });
    socket.on('webrtc-answer', async ({ answer }) => { await peerRef.current?.setRemoteDescription(answer); });
    socket.on('webrtc-ice', ({ candidate }) => { peerRef.current?.addIceCandidate(candidate).catch(() => {}); });
    socket.on('new-message', (msg) => { setMessages((p) => [...p, msg]); markMessageSynced(msg.offlineId); });
    socket.on('peer-typing', () => { setPeerTyping(true); clearTimeout(typingRef.current); typingRef.current = setTimeout(() => setPeerTyping(false), 2000); });
    socket.on('peer-quality-changed', ({ quality: q }) => { if (q !== 'good') setMode((m) => m === 'video' ? 'voice' : m); });

    return () => { socket.disconnect(); localStreamRef.current?.getTracks().forEach((t) => t.stop()); peerRef.current?.close(); };
  }, [consultation, token, id]);

  useEffect(() => { messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' }); }, [messages]);

  const setupPeer = useCallback(async () => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    peerRef.current = pc;
    if (localStreamRef.current) localStreamRef.current.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current));
    pc.ontrack = (e) => { if (remoteVideoRef.current) remoteVideoRef.current.srcObject = e.streams[0]; };
    pc.onicecandidate = (e) => { if (e.candidate) socketRef.current?.emit('webrtc-ice', { roomId: consultation.roomId || id, candidate: e.candidate }); };
    return pc;
  }, [consultation, id]);

  const startCall = useCallback(async () => {
    if (mode === 'text') return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: mode === 'video' && camOn, audio: micOn });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      const pc = await setupPeer();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit('webrtc-offer', { roomId: consultation.roomId || id, offer });
    } catch { setMode('text'); }
  }, [mode, camOn, micOn, consultation, id, setupPeer]);

  useEffect(() => {
    startCallRef.current = startCall;
    setupPeerRef.current = setupPeer;
  }, [startCall, setupPeer]);

  const toggleMic = () => {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !t.enabled; });
    setMicOn((v) => !v);
  };

  const toggleCam = () => {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; });
    setCamOn((v) => !v);
  };

  const sendMessage = async (content = text.trim(), type = 'text') => {
    if (!content) return;
    const offlineId = `${Date.now()}-${Math.random()}`;
    const msg = { consultationId: consultation.id, content, type, offlineId };
    setMessages((p) => [...p, { ...msg, senderId: user.id, createdAt: new Date().toISOString(), pending: true }]);
    setText('');
    if (!navigator.onLine) { await saveMessageOffline(msg); }
    else { socketRef.current?.emit('send-message', msg); }
  };

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('consultationId', consultation.id);
    try {
      const { data } = await axios.post(`${API}/consultations/${consultation.id}/upload`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      sendMessage(data.fileUrl, 'file');
    } catch {}
  };

  const endConsultation = async () => {
    await axios.patch(`${API}/consultations/${consultation.id}`, { status: 'completed' }).catch(() => {});
    navigate(isDoctor ? '/appointments' : '/appointments');
  };

  if (!consultation) {
    return (
      <div style={s.loadingScreen}>
        <div style={s.spinner} />
        <p style={s.loadingText}>Connecting to consultation...</p>
      </div>
    );
  }

  const other = isDoctor ? consultation.patient : consultation.doctor;
  const QualityIcon = quality === 'good' ? Signal : quality === 'poor' ? SignalLow : SignalZero;
  const qualityColor = quality === 'good' ? '#131211' : quality === 'poor' ? '#4a4744' : '#131211';

  return (
    <div style={s.page}>
      {/* Header */}
      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.peerAvatar}>{other?.name?.[0]?.toUpperCase()}</div>
          <div>
            <div style={s.peerName}>{isDoctor ? '' : 'Dr. '}{other?.name}</div>
            <div style={s.modeInfo}>
              <QualityIcon size={13} strokeWidth={2.2} color={qualityColor} style={{ verticalAlign: '-2px', marginRight: 4 }} />
              {mode === 'video' ? 'Video' : mode === 'voice' ? 'Voice' : 'Text chat'}
              {quality !== 'good' && <span style={{ color: '#98938d', marginLeft: 6 }}>{quality === 'poor' ? '· Weak signal' : '· Offline'}</span>}
            </div>
          </div>
        </div>
        <div style={s.headerActions}>
          {isDoctor && (
            <>
              <HeaderBtn label="Notes" active={panel === 'assessment'} onClick={() => setPanel(panel === 'assessment' ? null : 'assessment')} />
              <HeaderBtn label="Prescribe" active={panel === 'prescription'} onClick={() => setPanel(panel === 'prescription' ? null : 'prescription')} />
              <HeaderBtn label="Refer" active={panel === 'referral'} onClick={() => setPanel(panel === 'referral' ? null : 'referral')} />
              <HeaderBtn label="History" active={panel === 'history'} onClick={() => setPanel(panel === 'history' ? null : 'history')} />
            </>
          )}
          <button style={s.endBtn} onClick={endConsultation}><PhoneOff size={16} /> End</button>
        </div>
      </div>

      {/* Quality degradation banner */}
      {quality !== 'good' && (
        <div style={{ background: '#fff', padding: '10px 20px', fontSize: 13, fontWeight: 500, color: '#000', borderBottom: '1px solid #e2deda' }}>
          {quality === 'poor'
            ? 'Your signal is weak, so the picture was turned off. You can still hear each other.'
            : 'Your signal is very weak, so the call switched to messages. They will send as soon as you are back online.'}
        </div>
      )}

      <div style={s.body}>
        {/* Video / Voice area */}
        {mode !== 'text' && (
          <div style={s.videoPane}>
            {mode === 'video' ? (
              <div style={s.videoArea}>
                <video ref={remoteVideoRef} autoPlay playsInline style={s.remoteVideo} />
                <video ref={localVideoRef} autoPlay playsInline muted style={s.localVideo} />
                {status === 'waiting' && (
                  <div style={s.waitOverlay}>
                    <div style={s.spinner} />
                    <p style={{ color: '#fff', marginTop: 12 }}>Waiting for {isDoctor ? 'patient' : 'doctor'} to join...</p>
                  </div>
                )}
              </div>
            ) : (
              <div style={s.voiceArea}>
                <div style={s.voiceAvatar}>{other?.name?.[0]?.toUpperCase()}</div>
                <p style={{ color: '#fff', fontWeight: 700, fontSize: 18, margin: '12px 0 4px' }}>{isDoctor ? '' : 'Dr. '}{other?.name}</p>
                <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>Voice call active</p>
                <audio ref={remoteVideoRef} autoPlay />
              </div>
            )}
            {/* Call controls */}
            <div style={s.callControls}>
              <button style={{ ...s.ctrlBtn, ...(micOn ? {} : s.ctrlBtnOff) }} onClick={toggleMic}>
                {micOn ? <Mic size={18} /> : <MicOff size={18} />}
              </button>
              {mode === 'video' && (
                <button style={{ ...s.ctrlBtn, ...(camOn ? {} : s.ctrlBtnOff) }} onClick={toggleCam}>
                  {camOn ? <Video size={18} /> : <VideoOff size={18} />}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Chat panel */}
        <div style={s.chatPane}>
          <div style={s.messages}>
            {messages.map((msg, i) => (
              <div key={msg.id || i} style={{ ...s.bubble, ...(msg.senderId === user?.id ? s.myBubble : s.theirBubble) }}>
                {msg.type === 'file' ? (
                  <a href={`http://localhost:5001${msg.content}`} target="_blank" rel="noreferrer" style={{ color: 'inherit', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FileText size={14} /> View file
                  </a>
                ) : (
                  <span>{msg.content}</span>
                )}
                {msg.pending && <span style={s.pendingDot}>sending</span>}
              </div>
            ))}
            {peerTyping && <div style={s.typing}>typing...</div>}
            <div ref={messagesEndRef} />
          </div>

          <div style={s.inputArea}>
            <button style={s.attachBtn} onClick={() => fileInputRef.current?.click()}><Paperclip size={18} /></button>
            <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleFile} />
            <input
              style={s.chatInput}
              value={text}
              onChange={(e) => { setText(e.target.value); socketRef.current?.emit('typing', { roomId: consultation.roomId || id }); }}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
              placeholder="Type a message..."
            />
            <button style={s.sendBtn} onClick={() => sendMessage()}><Send size={16} /></button>
          </div>
        </div>

        {/* Doctor side panel */}
        {isDoctor && panel && (
          <div style={s.sidePanel}>
            <div style={s.sidePanelHeader}>
              <span style={{ fontWeight: 700, fontSize: 15, color: '#1d1b1a' }}>
                {panel === 'assessment' && 'Clinical Notes'}
                {panel === 'prescription' && 'Prescription'}
                {panel === 'referral' && 'Referral'}
                {panel === 'history' && 'Patient History'}
              </span>
              <button style={s.closePanelBtn} onClick={() => setPanel(null)}><X size={16} /></button>
            </div>
            <div style={s.sidePanelBody}>
              {panel === 'assessment' && <ClinicalAssessment consultationId={consultation.id} />}
              {panel === 'prescription' && <PrescriptionForm consultationId={consultation.id} onClose={() => setPanel(null)} inline />}
              {panel === 'referral' && <ReferralForm consultationId={consultation.id} patientId={consultation.patientId} onClose={() => setPanel(null)} inline />}
              {panel === 'history' && patientHistory && <PatientHistoryPanel data={patientHistory} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function HeaderBtn({ label, active, onClick }) {
  return (
    <button onClick={onClick} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid', borderColor: active ? '#131211' : '#2e2c2a', background: active ? '#131211' : 'transparent', color: active ? '#fff' : '#98938d', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
      {label}
    </button>
  );
}

function PatientHistoryPanel({ data }) {
  const { patient, consultations } = data;
  const p = patient?.patientProfile || {};
  return (
    <div style={{ fontSize: 13, color: '#2e2c2a' }}>
      <div style={sp.section}><strong>Name:</strong> {patient?.name}</div>
      <div style={sp.section}><strong>Blood Type:</strong> {p.bloodType || '—'}</div>
      <div style={sp.section}><strong>Allergies:</strong> {p.allergies || 'None recorded'}</div>
      <div style={sp.section}><strong>Conditions:</strong> {p.existingConditions || 'None recorded'}</div>
      <div style={sp.section}><strong>Medications:</strong> {p.currentMedications || 'None recorded'}</div>
      <div style={{ marginTop: 16, fontWeight: 700, color: '#1d1b1a', marginBottom: 8 }}>Previous Consultations ({consultations?.length})</div>
      {consultations?.slice(0, 5).map((c) => (
        <div key={c.id} style={sp.histItem}>
          <div style={{ fontWeight: 600 }}>{new Date(c.createdAt).toLocaleDateString('en-GB')}</div>
          {c.diagnosis && <div>Diagnosis: {c.diagnosis}</div>}
        </div>
      ))}
    </div>
  );
}

const sp = {
  section: { padding: '6px 0', borderBottom: '1px solid #f2f0ed' },
  histItem: { background: '#faf9f7', borderRadius: 6, padding: '8px', marginBottom: 6, fontSize: 12 },
};

const s = {
  page: { height: '100vh', display: 'flex', flexDirection: 'column', background: '#000', overflow: 'hidden' },
  loadingScreen: { height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0b0a0a' },
  loadingText: { color: 'rgba(255,255,255,0.7)', marginTop: 16, fontSize: 15 },
  spinner: { width: 36, height: 36, border: '3px solid rgba(255,255,255,0.15)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' },
  header: { background: 'linear-gradient(180deg, #1a1817 0%, #1d1b1a 100%)', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #2e2c2a', flexShrink: 0, flexWrap: 'wrap', gap: 10 },
  headerLeft: { display: 'flex', alignItems: 'center', gap: 12 },
  peerAvatar: { width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(145deg, #4a4744, #000)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 15 },
  peerName: { color: '#fff', fontWeight: 700, fontSize: 15 },
  modeInfo: { color: 'rgba(255,255,255,0.5)', fontSize: 12, marginTop: 1 },
  headerActions: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  endBtn: { display: 'flex', alignItems: 'center', gap: 6, background: '#fff', color: '#000', border: '2px solid #fff', borderRadius: 7, padding: '8px 16px', cursor: 'pointer', fontWeight: 700, fontSize: 13 },
  body: { flex: 1, display: 'flex', overflow: 'hidden' },
  videoPane: { width: 380, flexShrink: 0, background: '#000', display: 'flex', flexDirection: 'column', borderRight: '1px solid #1d1b1a' },
  videoArea: { flex: 1, position: 'relative' },
  remoteVideo: { width: '100%', height: '100%', objectFit: 'cover' },
  localVideo: { position: 'absolute', bottom: 12, right: 12, width: 80, height: 100, objectFit: 'cover', borderRadius: 8, border: '2px solid #2e2c2a' },
  waitOverlay: { position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' },
  voiceArea: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(120% 90% at 50% 18%, #2b2927 0%, #131211 55%, #000 100%)' },
  voiceAvatar: { width: 104, height: 104, borderRadius: '50%', background: 'linear-gradient(145deg, #4a4744 0%, #1d1b1a 50%, #000 100%)', border: '1px solid rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 38, fontWeight: 700, color: '#fff' },
  callControls: { background: 'linear-gradient(0deg, #000 0%, #181716 100%)', padding: '16px 12px', display: 'flex', justifyContent: 'center', gap: 14 },
  ctrlBtn: { width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.25)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  ctrlBtnOff: { background: '#fff', color: '#000', border: '1px solid #fff' },
  chatPane: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  messages: { flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 },
  bubble: { maxWidth: '72%', padding: '9px 13px', borderRadius: 14, fontSize: 14, lineHeight: 1.5 },
  myBubble: { background: '#fff', color: '#000', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  theirBubble: { background: 'rgba(255,255,255,0.12)', color: '#f2f0ed', alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  pendingDot: { fontSize: 11, color: 'rgba(255,255,255,0.4)', marginLeft: 6 },
  typing: { color: 'rgba(255,255,255,0.4)', fontSize: 12, padding: '0 4px' },
  inputArea: { background: 'linear-gradient(0deg, #000 0%, #181716 100%)', padding: '12px', display: 'flex', gap: 10, alignItems: 'center' },
  attachBtn: { background: 'none', border: 'none', color: '#6b6763', cursor: 'pointer', display: 'flex', padding: 4 },
  chatInput: { flex: 1, background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 8, padding: '10px 14px', color: '#fff', fontSize: 14, outline: 'none' },
  sendBtn: { background: '#fff', color: '#000', border: 'none', borderRadius: 8, padding: '10px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  sidePanel: { width: 320, background: '#fff', borderLeft: '1px solid #e2deda', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  sidePanelHeader: { padding: '14px 16px', borderBottom: '1px solid #e2deda', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 },
  closePanelBtn: { background: 'none', border: 'none', cursor: 'pointer', color: '#98938d', display: 'flex' },
  sidePanelBody: { flex: 1, overflowY: 'auto', padding: '16px' },
};
