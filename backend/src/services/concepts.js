/**
 * Clinical concepts, matched on word stems rather than substrings.
 *
 * This exists because of a specific failure. A patient said "I have stomach
 * pain and I was bleeding", and the agent resolved the case with antacid
 * advice and the line "No doctor needed for this one". Two mechanical
 * reasons, both of which are the fault of matching text instead of meaning:
 *
 *   1. The red-flag pattern for bleeding required a qualifier: "bleeding
 *      heavily", "won't stop bleeding", "losing a lot of blood". An
 *      unqualified "I am bleeding" matched nothing at all.
 *   2. The escalation check looked for the substring "blood". The word
 *      "bleeding" does not contain it, so that missed as well.
 *
 * A patient should not have to phrase their symptom the way a regular
 * expression expects. Concepts here are defined by their word stems and by
 * what they are not, so "bleed", "bled", "bleeding", "blood" and
 * "haemorrhage" are one idea, while "blood pressure" and "blood test" are
 * excluded because they are not bleeding.
 */

const { occurrenceNegated } = require('./negation');

/**
 * @typedef {object} Concept
 * @property {string} label        how to name it to a clinician
 * @property {string[]} stems      word stems; matched at word boundaries with
 *                                 any suffix, so 'bleed' catches bleeds,
 *                                 bleeding, bleeder
 * @property {string[]} [phrases]  multi-word forms to match literally
 * @property {RegExp[]} [patterns] where word order varies, as in "stool was
 *                                 black and tarry" against "black stool"
 * @property {RegExp[]} [rawPatterns] matched WITHOUT the negation check, for
 *                                 symptoms whose own wording is negative.
 *                                 "No feeling down my left side" and "not
 *                                 passing urine" are positive findings, and
 *                                 the negation layer would cancel both.
 * @property {RegExp[]} [exclude]  contexts in which a stem hit does NOT mean
 *                                 this concept. The reason "blood pressure"
 *                                 does not read as a haemorrhage.
 * @property {string} [note]       why it matters, for the handover
 */

