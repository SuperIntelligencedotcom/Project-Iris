import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Search, Calendar, Clock, Video, Phone, MessageSquare, AlertTriangle, ChevronRight, ChevronLeft } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, PrimaryButton, Input, Textarea, Select } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';

const TRIAGE_QUESTIONS = [
  { id: 'duration', question: 'How long have you had these symptoms?', options: ['Less than 24 hours','1–3 days','4–7 days','More than a week'] },
  { id: 'severity', question: 'How severe are your symptoms?', options: ['Mild — slightly uncomfortable','Moderate — affecting daily activities','Severe — very uncomfortable','Extreme — cannot function'] },
  { id: 'breathing', question: 'Are you having any difficulty breathing?', options: ['No','Mild shortness of breath','Moderate difficulty','Severe difficulty or cannot breathe'] },
  { id: 'pain', question: 'Do you have chest pain or pressure?', options: ['No','Mild discomfort','Moderate pain','Severe pain'] },
];

function triageScore(answers) {
  let score = 0;
  if (['Severe — very uncomfortable','Extreme — cannot function'].includes(answers.severity)) score += 3;
  if (['Moderate difficulty','Severe difficulty or cannot breathe'].includes(answers.breathing)) score += 4;
  if (['Moderate pain','Severe pain'].includes(answers.pain)) score += 4;
  if (answers.duration === 'Less than 24 hours') score += 1;
  if (score >= 6) return 'emergency';
  if (score >= 3) return 'urgent';
  return 'routine';
}

