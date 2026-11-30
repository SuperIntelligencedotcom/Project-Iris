import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import DemoCall from './pages/demo/DemoCall';
import { createCallTones } from './services/tones';

/**
 * The example call has to make a sound.
 *
 * It was shipped silent: it rang, connected and played out a whole
 * consultation without a single noise, and the first thing anyone watching it
 * said was that they could not hear anything. The captions were there, so
 * nothing looked broken, which is what made it worth a test rather than a
 * fix.
 *
 * These run in jsdom, which has neither speech synthesis nor Web Audio, so
 * the silent-browser path is exercised for free by every assertion that does
 * not stub them.
 */

const renderCall = (mode = 'video') => render(
  <MemoryRouter initialEntries={[`/demo/${mode}`]}>
    <Routes><Route path="/demo/:mode" element={<DemoCall />} /></Routes>
  </MemoryRouter>,
);

/** Enough of the speech API for the call to talk into. */
function stubSpeech() {
  const spoken = [];
  const cancel = jest.fn();
  window.SpeechSynthesisUtterance = function Utterance(text) { this.text = text; };
  window.speechSynthesis = {
    getVoices: () => [],
    speak: (utterance) => { spoken.push(utterance.text); setTimeout(() => utterance.onend?.(), 0); },
    cancel,
    onvoiceschanged: null,
  };
  return { spoken, cancel };
}

/**
 * Ring for a moment, connect, then run the call on second by second.
 *
 * One advance per second rather than one big jump: the call timer is an
 * interval started by an effect, and an effect that has not run yet has no
 * interval to advance.
 */
async function runCall(seconds) {
  await act(async () => { jest.advanceTimersByTime(2600); });
  for (let i = 0; i < seconds; i++) {
    await act(async () => { jest.advanceTimersByTime(1000); });
  }
}

beforeEach(() => { jest.useFakeTimers(); });

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  delete window.speechSynthesis;
  delete window.SpeechSynthesisUtterance;
});

test('the doctor is heard, not just read', async () => {
  const { spoken } = stubSpeech();
  renderCall('video');

  await runCall(3);
  expect(spoken.join(' ')).toMatch(/can you hear me clearly/i);
});

test('you do not hear your own replies played back at you', async () => {
  const { spoken } = stubSpeech();
  renderCall('video');

  await runCall(8);
  // The patient's line lands at six seconds and belongs to the person
  // holding the phone.
  expect(spoken.join(' ')).toMatch(/dizziness in the mornings|can you hear me clearly/i);
  expect(spoken.join(' ')).not.toMatch(/Yes doctor, I can hear you/i);
});

test('the sound can be turned off, and turning it off stops the voice', async () => {
  const { cancel } = stubSpeech();
  renderCall('video');
  await runCall(3);

  const off = screen.getByText('Sound').closest('button');
  cancel.mockClear();
  await act(async () => { fireEvent.click(off); });

  expect(cancel).toHaveBeenCalled();
  expect(screen.getByText('Sound off')).toBeInTheDocument();
});

test('a voice call offers the sound switch too', async () => {
  stubSpeech();
  renderCall('phone');
  await runCall(3);
  expect(screen.getByText('Sound')).toBeInTheDocument();
});

test('a browser with no voice says so instead of playing silence', async () => {
  // No stub: jsdom has no speech synthesis, like the phones that do not.
  renderCall('video');
  await runCall(3);

  expect(screen.getByText(/this browser has no voice/i)).toBeInTheDocument();
  // The words are still on screen, which is the whole fallback.
  expect(screen.getByText(/can you hear me clearly/i)).toBeInTheDocument();
});

test('call tones are silent rather than fatal where there is no Web Audio', () => {
  const tones = createCallTones();
  expect(() => {
    tones.ring();
    tones.connected();
    tones.ended();
    tones.stopRing();
    tones.close();
  }).not.toThrow();
});

test('a ringing line actually sounds, where the browser can make a sound', () => {
  const started = [];
  const oscillator = () => ({
    type: 'sine',
    frequency: { setValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: (t) => started.push(t),
    stop: jest.fn(),
  });
  window.AudioContext = function FakeAudioContext() {
    this.currentTime = 0;
    this.state = 'running';
    this.destination = {};
    this.createOscillator = oscillator;
    this.createGain = () => ({
      gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
      connect: jest.fn(),
    });
    this.close = jest.fn();
    this.resume = jest.fn();
  };

  const tones = createCallTones();
  tones.ring();
  expect(started.length).toBeGreaterThan(0);

  tones.stopRing();
  tones.close();
  delete window.AudioContext;
});
