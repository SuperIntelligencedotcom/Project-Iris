import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Stethoscope, CalendarClock, ShieldCheck, ArrowRight, Play,
  Mic, Globe, Lock, Activity, Check,
} from 'lucide-react';
import Logo from '../components/Logo';
import DemoAd from '../components/DemoAd';
import { c, grad, iris, tone, radius, shadow } from '../theme';

/**
 * The Iris front page.
 *
 * One idea, stated once: care here starts with an answer, not with a booking
 * form. Everything below it is evidence for that claim — how the agent works,
 * what the doctor sees, and who is allowed to do what.
 */
export default function Landing() {
  const navigate = useNavigate();
  const [adOpen, setAdOpen] = useState(false);

  return (
    <div style={s.page}>
      {/* ── Bar ─────────────────────────────────────────────────────────── */}
      <header style={s.bar}>
        <Logo size={28} showName />
        <nav style={s.barNav}>
          <button data-compact style={s.barLink} onClick={() => setAdOpen(true)}>
            <Play size={13} /> Watch the ad
          </button>
          <button className="press" style={s.barCta} onClick={() => navigate('/login')}>
            Sign in
          </button>
        </nav>
      </header>

      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section style={s.hero} className="hero-wash">
        <div style={s.heroInner}>
          <div style={s.heroText} className="fade-up">
            <span style={s.eyebrow}>Telemedicine, the other way round</span>
            <h1 style={s.h1}>
              Care that starts with<br />
              <span style={s.h1Accent}>an answer.</span>
            </h1>
            <p style={s.lede}>
              Most health worries do not need an appointment — they need a straight answer today.
              So Iris starts with a clinical AI agent that listens properly and sorts out what it
              safely can. A doctor comes in when one is genuinely needed, and they come to you.
            </p>

            <div style={s.heroBtns}>
              <button className="press" style={s.primary} onClick={() => navigate('/login')}>
                Get started <ArrowRight size={18} />
              </button>
              <button className="press" style={s.secondary} onClick={() => setAdOpen(true)}>
                <Play size={16} /> Watch the 50-second ad
              </button>
            </div>

            <div style={s.heroFacts}>
              <Fact value="No booking" label="to get a first answer" />
              <Fact value="Ranked" label="doctor queue, by need" />
              <Fact value="One way" label="doctors call you" />
            </div>
          </div>

          {/* A live-looking fragment of the real product */}
          <div style={s.heroCard} className="fade-up">
            <div style={s.mockTop}>
              <Logo size={22} />
              <span style={s.mockTitle}>Iris</span>
              <span style={s.mockState}>Listening — take your time</span>
            </div>
            <div style={s.mockMine}>
              I have had a headache for three days, it is worse in the afternoon, and I have
              not been drinking much water because I have been on long shifts
            </div>
            <div style={s.mockTheirs}>
              Thank you — the long shifts and low fluids are almost certainly part of it.
              Where exactly is the tightness?
            </div>
            <div style={s.mockPlan}>
              <div style={s.mockPlanHead}>
                <Check size={13} color={tone.steady.fill} strokeWidth={3} /> Sorted — no doctor needed
              </div>
              <div style={s.mockPlanRow}>A large glass of water now, then keep sipping</div>
              <div style={s.mockPlanRow}>Paracetamol 1g with food, four times daily at most</div>
              <div style={s.mockPlanRow}>Come back if it is still there after three days</div>
            </div>
            <div style={s.mockMic}>
              <span style={s.mockMicBtn} className="pulse-ring"><Mic size={16} color="#fff" /></span>
              <span style={s.mockMicHint}>Pauses are fine. It waits until you have finished.</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── The ad, inline ──────────────────────────────────────────────── */}
      <section style={s.section}>
        <SectionHead
          kicker="See it work"
          title="Fifty seconds, start to finish"
          text="Narrated by your own browser's speech voice — nothing to download, nothing to buffer."
        />
        <div style={s.adWrap}>
          <DemoAd embedded />
        </div>
      </section>

      {/* ── How it works ────────────────────────────────────────────────── */}
      <section style={{ ...s.section, background: '#fff', borderTop: `1px solid ${c.line}`, borderBottom: `1px solid ${c.line}` }}>
        <SectionHead
          kicker="How it works"
          title="Three steps, and two of them are not yours"
          text="You describe the problem. Everything after that is the system's job."
        />
        <div style={s.steps}>
          <Step
            n="1" Icon={Sparkles}
            title="Tell Iris what is wrong"
            text="Speak or type, for as long as you like. Iris reads all of it and asks only what changes the advice. It will not cut you off, and it will not ask you something you already answered."
            points={['No doctor to choose', 'No calendar', 'No fee']}
          />
          <Step
            n="2" Icon={Stethoscope}
            title="Iris resolves it, or hands it on"
            text="Most problems end here with a plan you can act on today, and clear signs of when to come back. Anything beyond safe self-care goes to a clinician with every word already written up."
            points={['Advice you can use today', 'Safety-netted', 'Never prescribes or diagnoses']}
          />
          <Step
            n="3" Icon={CalendarClock}
            title="A doctor offers you a call"
            text="You never request one and you never hunt for a slot. The doctor proposes a time. Decline it and the system sends another automatically, from their next free slot."
            points={['Accept or decline, that is all', 'A new time arrives on its own', 'Nothing to chase']}
          />
        </div>
      </section>

      {/* ── For clinicians ──────────────────────────────────────────────── */}
      <section style={s.section}>
        <SectionHead
          kicker="For clinicians"
          title="A list ordered by who needs you most"
          text="Not by who booked first. Every case is scored out of a hundred, and every point carries a reason you can read."
        />
        <div style={s.clinGrid}>
          <div style={s.clinQueue}>
            {[
              { n: 'Hawa Sesay',   b: 'critical', v: 84, w: 'Child under 5 · fever and new rash · measles rising regionally' },
              { n: 'James Mwangi', b: 'high',     v: 58, w: 'BP 150/95 for seven days · new visual disturbance' },
              { n: 'Moussa Traoré',b: 'high',     v: 44, w: 'Oxygen 93% · COPD on file · waiting 34 hours' },
              { n: 'Ngozi Obi',    b: 'medium',   v: 31, w: 'Asthma control lost · reliever five times daily' },
              { n: 'Chipo Banda',  b: 'low',      v: 18, w: 'Fourth urinary infection this year' },
            ].map((r) => {
              const tn = { critical: tone.critical, high: tone.high, medium: tone.calm, low: tone.steady }[r.b];
              return (
                <div key={r.n} style={{ ...s.clinRow, borderLeft: `3px solid ${tn.fill}` }}>
                  <span style={{ ...s.clinScore, background: tn.wash, color: tn.text }}>{r.v}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={s.clinName}>{r.n}</span>
                    <span style={s.clinWhy}>{r.w}</span>
                  </span>
                </div>
              );
            })}
          </div>
          <div style={s.clinFeatures}>
            <Feature Icon={Activity} title="Vitals that argue for themselves"
              text="An oxygen saturation of 93 or a blood pressure of 180 moves someone up the list without anybody flagging it by hand." />
            <Feature Icon={Globe} title="Aware of what is circulating"
              text="The system researches current outbreaks and seasonal surges, so a fever during a dengue surge outranks a fever on a quiet week." />
            <Feature Icon={Stethoscope} title="The whole history before the call"
              text="Conditions, medicines, allergies, past visits, test results and the full Iris transcript — open before you dial and still open during." />
            <Feature Icon={Lock} title="Access that runs one way"
              text="Clinicians see patients. Patients do not see lists of clinicians, cannot read another patient's record, and cannot request a call." />
          </div>
        </div>
      </section>

      {/* ── Trust ───────────────────────────────────────────────────────── */}
      <section style={{ ...s.section, background: grad.inkDown, color: '#fff' }}>
        <div style={s.trustInner}>
          <h2 style={s.trustTitle}>Where Iris stops</h2>
          <p style={s.trustText}>
            Iris gives self-care advice and reassurance. It never prescribes, never diagnoses by name,
            and never decides that something serious can wait. Red flags — chest pain, stroke signs,
            breathing difficulty, a rash that does not fade — stop the conversation immediately and
            send you to emergency care, while alerting a doctor at the same time.
          </p>
          <div style={s.trustRow}>
            <TrustItem Icon={ShieldCheck} label="Escalates on low confidence" />
            <TrustItem Icon={Stethoscope} label="A clinician decides, not the agent" />
            <TrustItem Icon={Lock} label="Your record stays yours" />
          </div>
        </div>
      </section>

      {/* ── Close ───────────────────────────────────────────────────────── */}
      <section style={{ ...s.section, textAlign: 'center' }}>
        <Logo size={46} />
        <h2 style={s.closeTitle}>Start with the question you actually have.</h2>
        <button className="press" style={{ ...s.primary, margin: '0 auto' }} onClick={() => navigate('/login')}>
          Get started <ArrowRight size={18} />
        </button>
      </section>

      <footer style={s.footer}>
        <Logo size={20} showName nameSize={14} />
        <span style={s.footerText}>
          Iris is a demonstration platform. It does not replace emergency services.
          In an emergency call your local emergency number.
        </span>
      </footer>

      {adOpen && <DemoAd onClose={() => setAdOpen(false)} />}
    </div>
  );
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