export default function BookConsultation() {
  const { API } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(0); // 0=triage 1=reason 2=doctor 3=slot 4=confirm
  const [triageAnswers, setTriageAnswers] = useState({});
  const [triageResult, setTriageResult] = useState(null);
  const [reason, setReason] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [consultType, setConsultType] = useState('video');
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

  const answerTriage = (id, val) => setTriageAnswers((p) => ({ ...p, [id]: val }));

  const finishTriage = () => {
    const level = triageScore(triageAnswers);
    setTriageResult(level);
    if (level === 'emergency') return; // Show emergency screen
    setStep(1);
  };

  const book = async () => {
    if (!selectedDoctor || !date || !selectedSlot) return setError('Please choose a doctor, date, and time slot.');
    setBooking(true);
    setError('');
    try {
      const scheduledAt = new Date(`${date}T${selectedSlot}:00`).toISOString();
      const { data } = await axios.post(`${API}/appointments`, {
        doctorId: selectedDoctor.id,
        scheduledAt,
        consultationType: consultType,
        reason,
        symptoms,
        triageLevel: triageResult || 'routine',
      });
      navigate(`/appointments`);
    } catch (err) {
      setError(err.response?.data?.error || 'Booking failed. Please try again.');
    } finally {
      setBooking(false);
    }
  };

  // Emergency redirect
  if (triageResult === 'emergency') {
    return (
      <Layout title="Seek Immediate Care" back="/dashboard">
        <Card style={{ borderLeft: '4px solid #dc2626', textAlign: 'center', padding: 40 }}>
          <AlertTriangle size={48} color="#dc2626" style={{ marginBottom: 16 }} />
          <h2 style={{ color: '#dc2626', marginBottom: 12 }}>Your symptoms need urgent attention</h2>
          <p style={{ color: '#64748b', marginBottom: 24, lineHeight: 1.6 }}>
            Based on your answers, we strongly recommend you go to the nearest emergency department or call an ambulance immediately. Do not wait for a remote consultation.
          </p>
          {/* Nearest hospital from profile */}
          <div style={{ background: '#fee2e2', borderRadius: 10, padding: 16, marginBottom: 24 }}>
            <strong>Go to your nearest emergency room or call 999 / 112 / your local emergency number now.</strong>
          </div>
          <PrimaryButton variant="danger" size="lg" onClick={() => { setTriageResult(null); setStep(0); setTriageAnswers({}); }}>
            Go back and try again
          </PrimaryButton>
        </Card>
      </Layout>
    );
  }

  const todoTriageQ = TRIAGE_QUESTIONS[step === 0 ? Object.keys(triageAnswers).length : 0];

  return (
    <Layout title="Book Consultation" back="/dashboard">
      {/* Progress */}
      <div style={s.progress}>
        {['Triage','Reason','Doctor','Time','Confirm'].map((label, i) => (
          <div key={i} style={s.progressStep}>
            <div style={{ ...s.progressDot, ...(step >= i ? s.progressDotActive : {}) }}>{i + 1}</div>
            <span style={{ ...s.progressLabel, ...(step === i ? s.progressLabelActive : {}) }}>{label}</span>
          </div>
        ))}
      </div>

      {error && <div style={s.errorBox}><AlertTriangle size={16} /> {error}</div>}

      {/* Step 0: Triage */}
      {step === 0 && (
        <Card>
          <SectionHeader title="Symptom Check" icon={AlertTriangle} />
          <p style={s.triageIntro}>Answer a few quick questions so we can direct you to the right care.</p>
          {TRIAGE_QUESTIONS.map((q) => (
            <div key={q.id} style={{ marginBottom: 20 }}>
              <div style={s.triageQ}>{q.question}</div>
              <div style={s.triageOptions}>
                {q.options.map((o) => (
                  <button
                    key={o}
                    style={{ ...s.triageOpt, ...(triageAnswers[q.id] === o ? s.triageOptSelected : {}) }}
                    onClick={() => answerTriage(q.id, o)}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <PrimaryButton
            fullWidth
            size="lg"
            onClick={finishTriage}
            disabled={Object.keys(triageAnswers).length < TRIAGE_QUESTIONS.length}
          >
            Continue <ChevronRight size={16} />
          </PrimaryButton>
        </Card>
      )}

      {/* Step 1: Reason */}
      {step === 1 && (
        <Card>
          <SectionHeader title="Reason for Visit" icon={MessageSquare} />
          {triageResult === 'urgent' && (
            <div style={s.urgentBanner}>
              <AlertTriangle size={16} /> Your symptoms suggest you may need prompt attention. We will prioritise your booking.
            </div>
          )}
          <Input label="Reason for visit" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Follow-up for blood pressure medication" required />
          <Textarea label="Describe your symptoms in detail" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="When did they start? What makes them better or worse?" rows={4} />
          <div style={{ marginBottom: 20 }}>
            <label style={s.label}>Consultation type</label>
            <div style={s.typeRow}>
              {[
                { value: 'video', label: 'Video', icon: Video },
                { value: 'voice', label: 'Voice', icon: Phone },
                { value: 'text', label: 'Text / Chat', icon: MessageSquare },
              ].map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  style={{ ...s.typeBtn, ...(consultType === value ? s.typeBtnActive : {}) }}
                  onClick={() => setConsultType(value)}
                >
                  <Icon size={18} />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(0)}><ChevronLeft size={16} /> Back</PrimaryButton>
            <PrimaryButton onClick={() => setStep(2)} disabled={!reason}>Next <ChevronRight size={16} /></PrimaryButton>
          </div>
        </Card>
      )}

      {/* Step 2: Choose doctor */}
      {step === 2 && (
        <Card>
          <SectionHeader title="Choose a Doctor" icon={Search} />
          <div style={s.doctorList}>
            {doctors.length === 0 && <p style={{ color: '#94a3b8', textAlign: 'center', padding: 24 }}>No doctors available right now.</p>}
            {doctors.map((d) => (
              <div
                key={d.id}
                style={{ ...s.doctorCard, ...(selectedDoctor?.id === d.id ? s.doctorCardSelected : {}) }}
                onClick={() => setSelectedDoctor(d)}
              >
                <div style={s.doctorAvatar}>{d.name[0]}</div>
                <div style={{ flex: 1 }}>
                  <div style={s.doctorName}>Dr. {d.name}</div>
                  <div style={s.doctorSpec}>{d.doctorProfile?.specialization || 'General Practice'}</div>
                  <div style={s.doctorFee}>
                    {d.doctorProfile?.consultationFee ? `${d.doctorProfile.currency || 'USD'} ${d.doctorProfile.consultationFee}` : 'Free consultation'}
                    {d.isOnline && <span style={s.onlineDot} />}
                  </div>
                </div>
                {selectedDoctor?.id === d.id && <ChevronRight size={18} color="#1e3a5f" />}
              </div>
            ))}
          </div>
          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(1)}><ChevronLeft size={16} /> Back</PrimaryButton>
            <PrimaryButton onClick={() => setStep(3)} disabled={!selectedDoctor}>Next <ChevronRight size={16} /></PrimaryButton>
          </div>
        </Card>
      )}

      {/* Step 3: Date + slot */}
      {step === 3 && (
        <Card>
          <SectionHeader title="Choose Date & Time" icon={Clock} />
          <Input label="Select date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {date && (
            <>
              {loadingSlots ? (
                <p style={{ color: '#94a3b8' }}>Loading available times...</p>
              ) : slots.length === 0 ? (
                <p style={{ color: '#dc2626', fontSize: 14 }}>No slots available on this date. Please try another day.</p>
              ) : (
                <>
                  <div style={s.label}>Available times</div>
                  <div style={s.slotGrid}>
                    {slots.map((slot) => (
                      <button
                        key={slot}
                        style={{ ...s.slotBtn, ...(selectedSlot === slot ? s.slotBtnActive : {}) }}
                        onClick={() => setSelectedSlot(slot)}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(2)}><ChevronLeft size={16} /> Back</PrimaryButton>
            <PrimaryButton onClick={() => setStep(4)} disabled={!selectedSlot}>Next <ChevronRight size={16} /></PrimaryButton>
          </div>
        </Card>
      )}

      {/* Step 4: Confirm */}
      {step === 4 && (
        <Card>
          <SectionHeader title="Confirm Booking" icon={Calendar} />
          <div style={s.summary}>
            <SummaryRow label="Doctor" value={`Dr. ${selectedDoctor?.name}`} />
            <SummaryRow label="Specialisation" value={selectedDoctor?.doctorProfile?.specialization || 'General Practice'} />
            <SummaryRow label="Date" value={new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
            <SummaryRow label="Time" value={selectedSlot} />
            <SummaryRow label="Type" value={consultType.charAt(0).toUpperCase() + consultType.slice(1)} />
            <SummaryRow label="Reason" value={reason} />
            {selectedDoctor?.doctorProfile?.consultationFee > 0 && (
              <SummaryRow label="Fee" value={`${selectedDoctor.doctorProfile.currency || 'USD'} ${selectedDoctor.doctorProfile.consultationFee}`} />
            )}
          </div>
          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(3)}><ChevronLeft size={16} /> Back</PrimaryButton>
            <PrimaryButton onClick={book} disabled={booking} size="lg">
              {booking ? 'Booking...' : 'Confirm Booking'}
            </PrimaryButton>
          </div>
        </Card>
      )}
    </Layout>
  );
}

function SummaryRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
      <span style={{ fontSize: 13, color: '#64748b' }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: '#1e293b', textAlign: 'right', maxWidth: '60%' }}>{value}</span>
    </div>
  );
}

const s = {
  progress: { display: 'flex', justifyContent: 'space-between', marginBottom: 24, padding: '0 8px' },
  progressStep: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 1 },
  progressDot: { width: 28, height: 28, borderRadius: '50%', background: '#e2e8f0', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 },
  progressDotActive: { background: '#1e3a5f', color: '#fff' },
  progressLabel: { fontSize: 10, color: '#94a3b8', textAlign: 'center' },
  progressLabelActive: { color: '#1e3a5f', fontWeight: 700 },
  errorBox: { background: '#fee2e2', color: '#dc2626', borderRadius: 8, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 },
  triageIntro: { color: '#64748b', fontSize: 14, marginBottom: 20, lineHeight: 1.6 },
  triageQ: { fontWeight: 600, color: '#1e293b', marginBottom: 10, fontSize: 15 },
  triageOptions: { display: 'flex', flexDirection: 'column', gap: 8 },
  triageOpt: { padding: '10px 14px', borderRadius: 8, border: '1.5px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', textAlign: 'left', fontSize: 14, color: '#334155' },
  triageOptSelected: { background: '#eff6ff', border: '1.5px solid #1e3a5f', color: '#1e3a5f', fontWeight: 600 },
  urgentBanner: { background: '#fef3c7', border: '1px solid #fbbf24', borderRadius: 8, padding: '12px 14px', marginBottom: 16, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8, color: '#92400e' },
  label: { fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 8, display: 'block' },
  typeRow: { display: 'flex', gap: 10 },
  typeBtn: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px', borderRadius: 8, border: '1.5px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', fontSize: 13, fontWeight: 500 },
  typeBtnActive: { border: '1.5px solid #1e3a5f', background: '#eff6ff', color: '#1e3a5f', fontWeight: 700 },
  doctorList: { display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 },
  doctorCard: { display: 'flex', alignItems: 'center', gap: 14, padding: 14, border: '1.5px solid #e2e8f0', borderRadius: 10, cursor: 'pointer', background: '#f8fafc' },
  doctorCardSelected: { border: '1.5px solid #1e3a5f', background: '#eff6ff' },
  doctorAvatar: { width: 44, height: 44, borderRadius: '50%', background: '#1e3a5f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, flexShrink: 0 },
  doctorName: { fontWeight: 700, color: '#1e293b', fontSize: 15 },
  doctorSpec: { color: '#64748b', fontSize: 13 },
  doctorFee: { fontSize: 12, color: '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 },
  onlineDot: { width: 7, height: 7, borderRadius: '50%', background: '#16a34a', display: 'inline-block' },
  slotGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 8, marginBottom: 20 },
  slotBtn: { padding: '8px 4px', borderRadius: 7, border: '1.5px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: '#334155', textAlign: 'center' },
  slotBtnActive: { background: '#1e3a5f', color: '#fff', border: '1.5px solid #1e3a5f', fontWeight: 700 },
  summary: { background: '#f8fafc', borderRadius: 10, padding: '4px 16px', marginBottom: 20 },
  navRow: { display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 8 },
};
