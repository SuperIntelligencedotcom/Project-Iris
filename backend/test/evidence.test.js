/**
 * Resolutions must not be scripted, must not repeat, and must show their
 * working.
 *
 * The version these tests replaced recited a fixed array of bullets: every
 * patient with a headache got byte-identical text, a patient returning got
 * the same answer that had already failed them, and nothing stated what any
 * of it was based on.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

process.env.SQLITE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iris-ev-')), 'test.db');
delete process.env.OPENAI_API_KEY;

const { offlineAgent } = require('../src/routes/ai');
const { composeResolution, assessDifferentials, denialClause, patientPhrase } = require('../src/services/compose');
const ev = require('../src/services/evidence');

/** Drive a conversation to its outcome. */
function converse(answers, context = {}, maxTurns = 14) {
  const messages = [];
  let i = 0;
  for (let turn = 0; turn < maxTurns; turn++) {
    const out = offlineAgent(messages, context);
    messages.push({ role: 'assistant', content: out.reply });
    if (out.resolved || out.escalate) return out;
    messages.push({ role: 'user', content: answers[Math.min(i, answers.length - 1)] });
    i++;
  }
  throw new Error('conversation never reached an outcome');
}

const HEADACHE = [
  'I have had a tight band headache for two days and I have been on long shifts',
  'Both sides, like a band across my forehead',
  'Two days. No fever, no stiff neck, and my vision is fine',
  'I have not been drinking much water',
];

const SPRAIN = [
  'I twisted my right ankle playing football and it is swollen',
  'My right ankle, on Saturday playing football',
  'Swollen but the normal shape, it is not hot and not red, and I have no fever',
  'Yes I can still walk on it',
];

// ─── Not scripted ─────────────────────────────────────────────────────────────

test('two patients with the same complaint do not get the same text', () => {
  const a = converse(HEADACHE, { seed: 'care-request-aaaa' });
  const b = converse(HEADACHE, { seed: 'care-request-bbbb' });
  assert.ok(a.resolved && b.resolved);
  assert.notEqual(a.reply, b.reply, 'identical resolutions for two different patients');
});

test('the wording varies widely across many patients', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(converse(HEADACHE, { seed: `cr-${i}` }).reply);
  // Allowing for collisions in the phrasing slots, this should still be
  // overwhelmingly unique. Anything near 1 means the variation is broken.
  assert.ok(seen.size > 150, `only ${seen.size} distinct resolutions in 200 patients`);
});

test('the same conversation always renders the same words', () => {
  const a = converse(HEADACHE, { seed: 'stable-seed' });
  const b = converse(HEADACHE, { seed: 'stable-seed' });
  assert.equal(a.reply, b.reply, 'a patient re-reading their advice must not see it reworded');
});

test('the resolution quotes the patient back to them', () => {
  const out = converse(SPRAIN, { seed: 'cr-quote' });
  assert.match(out.reply, /ankle/i);
  assert.match(out.reply, /football/i, "the patient's own account should appear in the opening");
});

test('reported speech is used, not a raw copy of their words', () => {
  const phrase = patientPhrase([{ role: 'user', content: 'I have had my headache for three days and I feel awful' }]);
  assert.match(phrase, /you have had/);
  assert.match(phrase, /your headache/);
  assert.doesNotMatch(phrase, /\bI have\b/);
});

// ─── Shows its working ────────────────────────────────────────────────────────

test('a resolution states what was ruled out', () => {
  const out = converse(SPRAIN, { seed: 'cr-proof' });
  assert.ok(out.proof.length > 0, 'no ruling-out produced');
  assert.match(out.reply, /ruled out|not worried|reasoning/i);
});

test('an explicit denial is quoted as the evidence, not merely assumed', () => {
  const out = converse(SPRAIN, { seed: 'cr-denial' });
  const proof = out.proof.join(' ');
  assert.match(proof, /You told me/, 'a denied red flag should be attributed to the patient');
  // The patient said the joint is not hot and they have no fever, so a joint
  // infection is excluded on their own account rather than by silence.
  assert.match(proof, /joint infection|not hot|no fever/i);
});

test('something never raised is reported as absent, not as denied', () => {
  const { denied, notRaised } = assessDifferentials('headache', 'my head hurts on both sides');
  assert.equal(denied.length, 0, 'nothing was denied, so nothing may be claimed as denied');
  assert.ok(notRaised.length > 0);
});

test('a denied feature is phrased as English, not as a match term', () => {
  assert.equal(denialClause('hot'), 'the joint is not hot');
  assert.equal(denialClause('numb'), 'there is no numbness');
  // The fallback still has to be grammatical.
  assert.match(denialClause('fnord'), /there is no/);
});

test('every piece of advice carries a reason and a basis', () => {
  const out = converse(SPRAIN, { seed: 'cr-basis' });
  assert.ok(out.evidence.length >= 3);
  out.evidence.forEach((item) => {
    assert.ok(item.claim && item.claim.length > 10, `no claim on ${item.id}`);
    assert.ok(item.because && item.because.length > 20, `no reason given for ${item.id}`);
    assert.ok(item.strengthWord, `no evidence strength for ${item.id}`);
    assert.ok(item.source && item.source.body, `no basis stated for ${item.id}`);
  });
  assert.match(out.reply, /Why:/);
  assert.match(out.reply, /Basis:/);
});

