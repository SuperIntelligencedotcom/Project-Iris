/**
 * The gate in front of every resolution.
 *
 * The agent used to resolve by default. A conversation fell through to
 * self-care advice unless something tripped a keyword, which meant every gap
 * in the keyword list was a patient told they did not need a doctor. A patient
 * who said "I have stomach pain and I was bleeding" was given antacid advice,
 * because the pattern for bleeding required the word "heavily".
 *
 * That is the wrong way round. Resolution now needs positive clearance, and
 * clearance is refused unless the case is affirmatively safe to close. The
 * default answer is no.
 *
 * The asymmetry is deliberate and worth stating plainly: a false escalation
 * costs a clinician ten minutes. A false resolution can kill someone. So this
 * gate is tuned for sensitivity, and it will refuse cases a doctor would have
 * been comfortable closing. That is the trade we want.
 */

const concepts = require('./concepts');
const redflags = require('./redflags');

/**
 * Concepts that forbid self-care advice outright, whatever else is going on
 * and however mildly they are phrased.
 *
 * `bleeding` is here with no qualifier required. An unqualified "I am
 * bleeding" cannot be assessed remotely: not the site, not the volume, not
 * the cause. The agent may ask about it, and must then hand it on. That
 * blocks some trivial cases, such as a nosebleed that has already stopped,
 * and we accept that cost.
 */
const NEVER_RESOLVE = [
  'bleeding',
  'chest_symptoms',
  'breathing_difficulty',
  'consciousness',
  'neuro_deficit',
  'pregnancy',
  'infant',
  'self_harm',
  'severe_pain',
  'systemic_alarm',
  'dehydration',
  'trauma',
  'immunosuppression',
  'fever_persistent',
];

/** Categories whose whole subject matter is never self-care. */
const NEVER_RESOLVE_CATEGORIES = ['chest', 'breathing', 'meningitis_concern'];

/**
 * Everything the patient has said, which is the only text a safety decision
 * may be made on. The agent's own words must never be fed back in, or its
 * reassurance becomes its own evidence.
 */
function patientText(conversation = []) {
  return conversation
    .filter((m) => m.role === 'user')
    .map((m) => m.content)
    .join(' . ');
}

/**
 * Can this case be closed with advice?
 *
 * @param {object} opts
 * @param {Array}  opts.conversation
 * @param {string} opts.category
 * @param {string} [opts.complaint]  the opening complaint, in case it is not
 *                                   in the conversation yet
 * @returns {{cleared: boolean, blockers: object[], reason: string|null, emergency: boolean}}
 */
function clearForSelfCare({ conversation = [], category = 'general', complaint = '' } = {}) {
  const text = `${complaint} . ${patientText(conversation)}`.trim();

  // Nothing said yet: there is nothing to clear.
  if (!text.replace(/\s|\./g, '')) {
    return { cleared: false, blockers: [], reason: 'Nothing has been described yet.', emergency: false };
  }

  const blockers = [];

  // 1. Emergencies. These stop the conversation rather than queue a case.
  const emergency = redflags.emergencyFlags(text);
  emergency.forEach((f) => blockers.push({ kind: 'emergency', label: f.label, why: 'Needs care now.' }));

  // 2. Concepts that forbid self-care however they are phrased.
  NEVER_RESOLVE.forEach((key) => {
    const { present, cues } = concepts.detect(key, text);
    if (!present) return;
    const concept = concepts.CONCEPTS[key];
    blockers.push({
      kind: 'concept',
      key,
      label: concept.label,
      cues,
      why: concept.note,
    });
  });

  // 3. Whole categories that are never advice-only.
  if (NEVER_RESOLVE_CATEGORIES.includes(category)) {
    blockers.push({
      kind: 'category',
      label: category.replace(/_/g, ' '),
      why: 'This subject is never closed with advice alone.',
    });
  }

  // 4. Non-emergency red flags still block a resolution even though they do
  //    not stop the conversation.
  redflags.detect(text).filter((f) => !f.emergency).forEach((f) => {
    blockers.push({ kind: 'red_flag', label: f.label, why: 'Red flag present.' });
  });

  if (blockers.length) {
    const named = [...new Set(blockers.map((b) => b.label))];
    return {
      cleared: false,
      blockers,
      reason: `Not safe to close with advice: ${named.join('; ')}.`,
      emergency: emergency.length > 0,
    };
  }

  return { cleared: true, blockers: [], reason: null, emergency: false };
}

/**
 * The sentence a clinician reads about why this arrived, built from the
 * blockers rather than from a template, so it names what the patient said.
 */
function handoverReason(blockers) {
  if (!blockers.length) return 'Escalated.';
  const parts = blockers.slice(0, 3).map((b) => {
    const cues = b.cues && b.cues.length ? ` (patient said "${b.cues.slice(0, 2).join('", "')}")` : '';
    return `${b.label}${cues}`;
  });
  return `${parts.join('; ')}. ${blockers[0].why || ''}`.trim();
}

module.exports = {
  clearForSelfCare,
  handoverReason,
  patientText,
  NEVER_RESOLVE,
  NEVER_RESOLVE_CATEGORIES,
};
