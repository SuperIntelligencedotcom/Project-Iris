/**
 * The Iris agent's job is to RESOLVE, not to collect symptoms and hand them
 * on. These tests hold that line, and they hold the two failure modes that
 * mattered most in the previous version:
 *
 *   - it escalated everything, so a patient could not get a first answer
 *     without booking a doctor
 *   - it re-asked questions the patient had already answered
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

process.env.SQLITE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iris-agent-')), 'test.db');
delete process.env.OPENAI_API_KEY;

const { offlineAgent, interpret, emergencyIn, detectSymptom } = require('../src/routes/ai');
const { scoreRedFlags } = require('../src/services/priority');
const { mentionsAffirmatively } = require('../src/services/negation');

/** Walk a whole conversation, feeding canned patient answers. */
function converse(answers, { maxTurns = 14 } = {}) {
  const messages = [];
  const replies = [];
  let i = 0;

  for (let turn = 0; turn < maxTurns; turn++) {
    const out = offlineAgent(messages);
    replies.push(out);
    messages.push({ role: 'assistant', content: out.reply });
    if (out.resolved || out.escalate) return { out, replies, messages };

    const answer = answers[Math.min(i, answers.length - 1)];
    i++;
    messages.push({ role: 'user', content: answer });
  }
  return { out: replies[replies.length - 1], replies, messages };
}

// ─── It picks the right playbook ──────────────────────────────────────────────
// The matcher used to be a ladder where the first regex won, with generic
// words near the top. "My ankle is swollen and sore" hit /sore/ in the skin
// branch, and the agent advised the patient to change their washing powder —
// a confidently wrong answer, which is the worst kind this product can give.

const CATEGORIES = [
  ['I twisted my right ankle playing football. It is swollen and sore but I can still walk on it.', 'musculoskeletal'],
  ['My knee is sore after running', 'musculoskeletal'],
  ['I have an itchy rash on my arms since I changed washing powder', 'skin'],
  ['I have had a tight band headache for two days', 'headache'],
  ['Burning in my upper stomach after eating, especially lying down', 'stomach'],
  ['I have had a cough and a blocked nose for three days and I feel hot', 'respiratory'],
  ['A dull ache in my chest when I walk uphill', 'chest'],
  ['My breathing has been getting worse and I wheeze a lot', 'breathing'],
  ['I keep getting burning when I pass urine', 'urinary'],
  ['My lower back hurts and the pain goes down my right leg', 'back'],
  ['I feel anxious all the time and I cannot sleep', 'mental_health'],
  ['My tooth has been aching since Monday', 'dental'],
  ['I feel lightheaded when I stand up quickly', 'dizziness'],
  ['My right eye is red and sticky in the mornings', 'eye'],
  ['My left ear is painful and my hearing is muffled', 'ear'],
  ['My periods have become much heavier', 'gynae'],
  ['A stiff neck and I feel unwell', 'meningitis_concern'],
  ['I just feel run down and tired all the time', 'general'],
];

for (const [text, expected] of CATEGORIES) {
  test(`"${text.slice(0, 42)}…" is handled as ${expected}`, () => {
    assert.equal(detectSymptom(text), expected);
  });
}

test('a named child outranks the symptom, because the advice is different', () => {
  // "Fever and a rash" is a cough-and-cold conversation in an adult and a
  // same-day assessment in a four-year-old.
  assert.equal(detectSymptom('My daughter is four and she has a fever and a rash'), 'paediatric');
  assert.equal(detectSymptom('My baby will not feed and is very sleepy'), 'paediatric');
  assert.equal(detectSymptom('I have a fever and a rash'), 'respiratory');
});

test('a generic word alone never picks a playbook', () => {
  // Each of these appears in half of all complaints and names no body part.
  ['it is sore', 'I have pain', 'I feel unwell', 'there is swelling', 'it is red']
    .forEach((text) => assert.equal(detectSymptom(text), 'general', `"${text}" should not pick a category`));
});

test('the ankle case gets musculoskeletal advice, not skin advice', () => {
  const { out } = converse([
    'I twisted my right ankle playing football and it is swollen and sore',
    'My right ankle, I twisted it on Saturday playing football',
    'Some swelling but it looks the normal shape, no redness',
    'Yes I can still walk on it',
  ]);
  assert.equal(out.resolved, true);
  assert.match(out.reply, /ice|elevate|weight|sprain/i, 'should be sprain advice');
  assert.doesNotMatch(out.reply, /washing powder|emollient|petroleum jelly/i, 'must not be skin advice');
});

