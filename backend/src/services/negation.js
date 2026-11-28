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

// A clause boundary resets the window"I have chest pain, but no fever"
// must not read the "no" as applying to the chest pain, and vice versa.
const BOUNDARY = /[.;!?]|,\s*(?:but|and|although|though)\b|\bbut\b|\balthough\b/;

const WINDOW = 44;   // characters of lookback

/**
 * Reassurance, which is negation wearing different clothes.
 *
 * "No vision changes" is caught by the cues above. "My vision is fine" is not,
 * and it means exactly the same thing clinically. Without this, a patient
 * volunteering that something is normal was treated as reporting a red flag,
 * and got escalated for being thorough.
 */
const REASSURANCE = /^[^.;!?]{0,18}\b(?:is|are|was|were|seems?|seemed|feels?|felt|all)?\s*(?:fine|normal|ok|okay|alright|all right|unaffected|unchanged|good|clear|the same|no problem|no trouble|no issue)\b/i;

/** Does a reassurance phrase follow the match, in the same clause? */
function followedByReassurance(text, endIndex) {
  return REASSURANCE.test(text.slice(endIndex, endIndex + 40));
}

/** Is this one occurrence of `term`, at `index`, inside a negation? */
function occurrenceNegated(text, index, endIndex) {
  const before = text.slice(Math.max(0, index - WINDOW), index);

  // Cut the window at the last clause boundary, so only the current clause counts.
  let clause = before;
  let lastBoundary = -1;
  const re = new RegExp(BOUNDARY.source, 'gi');
  let m;
  while ((m = re.exec(before)) !== null) lastBoundary = m.index + m[0].length;
  if (lastBoundary >= 0) clause = before.slice(lastBoundary);

  // "X is fine" rules X out just as firmly as "no X".
  if (endIndex != null && followedByReassurance(text, endIndex)) return true;

  return CUES.some((cue) => {
    const pattern = cue.includes(' ') || cue.startsWith("n'")
      ? new RegExp(`${cue.replace(/'/g, "['’]")}\\b`, 'i')
      : new RegExp(`\\b${cue}\\b`, 'i');
    return pattern.test(clause);
  });
}

/**
 * Does `text` assert `term` rather than rule it out?
 * True if at least one occurrence is not negated, someone who says "no chest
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
    if (!occurrenceNegated(t, i, i + needle.length)) return true;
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

  // A multi-word pattern can swallow the negation that applies to it: the
  // pattern for a stiff neck matches the whole of "neck is not stiff", so
  // looking only at the text BEFORE the match finds nothing and the phrase
  // reads as a positive finding.
  //
  // The internal check cannot be unconditional, because some patterns are
  // *about* a negation. The one for a non-blanching rash matches "rash does
  // not fade", and cancelling that would discard a red flag that kills
  // children. So it is skipped for any pattern that carries a negation word
  // in its own source.
  const patternOwnsNegation = /n(?:'|’|\\')?t|\bnot\b|\bno\b|won|does ?n|do ?n|never/i.test(re.source);

  let m;
  while ((m = global.exec(t)) !== null) {
    const span = m[0].toLowerCase();
    const negatedInside = !patternOwnsNegation && CUES.some((cue) => {
      const p = cue.includes(' ') || cue.startsWith("n'")
        ? new RegExp(`${cue.replace(/'/g, "['’]")}\\b`, 'i')
        : new RegExp(`\\b${cue}\\b`, 'i');
      return p.test(span);
    });

    if (!negatedInside && !occurrenceNegated(t.toLowerCase(), m.index, m.index + m[0].length)) {
      return true;
    }
    if (m.index === global.lastIndex) global.lastIndex++;   // zero-width guard
  }
  return false;
}

/** Does the term appear at all, negated or not? Used for reporting. */
function mentions(text, term) {
  return (text || '').toLowerCase().includes((term || '').toLowerCase());
}

module.exports = {
  mentionsAffirmatively, matchesAffirmatively, mentions,
  occurrenceNegated, followedByReassurance,
};
