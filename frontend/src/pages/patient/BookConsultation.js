import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Calendar, Clock, Video, Phone, MessageSquare, AlertTriangle, ChevronRight, ChevronLeft, Search } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, PrimaryButton, Input, Textarea } from '../../components/Card';
import AITriage from '../../components/AITriage';
import { useAuth } from '../../context/AuthContext';

const STEPS = [
  { id: 'triage',  label: 'Symptom Check' },
  { id: 'details', label: 'Details' },
  { id: 'doctor',  label: 'Doctor' },
  { id: 'time',    label: 'Time' },
  { id: 'confirm', label: 'Confirm' },
];

export default function BookConsultation() {
  const { API } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [triageData, setTriageData] = useState(null);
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

  // Called when AI triage finishes
  const onTriageComplete = (data) => {
    setTriageData(data);
    setSymptoms(data.symptoms || '');
    setReason(data.chiefComplaint || '');
    if (data.triageLevel === 'emergency') return; // AITriage already shows emergency screen
    setStep(1);
  };

  const book = async () => {
    if (!selectedDoctor || !date || !selectedSlot) return setError('Please choose a doctor, date, and time.');
    setBooking(true);
    setError('');
    try {
      const scheduledAt = new Date(`${date}T${selectedSlot}:00`).toISOString();
      await axios.post(`${API}/appointments`, {
        doctorId: selectedDoctor.id,
        scheduledAt,
        consultationType: consultType,
        reason,
        symptoms,
        triageLevel: triageData?.triageLevel || 'routine',
      });
      navigate('/appointments');
    } catch (err) {
      setError(err.response?.data?.error || 'Booking failed. Please try again.');
    } finally {
      setBooking(false);
    }
  };

  // Min date = today
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Layout title="Book Consultation" back="/dashboard">
      {/* Progress stepper */}
      <div style={s.stepper}>
        {STEPS.map((st, i) => (
          <div key={st.id} style={s.stepWrap}>
            <div style={{ ...s.stepDot, ...(step >= i ? s.stepDotActive : {}), ...(step === i ? s.stepDotCurrent : {}) }}>
              {step > i ? '✓' : i + 1}
            </div>
            <span style={{ ...s.stepLabel, ...(step === i ? s.stepLabelActive : {}) }}>{st.label}</span>
            {i < STEPS.length - 1 && <div style={{ ...s.stepLine, ...(step > i ? s.stepLineActive : {}) }} />}
          </div>
        ))}
      </div>

      {error && (
        <div style={s.errorBox}>
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {/* ── Step 0: AI Triage ────────────────────────────────────────────── */}
      {step === 0 && (
        <Card>
          <AITriage onComplete={onTriageComplete} />
        </Card>
      )}

      {/* ── Step 1: Details ──────────────────────────────────────────────── */}
      {step === 1 && (
        <Card>
          <SectionHeader title="Consultation Details" icon={Calendar} />

          {triageData?.triageLevel === 'urgent' && (
            <div style={s.urgentBanner}>
              <AlertTriangle size={16} /> Your symptoms suggest you need prompt attention. We will mark this as priority.
            </div>
          )}

          <Input
            label="Main reason for visit"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Persistent headache for 3 days"
            required
          />
          <Textarea
            label="Symptom description"
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder="Describe your symptoms in your own words"
            rows={3}
          />

          <div style={{ marginBottom: 20 }}>
            <div style={s.fieldLabel}>Consultation type</div>
            <div style={s.typeRow}>
              {[
                { value: 'video',  label: 'Video call',  icon: Video },
                { value: 'voice',  label: 'Voice call',  icon: Phone },
                { value: 'text',   label: 'Text / Chat', icon: MessageSquare },
              ].map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  style={{ ...s.typeBtn, ...(consultType === value ? s.typeBtnActive : {}) }}
                  onClick={() => setConsultType(value)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(0)}>
              <ChevronLeft size={16} /> Back
            </PrimaryButton>
            <PrimaryButton onClick={() => setStep(2)} disabled={!reason.trim()}>
              Next <ChevronRight size={16} />
            </PrimaryButton>
          </div>
        </Card>
      )}

      {/* ── Step 2: Choose doctor ────────────────────────────────────────── */}
      {step === 2 && (
        <Card>
          <SectionHeader title="Choose a Doctor" icon={Search} />

          {doctors.length === 0 ? (
            <div style={s.emptyDoctors}>
              <div style={s.emptyIcon}><Search size={28} color="#9a9a9a" /></div>
              <p>No verified doctors available right now.</p>
              <p style={{ fontSize: 13 }}>Please check back shortly.</p>
            </div>
          ) : (
            <div style={s.doctorList}>
              {doctors.map((d) => (
                <div
                  key={d.id}
                  style={{ ...s.doctorCard, ...(selectedDoctor?.id === d.id ? s.doctorCardSelected : {}) }}
                  onClick={() => setSelectedDoctor(d)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedDoctor(d)}
                >
                  <div style={s.doctorAvatar}>{d.name[0].toUpperCase()}</div>
                  <div style={s.doctorInfo}>
                    <div style={s.doctorName}>Dr. {d.name}</div>
                    <div style={s.doctorSpec}>{d.doctorProfile?.specialization || 'General Practice'}</div>
                    <div style={s.doctorMeta}>
                      {d.doctorProfile?.consultationFee > 0
                        ? `${d.doctorProfile.currency || 'USD'} ${d.doctorProfile.consultationFee} per session`
                        : 'Free consultation'}
                      {d.isOnline && <span style={s.onlinePill}>Online now</span>}
                    </div>
                    {d.doctorProfile?.experience && (
                      <div style={s.doctorExp}>{d.doctorProfile.experience} years experience</div>
                    )}
                  </div>
                  <div style={s.doctorCheck}>
                    {selectedDoctor?.id === d.id && (
                      <div style={s.checkCircle}>✓</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(1)}>
              <ChevronLeft size={16} /> Back
            </PrimaryButton>
            <PrimaryButton onClick={() => setStep(3)} disabled={!selectedDoctor}>
              Next <ChevronRight size={16} />
            </PrimaryButton>
          </div>
        </Card>
      )}

      {/* ── Step 3: Date + time slot ─────────────────────────────────────── */}
      {step === 3 && (
        <Card>
          <SectionHeader title="Choose Date & Time" icon={Clock} />

          <Input
            label="Select a date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            hint="Only dates with available slots can be booked"
          />

          {date && (
            <div style={{ marginBottom: 20 }}>
              <div style={s.fieldLabel}>Available time slots</div>
              {loadingSlots ? (
                <div style={s.slotsLoading}>Checking availability...</div>
              ) : slots.length === 0 ? (
                <div style={s.noSlots}>
                  <Clock size={20} color="#9a9a9a" />
                  <span>No slots available on this date. Try another day.</span>
                </div>
              ) : (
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
              )}
            </div>
          )}

          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(2)}>
              <ChevronLeft size={16} /> Back
            </PrimaryButton>
            <PrimaryButton onClick={() => setStep(4)} disabled={!selectedSlot}>
              Next <ChevronRight size={16} />
            </PrimaryButton>
          </div>
        </Card>
      )}

      {/* ── Step 4: Confirm ──────────────────────────────────────────────── */}
      {step === 4 && (
        <Card>
          <SectionHeader title="Confirm Your Booking" icon={Calendar} />

          <div style={s.summary}>
            <ConfirmRow label="Doctor" value={`Dr. ${selectedDoctor?.name}`} />
            <ConfirmRow label="Specialisation" value={selectedDoctor?.doctorProfile?.specialization || 'General Practice'} />
            <ConfirmRow label="Date" value={new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
            <ConfirmRow label="Time" value={selectedSlot} />
            <ConfirmRow label="Type" value={{ video: 'Video call', voice: 'Voice call', text: 'Text / Chat' }[consultType]} />
            <ConfirmRow label="Reason" value={reason} />
            {triageData?.triageLevel !== 'routine' && (
              <ConfirmRow label="Priority" value={triageData.triageLevel.charAt(0).toUpperCase() + triageData.triageLevel.slice(1)} highlight />
            )}
            {selectedDoctor?.doctorProfile?.consultationFee > 0 && (
              <ConfirmRow label="Fee" value={`${selectedDoctor.doctorProfile.currency || 'USD'} ${selectedDoctor.doctorProfile.consultationFee}`} />
            )}
          </div>

          {triageData?.summary && (
            <div style={s.triageSummaryBox}>
              <div style={s.triageSummaryLabel}>AI assessment summary (sent to your doctor)</div>
              <p style={s.triageSummaryText}>{triageData.summary}</p>
            </div>
          )}

          <div style={s.navRow}>
            <PrimaryButton variant="secondary" onClick={() => setStep(3)}>
              <ChevronLeft size={16} /> Back
            </PrimaryButton>
            <PrimaryButton onClick={book} disabled={booking} size="lg">
              {booking ? 'Booking...' : 'Confirm Booking'}
            </PrimaryButton>
          </div>
        </Card>
      )}
    </Layout>
  );
}

function ConfirmRow({ label, value, highlight }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '11px 0', borderBottom: '1px solid #f2f2f2', gap: 12 }}>
      <span style={{ fontSize: 13, color: '#6b6b6b', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: highlight ? '#111111' : '#1c1c1c', textAlign: 'right' }}>{value}</span>
    </div>
  );
}

const s = {
  stepper: { display: 'flex', alignItems: 'center', marginBottom: 24, overflowX: 'auto', paddingBottom: 4 },
  stepWrap: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, position: 'relative', flex: 1, minWidth: 60 },
  stepDot: { width: 30, height: 30, borderRadius: '50%', background: '#e4e4e4', color: '#9a9a9a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, zIndex: 1, flexShrink: 0 },
  stepDotActive: { background: '#111111', color: '#fff' },
  stepDotCurrent: { background: '#111111', color: '#fff', boxShadow: '0 0 0 4px rgba(0,0,0,0.15)' },
  stepLabel: { fontSize: 10, color: '#9a9a9a', textAlign: 'center', fontWeight: 500 },
  stepLabelActive: { color: '#111111', fontWeight: 700 },
  stepLine: { position: 'absolute', top: 15, left: '55%', right: '-45%', height: 2, background: '#e4e4e4', zIndex: 0 },
  stepLineActive: { background: '#111111' },
  errorBox: { background: '#eaeaea', color: '#111111', borderRadius: 10, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 },
  urgentBanner: { background: '#f2f2f2', border: '1px solid #c9c9c9', borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8, color: '#1c1c1c' },
  fieldLabel: { fontSize: 13, fontWeight: 600, color: '#2e2e2e', marginBottom: 10 },
  typeRow: { display: 'flex', gap: 10, flexWrap: 'wrap' },
  typeBtn: { flex: 1, minWidth: 100, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 10px', borderRadius: 10, border: '1.5px solid #e4e4e4', background: '#fafafa', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: '#4a4a4a', transition: 'all 0.15s' },
  typeBtnActive: { border: '1.5px solid #111111', background: '#f5f5f5', color: '#111111', fontWeight: 700 },
  emptyDoctors: { textAlign: 'center', color: '#9a9a9a', padding: '32px 0' },
  emptyIcon: { marginBottom: 12 },
  doctorList: { display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 },
  doctorCard: { display: 'flex', alignItems: 'center', gap: 14, padding: '14px', border: '1.5px solid #e4e4e4', borderRadius: 12, cursor: 'pointer', background: '#fafafa', transition: 'all 0.15s' },
  doctorCardSelected: { border: '1.5px solid #111111', background: '#f5f5f5' },
  doctorAvatar: { width: 46, height: 46, borderRadius: '50%', background: '#111111', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, flexShrink: 0 },
  doctorInfo: { flex: 1 },
  doctorName: { fontWeight: 700, color: '#1c1c1c', fontSize: 15 },
  doctorSpec: { color: '#6b6b6b', fontSize: 13, marginTop: 2 },
  doctorMeta: { fontSize: 12, color: '#9a9a9a', marginTop: 3, display: 'flex', alignItems: 'center', gap: 8 },
  doctorExp: { fontSize: 12, color: '#9a9a9a' },
  onlinePill: { background: '#eaeaea', color: '#111111', borderRadius: 20, padding: '2px 8px', fontSize: 11, fontWeight: 600 },
  doctorCheck: { flexShrink: 0 },
  checkCircle: { width: 24, height: 24, borderRadius: '50%', background: '#111111', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 },
  slotsLoading: { color: '#9a9a9a', padding: '16px 0', fontSize: 14 },
  noSlots: { display: 'flex', alignItems: 'center', gap: 8, color: '#9a9a9a', fontSize: 14, padding: '12px 0' },
  slotGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 8, marginBottom: 4 },
  slotBtn: { padding: '10px 4px', borderRadius: 8, border: '1.5px solid #e4e4e4', background: '#fafafa', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#2e2e2e', textAlign: 'center', transition: 'all 0.12s' },
  slotBtnActive: { background: '#111111', color: '#fff', border: '1.5px solid #111111' },
  summary: { background: '#fafafa', borderRadius: 10, padding: '4px 16px', marginBottom: 16 },
  triageSummaryBox: { background: '#f5f5f5', border: '1px solid #e4e4e4', borderRadius: 10, padding: '14px 16px', marginBottom: 20 },
  triageSummaryLabel: { fontSize: 11, fontWeight: 700, color: '#2e2e2e', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 },
  triageSummaryText: { fontSize: 13, color: '#1c1c1c', lineHeight: 1.6, margin: 0 },
  navRow: { display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 8 },
};