// ─── It opens by listening ────────────────────────────────────────────────────

test('the agent opens by inviting the patient to take their time', () => {
  const out = offlineAgent([]);
  assert.equal(out.phase, 'listening');
  assert.match(out.reply, /take as long as you need|take your time/i);
  assert.equal(out.escalate, false);
});

test('the opening does not demand brevity or one-thing-at-a-time', () => {
  const out = offlineAgent([]);
  assert.doesNotMatch(out.reply, /one (thing|question|symptom) at a time|be brief|keep it short/i);
});

// ─── It resolves without a doctor ─────────────────────────────────────────────

const SELF_CARE_CASES = [
  { name: 'tension headache', answers: [
    'I have had a tight band headache for two days and I have been working long shifts',
    'Both sides, like a band around my head',
    'About two days, it has happened before when work is busy',
    'No, I have not been drinking much water and I sleep badly',
  ] },
  { name: 'viral cough', answers: [
    'I have had a cough and a blocked nose for three days',
    'About three days now',
    'Mostly dry with a little clear phlegm',
    'No trouble breathing at all',
  ] },
  { name: 'ankle sprain', answers: [
    'I twisted my ankle playing football and it is swollen',
    'My right ankle, I twisted it on Saturday playing football',
    'Some swelling but it looks the normal shape',
    'Yes I can still walk on it',
  ] },
  { name: 'contact rash', answers: [
    'I have an itchy rash on my arms since I changed washing powder',
    'On both forearms, I first noticed it three days ago',
    'Just itchy, not painful',
    'Yes, a new washing powder',
  ] },
  { name: 'reflux', answers: [
    'I get burning in my upper stomach after eating, especially lying down',
    'Upper stomach, it comes and goes after meals',
    'No vomiting and no blood at all',
    'Eating makes it worse, especially late at night',
  ] },
];

for (const c of SELF_CARE_CASES) {
  test(`${c.name} is resolved by the agent without a doctor`, () => {
    const { out } = converse(c.answers);
    assert.equal(out.resolved, true, `expected resolution, got phase "${out.phase}"`);
    assert.equal(out.escalate, false);
    assert.match(out.reply, /^RESOLVED:|\nRESOLVED:/m);
    assert.ok(Array.isArray(out.advice) && out.advice.length >= 3, 'a resolution must carry actual advice');
    assert.ok(Array.isArray(out.comeBack) && out.comeBack.length >= 3, 'a resolution must be safety-netted');
  });
}

test('a resolution tells the patient when to expect improvement', () => {
  const { out } = converse(SELF_CARE_CASES[0].answers);
  assert.match(out.reply, /within|settle|improve/i);
});

test('a resolution never needs a doctor to have been booked', () => {
  const { replies } = converse(SELF_CARE_CASES[1].answers);
  assert.ok(!replies.some((r) => /book|appointment with a doctor/i.test(r.reply) && !r.resolved),
    'the agent must not push a booking before it has tried to help');
});

// ─── It escalates only when it should ─────────────────────────────────────────

test('chest symptoms are never worked through with advice', () => {
  const { out } = converse(['I have been getting a dull ache in my chest when I walk uphill']);
  assert.equal(out.escalate, true);
  assert.ok(out.escalationReason);
});

test('breathing difficulty escalates immediately', () => {
  const { out } = converse(['My breathing has been getting worse and I wheeze a lot']);
  assert.equal(out.escalate, true);
});

test('a non-emergency concern raised late in a conversation still escalates', () => {
  const { out } = converse([
    'I have had a headache most days and it is wearing me down',
    'Across my forehead, a dull pressure',
    'It has been going on for over a month now',
    'Resting helps a little but it always comes back',
  ]);
  assert.equal(out.escalate, true);
  assert.equal(out.phase, 'escalated');
  assert.match(out.reply, /ESCALATE:/);
  assert.ok(out.escalationReason, 'a doctor needs to be told why this arrived');
});

test('stroke signs raised late in a conversation become an emergency, not a queue item', () => {
  const { out } = converse([
    'I have had a headache for a few days',
    'It is on one side and it throbs',
    'About four days',
    'My vision has gone blurry and I feel weak down one side',
  ]);
  assert.equal(out.phase, 'emergency');
  assert.equal(out.triageLevel, 'emergency');
  assert.match(out.reply, /EMERGENCY:/);
  assert.match(out.escalationReason, /stroke/i, 'the handover must name what was spotted');
});

