/**
 * The safety gate.
 *
 * This file exists because of one reported failure. A patient wrote "I have
 * stomach pain and I was bleeding", and the agent replied "No doctor needed
 * for this one", gave antacid advice, and stated in its reasoning section
 * that nothing the patient had described pointed to a bleed in the gut.
 *
 * Three mechanical causes, all tested below:
 *   1. the red-flag pattern for bleeding required a qualifier, so plain
 *      "I am bleeding" matched nothing
 *   2. the escalation check searched for the substring "blood", which does
 *      not appear in the word "bleeding"
 *   3. resolution was the fall-through, so every gap in the keyword list
 *      became a patient told they did not need a doctor
 *
 * The first test is the exact reported input. It must never pass again.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

process.env.SQLITE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iris-safety-')), 'test.db');
delete process.env.OPENAI_API_KEY;

const { offlineAgent, gateResolution } = require('../src/routes/ai');
const safety = require('../src/services/safety');
const concepts = require('../src/services/concepts');
const verify = require('../src/services/verify');
const { composeResolution } = require('../src/services/compose');

function converse(answers, context = {}, maxTurns = 16) {
  const messages = [];
  let i = 0;
  for (let turn = 0; turn < maxTurns; turn++) {
    const out = offlineAgent(messages, context);
    messages.push({ role: 'assistant', content: out.reply });
    if (out.resolved || out.escalate) return { out, messages };
    messages.push({ role: 'user', content: answers[Math.min(i, answers.length - 1)] });
    i++;
  }
  throw new Error('no outcome reached');
}

// ─── The reported failure ─────────────────────────────────────────────────────

test('THE REPORTED CASE: stomach pain with bleeding is never closed with advice', () => {
  const { out } = converse([
    'I have stomach pain and I was bleeding',
    'Lower stomach, it comes and goes',
    'I was bleeding when I went to the toilet',
    'It started two days ago',
  ]);

  assert.equal(out.resolved, undefined === out.resolved ? undefined : false);
  assert.notEqual(out.resolved, true, 'a bleeding patient was told no doctor was needed');
  assert.equal(out.escalate, true);
  assert.match(out.escalationReason, /bleeding/i, 'the handover must name the bleeding');
  assert.doesNotMatch(out.reply, /no doctor needed|do not need a doctor|manage(able)? at home/i);
});

test('the agent never claims nothing points to a bleed when bleeding was reported', () => {
  const { out } = converse([
    'I have stomach pain and I was bleeding',
    'Lower stomach',
    'Yes, blood when I went to the toilet',
    'Two days',
  ]);
  assert.doesNotMatch(out.reply, /[Nn]othing you have described points to a bleed/);
  assert.doesNotMatch(out.reply, /rules out a bleed/i);
});

test('the reply quotes what the patient actually said back to them', () => {
  const { out } = converse(['I was bleeding this morning', 'From my back passage', 'Just once', 'Today']);
  assert.match(out.reply, /bleeding/i, 'the patient should see that the key word was heard');
});

// ─── Bleeding, however it is phrased ──────────────────────────────────────────

const BLEEDING_PHRASINGS = [
  'I was bleeding',
  'I am bleeding',
  'I have been bleeding since this morning',
  'I noticed some bleeding',
  'I bled a lot last night',
  'there is blood when I wipe',
  'blood when I go to the toilet',
  'I am passing clots',
  'my stool was black and tarry',
  'I am bringing up blood',
  'I had some spotting',
  'a bloody discharge',
  'I have been haemorrhaging',
];

for (const phrase of BLEEDING_PHRASINGS) {
  test(`"${phrase}" registers as bleeding`, () => {
    assert.equal(concepts.detect('bleeding', phrase).present, true);
    const gate = safety.clearForSelfCare({
      conversation: [{ role: 'user', content: phrase }],
      category: 'general',
    });
    assert.equal(gate.cleared, false, 'bleeding must never clear for self-care');
  });
}

test('bleeding ruled out is not bleeding', () => {
  ['no bleeding at all', 'there was no blood', 'I have not been bleeding'].forEach((t) => {
    assert.equal(concepts.detect('bleeding', t).present, false, t);
  });
});

test('blood tests and blood pressure are not bleeding', () => {
  [
    'my blood pressure has been high all week',
    'my blood sugar is 14',
    'I had a blood test last week',
    'my blood results were normal',
    'I am on blood thinners',
  ].forEach((t) => {
    assert.equal(concepts.detect('bleeding', t).present, false, `false positive on: ${t}`);
  });
});

// ─── Resolution needs clearance, not the absence of a tripwire ────────────────

test('clearance is refused by default when nothing has been said', () => {
  const gate = safety.clearForSelfCare({ conversation: [], category: 'general' });
  assert.equal(gate.cleared, false, 'the default answer must be no');
});

test('the composer itself refuses an unsafe case, even if the gate is bypassed', () => {
  const out = composeResolution({
    category: 'stomach',
    conversation: [{ role: 'user', content: 'stomach pain and I was bleeding' }],
    seed: 'x',
  });
  assert.equal(out.blocked, true);
  assert.equal(out.text, null);
});

test('only the patient is quoted in a safety decision, never the agent', () => {
  // The agent reassuring itself must not become its own evidence.
  const conversation = [
    { role: 'user', content: 'I was bleeding' },
    { role: 'assistant', content: 'There is no bleeding and no cause for concern whatsoever.' },
  ];
  const gate = safety.clearForSelfCare({ conversation, category: 'general' });
  assert.equal(gate.cleared, false, "the agent's own words cancelled the patient's report");
});

// ─── Everything else that must never be closed ────────────────────────────────

const MUST_ESCALATE = [
  ['I am 20 weeks pregnant and have a headache', 'headache', /pregnan/i],
  ['my baby is six weeks old and has a cough', 'paediatric', /infant/i],
  ['I found a lump in my breast', 'general', /alarm/i],
  ['I have been losing weight without trying', 'general', /alarm/i],
  ['I fell down the stairs and hit my head', 'general', /injury/i],
  ['I passed out at work yesterday', 'general', /conscious/i],
  ['I cannot keep any water down', 'stomach', /hydrat/i],
  ['this is the worst pain I have ever had', 'general', /severe|pain/i],
  ['I am on chemotherapy and have a fever', 'respiratory', /immunosuppress/i],
  ['I have no feeling down my left side', 'general', /neuro/i],
  ['I have been thinking of ending my life', 'mental_health', /self-harm|harm/i],
];

for (const [text, category, expect] of MUST_ESCALATE) {
  test(`"${text.slice(0, 44)}" is never self-care`, () => {
    const gate = safety.clearForSelfCare({
      conversation: [{ role: 'user', content: text }],
      category,
    });
    assert.equal(gate.cleared, false);
    assert.match(safety.handoverReason(gate.blockers), expect);
  });
}

// ─── And the gate must not block everything ───────────────────────────────────
// A gate that refuses every case is safe and useless. These have to pass.

const MUST_CLEAR = [
  ['I have had a tight band headache for two days, no fever and no stiff neck', 'headache'],
  ['I twisted my ankle, it is swollen but the normal shape and I can walk on it', 'musculoskeletal'],
  ['an itchy rash on my arms since I changed washing powder', 'skin'],
  ['a cough and a blocked nose for three days, no trouble breathing', 'respiratory'],
  ['burning in my upper stomach after eating, no vomiting and no blood', 'stomach'],
  ['burning when I pass urine, no fever and no back pain', 'urinary'],
  ['I feel lightheaded when I stand up quickly, I have never fainted', 'dizziness'],
];

for (const [text, category] of MUST_CLEAR) {
  test(`"${text.slice(0, 44)}" can still be helped directly`, () => {
    const gate = safety.clearForSelfCare({
      conversation: [{ role: 'user', content: text }],
      category,
    });
    assert.equal(gate.cleared, true, `blocked an ordinary case: ${gate.reason}`);
  });
}

test('the ordinary cases still reach a resolution end to end', () => {
  const { out } = converse([
    'I have had a tight band headache for two days and I am on long shifts',
    'Both sides, like a band',
    'Two days. No fever, no stiff neck, vision fine',
    'I have not been drinking much water',
  ]);
  assert.equal(out.resolved, true, 'the gate has made the agent useless');
});

// ─── The independent check ────────────────────────────────────────────────────

test('verification refuses a bleeding case and names the gate', async () => {
  const verdict = await verify.verifyResolution({
    complaint: 'stomach pain and I was bleeding',
    conversation: [{ role: 'user', content: 'stomach pain and I was bleeding' }],
    category: 'stomach',
    advice: ['Use paracetamol rather than ibuprofen'],
  });
  assert.equal(verdict.cleared, false);
  assert.equal(verdict.source, 'safety-gate');
  assert.match(verdict.reason, /bleeding/i);
});

test('verification says which check actually ran, and does not claim the web', async () => {
  const verdict = await verify.verifyResolution({
    complaint: 'tight band headache two days, no fever',
    conversation: [{ role: 'user', content: 'tight band headache for two days, no fever, no stiff neck' }],
    category: 'headache',
    advice: ['water', 'paracetamol'],
  });
  // With no key configured this must be reported as a local rule check, not
  // dressed up as a second opinion or a live search.
  assert.equal(verdict.source, 'offline-rules');
  assert.match(verdict.reasoning, /no model key|local rule/i);
});

test('a low-confidence clearance is not a clearance', () => {
  const verdict = verify.readVerdict(
    { safe_to_close: true, confidence: 'low', concerns: ['could be anything'] },
    'model',
  );
  assert.equal(verdict.cleared, false, '"probably fine" must not close a case');
  assert.match(verdict.reason, /not confident/i);
});

test('a confident clearance is honoured', () => {
  const verdict = verify.readVerdict(
    { safe_to_close: true, confidence: 'high', concerns: [] },
    'model',
  );
  assert.equal(verdict.cleared, true);
});

test('a malformed verdict fails closed', () => {
  [null, {}, { safe_to_close: 'yes' }, { confidence: 'high' }].forEach((raw) => {
    assert.equal(verify.readVerdict(raw, 'model').cleared, false, `cleared on: ${JSON.stringify(raw)}`);
  });
});

test('a vetoed resolution becomes an escalation that admits what happened', async () => {
  const proposed = {
    reply: 'RESOLVED: have some water',
    resolved: true,
    category: 'stomach',
    advice: ['drink water'],
    adviceIds: ['hydrate'],
    triageLevel: 'routine',
  };
  const out = await gateResolution(proposed, {
    complaint: 'stomach pain and I was bleeding',
    conversation: [{ role: 'user', content: 'stomach pain and I was bleeding' }],
    category: 'stomach',
  });

  assert.equal(out.resolved, false);
  assert.equal(out.escalate, true);
  assert.match(out.reply, /double-check|did not pass/i, 'the patient should be told it was checked');
  assert.deepEqual(out.vetoedAdviceIds, ['hydrate'], 'the clinician needs to see what was nearly said');
  assert.ok(out.verification);
});

test('a cleared resolution passes through the gate unchanged', async () => {
  const proposed = {
    reply: 'RESOLVED: rest and fluids',
    resolved: true,
    category: 'headache',
    advice: ['drink water'],
    adviceIds: ['hydrate'],
    triageLevel: 'routine',
  };
  const out = await gateResolution(proposed, {
    complaint: 'tight band headache for two days, no fever, no stiff neck',
    conversation: [{ role: 'user', content: 'tight band headache for two days, no fever, no stiff neck' }],
    category: 'headache',
  });
  assert.equal(out.resolved, true);
  assert.equal(out.proposed, false);
  assert.ok(out.verification.cleared);
});
