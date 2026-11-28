/**
 * Negation detection.
 *
 * "No chest pain either" must not score as a cardiac event, and "no fever"
 * must not match a dengue surge. Patients and clinical summaries both rule
 * things out constantly, so a triage system that matches on bare keywords
 * ranks the calmest patient in the queue first.
 *
 * This is deliberately a narrow window rather than a parser: look back from
 * the match to the nearest clause boundary, and see whether a negation cue
 * sits in between. That handles the phrasings that actually occur ("no X",
 * "not any X", "denies X", "X-free", "without X") without pretending to
 * understand the sentence.
 */

const CUES = [
  'no', 'not', "n't", 'never', 'without', 'denies', 'denied', 'deny',
  'negative for', 'free of', 'nor', 'none', 'nothing', 'neither', 'rules out', 'ruled out',
];

// A clause boundary resets the window — "I have chest pain, but no fever"
// must not read the "no" as applying to the chest pain, and vice versa.
const BOUNDARY = /[.;!?]|,\s*(?:but|and|although|though)\b|\bbut\b|\balthough\b/;

const WINDOW = 44;   // characters of lookback

/** Is this one occurrence of `term`, at `index`, inside a negation? */
function occurrenceNegated(text, index) {
  const before = text.slice(Math.max(0, index - WINDOW), index);

  // Cut the window at the last clause boundary, so only the current clause counts.
  let clause = before;
  let lastBoundary = -1;
  const re = new RegExp(BOUNDARY.source, 'gi');
  let m;
  while ((m = re.exec(before)) !== null) lastBoundary = m.index + m[0].length;
  if (lastBoundary >= 0) clause = before.slice(lastBoundary);

  return CUES.some((cue) => {
    const pattern = cue.includes(' ') || cue.startsWith("n'")
      ? new RegExp(`${cue.replace(/'/g, "['’]")}\\b`, 'i')
      : new RegExp(`\\b${cue}\\b`, 'i');
    return pattern.test(clause);
  });
}

/**
 * Does `text` assert `term` rather than rule it out?
 * True if at least one occurrence is not negated — someone who says "no chest
 * pain" in one sentence and "the chest pain is back" in the next does have it.
 */
function mentionsAffirmatively(text, term) {
  const t = (text || '').toLowerCase();
  const needle = (term || '').toLowerCase();
  if (!needle) return false;

  let from = 0;
  let sawAny = false;
  for (;;) {
    const i = t.indexOf(needle, from);
    if (i === -1) break;
    sawAny = true;
    if (!occurrenceNegated(t, i)) return true;
    from = i + needle.length;
  }
  return sawAny ? false : false;
}

/**
 * The regex equivalent of mentionsAffirmatively, for the red-flag patterns,
 * which have to tolerate the word order patients actually use.
 * True if at least one match of `re` sits outside a negation.
 */
function matchesAffirmatively(text, re) {
  const t = text || '';
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  const global = new RegExp(re.source, flags);
  let m;
  while ((m = global.exec(t)) !== null) {
    if (!occurrenceNegated(t.toLowerCase(), m.index)) return true;
    if (m.index === global.lastIndex) global.lastIndex++;   // zero-width guard
  }
  return false;
}

/** Does the term appear at all, negated or not? Used for reporting. */
function mentions(text, term) {
  return (text || '').toLowerCase().includes((term || '').toLowerCase());
}

module.exports = { mentionsAffirmatively, matchesAffirmatively, mentions, occurrenceNegated };