function SectionHead({ kicker, title, text }) {
  return (
    <div style={s.sectionHead}>
      <span style={s.kicker}>{kicker}</span>
      <h2 style={s.h2}>{title}</h2>
      <p style={s.sectionText}>{text}</p>
    </div>
  );
}

function Fact({ value, label }) {
  return (
    <div style={s.fact}>
      <span style={s.factValue}>{value}</span>
      <span style={s.factLabel}>{label}</span>
    </div>
  );
}

function Step({ n, Icon, title, text, points }) {
  return (
    <div style={s.step} className="lift">
      <div style={s.stepTop}>
        <span style={s.stepN}>{n}</span>
        <span style={s.stepIcon}><Icon size={18} color={iris[600]} strokeWidth={2} /></span>
      </div>
      <h3 style={s.stepTitle}>{title}</h3>
      <p style={s.stepText}>{text}</p>
      <ul style={s.stepPoints}>
        {points.map((p) => (
          <li key={p} style={s.stepPoint}><Check size={13} color={tone.steady.fill} strokeWidth={3} /> {p}</li>
        ))}
      </ul>
    </div>
  );
}

function Feature({ Icon, title, text }) {
  return (
    <div style={s.feature}>
      <span style={s.featureIcon}><Icon size={16} color={iris[600]} strokeWidth={2} /></span>
      <div>
        <div style={s.featureTitle}>{title}</div>
        <div style={s.featureText}>{text}</div>
      </div>
    </div>
  );
}

