import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Video, Phone, MessageSquare, Pill, FileText, CreditCard, Calendar, ArrowRight } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { LiveDot } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { c, grad, shadow, radius } from '../../theme';

const TYPE_ICON = { video: Video, voice: Phone, text: MessageSquare };
const TYPE_WORD = { video: 'Video call', voice: 'Phone call', text: 'Text chat' };

export default function PatientDashboard() {
  const { user, API } = useAuth();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API}/appointments`)
      .then(({ data }) => setAppointments(data))
      .catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  }, [API]);

  // The one appointment that matters: live now, or the soonest one coming up.
  const live = appointments.find((a) => a.status === 'active');
  const next = live || appointments
    .filter((a) => ['confirmed', 'pending'].includes(a.status) && new Date(a.scheduledAt) > new Date(Date.now() - 36e5))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0];

  const firstName = user?.name?.split(' ')[0] || '';

  return (
    <Layout title="Home">
      {/* ── Greeting ─────────────────────────────────────────────────────── */}
      <div className="sheen" style={st.hero}>
        <div style={{ position: 'relative' }}>
          <div style={st.heroHi}>Hello,</div>
          <div style={st.heroName}>{firstName}</div>
        </div>
      </div>

      {/* ── The one big thing: your next appointment ──────────────────────── */}
      {loading ? (
        <div style={st.skeleton} />
      ) : next ? (
        <NextAppointment appt={next} isLive={!!live} onJoin={() => navigate(`/consult/${next.roomId || next.id}`)} />
      ) : (
        <Card style={{ marginBottom: 16, textAlign: 'center', padding: '34px 20px' }}>
          <Calendar size={30} color="#c7c2bc" strokeWidth={1.5} />
          <p style={{ color: c.muted, margin: '12px 0 18px', fontSize: 15 }}>You have no appointments booked.</p>
          <button className="press" style={st.bigBtn} onClick={() => navigate('/book')}>
            See a doctor <ArrowRight size={18} />
          </button>
        </Card>
      )}

      {/* ── Book — always available, always obvious ───────────────────────── */}
      <button className="press" style={st.bookBar} onClick={() => navigate('/book')}>
        <span>See a doctor</span>
        <ArrowRight size={18} />
      </button>

      {/* ── Three plain shortcuts. Nothing else. ──────────────────────────── */}
      <div style={st.tiles}>
        <Tile icon={Pill}       label="My medicines" onClick={() => navigate('/prescriptions')} />
        <Tile icon={FileText}   label="My records"   onClick={() => navigate('/records')} />
        <Tile icon={CreditCard} label="Payments"     onClick={() => navigate('/payments')} />
      </div>

      {/* First time here? Watch what a call looks like before booking one. */}
      <button className="press" style={st.demoLink} onClick={() => navigate('/demo')}>
        Never done this before? See an example call
      </button>
    </Layout>
  );
}

/** The hero card: who, when, and one button the size of a thumb. */
function NextAppointment({ appt, isLive, onJoin }) {
  const when = new Date(appt.scheduledAt);
  const Icon = TYPE_ICON[appt.consultationType] || Video;
  const today = when.toDateString() === new Date().toDateString();

  const dayLabel = isLive ? 'Happening now'
    : today ? `Today at ${when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : `${when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at ${when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  // You can join a live call, or one starting within 15 minutes.
  const joinable = isLive || (when - Date.now()) < 15 * 60000;

  return (
    <Card padding={0} style={{ marginBottom: 16, overflow: 'hidden' }}>
      <div style={st.nextTop}>
        <div style={st.nextLabel}>
          {isLive && <LiveDot />}
          {isLive ? 'Your doctor is waiting' : 'Your next appointment'}
        </div>
        <div style={st.nextWhen}>{dayLabel}</div>

        <div style={st.doctorRow}>
          <div style={st.avatar}>{appt.doctor?.name?.[0]?.toUpperCase() || 'D'}</div>
          <div style={{ minWidth: 0 }}>
            <div style={st.doctorName}>Dr. {appt.doctor?.name?.replace(/^Dr\.?\s*/i, '') || '—'}</div>
            <div style={st.doctorMeta}>
              <Icon size={13} strokeWidth={2} /> {TYPE_WORD[appt.consultationType] || 'Video call'}
            </div>
          </div>
        </div>
      </div>

      <div style={st.nextFoot}>
        <button className="press" style={{ ...st.bigBtn, width: '100%', opacity: joinable ? 1 : 0.4, cursor: joinable ? 'pointer' : 'not-allowed' }} onClick={joinable ? onJoin : undefined} disabled={!joinable}>
          <Icon size={19} strokeWidth={2} /> {isLive ? 'Join now' : 'Start appointment'}
        </button>
        {!joinable && <p style={st.footHint}>The button turns on 15 minutes before your time.</p>}
      </div>
    </Card>
  );
}

function Tile({ icon: Icon, label, onClick }) {
  return (
    <button className="lift press" style={st.tile} onClick={onClick}>
      <Icon size={22} color={c.ink} strokeWidth={1.7} />
      <span style={st.tileLabel}>{label}</span>
    </button>
  );
}

const st = {
  hero: { background: grad.inkAcross, borderRadius: radius.lg, padding: '26px 24px', marginBottom: 16, boxShadow: shadow.md },
  heroHi: { color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  heroName: { color: '#fff', fontSize: 26, fontWeight: 800, marginTop: 2, letterSpacing: '-0.02em' },

  skeleton: { height: 196, background: '#eae7e3', borderRadius: radius.md, marginBottom: 16 },

  nextTop: { padding: '20px 20px 18px' },
  nextLabel: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, fontWeight: 700, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.07em' },
  nextWhen: { fontSize: 21, fontWeight: 800, color: c.ink, margin: '8px 0 18px', letterSpacing: '-0.02em' },
  doctorRow: { display: 'flex', alignItems: 'center', gap: 13 },
  avatar: { width: 46, height: 46, borderRadius: '50%', background: 'linear-gradient(145deg, #3a3734, #000)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, flexShrink: 0 },
  doctorName: { fontSize: 16, fontWeight: 700, color: c.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  doctorMeta: { display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: c.muted, marginTop: 3 },

  nextFoot: { padding: '0 20px 20px' },
  footHint: { margin: '9px 0 0', fontSize: 12, color: c.faint, textAlign: 'center' },

  bigBtn: { background: grad.inkDown, color: '#fff', border: '1px solid #000', borderRadius: radius.sm, padding: '16px 24px', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9 },

  bookBar: { width: '100%', background: '#fff', border: `1.5px solid ${c.ink}`, borderRadius: radius.sm, padding: '15px 20px', fontSize: 15, fontWeight: 700, color: c.ink, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },

  tiles: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 },
  tile: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.md, padding: '20px 12px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, boxShadow: shadow.sm },
  tileLabel: { fontSize: 13, fontWeight: 600, color: c.body, textAlign: 'center' },

  demoLink: { display: 'block', width: '100%', background: 'none', border: 'none', color: c.muted, fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '20px 0 4px', textAlign: 'center', textDecoration: 'underline', textUnderlineOffset: 3 },
};
