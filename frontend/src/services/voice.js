/**
 * Speech, in and out.
 *
 * Both halves of this file exist to fix the same complaint: talking to the
 * agent felt like being cut off.
 *
 * Speaking out (`speaker`):
 *   The default browser voice is the robotic one. Every modern browser ships
 *   better voices than its default pick — Apple's Siri and "Enhanced" voices,
 *   Microsoft's "Natural" neural voices, Google's remote voices — and they are
 *   free. `pickVoice` ranks what is installed and chooses the best, then the
 *   text is spoken sentence by sentence with small gaps, because a single long
 *   utterance both sounds breathless and gets silently truncated in Chrome.
 *
 * Listening (`createListener`):
 *   The old implementation set `continuous = false`, which ends recognition at
 *   the first pause in speech. A patient drawing breath mid-sentence was
 *   treated as a patient who had finished. This keeps recognition running,
 *   accumulates the final transcript across pauses, and only reports the turn
 *   as over after a long, visible, cancellable silence — or when the patient
 *   says so.
 */

// ─── Voice selection ──────────────────────────────────────────────────────────

// Highest first. Scored on substrings, so new voices in the same families are
// picked up without changing this list.
const VOICE_RANK = [
  { match: /Siri/i,                      score: 100 },
  { match: /Natural/i,                   score: 96 },   // Microsoft neural
  { match: /Neural/i,                    score: 94 },
  { match: /Enhanced|Premium/i,          score: 90 },   // Apple downloaded voices
  { match: /Google (US|UK) English/i,    score: 82 },
  { match: /Google/i,                    score: 74 },
  { match: /Samantha|Serena|Daniel|Karen|Moira|Tessa|Fiona/i, score: 66 },
  { match: /Microsoft (Aria|Jenny|Guy|Libby|Sonia|Ryan)/i,    score: 62 },
];

// Voices to actively avoid: the novelty and formant-synthesis ones that are
// the reason "computer voice" means what it means.
const AVOID = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Deranged|Hysterical|Princess|eSpeak|espeak/i;

let cachedVoices = null;

/** All usable voices, cached. Chrome populates these asynchronously. */
export function loadVoices() {
  if (!window.speechSynthesis) return [];
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length) cachedVoices = voices;
  return cachedVoices || voices;
}

/** Resolves once the browser has actually populated its voice list. */
export function voicesReady(timeoutMs = 2500) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve([]);
    const existing = loadVoices();
    if (existing.length) return resolve(existing);

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.onvoiceschanged = null;
      resolve(loadVoices());
    };
    window.speechSynthesis.onvoiceschanged = finish;
    setTimeout(finish, timeoutMs);
  });
}

/**
 * The best installed voice for a language.
 * @param {string} lang BCP-47 prefix, e.g. 'en'
 */