function TrustItem({ Icon, label }) {
  return (
    <span style={s.trustItem}>
      <Icon size={15} strokeWidth={2.1} /> {label}
    </span>
  );
}

const s = {
  page: { minHeight: '100vh', background: c.canvas },

  bar: { position: 'sticky', top: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 22px', background: 'rgba(255,255,255,0.86)', backdropFilter: 'blur(10px)', borderBottom: `1px solid ${c.line}` },
  barNav: { display: 'flex', alignItems: 'center', gap: 10 },
  barLink: { display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: c.muted, fontSize: 13.5, fontWeight: 650, cursor: 'pointer' },
  barCta: { background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.sm, padding: '10px 20px', fontSize: 14, fontWeight: 750, cursor: 'pointer', boxShadow: shadow.sm },

  hero: { padding: '58px 22px 68px' },
  heroInner: { maxWidth: 1080, margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: 48, alignItems: 'center' },
  heroText: { minWidth: 0 },
  eyebrow: { display: 'inline-block', fontSize: 11.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.11em', color: iris[600], background: '#fff', border: `1px solid ${c.accentLine}`, borderRadius: radius.pill, padding: '6px 14px', marginBottom: 20 },
  h1: { fontSize: 'clamp(38px, 6vw, 62px)', fontWeight: 800, color: c.ink, letterSpacing: '-0.042em', lineHeight: 1.03, margin: '0 0 20px' },
  h1Accent: { background: `linear-gradient(100deg, ${iris[600]} 0%, ${iris[400]} 100%)`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' },
  lede: { fontSize: 17, color: c.muted, lineHeight: 1.68, maxWidth: 520, margin: '0 0 28px' },

  heroBtns: { display: 'flex', gap: 11, flexWrap: 'wrap', marginBottom: 32 },
  primary: { display: 'flex', alignItems: 'center', gap: 9, background: grad.accentDown, color: '#fff', border: 'none', borderRadius: radius.md, padding: '16px 28px', fontSize: 16, fontWeight: 750, cursor: 'pointer', boxShadow: shadow.accent },
  secondary: { display: 'flex', alignItems: 'center', gap: 9, background: '#fff', color: c.ink, border: `1.5px solid ${c.line}`, borderRadius: radius.md, padding: '16px 24px', fontSize: 15, fontWeight: 700, cursor: 'pointer' },

  heroFacts: { display: 'flex', gap: 30, flexWrap: 'wrap' },
  fact: { minWidth: 0 },
  factValue: { display: 'block', fontSize: 18, fontWeight: 800, color: c.ink, letterSpacing: '-0.025em' },
  factLabel: { display: 'block', fontSize: 12.5, color: c.muted, marginTop: 2 },

  heroCard: { background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.lg, padding: '18px 20px 20px', boxShadow: shadow.lg, minWidth: 0 },
  mockTop: { display: 'flex', alignItems: 'center', gap: 9, paddingBottom: 12, borderBottom: `1px solid ${c.lineSoft}`, marginBottom: 13 },
  mockTitle: { fontSize: 14, fontWeight: 750, color: c.ink },
  mockState: { marginLeft: 'auto', fontSize: 11.5, color: iris[600], fontWeight: 650 },
  mockMine: { background: grad.accentDown, color: '#fff', borderRadius: 15, borderBottomRightRadius: 4, padding: '12px 15px', fontSize: 13.5, lineHeight: 1.55, marginLeft: 'auto', maxWidth: '94%', marginBottom: 9 },
  mockTheirs: { background: c.canvasAlt, color: c.body, borderRadius: 15, borderBottomLeftRadius: 4, padding: '12px 15px', fontSize: 13.5, lineHeight: 1.55, maxWidth: '94%', marginBottom: 13 },
  mockPlan: { background: tone.steady.wash, border: `1px solid ${tone.steady.line}`, borderRadius: radius.md, padding: '13px 15px', marginBottom: 13 },
  mockPlanHead: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 750, color: tone.steady.text, marginBottom: 8 },
  mockPlanRow: { fontSize: 12.5, color: c.body, lineHeight: 1.5, padding: '3px 0' },
  mockMic: { display: 'flex', alignItems: 'center', gap: 11 },
  mockMicBtn: { width: 32, height: 32, borderRadius: '50%', background: grad.accentDown, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  mockMicHint: { fontSize: 12, color: c.muted },

  section: { padding: '64px 22px' },
  sectionHead: { maxWidth: 680, margin: '0 auto 38px', textAlign: 'center' },
  kicker: { display: 'inline-block', fontSize: 11.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.11em', color: iris[600], marginBottom: 12 },
  h2: { fontSize: 'clamp(26px, 3.6vw, 36px)', fontWeight: 800, color: c.ink, letterSpacing: '-0.032em', lineHeight: 1.15, margin: '0 0 12px' },
  sectionText: { fontSize: 15.5, color: c.muted, lineHeight: 1.65, margin: 0 },

  adWrap: { maxWidth: 760, margin: '0 auto' },

  steps: { maxWidth: 1080, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 },
  step: { background: c.canvas, border: `1px solid ${c.line}`, borderRadius: radius.lg, padding: '24px 24px 20px' },
  stepTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  stepN: { fontSize: 13, fontWeight: 800, color: '#fff', background: grad.accentDown, width: 28, height: 28, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  stepIcon: { width: 38, height: 38, borderRadius: 12, background: c.accentWash, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: 18, fontWeight: 780, color: c.ink, letterSpacing: '-0.02em', margin: '0 0 9px' },
  stepText: { fontSize: 14, color: c.muted, lineHeight: 1.65, margin: '0 0 15px' },
  stepPoints: { listStyle: 'none', margin: 0, padding: 0 },
  stepPoint: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: c.body, fontWeight: 600, padding: '4px 0' },

  clinGrid: { maxWidth: 1080, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 24, alignItems: 'start' },
  clinQueue: { display: 'flex', flexDirection: 'column', gap: 8, background: '#fff', border: `1px solid ${c.line}`, borderRadius: radius.lg, padding: 16, boxShadow: shadow.md },
  clinRow: { display: 'flex', alignItems: 'center', gap: 11, background: c.canvas, borderRadius: radius.sm, padding: '11px 13px' },
  clinScore: { width: 34, textAlign: 'center', borderRadius: 9, padding: '4px 0', fontSize: 13, fontWeight: 800, flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
  clinName: { display: 'block', fontSize: 13.5, fontWeight: 750, color: c.ink },
  clinWhy: { display: 'block', fontSize: 11.5, color: c.muted, marginTop: 2, lineHeight: 1.4 },
  clinFeatures: { display: 'flex', flexDirection: 'column', gap: 14 },
  feature: { display: 'flex', gap: 13 },
  featureIcon: { width: 34, height: 34, borderRadius: 10, background: c.accentWash, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  featureTitle: { fontSize: 14.5, fontWeight: 750, color: c.ink, marginBottom: 3 },
  featureText: { fontSize: 13.5, color: c.muted, lineHeight: 1.6 },

  trustInner: { maxWidth: 720, margin: '0 auto', textAlign: 'center' },
  trustTitle: { fontSize: 'clamp(24px, 3.2vw, 32px)', fontWeight: 800, letterSpacing: '-0.03em', margin: '0 0 16px' },
  trustText: { fontSize: 15.5, lineHeight: 1.7, color: 'rgba(255,255,255,0.74)', margin: '0 0 26px' },
  trustRow: { display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' },
  trustItem: { display: 'inline-flex', alignItems: 'center', gap: 7, background: 'rgba(255,255,255,0.09)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: radius.pill, padding: '8px 15px', fontSize: 13, fontWeight: 650 },

  closeTitle: { fontSize: 'clamp(24px, 3.4vw, 34px)', fontWeight: 800, color: c.ink, letterSpacing: '-0.032em', margin: '20px auto 26px', maxWidth: 560, lineHeight: 1.18 },

  footer: { borderTop: `1px solid ${c.line}`, padding: '26px 22px 34px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' },
  footerText: { fontSize: 12.5, color: c.faint, maxWidth: 440, lineHeight: 1.6 },
};
