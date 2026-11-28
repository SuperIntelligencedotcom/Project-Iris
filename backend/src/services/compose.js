/**
 * Composing a resolution.
 *
 * When Iris closes a case without a doctor it has to do three things that the
 * previous version did not:
 *
 *   1. SHOW ITS WORKING. "You do not need a doctor" is a clinical decision,
 *      and the proof of it is the ruling-out: which serious causes were
 *      considered, and what specifically excludes each one. Where the patient
 *      explicitly denied a red flag, that denial is quoted back, a documented
 *      negative is the strongest evidence a remote consultation can produce.
 *
 *   2. CITE WHAT IT IS BASED ON. Every piece of advice carries its basis and
 *      its evidence strength from services/evidence.js, including where that
 *      evidence is weak.
 *
 *   3. NOT REPEAT ITSELF. The old resolution was a fixed array of bullets, so
 *      every headache patient received identical text, and a patient coming
 *      back a second time was handed the same answer that had already failed
 *      them. Here the wording varies per conversation, the advice is selected
 *      against what the patient actually said, and anything already given to
 *      this patient is excluded, if there is nothing new left to offer, that
 *      is itself a reason to escalate rather than to repeat.
 */

const evidence = require('./evidence');
const concepts = require('./concepts');
const safety = require('./safety');
const { mentions, mentionsAffirmatively } = require('./negation');

// ─── Deterministic variation ──────────────────────────────────────────────────
// Varied per conversation, but stable within one: the same conversation always
// renders the same words, two different patients almost never do.

/**
 * FNV-1a, followed by an avalanche step.
 *
 * The mixer is not optional. FNV-1a finishes on a multiply, which leaves the
 * low bits of the digest depending mostly on the low bits of the input, and
 * `% 4` reads nothing but those two bits. Without the avalanche,
 * "patient-amina" and "patient-james" chose the same phrasing in every slot,
 * so two patients with the same complaint still got identical text, which is
 * the whole thing this is here to prevent.
 */