export function pickVoice(lang = 'en') {
  const voices = loadVoices();
  if (!voices.length) return null;

  const scored = voices
    .filter((v) => !AVOID.test(v.name))
    .map((v) => {
      let score = 0;
      for (const rank of VOICE_RANK) {
        if (rank.match.test(v.name)) { score = rank.score; break; }
      }
      // Language fit matters more than a fancy name in the wrong language.
      if (v.lang?.toLowerCase().startsWith(lang.toLowerCase())) score += 40;
      else if (v.lang?.toLowerCase().startsWith('en')) score += 8;
      // A local voice never stalls on a slow connection.
      if (v.localService) score += 4;
      if (v.default) score += 2;
      return { voice: v, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.voice || voices[0] || null;
}

/** A human-readable note about which voice is being used. */
export function voiceLabel(lang = 'en') {
  const v = pickVoice(lang);
  return v ? `${v.name}${v.localService ? '' : ' (online)'}` : 'no voice available';
}

// ─── Speaking ─────────────────────────────────────────────────────────────────

/**
 * Split into speakable chunks. Sentence-sized pieces sound measured rather
 * than breathless, and keep each utterance short enough that Chrome does not
 * cut it off part-way.
 */
function chunk(text, maxLen = 180) {
  const clean = String(text || '')
    .replace(/\s*\n\s*/g, '. ')      // newlines become pauses, not silence
    .replace(/^[•\-*]\s*/gm, '')
    .replace(/[*_#`]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.{2,}/g, '.')
    .trim();
  if (!clean) return [];

  const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  const out = [];
  let buffer = '';

  sentences.forEach((raw) => {
    const sentence = raw.trim();
    if (!sentence) return;
    if ((buffer + ' ' + sentence).trim().length <= maxLen) {
      buffer = (buffer + ' ' + sentence).trim();
    } else {
      if (buffer) out.push(buffer);
      if (sentence.length <= maxLen) buffer = sentence;
      else {
        // A very long sentence: break on commas rather than mid-word.
        sentence.split(/,\s*/).forEach((part, i, arr) => {
          const piece = i < arr.length - 1 ? `${part},` : part;
          if ((buffer + ' ' + piece).trim().length <= maxLen) buffer = (buffer + ' ' + piece).trim();
          else { if (buffer) out.push(buffer); buffer = piece; }
        });
      }
    }
  });
  if (buffer) out.push(buffer);
  return out;
}

/**
 * A speaker that can be interrupted cleanly.
 *
 * `speak` resolves when the whole text has been read, or immediately if it was
 * cancelled — the caller never has to work out which.
 */
export function createSpeaker({ lang = 'en', rate = 0.97, pitch = 1.0, volume = 1 } = {}) {
  let generation = 0;
  let speaking = false;

  const cancel = () => {
    generation += 1;
    speaking = false;
    try { window.speechSynthesis?.cancel(); } catch { /* nothing to cancel */ }
  };

  const speak = (text, { onStart, onEnd, onChunk } = {}) => new Promise((resolve) => {
    if (!window.speechSynthesis) { onEnd?.(); return resolve('unsupported'); }

    const pieces = chunk(text);
    if (!pieces.length) { onEnd?.(); return resolve('empty'); }

    cancel();
    const mine = ++generation;
    speaking = true;
    onStart?.();

    const voice = pickVoice(lang);
    let i = 0;

    const next = () => {
      if (mine !== generation) return resolve('cancelled');
      if (i >= pieces.length) {
        speaking = false;
        onEnd?.();
        return resolve('done');
      }
      const piece = pieces[i++];
      onChunk?.(piece, i - 1, pieces.length);

      const utter = new SpeechSynthesisUtterance(piece);
      if (voice) { utter.voice = voice; utter.lang = voice.lang; }
      // Slightly under natural pace: this is read by people who are unwell,
      // and often in a second language.
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = volume;
      utter.onend = () => setTimeout(next, 150);   // a beat between sentences
      utter.onerror = () => setTimeout(next, 80);

      try { window.speechSynthesis.speak(utter); } catch { setTimeout(next, 0); }
    };

    next();
  });

  return { speak, cancel, get speaking() { return speaking; } };
}

// ─── Listening ────────────────────────────────────────────────────────────────

export const speechRecognitionSupported = () =>
  Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

/**
 * A listener that waits for the patient to actually finish.
 *
 * @param {object} opts
 * @param {number} opts.silenceMs      how long a pause may be before the turn
 *                                     is treated as finished. Three seconds —
 *                                     long enough to think, draw breath, or
 *                                     look something up.
 * @param {number} opts.graceMs        a visible, cancellable countdown before
 *                                     anything is submitted
 * @param {function} opts.onTranscript (finalText, interimText) on every update
 * @param {function} opts.onSilence    (secondsLeft) during the countdown
 * @param {function} opts.onFinish     (finalText) the turn is over
 * @param {function} opts.onError      (code)
 * @param {function} opts.onSpeechStart fired the moment speech is detected,
 *                                     so the caller can stop the agent talking
 */
export function createListener({
  lang = 'en-US',
  silenceMs = 3000,
  graceMs = 1500,
  onTranscript,
  onSilence,
  onFinish,
  onError,
  onSpeechStart,
} = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;

  let rec = null;
  let active = false;          // the caller wants to be listening
  let finalText = '';
  let interimText = '';
  let silenceTimer = null;
  let countdownTimer = null;
  let spokeThisTurn = false;

  const clearTimers = () => {
    clearTimeout(silenceTimer); silenceTimer = null;
    clearInterval(countdownTimer); countdownTimer = null;
  };

  /** Any speech activity cancels a pending finish. The patient is still going. */
  const activity = () => {
    clearTimers();
    onSilence?.(null);
    if (!active) return;
    silenceTimer = setTimeout(startCountdown, silenceMs);
  };

  const startCountdown = () => {
    if (!active) return;
    const text = (finalText + ' ' + interimText).trim();
    if (!text) {                       // silence with nothing said: keep waiting
      silenceTimer = setTimeout(startCountdown, silenceMs);
      return;
    }
    let left = Math.ceil(graceMs / 1000);
    onSilence?.(left);
    countdownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearTimers();
        onSilence?.(null);
        finish();
      } else {
        onSilence?.(left);
      }
    }, 1000);
  };

  const finish = () => {
    const text = (finalText + ' ' + interimText).trim();
    stop();
    if (text) onFinish?.(text);
  };

  const build = () => {
    const r = new SR();
    r.continuous = true;        // the whole point: a pause is not the end
    r.interimResults = true;    // so the patient can see they are being heard
    r.lang = lang;
    r.maxAlternatives = 1;

    r.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) finalText = `${finalText} ${text}`.trim();
        else interim += text;
      }
      interimText = interim.trim();
      if (!spokeThisTurn && (finalText || interimText)) {
        spokeThisTurn = true;
        onSpeechStart?.();
      }
      onTranscript?.(finalText, interimText);
      activity();
    };

    r.onspeechstart = () => {
      if (!spokeThisTurn) { spokeThisTurn = true; onSpeechStart?.(); }
      activity();
    };
    r.onaudiostart = activity;

    // The engine stops itself for its own reasons — a long silence, a network
    // blip, an OS hiccup. If the caller still wants to listen, start again.
    r.onend = () => {
      if (!active) return;
      try { r.start(); } catch { /* already starting */ }
    };

    r.onerror = (event) => {
      // 'no-speech' and 'aborted' are routine; restart quietly rather than
      // telling the patient something went wrong.
      if (['no-speech', 'aborted', 'audio-capture'].includes(event.error)) {
        if (active) { try { r.start(); } catch { /* ignore */ } }
        return;
      }
      active = false;
      clearTimers();
      onError?.(event.error);
    };

    return r;
  };

  function start({ reset = true } = {}) {
    if (reset) { finalText = ''; interimText = ''; }
    spokeThisTurn = false;
    active = true;
    rec = rec || build();
    rec.lang = lang;
    try { rec.start(); } catch { /* already running */ }
    activity();
  }

  function stop() {
    active = false;
    clearTimers();
    onSilence?.(null);
    try { rec?.stop(); } catch { /* not running */ }
  }

  /** Throw away this turn's transcript without submitting it. */
  function clear() {
    finalText = '';
    interimText = '';
    onTranscript?.('', '');
  }

  return {
    start,
    stop,
    clear,
    finishNow: finish,
    get transcript() { return (finalText + ' ' + interimText).trim(); },
    get listening() { return active; },
  };
}