/** @type {Record<string, Concept>} */
const CONCEPTS = {
  bleeding: {
    label: 'Bleeding',
    stems: ['bleed', 'bled', 'blood', 'bloody', 'haemorrhag', 'hemorrhag'],
    phrases: ['passing clots', 'blood clot', 'spotting', 'coffee ground', 'rice water stool',
              'melaena', 'melena', 'haematuria', 'hematuria'],
    // Patients describe stool in whatever order comes to mind.
    patterns: [
      /\b(?:stool|stools|poo|motion|motions)\b[^.?!]{0,24}\b(?:black|tarry|dark)\b/i,
      /\b(?:black|tarry)\b[^.?!]{0,16}\b(?:stool|stools|poo|motion|motions)\b/i,
      /\bbring(?:ing)?\s+up\b[^.?!]{0,16}\bblood\b/i,
    ],
    // Everything here contains a bleeding stem and means something else.
    exclude: [
      /\bblood\s+(?:pressure|sugar|test|tests|type|group|results?|count|work|sample|film|culture|glucose|thinner)/i,
      /\b(?:high|low|raised)\s+blood\b/i,
      /\bblood\s+in\s+the\s+family\b/i,
      /\bbleeding\s+heart\b/i,
      /\bblood\s+relative/i,
    ],
    note: 'Bleeding of any kind, of any amount, cannot be safely assessed without examination.',
  },

  chest_symptoms: {
    label: 'Chest symptoms',
    stems: ['chest'],
    phrases: ['pain in my arm', 'pain down my arm', 'tight across', 'heart attack', 'palpitation'],
    exclude: [/\bchest\s+(?:of drawers|infection cleared)\b/i],
    note: 'Chest symptoms require direct assessment.',
  },

  breathing_difficulty: {
    label: 'Breathing difficulty',
    stems: ['breathless', 'wheez', 'suffocat', 'gasp'],
    phrases: ['short of breath', 'cannot breathe', 'can not breathe', 'trouble breathing',
              'difficulty breathing', 'struggling to breathe', 'out of breath', 'cannot catch my breath'],
    note: 'Any compromise of breathing needs a clinician.',
  },

  consciousness: {
    label: 'Loss of consciousness',
    stems: ['unconscious', 'unresponsive', 'faint', 'collaps', 'blackout'],
    phrases: ['passed out', 'blacked out', 'came round', 'woke up on the floor', 'lost consciousness'],
    note: 'A collapse or faint needs a cause found.',
  },

  neuro_deficit: {
    label: 'Neurological change',
    stems: ['numb', 'paralys', 'slurr'],
    phrases: ['pins and needles', 'double vision', 'face is drooping', 'face has dropped',
              'lost my vision', 'cannot find my words', 'dead arm', 'dead leg'],
    patterns: [
      /\bweak(?:ness)?\b[^.?!]{0,20}\b(?:one side|down one|on one|left|right)\b/i,
      /\b(?:left|right|one)\s+side\b[^.?!]{0,20}\b(?:weak|numb|dead|gone|useless)\b/i,
      /\bdroop(?:ing|ed)?\b[^.?!]{0,18}\b(?:face|mouth|eye|lip)\b/i,
      /\b(?:face|mouth|eye|lip)\b[^.?!]{0,18}\bdroop/i,
    ],
    // Deficits are usually described with a negative word. These are matched
    // raw, because "no feeling in my arm" is a finding and not a denial.
    rawPatterns: [
      /\bno\s+(?:feeling|sensation|movement|power|strength|grip|control)\b/i,
      /\b(?:cannot|can ?not|can'?t|could ?n'?t|unable to)\s+(?:feel|move|lift|grip|speak|talk|see|walk|stand)\b/i,
      /\b(?:lost|losing)\s+(?:feeling|sensation|movement|power|strength|the use of|my vision|my sight|my speech)\b/i,
      /\bwon'?t\s+(?:move|work)\b/i,
    ],
    note: 'A new neurological deficit is time-critical.',
  },

  pregnancy: {
    label: 'Pregnancy',
    stems: ['pregnan'],
    phrases: ['weeks pregnant', 'expecting a baby', 'missed my period', 'my period is late',
              'i might be pregnant', 'could be pregnant', 'antenatal', 'post natal', 'postnatal'],
    note: 'Pregnancy changes both the differential and the safety of every medicine.',
  },

  infant: {
    label: 'Infant under three months',
    stems: ['newborn', 'neonat'],
    phrases: ['weeks old', 'days old', 'two months old', 'three months old', 'one month old',
              'my baby', 'the baby'],
    note: 'An unwell infant under three months is assessed in person, always.',
  },

  self_harm: {
    label: 'Risk of self-harm',
    stems: ['suicid'],
    phrases: ['better off dead', 'take my own life', 'overdose'],
    // Inflection-tolerant: "thinking of ending my life" has to register as
    // readily as "end my life", and it did not.
    patterns: [
      /\b(?:end|ending|ended|finish|finishing|stop|stopping)\b[^.?!]{0,14}\b(?:my life|my own life|it all|living)\b/i,
      /\b(?:kill|killing|harm|harming|hurt|hurting|cut|cutting)\b[^.?!]{0,10}\bmy ?self\b/i,
      /\bwant\b[^.?!]{0,14}\b(?:to die|it to end|to disappear)\b/i,
    ],
    rawPatterns: [
      /\bno\s+(?:reason|point)\b[^.?!]{0,24}\b(?:live|living|go on|going on|carry on|carrying on|be here)\b/i,
      /\b(?:do ?n'?t|don'?t|not)\s+want\s+to\b[^.?!]{0,16}\b(?:be here|live|wake up|go on|carry on)\b/i,
    ],
    note: 'Immediate risk. Never handled by advice alone.',
  },

  severe_pain: {
    label: 'Severe or worst-ever pain',
    stems: ['agony', 'excruciat', 'unbearab'],
    phrases: ['worst pain', 'worst headache', 'ten out of ten', 'screaming in pain',
              'cannot bear it', 'thunderclap', 'came on suddenly'],
    note: 'Severe or abrupt-onset pain needs assessment, not analgesia advice.',
  },

  systemic_alarm: {
    label: 'Systemic alarm features',
    // 'swelling' is deliberately NOT a stem here: a swollen ankle is the most
    // ordinary thing a patient reports, and this concept is about alarm
    // features, not about oedema.
    stems: ['lump'],
    phrases: ['losing weight', 'lost weight', 'weight loss', 'night sweats', 'found a lump',
              'a lump', 'drenching sweats', 'no appetite for weeks', 'going off my food for weeks'],
    note: 'Alarm features need investigation rather than reassurance.',
  },

  dehydration: {
    label: 'Unable to maintain hydration',
    stems: [],
    phrases: ['sunken eyes'],
    // All negative-polarity, so all matched raw.
    rawPatterns: [
      /\b(?:cannot|can ?not|can'?t|unable to)\s+keep\b[^.?!]{0,22}\bdown\b/i,
      /\b(?:cannot|can ?not|can'?t|unable to)\s+(?:keep|hold)\b[^.?!]{0,18}\b(?:fluid|fluids|water|anything)\b/i,
      /\b(?:not|no longer|barely|hardly)\s+passing\b[^.?!]{0,14}\b(?:urine|water|wee)\b/i,
      /\bno\s+(?:urine|wee|wet nappy|wet nappies)\b/i,
      /\b(?:not|ha(?:s|ve) ?n'?t)\s+been\s+able\s+to\s+(?:drink|eat)\b/i,
      /\b(?:stopped|refusing)\s+(?:drinking|to drink|feeding|to feed|eating|to eat)\b/i,
    ],
    note: 'A patient who cannot stay hydrated is deteriorating.',
  },

  trauma: {
    label: 'Significant injury',
    stems: ['scald'],
    // Specific forms only. A bare 'burn' also means heartburn, a burning
    // sensation, and burning calories, none of which is an injury.
    phrases: ['fell from', 'fell off', 'fell down the stairs', 'hit my head', 'banged my head',
              'knocked out', 'car accident', 'road accident', 'motorbike accident', 'hit by a',
              'crushed', 'stabbed', 'gunshot', 'burnt myself', 'burned myself', 'boiling water',
              'caught fire', 'electric shock', 'animal bite', 'dog bite', 'snake bite'],
    patterns: [
      /\ba\s+burn\b/i,
      /\bburns?\b[^.?!]{0,16}\b(?:on my|to my|arm|hand|leg|face|chest|skin)\b/i,
    ],
    note: 'A significant mechanism of injury needs examination.',
  },

  immunosuppression: {
    label: 'Immunosuppression',
    stems: ['chemotherap', 'immunosuppress', 'transplant'],
    phrases: ['on chemo', 'hiv positive', 'low immunity', 'steroids long term', 'no spleen'],
    note: 'Ordinary thresholds do not apply to an immunosuppressed patient.',
  },

  fever_persistent: {
    label: 'Persistent fever',
    stems: [],
    phrases: ['fever for a week', 'fever for two weeks', 'temperature for a week',
              'fever that will not go', 'fever keeps coming back'],
    note: 'A fever beyond a few days needs a source found.',
  },
};

/** Escape a string for use inside a regex. */
const esc = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Is `concept` genuinely asserted in `text`?
 *
 * A stem matches at a word boundary with any suffix. Exclusions are checked
 * first, and the negation layer still applies, so "no bleeding" and "my blood
 * pressure is fine" both come back false.
 *
 * @returns {{present: boolean, cues: string[]}}
 */
function detect(conceptKey, text) {
  const concept = CONCEPTS[conceptKey];
  const t = (text || '').toLowerCase();
  if (!concept || !t.trim()) return { present: false, cues: [] };

  // Remove the contexts where a stem means something else, so "blood
  // pressure" cannot be read as bleeding.
  let scrubbed = t;
  (concept.exclude || []).forEach((re) => {
    scrubbed = scrubbed.replace(new RegExp(re.source, `${re.flags.replace('g', '')}g`), ' ');
  });

  const cues = [];

  concept.stems.forEach((stem) => {
    const re = new RegExp(`\\b${esc(stem)}[a-z]*\\b`, 'gi');
    let m;
    while ((m = re.exec(scrubbed)) !== null) {
      if (!occurrenceNegated(scrubbed, m.index, m.index + m[0].length)) cues.push(m[0]);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  });

  // Negative-polarity symptoms: matched without the negation check, because
  // the negative word IS the symptom.
  (concept.rawPatterns || []).forEach((re) => {
    const g = new RegExp(re.source, `${re.flags.replace('g', '')}g`);
    let m;
    while ((m = g.exec(scrubbed)) !== null) {
      cues.push(m[0].trim());
      if (m.index === g.lastIndex) g.lastIndex++;
    }
  });

  (concept.patterns || []).forEach((re) => {
    const g = new RegExp(re.source, `${re.flags.replace('g', '')}g`);
    let m;
    while ((m = g.exec(scrubbed)) !== null) {
      if (!occurrenceNegated(scrubbed, m.index, m.index + m[0].length)) cues.push(m[0].trim());
      if (m.index === g.lastIndex) g.lastIndex++;
    }
  });

  (concept.phrases || []).forEach((phrase) => {
    // Word-bounded: a phrase list is not a substring search. 'burn' was
    // matching the "burning" in "burning in my upper stomach" and routing a
    // reflux patient to a doctor as a burns injury.
    const re = new RegExp(`\\b${esc(phrase)}\\b`, 'gi');
    let m;
    while ((m = re.exec(scrubbed)) !== null) {
      if (!occurrenceNegated(scrubbed, m.index, m.index + m[0].length)) cues.push(m[0]);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  });

  return { present: cues.length > 0, cues: [...new Set(cues)] };
}

/** Every concept present in the text, with the words that triggered each. */
function detectAll(text) {
  return Object.keys(CONCEPTS)
    .map((key) => {
      const { present, cues } = detect(key, text);
      return present ? { key, label: CONCEPTS[key].label, note: CONCEPTS[key].note, cues } : null;
    })
    .filter(Boolean);
}

module.exports = { CONCEPTS, detect, detectAll };
