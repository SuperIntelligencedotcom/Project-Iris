import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Video, Phone, MessageSquare, ChevronLeft, Check, Sparkles, X } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { PrimaryButton, Textarea } from '../../components/Card';
import AITriage from '../../components/AITriage';
import { useAuth } from '../../context/AuthContext';
import { c, grad, shadow, radius } from '../../theme';

/**
 * Booking, in three steps.
 *
 * It used to be five, and the first was a compulsory chatbot — you could not
 * reach a doctor without answering it. The questions are useful, so they are
 * still here, but as an offer rather than a toll gate.
 */
const STEPS = ['What you need', 'Doctor & time', 'Check'];

const TYPES = [
  { value: 'video', label: 'Video call', hint: 'See each other',     Icon: Video },
  { value: 'voice', label: 'Phone call', hint: 'Works on low signal', Icon: Phone },
  { value: 'text',  label: 'Messages',   hint: 'Type back and forth', Icon: MessageSquare },
];

export default function BookConsultation() {
  const { API } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [reason, setReason] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [consultType, setConsultType] = useState('video');
  const [triageData, setTriageData] = useState(null);
  const [showTriage, setShowTriage] = useState(false);

  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    axios.get(`${API}/doctors`).then(({ data }) => setDoctors(data)).catch(() => {});
  }, [API]);

  useEffect(() => {
    if (!selectedDoctor || !date) return;
    setLoadingSlots(true);
    setSelectedSlot('');
    axios.get(`${API}/appointments/slots/${selectedDoctor.id}?date=${date}`)
      .then(({ data }) => setSlots(data.slots || []))
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [selectedDoctor, date, API]);

  // Picking a doctor defaults the date to today, so slots appear immediately
  // instead of waiting behind an empty date field.
  const chooseDoctor = (d) => {
    setSelectedDoctor(d);
    if (!date) setDate(new Date().toISOString().slice(0, 10));
  };

  const onTriageComplete = (data) => {
    setTriageData(data);
    if (data.symptoms) setSymptoms(data.symptoms);
    if (data.chiefComplaint) setReason(data.chiefComplaint);
    setShowTriage(false);
  };

  const book = async () => {
    setBooking(true);
    setError('');
    try {
      await axios.post(`${API}/appointments`, {
        doctorId: selectedDoctor.id,
        scheduledAt: new Date(`${date}T${selectedSlot}:00`).toISOString(),
        consultationType: consultType,
        reason,
        symptoms,
        triageLevel: triageData?.triageLevel || 'routine',
      });
      navigate('/appointments');
    } catch (err) {
      setError(err.response?.data?.error || 'That did not go through. Please try again.');
      setBooking(false);
    }
  };

  // The symptom helper takes over the screen while it runs
  if (showTriage) {
    return (
      <Layout title="A few questions" back="/book">
        <Card>
          <button className="press" style={s.closeTriage} onClick={() => setShowTriage(false)}>
            <X size={16} /> Skip this
          </button>
          <AITriage onComplete={onTriageComplete} />
        </Card>
      </Layout>
    );
  }

  const canContinue = [reason.trim().length > 0, !!selectedSlot, true][step];

  return (
    <Layout title="See a doctor" back="/dashboard">
      {/* Three dots, not a five-stage stepper with labels */}
      <div style={s.progress}>
        {STEPS.map((label, i) => (
          <div key={label} style={s.progressItem}>
            <span style={{ ...s.bar, ...(i <= step ? s.barDone : {}) }} />
            <span style={{ ...s.barLabel, ...(i === step ? s.barLabelNow : {}) }}>{label}</span>
          </div>
        ))}
      </div>

      {error && <div style={s.error}>{error}</div>}

      {/* ── 1. What you need ──────────────────────────────────────────── */}
      {step === 0 && (
        <Card padding={24}>
          <h2 style={s.q}>What do you need to see a doctor about?</h2>
          <p style={s.qSub}>A sentence is enough. The doctor reads this before your call.</p>

          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. I have had a headache for three days and feel dizzy when I stand up"
            rows={4}
          />

          <button className="press" style={s.helper} onClick={() => setShowTriage(true)}>
            <Sparkles size={16} />
            <span>
              <strong>Not sure how to describe it?</strong>
              <span style={s.helperSub}>Answer a few questions and we will write it for you</span>
            </span>
          </button>

          {triageData && (
            <div style={s.triageNote}>
              <Check size={15} /> Your answers have been added.
              {triageData.triageLevel && triageData.triageLevel !== 'routine' && (
                <strong style={{ marginLeft: 4 }}>Marked as {triageData.triageLevel}.</strong>
              )}
            </div>
          )}

          <h3 style={s.q2}>How would you like to talk?</h3>
          <div style={s.types}>
            {TYPES.map(({ value, label, hint, Icon }) => {
              const on = consultType === value;
              return (
                <button
                  key={value}
                  className="press"
                  style={{ ...s.type, ...(on ? s.typeOn : {}) }}
                  onClick={() => setConsultType(value)}
                >
                  <Icon size={20} strokeWidth={1.9} color={on ? '#fff' : c.ink} />
                  <span style={{ ...s.typeLabel, color: on ? '#fff' : c.ink }}>{label}</span>
                  <span style={{ ...s.typeHint, color: on ? 'rgba(255,255,255,0.65)' : c.muted }}>{hint}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* ── 2. Doctor & time, on one screen ───────────────────────────── */}
      {step === 1 && (
        <Card padding={24}>
          <h2 style={s.q}>Who would you like to see?</h2>
          <p style={s.qSub}>Pick a doctor, then pick a time.</p>

          {doctors.length === 0 ? (
            <p style={s.empty}>No doctors are available right now. Please try again shortly.</p>
          ) : doctors.map((d) => {
            const on = selectedDoctor?.id === d.id;
            const fee = d.doctorProfile?.consultationFee;
            return (
              <div key={d.id}>
                <button className="press" style={{ ...s.doc, ...(on ? s.docOn : {}) }} onClick={() => chooseDoctor(d)}>
                  <span style={s.docAvatar}>{d.name[0].toUpperCase()}</span>
                  <span style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
                    <span style={s.docName}>Dr. {d.name.replace(/^Dr\.?\s*/i, '')}</span>
                    <span style={s.docSpec}>{d.doctorProfile?.specialization || 'General practice'}</span>
                    <span style={s.docFee}>
                      {fee > 0 ? `${d.doctorProfile.currency || 'USD'} ${fee} a visit` : 'Free'}
                      {d.isOnline && ' · Online now'}
                    </span>
                  </span>
                  {on && <span style={s.docTick}><Check size={14} color="#fff" strokeWidth={3} /></span>}
                </button>

                {/* Times open underneath the doctor you picked */}
                {on && (
                  <div style={s.timeBox}>
                    <label style={s.timeLabel}>Day</label>
                    <input
                      type="date"
                      value={date}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setDate(e.target.value)}
                      style={s.dateInput}
                    />

                    <label style={s.timeLabel}>Time</label>
                    {loadingSlots ? (
                      <p style={s.quiet}>Looking for free times…</p>
                    ) : slots.length === 0 ? (
                      <p style={s.quiet}>Nothing free that day. Try another.</p>
                    ) : (
                      <div style={s.slots}>
                        {slots.map((slot) => (
                          <button
                            key={slot}
                            className="press"
                            style={{ ...s.slot, ...(selectedSlot === slot ? s.slotOn : {}) }}
                            onClick={() => setSelectedSlot(slot)}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {/* ── 3. Check ──────────────────────────────────────────────────── */}
      {step === 2 && (
        <Card padding={24}>
          <h2 style={s.q}>Does this look right?</h2>
          <p style={s.qSub}>Nothing is booked until you tap the button below.</p>

          <div style={s.summary}>
            <Row label="Doctor" value={`Dr. ${selectedDoctor?.name?.replace(/^Dr\.?\s*/i, '')}`} />
            <Row label="When" value={`${new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at ${selectedSlot}`} />
            <Row label="How" value={TYPES.find((x) => x.value === consultType)?.label} />
            <Row label="Cost" value={selectedDoctor?.doctorProfile?.consultationFee > 0
              ? `${selectedDoctor.doctorProfile.currency || 'USD'} ${selectedDoctor.doctorProfile.consultationFee}`
              : 'Free'} />
            <Row label="Reason" value={reason} wrap />
          </div>
        </Card>
      )}

      {/* ── One row of navigation, always in the same place ───────────── */}
      <div style={s.nav}>
        {step > 0 && (
          <button className="press" style={s.back} onClick={() => setStep(step - 1)}>
            <ChevronLeft size={18} /> Back
          </button>
        )}
        {step < 2 ? (
          <button
            className="press"
            style={{ ...s.next, opacity: canContinue ? 1 : 0.4, cursor: canContinue ? 'pointer' : 'not-allowed' }}
            disabled={!canContinue}
            onClick={() => setStep(step + 1)}
          >
            Continue
          </button>
        ) : (
          <button className="press" style={s.next} disabled={booking} onClick={book}>
            {booking ? 'Booking…' : 'Book this appointment'}
          </button>
        )}
      </div>

      {step === 0 && !canContinue && (
        <p style={s.navHint}>Write a sentence above to continue.</p>
      )}
      {step === 1 && !canContinue && (
        <p style={s.navHint}>Pick a doctor and a time to continue.</p>
      )}
    </Layout>
  );
}

function Row({ label, value, wrap }) {
  return (
    <div style={s.row}>
      <span style={s.rowLabel}>{label}</span>
      <span style={{ ...s.rowValue, ...(wrap ? { whiteSpace: 'normal', textAlign: 'left' } : {}) }}>{value || '—'}</span>
    </div>
  );
}

const s = {
  progress: { display: 'flex', gap: 8, marginBottom: 18 },
  progressItem: { flex: 1 },
  bar: { display: 'block', height: 4, borderRadius: 99, background: c.line },
  barDone: { background: c.ink },
  barLabel: { display: 'block', fontSize: 11, color: c.faint, marginTop: 7, fontWeight: 600 },
  barLabelNow: { color: c.ink, fontWeight: 700 },

  error: { background: '#fff', border: `1.5px solid ${c.ink}`, color: c.ink, borderRadius: radius.sm, padding: '12px 14px', fontSize: 14, marginBottom: 14, fontWeight: 500 },

  q: { fontSize: 20, fontWeight: 750, color: c.ink, margin: '0 0 5px', letterSpacing: '-0.015em', lineHeight: 1.3 },
  qSub: { fontSize: 14, color: c.muted, margin: '0 0 18px', lineHeight: 1.55 },
  q2: { fontSize: 16, fontWeight: 700, color: c.ink, margin: '26px 0 12px' },

  helper: { display: 'flex', alignItems: 'flex-start', gap: 11, width: '100%', background: c.canvasAlt, border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '14px 16px', cursor: 'pointer', textAlign: 'left', marginTop: 2 },
  helperSub: { display: 'block', fontSize: 13, color: c.muted, marginTop: 3, fontWeight: 400 },
  triageNote: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: c.body, background: c.canvasAlt, borderRadius: radius.sm, padding: '11px 14px', marginTop: 10 },

  types: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 },
  type: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '18px 10px', cursor: 'pointer' },
  typeOn: { background: grad.inkDown, borderColor: '#000' },
  typeLabel: { fontSize: 14, fontWeight: 700 },
  typeHint: { fontSize: 11, textAlign: 'center', lineHeight: 1.35 },

  empty: { color: c.muted, fontSize: 14, textAlign: 'center', padding: '26px 0' },
  doc: { display: 'flex', alignItems: 'center', gap: 13, width: '100%', background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '14px 16px', cursor: 'pointer', marginBottom: 10 },
  docOn: { borderColor: c.ink, borderWidth: 2, marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  docAvatar: { width: 42, height: 42, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3734, #0b0a0a)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16, flexShrink: 0 },
  docName: { display: 'block', fontSize: 15, fontWeight: 700, color: c.ink },
  docSpec: { display: 'block', fontSize: 13, color: c.muted, marginTop: 2 },
  docFee: { display: 'block', fontSize: 12, color: c.faint, marginTop: 3 },
  docTick: { width: 24, height: 24, borderRadius: '50%', background: c.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },

  timeBox: { border: `2px solid ${c.ink}`, borderTop: 'none', borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md, padding: '4px 16px 18px', marginBottom: 10 },
  timeLabel: { display: 'block', fontSize: 12, fontWeight: 700, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '14px 0 7px' },
  dateInput: { width: '100%', padding: '12px 14px', borderRadius: radius.sm, border: `1.5px solid ${c.line}`, fontSize: 15, outline: 'none', background: '#fff', color: c.body, boxSizing: 'border-box' },
  quiet: { fontSize: 14, color: c.muted, margin: '2px 0 0' },
  slots: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 8 },
  slot: { background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '12px 6px', fontSize: 14, fontWeight: 650, color: c.ink, cursor: 'pointer', fontVariantNumeric: 'tabular-nums' },
  slotOn: { background: c.ink, color: '#fff', borderColor: c.ink },

  summary: { border: `1px solid ${c.line}`, borderRadius: radius.md, overflow: 'hidden' },
  row: { display: 'flex', justifyContent: 'space-between', gap: 18, padding: '14px 16px', borderBottom: `1px solid ${c.lineSoft}` },
  rowLabel: { fontSize: 13, color: c.muted, flexShrink: 0, fontWeight: 600 },
  rowValue: { fontSize: 14, color: c.ink, fontWeight: 650, textAlign: 'right' },

  nav: { display: 'flex', gap: 10, marginTop: 18 },
  back: { display: 'flex', alignItems: 'center', gap: 4, background: '#fff', border: `1.5px solid ${c.line}`, borderRadius: radius.sm, padding: '15px 20px', fontSize: 15, fontWeight: 700, color: c.ink, cursor: 'pointer' },
  next: { flex: 1, background: grad.inkDown, color: '#fff', border: '1px solid #000', borderRadius: radius.sm, padding: '15px 20px', fontSize: 16, fontWeight: 700, cursor: 'pointer', boxShadow: shadow.sm },
  navHint: { fontSize: 13, color: c.faint, textAlign: 'center', margin: '10px 0 0' },

  closeTriage: { display: 'flex', alignItems: 'center', gap: 5, background: 'none', border: 'none', color: c.muted, fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: 0, marginBottom: 10 },
};