function hash(str) {
  const text = String(str);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Avalanche (the lowbias32 finaliser), so every output bit depends on every
  // input bit and a small modulo is safe to take.
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** Pick one of `options`, chosen by the seed and a per-slot salt. */
function pick(seed, salt, options) {
  if (!options.length) return '';
  return options[hash(`${seed}|${salt}`) % options.length];
}

// ─── Phrasing banks ───────────────────────────────────────────────────────────
// Several ways of saying each structural beat. None of them is "the" wording.

/** Capitalise, for the templates that drop the quoted phrase after a stop. */
const cap = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

const OPENINGS = {
  // Used when the patient's own words can be reflected back
  reflective: [
    (q) => `So: ${q}. I have enough to help with that, and you should not need a doctor for it.`,
    (q) => `Thank you, ${q}. That is something we can sort out between us, without involving a doctor.`,
    (q) => `Right. ${cap(q)}. And from everything you have told me, this is manageable at home.`,
    (q) => `Taking it all together: ${q}. There is nothing here that needs a clinician.`,
    (q) => `Understood. ${cap(q)}. That is something I can help you with directly.`,
    (q) => `Thank you for setting it out. ${cap(q)}. No doctor needed for this one.`,
  ],
  plain: [
    'I have enough now, and I do not think you need a doctor for this.',
    'From everything you have told me, this is something you can manage at home.',
    'This one we can deal with here. No appointment needed.',
    'Nothing in what you have described needs a clinician, so let us get you sorted.',
  ],
};

const PROOF_LEAD = [
  'Before anything else, here is what I checked and ruled out:',
  'So you know this is not guesswork, here is what I considered and why I am not worried:',
  'The reason I am confident about that:',
  'Here is my reasoning, so you can judge it yourself:',
];

const ADVICE_LEAD = [
  'What to do:',
  'Here is the plan:',
  'What will actually help:',
  'So, concretely:',
];

const EXPECT_LEAD = [
  'What to expect:',
  'How this should go:',
  'The course of it:',
  'Timeline:',
];

const RETURN_LEAD = [
  'Come back to me, or see a doctor, if any of this happens:',
  'That said, do not sit on it if any of the following appear:',
  'The things that would change my mind, and should bring you straight back:',
  'Come back if any of these turn up:',
];

const CLOSINGS = [
  'If none of that happens and it is not shifting, come back anyway and I will pass you to a doctor.',
  'If it is no better in the window above, come back, that in itself tells us something and I will escalate it.',
  'And if you are simply not happy with how it is going, come back. You do not need a new reason.',
  'If this advice does not work, that is useful information, not a failure. Tell me and a doctor takes it from there.',
];

// ─── The ruling-out ───────────────────────────────────────────────────────────
/**
 * The serious causes worth naming per category, and the features that would
 * indicate each. A feature the patient explicitly denied is strong evidence;
 * a feature never raised is weaker, and is reported as such.
 */
const DIFFERENTIALS = {
  headache: [
    { condition: 'bleeding around the brain', features: ['worst pain', 'thunderclap', 'sudden', 'worst headache'], matters: 'that comes on suddenly and at full force, which yours did not' },
    { condition: 'meningitis', features: ['stiff neck', 'neck stiffness', 'rash', 'light hurts'], matters: 'which needs a stiff neck or a rash alongside the headache' },
    { condition: 'raised pressure inside the head', features: ['vision', 'blurred', 'vomiting', 'worse lying down', 'worse in the morning'], matters: 'which changes your vision or is worse first thing' },
    { condition: 'a stroke', features: ['weakness', 'numb', 'speech', 'face'], matters: 'which brings weakness, numbness or trouble speaking' },
  ],
  respiratory: [
    { condition: 'pneumonia', features: ['breathless', 'short of breath', 'chest pain', 'cannot finish a sentence'], matters: 'which makes you breathless at rest or hurts to breathe in' },
    { condition: 'tuberculosis', concept: 'bleeding', features: ['night sweats', 'weight loss', 'three weeks', 'coughing blood', 'blood'], matters: 'which runs for weeks with night sweats or weight loss' },
    { condition: 'asthma going out of control', features: ['wheeze', 'inhaler', 'tight chest', 'asthma'], matters: 'which brings wheeze or a tight chest' },
  ],
  stomach: [
    { condition: 'a bleed in the gut', concept: 'bleeding', features: ['blood', 'black', 'tarry', 'vomiting blood'], matters: 'which shows as blood, or stool that is black and tarry' },
    { condition: 'appendicitis', features: ['lower right', 'right side', 'severe', 'cannot move'], matters: 'where the pain settles in one place, usually the lower right, and gets steadily worse' },
    { condition: 'something needing urgent surgery', features: ['cannot keep', 'no urine', 'rigid', 'severe'], matters: 'where you cannot keep any fluid down at all' },
    { condition: 'a cancer', features: ['weight loss', 'weight', 'months', 'lump', 'swallow'], matters: 'which usually comes with unintended weight loss or trouble swallowing' },
  ],
  musculoskeletal: [
    { condition: 'a fracture', features: ['cannot walk', 'cannot put weight', 'out of shape', 'deform', 'crack'], matters: 'where you cannot bear weight at all, or the joint looks the wrong shape' },
    { condition: 'a joint infection', features: ['hot', 'red', 'fever', 'feverish'], matters: 'where the joint is hot and red and you feel feverish with it' },
    { condition: 'nerve or blood-vessel damage', features: ['numb', 'tingl', 'pale', 'cold', 'no pulse'], matters: 'which numbs the limb or leaves it pale and cold' },
  ],
  back: [
    { condition: 'cord or nerve-root compression', features: ['bladder', 'bowel', 'numb between', 'saddle', 'incontinen'], matters: 'which affects bladder or bowel control, or numbs you between the legs, a true emergency' },
    { condition: 'a fracture', features: ['fall', 'fell', 'accident', 'osteoporos'], matters: 'which follows a fall or an accident' },
    { condition: 'infection or a tumour in the spine', features: ['fever', 'night', 'weight loss', 'cancer', 'worse at night'], matters: 'which brings fever, night pain that wakes you, or weight loss' },
  ],
  skin: [
    { condition: 'meningococcal infection', features: ['does not fade', 'not fade', 'fever'], matters: 'where the rash does not fade under a pressed glass and you feel unwell with it' },
    { condition: 'cellulitis', features: ['hot', 'spreading', 'swollen', 'fever', 'red streak'], matters: 'where the skin is hot and the redness is spreading' },
    { condition: 'a severe drug reaction', features: ['mouth', 'eyes', 'genital', 'blister', 'peeling', 'new medicine'], matters: 'which involves the mouth, eyes or genitals, or blisters and peels' },
  ],
  urinary: [
    { condition: 'a kidney infection', features: ['back pain', 'side pain', 'flank', 'fever', 'shiver', 'sick'], matters: 'which adds back or side pain, fever and shivering' },
    { condition: 'a stone', features: ['severe', 'colic', 'waves', 'blood'], matters: 'which comes in severe waves of pain, often with blood' },
  ],
  ear: [
    { condition: 'mastoiditis', features: ['behind the ear', 'swelling', 'bone', 'pushed forward'], matters: 'where the bone behind the ear becomes swollen and tender' },
    { condition: 'a facial nerve problem', features: ['face', 'droop', 'weak'], matters: 'which weakens the face on that side' },
  ],
  eye: [
    { condition: 'something threatening your sight', features: ['vision', 'blurred', 'cannot see', 'lost'], matters: 'which affects your vision' },
    { condition: 'inflammation inside the eye', features: ['pain', 'light hurts', 'photophob', 'deep'], matters: 'which is genuinely painful rather than gritty, and makes light hurt' },
    { condition: 'a corneal injury or ulcer', features: ['injury', 'scratch', 'chemical', 'lens'], matters: 'which follows an injury, a chemical splash, or contact lens use' },
  ],
  dizziness: [
    { condition: 'a stroke or problem in the brainstem', features: ['weakness', 'numb', 'speech', 'double vision', 'cannot walk'], matters: 'which brings weakness, numbness, slurred speech or double vision' },
    { condition: 'a heart rhythm problem', features: ['palpitat', 'chest', 'fainted', 'passed out', 'collapse'], matters: 'which causes a true faint or comes with palpitations' },
    { condition: 'a problem in the inner ear needing treatment', features: ['hearing', 'deaf', 'ringing'], matters: 'which takes your hearing with it' },
  ],
  mental_health: [
    { condition: 'immediate risk to your safety', features: ['kill myself', 'end my life', 'harm myself', 'suicid', 'no reason to live'], matters: 'any thought of ending your life or harming yourself' },
    { condition: 'psychosis', features: ['voices', 'hearing things', 'seeing things', 'watched', 'followed'], matters: 'hearing or seeing things other people do not' },
  ],
  dental: [
    { condition: 'a spreading dental abscess', features: ['swell', 'face', 'jaw', 'fever', 'cannot open', 'swallow', 'neck', 'eye'], matters: 'where the face or jaw swells, or it becomes hard to swallow or open your mouth' },
  ],
  gynae: [
    { condition: 'a problem in early pregnancy', features: ['pregnan', 'late', 'missed'], matters: 'where there is any chance of pregnancy alongside pain or bleeding' },
    { condition: 'pelvic infection', features: ['fever', 'smell', 'discharge', 'lower abdominal'], matters: 'which adds fever and an offensive discharge' },
    { condition: 'something needing investigation', features: ['between period', 'after sex', 'menopause', 'after the menopause'], matters: 'bleeding between periods, after sex, or after the menopause' },
  ],
  paediatric: [
    { condition: 'meningococcal disease', features: ['rash', 'does not fade', 'not fade'], matters: 'a rash that does not fade under a pressed glass' },
    { condition: 'serious illness needing admission', features: ['floppy', 'not waking', 'very sleepy', 'unresponsive', 'grunting', 'ribs'], matters: 'a child who is floppy, hard to rouse, or working hard to breathe' },
    { condition: 'dehydration', features: ['not drinking', 'no wet', 'no urine', 'sunken'], matters: 'a child who has stopped drinking or passing urine' },
  ],
  general: [
    { condition: 'a cancer', features: ['weight loss', 'lump', 'blood', 'night sweats'], matters: 'which tends to bring weight loss, a lump, or bleeding' },
    { condition: 'an infection needing treatment', features: ['fever', 'shiver', 'hot and cold'], matters: 'which brings a persistent fever' },
  ],
};

/**
 * How to say, in English, that the patient ruled a feature out.
 *
 * The matcher works on bare terms"hot", "numb", "cannot walk", which read
 * as nonsense dropped into a sentence ("you told me there is no hot"). These
 * are the clauses to use instead. Anything not listed falls back to a form
 * that is at least grammatical.
 */
const DENIAL_CLAUSE = {
  'hot': 'the joint is not hot',
  'red': 'it is not red',
  'red streak': 'there are no red streaks spreading from it',
  'numb': 'there is no numbness',
  'numb between': 'there is no numbness between your legs',
  'tingl': 'there is no tingling',
  'pale': 'the limb is not pale',
  'cold': 'the limb is not cold',
  'fever': 'you have no fever',
  'feverish': 'you do not feel feverish',
  'shiver': 'you are not shivering',
  'hot and cold': 'you are not going hot and cold',
  'night sweats': 'you have no night sweats',
  'weight loss': 'you are not losing weight',
  'weight': 'your weight has not changed',
  'blood': 'there is no blood',
  'black': 'your stool is not black',
  'tarry': 'your stool is not tarry',
  'vomiting blood': 'you are not vomiting blood',
  'coughing blood': 'you are not coughing up blood',
  'vomiting': 'you are not vomiting',
  'breathless': 'you are not breathless',
  'short of breath': 'you are not short of breath',
  'cannot finish a sentence': 'you can finish a sentence comfortably',
  'chest pain': 'you have no chest pain',
  'wheeze': 'there is no wheeze',
  'tight chest': 'your chest is not tight',
  'stiff neck': 'your neck is not stiff',
  'neck stiffness': 'your neck is not stiff',
  'light hurts': 'light does not hurt your eyes',
  'photophob': 'light does not hurt your eyes',
  'rash': 'there is no rash',
  'does not fade': 'the rash fades when pressed',
  'not fade': 'the rash fades when pressed',
  'spreading': 'it is not spreading',
  'blister': 'it is not blistering',
  'peeling': 'the skin is not peeling',
  'weakness': 'there is no weakness',
  'weak': 'there is no weakness',
  'speech': 'your speech is normal',
  'face': 'your face is not affected',
  'droop': 'nothing is drooping',
  'vision': 'your vision is unchanged',
  'blurred': 'your vision is not blurred',
  'cannot see': 'you can see normally',
  'double vision': 'you have no double vision',
  'lost': 'you have not lost your vision',
  'hearing': 'your hearing is unaffected',
  'deaf': 'your hearing is unaffected',
  'ringing': 'there is no ringing in your ears',
  'worst pain': 'this is not the worst pain you have had',
  'worst headache': 'this is not the worst headache you have had',
  'thunderclap': 'it did not arrive suddenly at full force',
  'sudden': 'it did not come on suddenly',
  'severe': 'it is not severe',
  'cannot walk': 'you can still walk on it',
  'cannot put weight': 'you can still bear weight',
  'out of shape': 'the joint looks the right shape',
  'deform': 'the joint is not deformed',
  'bladder': 'your bladder control is normal',
  'bowel': 'your bowel control is normal',
  'incontinen': 'you are not incontinent',
  'saddle': 'there is no numbness between your legs',
  'fall': 'there was no fall',
  'fell': 'you did not fall',
  'cannot keep': 'you can keep fluids down',
  'no urine': 'you are passing urine normally',
  'not drinking': 'they are still drinking',
  'no wet': 'they are still having wet nappies',
  'sunken': 'their eyes are not sunken',
  'floppy': 'they are not floppy',
  'not waking': 'they wake normally',
  'very sleepy': 'they are not unusually sleepy',
  'unresponsive': 'they are responding to you normally',
  'grunting': 'they are not grunting',
  'ribs': 'their ribs are not drawing in',
  'lump': 'you have not found a lump',
  'swallow': 'you can swallow normally',
  'cannot open': 'you can open your mouth normally',
  'swell': 'there is no swelling',
  'swollen': 'there is no swelling',
  'behind the ear': 'the bone behind your ear is not tender',
  'palpitat': 'you have no palpitations',
  'fainted': 'you have not fainted',
  'passed out': 'you have not passed out',
  'collapse': 'you have not collapsed',
  'pregnan': 'there is no chance of pregnancy',
  'injury': 'there was no injury',
  'chemical': 'no chemical went in',
  'lens': 'you do not wear contact lenses',
  'voices': 'you are not hearing voices',
  'kill myself': 'you have no thought of harming yourself',
  'end my life': 'you have no thought of ending your life',
  'harm myself': 'you have no thought of harming yourself',
  'suicid': 'you have no thoughts of suicide',
  'no reason to live': 'you do not feel life is without reason',
  'months': 'this has not been going on for months',
  'three weeks': 'it has not run for three weeks',
  'worse at night': 'it is not worse at night',
  'worse lying down': 'it is not worse lying down',
  'between period': 'you are not bleeding between periods',
  'after sex': 'you are not bleeding after sex',
  'menopause': 'you are not past the menopause',
  'smell': 'there is no smell',
};

/** The clause for a denied feature, grammatical even when unlisted. */
function denialClause(term) {
  if (DENIAL_CLAUSE[term]) return DENIAL_CLAUSE[term];
  // Unlisted: an adjective or bare noun reads badly after "there is no", so
  // fall back to the safest construction available.
  return /\s/.test(term) ? `there is no ${term}` : `there is no sign of ${term}`;
}

/**
 * Work out, for each serious cause, whether the patient ruled it out
 * explicitly, or simply never raised it.
 *
 * @returns {{ denied: object[], notRaised: object[] }}
 */
function assessDifferentials(category, text) {
  const list = DIFFERENTIALS[category] || DIFFERENTIALS.general;
  const denied = [];
  const notRaised = [];

  list.forEach((diff) => {
    // Where a differential maps onto a clinical concept, ask the concept
    // matcher. This is the line that produced the worst output this system
    // has generated: a patient said "I was bleeding", the feature list looked
    // for the substring "blood", found none, and the agent printed "Nothing
    // you have described points to a bleed in the gut". Claiming a negative
    // the patient had just contradicted is worse than saying nothing at all.
    if (diff.concept) {
      const { present: conceptPresent } = concepts.detect(diff.concept, text);
      if (conceptPresent) return;      // cannot be ruled out
    }

    const present = diff.features.filter((f) => mentionsAffirmatively(text, f));
    if (present.length) return;        // can't rule it out, it's affirmed

    // Explicitly denied beats never mentioned: "no stiff neck" is evidence,
    // silence is only an absence of evidence, and they are reported apart.
    const explicitly = diff.features.filter((f) => mentions(text, f) && !mentionsAffirmatively(text, f));
    if (explicitly.length) denied.push({ ...diff, cues: explicitly });
    else notRaised.push(diff);
  });

  return { denied, notRaised };
}

/** The proof paragraph. Quotes the patient where they ruled something out. */
function buildProof(seed, category, text, extra = []) {
  const { denied, notRaised } = assessDifferentials(category, text);
  const lines = [];

  denied.slice(0, 3).forEach((d) => {
    // Prefer a feature we have a natural clause for, so the proof reads as
    // English rather than as a match from a keyword list.
    const best = d.cues.find((cue) => DENIAL_CLAUSE[cue]) || d.cues[0];
    lines.push(`• You told me ${denialClause(best)}. That is what rules out ${d.condition}, ${d.matters}.`);
  });

  notRaised.slice(0, denied.length ? 1 : 2).forEach((d) => {
    lines.push(`• Nothing you have described points to ${d.condition}, ${d.matters}.`);
  });

  extra.forEach((line) => lines.push(`• ${line}`));

  if (!lines.length) return null;
  return { lead: pick(seed, 'proof', PROOF_LEAD), lines };
}

// ─── Expected course and safety net ───────────────────────────────────────────
// Kept per category, and cited where the timeline comes from real evidence.

const COURSE = {
  headache:        { expect: 'A headache of this kind usually settles within 24 to 48 hours.', window: 'three days' },
  respiratory:     { expect: 'This normally peaks around day three or four and clears over 7 to 10 days. The cough alone can linger up to three weeks, and that is not a worry on its own.', window: 'five days of fever, or three weeks of cough' },
  stomach:         { expect: 'Simple gastroenteritis settles in two to four days. Reflux should ease within a week of the changes above.', window: 'a week' },
  musculoskeletal: { expect: 'A simple sprain or strain improves noticeably within a week and settles over two to six weeks.', window: 'two weeks' },
  back:            { expect: 'Most simple back pain improves substantially within two weeks and resolves within six.', window: 'two weeks' },
  skin:            { expect: 'An irritant rash usually fades within a week once whatever caused it is removed.', window: 'a week' },
  urinary:         { expect: 'A mild bladder infection often improves within 48 hours on fluids alone.', window: 'two days' },
  ear:             { expect: 'About six in ten people are better or improving within 24 hours, and most ear infections settle within three days without antibiotics.', window: 'three days', cite: 'ear-analgesia-regular' },
  eye:             { expect: 'Simple conjunctivitis usually clears in five to seven days.', window: 'a week' },
  dizziness:       { expect: 'Positional dizziness usually improves over one to two weeks.', window: 'two weeks' },
  mental_health:   { expect: 'Give this two to three weeks of honest effort and most people notice a real shift.', window: 'three weeks' },
  dental:          { expect: 'This controls the pain. It does not treat the cause, the tooth still needs a dentist.', window: 'a few days' },
  gynae:           { expect: 'Period pain should respond within a couple of hours of the first dose and ease as the period goes on.', window: 'two cycles' },
  paediatric:      { expect: 'Most childhood fevers are viral and settle within three to four days.', window: 'three days' },
  general:         { expect: 'Give this a week. A pattern usually shows itself in that time.', window: 'a week' },
};

const SAFETY_NET = {
  headache: ['the headache becomes the worst you have ever had, or arrives suddenly at full force', 'you develop a fever, a stiff neck, or light starts hurting your eyes', 'your vision changes, or you feel weakness or numbness anywhere', 'you start vomiting, or it is worse when you lie down'],
  respiratory: ['you become short of breath at rest, or cannot finish a sentence', 'the fever is still there after five days, or goes and comes back', 'you cough up blood, or it hurts sharply to breathe in', 'you have night sweats or are losing weight'],
  stomach: ['you see blood in your stool or vomit, or your stool turns black and tarry', 'you cannot keep fluid down for several hours, or you stop passing urine', 'the pain becomes severe and settles in one place, especially the lower right', 'you are losing weight without trying'],
  musculoskeletal: ['you cannot put any weight on it at all, or the joint looks the wrong shape', 'the joint becomes hot and red and you feel feverish', 'the limb goes numb, or looks pale or cold', 'there is no improvement at all after two weeks'],
  back: ['you lose control of your bladder or bowels, or go numb between your legs, treat that as an emergency', 'there is weakness in a leg or foot that is getting worse', 'you develop a fever, or the pain wakes you every night', 'it followed a fall and is not settling'],
  skin: ['the rash does not fade when you press a glass on it, especially with a fever', 'it blisters, weeps, or the skin around it is hot and spreading', 'it involves your eyes, mouth or genitals', 'you feel unwell in yourself with it'],
  urinary: ['you develop pain in your back or side, a fever, or shivering', 'there is blood in your urine', 'it is no better after two days, or it keeps returning', 'you are pregnant, or this is a man or a child'],
  ear: ['the bone behind your ear becomes swollen or tender', 'your face feels weak on that side', 'you have a high fever or feel very unwell', 'the pain is no better after three days, or your hearing has not returned within a week'],
  eye: ['your vision is affected in any way', 'the eye is genuinely painful rather than gritty, or light hurts it', 'there was an injury, or a chemical went in', 'it is no better after a week'],
  dizziness: ['you have weakness, numbness, slurred speech or double vision with it', 'you faint completely', 'you lose hearing on one side', 'it is getting worse rather than better'],
  mental_health: ['you have any thought of harming yourself or ending your life, contact emergency services or a crisis line now, not later', 'you cannot work, eat, or care for yourself or your family', 'you are using alcohol or anything else to get through the day', 'it has not shifted in a few weeks'],
  dental: ['your face or jaw swells, or you cannot open your mouth properly', 'you have a fever, or the swelling spreads toward your eye or down your neck', 'you find it hard to swallow'],
  gynae: ['there is any chance you are pregnant and you have pain or bleeding, that needs same-day review', 'the discharge smells, or comes with fever or lower abdominal pain', 'you bleed between periods, after sex, or after the menopause', 'the pain stops you working'],
  paediatric: ['they are floppy, very hard to wake, or not responding to you normally', 'a rash appears that does not fade when you press a glass on it', 'they are breathing fast or grunting, or you can see their ribs drawing in', 'they stop drinking, or have no wet nappy for twelve hours', 'they are under three months old with any fever at all'],
  general: ['you develop a fever that will not settle, or you are losing weight without trying', 'you find any lump, or notice blood anywhere it should not be', 'you become too unwell to manage your day'],
};

// ─── The composer ─────────────────────────────────────────────────────────────

/** A short, quotable version of the patient's own account. */
function patientPhrase(conversation) {
  const first = conversation.find((m) => m.role === 'user')?.content || '';
  const cleaned = first.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  if (cleaned.length < 12) return null;
  const short = cleaned.length > 150 ? `${cleaned.slice(0, 147).trim()}…` : cleaned;
  // Turn their first person into reported speech, so it reads as a reflection
  // rather than a copy-paste.
  return short
    .replace(/^(hi|hello|hey)[,\s]+/i, '')
    .replace(/\bI have had\b/gi, 'you have had')
    .replace(/\bI have\b/gi, 'you have')
    .replace(/\bI am\b/gi, 'you are')
    .replace(/\bI feel\b/gi, 'you feel')
    .replace(/\bI\b/g, 'you')
    .replace(/\bmy\b/gi, 'your')
    .replace(/\bme\b/gi, 'you')
    .replace(/\bmine\b/gi, 'yours');
}

/**
 * Build a resolution.
 *
 * @param {object} opts
 * @param {string} opts.category
 * @param {Array}  opts.conversation   the whole exchange
 * @param {string[]} [opts.priorAdvice] advice ids this patient already had
 * @param {string} [opts.seed]          stable per conversation
 * @returns {{ text, adviceIds, evidence, proof, expect, comeBack, exhausted }}
 */
function composeResolution({ category, conversation = [], priorAdvice = [], seed = '' }) {
  const patientText = conversation
    .filter((m) => m.role === 'user')
    .map((m) => m.content)
    .join(' . ')
    .toLowerCase();

  // Belt and braces. The gate in routes/ai.js is the real check, but a
  // future caller could forget it, and the cost of that is a patient told
  // they do not need a doctor when they do. So the composer refuses too.
  const gate = safety.clearForSelfCare({ conversation, category });
  if (!gate.cleared) {
    return {
      blocked: true,
      exhausted: false,
      reason: gate.reason,
      blockers: gate.blockers,
      text: null,
      adviceIds: [],
      evidence: [],
    };
  }

  const items = evidence.itemsFor(category, patientText, priorAdvice);

  // Nothing left that this patient has not already been told. Repeating it
  // would be the scripted behaviour this exists to remove, and the honest
  // move is to escalate.
  if (!items.length) {
    return {
      exhausted: true,
      text: null,
      adviceIds: [],
      evidence: [],
    };
  }

  const chosen = items.slice(0, 5);
  const course = COURSE[category] || COURSE.general;
  const net = SAFETY_NET[category] || SAFETY_NET.general;

  // Opening, reflect their words back where we have something usable
  const phrase = patientPhrase(conversation);
  const opening = phrase
    ? pick(seed, 'open-reflective', OPENINGS.reflective)(phrase)
    : pick(seed, 'open-plain', OPENINGS.plain);

  const proof = buildProof(seed, category, patientText);

  const lines = [opening, ''];

  if (proof) {
    lines.push(proof.lead, ...proof.lines, '');
  }

  lines.push(pick(seed, 'advice', ADVICE_LEAD));
  chosen.forEach((item) => {
    lines.push(`• ${item.claim}`);
    lines.push(`  Why: ${item.because}`);
    const verified = item.source.verified ? `, ${item.source.body}, ${item.source.ref}` : '';
    lines.push(`  Basis: ${evidence.strengthWord(item.strength)}${verified}.`);
    if (item.caveat) lines.push(`  Note: ${item.caveat}`);
  });
  lines.push('');

  lines.push(pick(seed, 'expect', EXPECT_LEAD), course.expect, '');

  lines.push(pick(seed, 'return', RETURN_LEAD));
  net.forEach((n) => lines.push(`• ${n}`));
  lines.push('');

  lines.push(pick(seed, 'closing', CLOSINGS));
  lines.push('');
  lines.push(
    `RESOLVED: ${category.replace(/_/g, ' ')}, advice given with stated basis (${chosen.map((i) => i.id).join(', ')}). ` +
    `Serious causes considered and excluded; safety-netting explained, review window ${course.window}.`);

  return {
    exhausted: false,
    text: lines.join('\n'),
    adviceIds: chosen.map((i) => i.id),
    evidence: chosen.map((i) => ({
      id: i.id,
      claim: i.claim,
      because: i.because,
      strength: i.strength,
      strengthWord: evidence.strengthWord(i.strength),
      source: i.source,
      caveat: i.caveat || null,
    })),
    proof: proof ? proof.lines.map((l) => l.replace(/^•\s*/, '')) : [],
    expect: course.expect,
    comeBack: net,
  };
}

module.exports = {
  composeResolution,
  assessDifferentials,
  denialClause,
  DENIAL_CLAUSE,
  patientPhrase,
  DIFFERENTIALS,
  COURSE,
  SAFETY_NET,
  hash,
  pick,
};