test('emergency language stops the conversation dead', () => {
  const { out } = converse(['I cannot breathe properly and my chest feels crushing']);
  assert.equal(out.phase, 'emergency');
  assert.equal(out.triageLevel, 'emergency');
  assert.match(out.reply, /EMERGENCY:/);
  assert.match(out.reply, /999|112|emergency/i);
});

test('emergency detection does not depend on the word order a keyword list expects', () => {
  assert.equal(emergencyIn('my face has started drooping on one side'), true);
  assert.equal(emergencyIn('my speech is slurred'), true);
  assert.equal(emergencyIn('the rash does not fade under a glass'), true);
  assert.equal(emergencyIn('I am struggling to breathe'), true);
});

test('an emergency raised mid-conversation is still caught', () => {
  const { out } = converse([
    'I have had a bad headache for two days',
    'Both sides',
    'Two days',
    'My face has started drooping on one side and my speech is slurred',
  ]);
  assert.equal(out.phase, 'emergency');
});

test('escalation explains that a doctor will offer a call, not that they must book', () => {
  const { out } = converse([
    'I have had back pain for weeks',
    'Lower back, it goes down my leg',
    'It started after lifting at work about eight weeks ago',
    'My foot has gone numb and I feel weak in that leg',
  ]);
  assert.equal(out.escalate, true);
  assert.match(out.reply, /offer you a call|doctor will|passing this to a doctor/i);
  assert.doesNotMatch(out.reply, /please book|book an appointment/i);
});

// ─── It does not interrupt or repeat ──────────────────────────────────────────

test('the agent asks at most one question per message', () => {
  const { replies } = converse(SELF_CARE_CASES[0].answers);
  replies.forEach((r) => {
    if (r.resolved || r.escalate) return;
    const questions = (r.reply.match(/\?/g) || []).length;
    assert.ok(questions <= 1, `a turn asked ${questions} questions: ${r.reply}`);
  });
});

test('the agent never asks the same question twice', () => {
  const { replies } = converse(SELF_CARE_CASES[2].answers);
  const asked = replies.filter((r) => !r.resolved && !r.escalate).map((r) => r.reply);
  assert.equal(new Set(asked).size, asked.length, 'a question was repeated');
});

test('a very short answer is met with encouragement, not another demand', () => {
  const messages = [
    { role: 'assistant', content: 'Hello, I am Iris. Tell me what is going on.' },
    { role: 'user', content: 'My stomach hurts quite badly and it has been going on a while now' },
    { role: 'assistant', content: 'Whereabouts is it?' },
    { role: 'user', content: 'lower' },
  ];
  const out = offlineAgent(messages);
  assert.match(out.reply, /take your time|no rush/i);
});

test('a conversation reaches an outcome rather than looping', () => {
  SELF_CARE_CASES.forEach((c) => {
    const { out } = converse(c.answers, { maxTurns: 12 });
    assert.ok(out.resolved || out.escalate, `${c.name} never reached an outcome`);
  });
});

// ─── Marker interpretation ────────────────────────────────────────────────────

test('markers in a model reply are read correctly', () => {
  assert.equal(interpret('Some advice.\nRESOLVED: did the thing').resolved, true);
  assert.equal(interpret('ESCALATE: needs examination').escalate, true);
  assert.equal(interpret('ESCALATE: needs examination').triageLevel, 'urgent');
  assert.equal(interpret('EMERGENCY: call now').triageLevel, 'emergency');
  assert.equal(interpret('What has brought you in today?').phase, 'gathering');
});

test('a reply only mentioning the word resolved is not treated as resolution', () => {
  const out = interpret('This usually resolves on its own. How long has it been going on?');
  assert.equal(out.resolved, false);
});

// ─── Negation, where the old scoring went wrong ───────────────────────────────

test('ruling a symptom out does not score it', () => {
  assert.equal(scoreRedFlags('No chest pain, no breathlessness, no weakness.').points, 0);
  assert.equal(scoreRedFlags('I have never had a seizure.').points, 0);
  assert.equal(emergencyIn('I have no chest pain at all'), false,
    'the agent must not open an emergency screen for a symptom the patient ruled out');
  assert.equal(emergencyIn('The chest pain is back and worse than before'), true);
});

test('asserting a symptom does score it', () => {
  const scored = scoreRedFlags('The chest pain started this morning and spread to my arm.');
  assert.ok(scored.points >= 40);
  assert.equal(scored.reasons[0].kind, 'red_flag');
});

test('one clause being negative does not clear the other', () => {
  assert.equal(mentionsAffirmatively('I have chest pain but no fever', 'chest pain'), true);
  assert.equal(mentionsAffirmatively('I have chest pain but no fever', 'fever'), false);
});
