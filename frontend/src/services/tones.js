/**
 * Call tones.
 *
 * A call that makes no sound at all reads as a broken call, which is exactly
 * how the example call was landing: the screen rang, connected and held a
 * conversation in total silence, and the first thing anyone said about it was
 * that they could not hear anything.
 *
 * These are the sounds a phone makes around a call, synthesised rather than
 * loaded, so there is no audio file to ship, cache or fail to download on a
 * thin connection. The voices themselves come from `services/voice.js`.
 *
 * Every call is safe on a browser with no Web Audio at all: the context is
 * created lazily, failure is swallowed, and the caller gets silence rather
 * than an exception.
 */

const Ctor = () =>
  (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;

export const audioSupported = () => Boolean(Ctor());

/**
 * A small set of call sounds sharing one audio context.
 *
 * Browsers start an audio context suspended until the page has been
 * interacted with. Every entry point resumes it first, which is enough
 * because the example call is only ever reached by tapping a button.
 */
export function createCallTones() {
  let ctx = null;
  let ringTimer = null;
  let closed = false;

  const context = () => {
    if (closed) return null;
    const AudioCtor = Ctor();
    if (!AudioCtor) return null;
    if (!ctx) {
      try { ctx = new AudioCtor(); } catch { return null; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch { /* stays silent */ } }
    return ctx;
  };

  /**
   * One tone, with a soft attack and release. A square edge on a sine wave
   * is audible as a click, which sounds like a fault rather than a phone.
   *
   * @param {number[]} freqs   frequencies sounded together
   * @param {number} delay     seconds from now
   * @param {number} duration  seconds
   * @param {number} peak      gain at the top of the envelope
   */
  const tone = (freqs, delay, duration, peak = 0.08) => {
    const audio = context();
    if (!audio) return;
    const start = audio.currentTime + delay;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
    gain.gain.setValueAtTime(peak, start + duration - 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    gain.connect(audio.destination);

    freqs.forEach((freq) => {
      const osc = audio.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.connect(gain);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });
  };

  /** The double burst of a ringing line, repeating until it is stopped. */
  const ring = () => {
    stopRing();
    if (!context()) return;
    const burst = () => {
      tone([400, 450], 0, 0.4, 0.06);
      tone([400, 450], 0.6, 0.4, 0.06);
    };
    burst();
    ringTimer = setInterval(burst, 2000);
  };

  const stopRing = () => {
    clearInterval(ringTimer);
    ringTimer = null;
  };

  /** Two rising notes: the line has opened. */
  const connected = () => {
    tone([587.33], 0, 0.12, 0.07);   // D5
    tone([880], 0.13, 0.18, 0.07);   // A5
  };

  /** Two falling notes: the line has closed. */
  const ended = () => {
    tone([523.25], 0, 0.14, 0.06);   // C5
    tone([392], 0.15, 0.22, 0.06);   // G4
  };

  const close = () => {
    stopRing();
    closed = true;
    try { ctx?.close(); } catch { /* already gone */ }
    ctx = null;
  };

  return { ring, stopRing, connected, ended, close };
}
