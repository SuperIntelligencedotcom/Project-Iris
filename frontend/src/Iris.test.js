import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import Landing from './pages/Landing';
import IrisAgent from './components/IrisAgent';
import CallOffers from './components/CallOffers';
import { AuthContext } from './context/AuthContext';
import { createListener, pickVoice, speechRecognitionSupported } from './services/voice';

/**
 * Render smoke tests for the Iris surfaces.
 *
 * These run in jsdom, which has neither speech synthesis nor speech
 * recognition — which is the point. Every one of these screens has to render
 * and stay usable on a browser with no voice support at all, because a good
 * share of the people using this are on one.
 */

const withAuth = (ui, user = { id: 'u1', name: 'Test Patient', role: 'patient', language: 'en' }) => (
  <AuthContext.Provider value={{ user, token: 't', API: 'http://localhost:5001/api', loading: false,
    login: () => {}, logout: () => {}, updateUser: () => {} }}>
    <MemoryRouter>{ui}</MemoryRouter>
  </AuthContext.Provider>
);

// ─── Landing ──────────────────────────────────────────────────────────────────

test('the landing page leads with the product claim, not a booking form', () => {
  render(<MemoryRouter><Landing /></MemoryRouter>);
  // Appears twice by design: the headline, and the ad's closing frame.
  expect(screen.getAllByText(/care that starts with/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/an answer/i).length).toBeGreaterThan(0);
  // Nothing on the page ACTS as an invitation to browse clinicians or book a
  // slot. The words "choose a doctor" do appear — in the ad's opening frame,
  // where the old way is shown being struck out — so this checks the
  // controls rather than the prose.
  const actions = screen.getAllByRole('button').map((b) => b.textContent.toLowerCase());
  expect(actions.some((a) => /choose a doctor|pick a doctor|browse doctors/.test(a))).toBe(false);
  expect(actions.some((a) => /book an appointment|book a visit|find a slot/.test(a))).toBe(false);
});

test('the landing page offers the ad and a way in', () => {
  render(<MemoryRouter><Landing /></MemoryRouter>);
  expect(screen.getAllByText(/watch/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/get started/i).length).toBeGreaterThan(0);
});

test('the landing page explains that doctors offer the call', () => {
  render(<MemoryRouter><Landing /></MemoryRouter>);
  expect(screen.getByText(/A doctor offers you a call/i)).toBeInTheDocument();
  expect(screen.getByText(/never request one/i)).toBeInTheDocument();
});

// ─── The agent ────────────────────────────────────────────────────────────────

test('the agent offers a typing route even with no speech support', () => {
  render(withAuth(<IrisAgent careRequestId="cr1" />));
  expect(screen.getByText(/Talk to Iris first/i)).toBeInTheDocument();
  expect(screen.getByText(/Type to it/i)).toBeInTheDocument();
  // jsdom has no SpeechRecognition, so the speak option explains itself
  // rather than silently failing.
  expect(screen.getByText(/does not support speech/i)).toBeInTheDocument();
});

test('the agent promises not to cut the patient off', () => {
  render(withAuth(<IrisAgent careRequestId="cr1" />));
  expect(screen.getByText(/Nothing is cut short/i)).toBeInTheDocument();
});

test('the agent never tells a patient to be brief', () => {
  const { container } = render(withAuth(<IrisAgent careRequestId="cr1" />));
  expect(container.textContent).not.toMatch(/one thing at a time|be brief|keep it short/i);
});

test('the typing box does not submit on a stray Enter with shift held', () => {
  render(withAuth(<IrisAgent careRequestId="cr1" />));
  fireEvent.click(screen.getByText(/Type to it/i));
  const box = screen.getByPlaceholderText(/write as much as you like/i);
  fireEvent.change(box, { target: { value: 'half a thought' } });
  fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
  // Still there — a shift+enter is a new line, not a send.
  expect(box).toHaveValue('half a thought');
});

// ─── Call offers ──────────────────────────────────────────────────────────────

const offer = {
  id: 'c1', status: 'pending', attempt: 1, mode: 'video',
  proposedAt: new Date(Date.now() + 36e5 * 30).toISOString(),
  note: 'To review your blood pressure readings',
  doctor: { name: 'Dr. Amina Hassan', doctorProfile: { specialization: 'General Practice' } },
};

test('a call offer gives the patient exactly two choices', () => {
  render(withAuth(<CallOffers offers={[offer]} />));
  expect(screen.getByText(/A doctor has offered you a call/i)).toBeInTheDocument();
  expect(screen.getByText(/That works/i)).toBeInTheDocument();
  expect(screen.getByText(/Not then/i)).toBeInTheDocument();
  // And no third one that amounts to requesting a call themselves.
  expect(screen.queryByText(/request a call/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/pick a time/i)).not.toBeInTheDocument();
});

test('declining is framed as the system finding another time', () => {
  render(withAuth(<CallOffers offers={[offer]} />));
  expect(screen.getByText(/another time straight away/i)).toBeInTheDocument();
  expect(screen.getByText(/do not have to find one/i)).toBeInTheDocument();
});

test('an automatically re-offered time says so', () => {
  render(withAuth(<CallOffers offers={[{ ...offer, autoProposed: true, attempt: 2 }]} />));
  expect(screen.getByText(/New time for you/i)).toBeInTheDocument();
  expect(screen.getByText(/Offer 2/i)).toBeInTheDocument();
});

test('a confirmed call shows a join button that waits for the hour', () => {
  render(withAuth(<CallOffers offers={[{ ...offer, status: 'accepted' }]} />));
  expect(screen.getByText(/Confirmed/i)).toBeInTheDocument();
  const join = screen.getByText(/Opens 15 minutes before/i);
  expect(join.closest('button')).toBeDisabled();
});

// ─── Voice service ────────────────────────────────────────────────────────────

test('the voice service degrades rather than throwing where speech is absent', () => {
  expect(speechRecognitionSupported()).toBe(false);
  expect(pickVoice('en')).toBeNull();
  expect(createListener({})).toBeNull();
});