test('a citation is only named where it was actually verified', () => {
  Object.values(ev.BY_ID).forEach((item) => {
    if (item.source.verified) {
      // A verified source must name a real body and a specific reference.
      assert.ok(/NICE|Cochrane|WHO/.test(item.source.body), `${item.id}: vague verified body`);
      assert.ok(item.source.ref.length > 10, `${item.id}: verified source needs a specific reference`);
    } else {
      // An unverified one must NOT dress itself up as a guideline citation.
      assert.doesNotMatch(item.source.ref, /\b(NG|CG|CD)\d+\b/,
        `${item.id} cites a guideline number without having been verified`);
      assert.ok(!item.source.url, `${item.id} has a URL but is not marked verified`);
    }
  });
});

test('weak evidence is admitted as weak', () => {
  const ice = ev.BY_ID['ice-then-heat'];
  assert.equal(ice.strength, 'low');
  assert.match(ice.caveat, /weaker|thin|modest/i, 'weak evidence must say so in the caveat');

  const steam = ev.BY_ID.steam;
  assert.match(steam.caveat, /thin|weak/i);
});

test('a caveat that limits where the evidence applies is kept', () => {
  // The otitis media review draws on high-income settings, and this platform
  // does not serve only those. That limit has to travel with the claim.
  const ear = ev.BY_ID['ear-analgesia-regular'];
  assert.ok(ear.source.verified);
  assert.match(ear.caveat, /high-income/i);
});

test('honey carries the infant botulism warning', () => {
  const honey = ev.BY_ID['honey-cough'];
  assert.match(honey.caveat, /under one year|botulism/i);
});

// ─── Does not repeat ──────────────────────────────────────────────────────────

test('advice already given to this patient is not given again', () => {
  const first = converse(HEADACHE, { seed: 'cr-1' });
  assert.ok(first.adviceIds.length > 0);

  const second = converse(HEADACHE, { seed: 'cr-2', priorAdvice: first.adviceIds });
  const repeated = (second.adviceIds || []).filter((id) => first.adviceIds.includes(id));
  assert.deepEqual(repeated, [], `repeated advice: ${repeated.join(', ')}`);
});

test('when there is nothing new left to say, it escalates instead of repeating', () => {
  const everything = Object.keys(ev.BY_ID);
  const out = converse(HEADACHE, { seed: 'cr-exhausted', priorAdvice: everything });
  assert.equal(out.escalate, true);
  assert.match(out.reply, /already given you everything|Repeating myself/i);
  assert.match(out.escalationReason, /already been given|persists/i);
});

test('the same problem returning after advice escalates rather than re-advising', () => {
  const out = converse(HEADACHE, { seed: 'cr-recurrent', priorCategories: ['headache'] });
  assert.equal(out.escalate, true);
  assert.match(out.reply, /been through this before|has not held/i);
  assert.match(out.escalationReason, /Recurrent/i);
});

test('a different problem is still resolved, even after a previous one', () => {
  // Having had headache advice must not block help with an ankle.
  const out = converse(SPRAIN, { seed: 'cr-other', priorCategories: ['headache'] });
  assert.equal(out.resolved, true);
});

test('the advice given is reported so it can be stored and excluded later', () => {
  const out = converse(SPRAIN, { seed: 'cr-ids' });
  assert.ok(Array.isArray(out.adviceIds) && out.adviceIds.length > 0);
  out.adviceIds.forEach((id) => assert.ok(ev.BY_ID[id], `unknown advice id ${id}`));
  assert.ok(out.category, 'the category must be reported, for recurrence detection');
});

// ─── Relevance, which is the other half of not being scripted ─────────────────

test('advice is selected against what the patient actually said', () => {
  const screens = composeResolution({
    category: 'headache',
    conversation: [{ role: 'user', content: 'headache after long shifts staring at a computer screen' }],
    seed: 'x',
  });
  const noScreens = composeResolution({
    category: 'headache',
    conversation: [{ role: 'user', content: 'headache since I ran out of water on the farm' }],
    seed: 'x',
  });
  assert.ok(screens.adviceIds.includes('screen-breaks'));
  assert.ok(!noScreens.adviceIds.includes('screen-breaks'),
    'screen advice should not reach a patient who never mentioned a screen');
});

test('the review window is stated', () => {
  const out = converse(SPRAIN, { seed: 'cr-window' });
  assert.ok(out.expect && /week|day/.test(out.expect));
  assert.match(out.reply, /RESOLVED:.*review window/s);
});

test('the resolution is safety-netted', () => {
  const out = converse(SPRAIN, { seed: 'cr-net' });
  assert.ok(out.comeBack.length >= 3);
  assert.match(out.reply, /Come back|do not sit on it/i);
});
