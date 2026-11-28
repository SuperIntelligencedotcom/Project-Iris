/**
 * Red flags — one source of truth.
 *
 * Both the agent (which must stop talking and say "go now") and the priority
 * engine (which must put that person at the top of the queue) need to spot the
 * same things, and they were spotting them differently: the agent matched a
 * fixed list of phrases, so "my face has started drooping" slipped past a
 * matcher looking for "face drooping".
 *
 * Patterns here are regexes rather than literals, because patients do not
 * phrase things in the order a keyword list expects. Every match is checked
 * for negation first — "no chest pain" is the most common phrase in a triage
 * transcript and must never light up a queue.
 */

const { matchesAffirmatively } = require('./negation');

/**
 * @typedef {{ label: string, points: number, emergency: boolean, patterns: RegExp[] }} Flag
 * `points` feeds the priority score (0–45). `emergency` means the agent stops
 * the conversation and tells the patient to seek care now.
 */
const FLAGS = [
  {
    label: 'Possible stroke', points: 45, emergency: true,
    patterns: [
      /\bface\b[^.?!]{0,26}\bdroop/i,
      /\bdroop\w*[^.?!]{0,20}\bface\b/i,
      /\b(?:slurr?\w*|unclear)[^.?!]{0,16}\bspeech\b/i,
      /\bspeech\b[^.?!]{0,22}(?:slurr?\w*|unclear|gone|hard to understand)/i,
      /\bweak\w*[^.?!]{0,16}\b(?:one side|down one|on one)\b/i,
      /\bone side\b[^.?!]{0,22}\b(?:weak|numb|gone|drooping)/i,
      /\b(?:can(?:'|’)?t|cannot|could ?n(?:'|’)?t)\s+(?:speak|talk|get my words)/i,
    ],
  },
  {
    label: 'Possible cardiac event', points: 45, emergency: true,
    patterns: [
      /\bchest\b[^.?!]{0,20}\b(?:pain|tight|pressure|crushing|heavy|ache)/i,
      /\b(?:pain|tight|pressure|crushing)\b[^.?!]{0,20}\bchest\b/i,
      /\bheart attack\b/i,
      /\bpain\b[^.?!]{0,30}\b(?:spreading|going|radiat\w*)\b[^.?!]{0,16}\b(?:arm|jaw|neck|shoulder)/i,
    ],
  },
  {
    label: 'Airway or breathing failure', points: 45, emergency: true,
    patterns: [
      /\b(?:can(?:'|’)?t|cannot|could ?n(?:'|’)?t|unable to)\s+breathe/i,
      /\bnot breathing\b/i,
      /\bstruggl\w*[^.?!]{0,16}\bbreath/i,
      /\bfight\w*[^.?!]{0,12}\bbreath/i,
      /\bgasping\b/i,
      /\blips\b[^.?!]{0,16}\bblue\b/i,
      /\bchoking\b/i,
      /\bbreathless\w*[^.?!]{0,16}\b(?:at rest|sitting)/i,
    ],
  },
  {
    label: 'Uncontrolled bleeding', points: 42, emergency: true,
    patterns: [
      /\bbleeding\b[^.?!]{0,16}\b(?:heavily|a lot|badly)/i,
      /\bheavy\b[^.?!]{0,12}\bbleeding\b/i,
      /\b(?:won(?:'|’)?t|will not|does ?n(?:'|’)?t)\s+stop bleeding\b/i,
      /\blosing\b[^.?!]{0,16}\bblood\b/i,
      /\bvomit\w*[^.?!]{0,16}\bblood\b/i,
      /\bblood\b[^.?!]{0,12}\b(?:in|my)\b[^.?!]{0,8}\bvomit/i,
      /\bcough\w*[^.?!]{0,14}\bblood\b/i,
    ],
  },
  {
    label: 'Reduced consciousness', points: 42, emergency: true,
    patterns: [
      /\bunconscious\b/i, /\bunresponsive\b/i,
      /\bpassed out\b/i, /\bblacked out\b/i,
      /\b(?:not|won(?:'|’)?t|will not|can(?:'|’)?t)\s+wak\w*/i,
      /\bhard to (?:wake|rouse)\b/i,
    ],
  },
  {
    label: 'Seizure', points: 40, emergency: true,
    patterns: [/\bseizure\b/i, /\bconvuls\w*/i, /\bfitting\b/i, /\bhad a fit\b/i],
  },
  {
    label: 'Possible meningitis', points: 36, emergency: true,
    patterns: [
      /\bstiff\b[^.?!]{0,12}\bneck\b/i,
      /\bneck\b[^.?!]{0,16}\bstiff/i,
      /\b(?:light|lights)\b[^.?!]{0,18}\bhurt/i,
      /\b(?:can(?:'|’)?t|cannot)\s+(?:bend|move)\b[^.?!]{0,12}\bneck\b/i,
    ],
  },
  {
    label: 'Non-blanching rash', points: 40, emergency: true,
    patterns: [
      /\brash\b[^.?!]{0,30}\b(?:does ?n(?:'|’)?t|do ?n(?:'|’)?t|not|won(?:'|’)?t)\s+fade/i,
      /\brash\b[^.?!]{0,24}\bunder\b[^.?!]{0,12}\bglass\b/i,
    ],
  },
  {
    label: 'Possible sepsis', points: 34, emergency: false,
    patterns: [
      /\b(?:hot|burning)\b[^.?!]{0,16}\bshiver/i,
      /\bcold\b[^.?!]{0,12}\bclammy\b/i,
      /\bconfus\w*[^.?!]{0,20}\bfever/i,
      /\bfever\b[^.?!]{0,20}\bconfus/i,
    ],
  },
  {
    label: 'Obstetric emergency', points: 32, emergency: true,
    patterns: [
      /\bpregnan\w*[^.?!]{0,26}\bbleed/i,
      /\bbleed\w*[^.?!]{0,26}\bpregnan/i,
      /\bno movement\b[^.?!]{0,20}\bbaby\b/i,
      /\bbaby\b[^.?!]{0,24}\b(?:not|stopped)\s+mov/i,
      /\bwaters\b[^.?!]{0,16}\b(?:broke|broken)\b/i,
    ],
  },
  {
    label: 'Severe dehydration', points: 30, emergency: false,
    patterns: [
      /\b(?:not|no longer|hard\w* )?\s*passing\b[^.?!]{0,12}\burine\b/i,
      /\bno\s+(?:urine|wee|wet nappy|wet nappies)\b/i,
      /\bsunken eyes\b/i,
      /\b(?:can(?:'|’)?t|cannot)\s+keep\b[^.?!]{0,20}\bdown\b/i,
      /\brice water\b/i,
    ],
    // "not passing urine" is itself a negative construction, so the negation
    // guard would cancel it. These are matched raw.
    skipNegation: true,
  },
  {
    label: 'Suicidal ideation', points: 38, emergency: true,
    patterns: [
      /\b(?:kill|harm|hurt)\s+(?:myself|my ?self)\b/i,
      /\bend\b[^.?!]{0,10}\b(?:my life|it all)\b/i,
      /\btake my own life\b/i,
      /\bno reason to live\b/i,
      /\bbetter off dead\b/i,
    ],
  },
  {
    label: 'Severe uncontrolled pain', points: 22, emergency: false,
    patterns: [
      /\bworst\b[^.?!]{0,18}\bpain\b/i,
      /\bunbearable\b[^.?!]{0,14}\bpain\b/i,
      /\bpain\b[^.?!]{0,16}\bunbearable\b/i,
      /\bscreaming\b[^.?!]{0,14}\bpain\b/i,
      /\bthunderclap\b/i,
    ],
  },
  {
    label: 'Neurological change', points: 24, emergency: false,
    patterns: [
      /\b(?:lost|losing)\b[^.?!]{0,14}\bvision\b/i,
      /\bdouble vision\b/i,
      /\bvision\b[^.?!]{0,16}\b(?:gone|blurr?\w*|went)/i,
      /\bnumb\w*[^.?!]{0,16}\b(?:all down|whole|entire)/i,
      /\b(?:can(?:'|’)?t|cannot)\s+move\b[^.?!]{0,14}\b(?:arm|leg|hand|foot)/i,
    ],
  },
  {
    label: 'Infant red flag', points: 34, emergency: false,
    patterns: [
      /\b(?:baby|infant|newborn)\b[^.?!]{0,20}\bfloppy\b/i,
      /\b(?:baby|infant|newborn|child)\b[^.?!]{0,24}\b(?:won(?:'|’)?t|will not|not)\s+(?:feed|drink)/i,
      /\b(?:baby|infant|child)\b[^.?!]{0,22}\bvery sleepy\b/i,
      /\bnewborn\b[^.?!]{0,16}\bfever\b/i,
      /\bunder (?:three|3) months\b[^.?!]{0,20}\bfever\b/i,
    ],
    skipNegation: true,
  },
];

/**
 * Which flags this text asserts.
 * @param {string} text
 * @returns {Flag[]} highest points first
 */
function detect(text) {
  const t = text || '';
  if (!t.trim()) return [];
  return FLAGS
    .filter((flag) => flag.patterns.some((re) =>
      flag.skipNegation ? re.test(t) : matchesAffirmatively(t, re)))
    .sort((a, b) => b.points - a.points);
}

/** Does this text contain something the agent must stop for? */
function isEmergency(text) {
  return detect(text).some((f) => f.emergency);
}

/** The emergency flags found, for naming them in a handover. */
function emergencyFlags(text) {
  return detect(text).filter((f) => f.emergency);
}

module.exports = { FLAGS, detect, isEmergency, emergencyFlags };
