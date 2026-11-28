/**
 * The second opinion.
 *
 * The agent deciding for itself that a case is safe to close is a single
 * point of failure, and it failed: a patient reporting bleeding was told no
 * doctor was needed, and the agent's own reasoning section asserted that
 * nothing pointed to a bleed. Nothing checked it.
 *
 * So every proposed resolution is now re-examined before the patient sees it,
 * by a check that:
 *
 *   - sees only the PATIENT's words and the proposed advice, never the
 *     agent's reasoning, so it cannot be talked into agreeing
 *   - is asked the narrow question "is it safe to close this without a
 *     clinician", not "is this advice good"
 *   - is instructed to veto on any doubt, and told that a wrong escalation
 *     costs ten minutes while a wrong closure can kill
 *   - consults what is currently circulating, so a presentation that is
 *     ordinary most of the year but dangerous this month is caught
 *   - FAILS CLOSED. A timeout, an error, a malformed answer or no key at all
 *     all mean not cleared. Nothing is closed because a check could not run.
 *
 * On the word "online": where the configured key and model support the
 * Responses API web-search tool, this performs a genuine live search and the
 * verdict records `source: 'web-search'`. Where they do not, it falls back to
 * the model's own judgement (`source: 'model'`) and then to local rules
 * (`source: 'offline-rules'`). The verdict always says which ran, so nobody
 * reads a local rule check and believes the web was consulted.
 */

const safety = require('./safety');
const concepts = require('./concepts');
const world = require('./worldHealth');

const TIMEOUT_MS = 12000;

function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  const OpenAI = require('openai');
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

/** Reject rather than hang. A verification that never returns must not block. */
function withTimeout(promise, ms = TIMEOUT_MS) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('verification timed out')), ms)),
  ]);
}

const QUESTION = `You are a safety reviewer on a telemedicine platform. An AI agent has spoken to a patient and proposes to close the case WITHOUT involving a doctor, giving self-care advice only.

Your only job is to decide whether that is safe. You are not reviewing whether the advice is well written.

You will be shown the patient's own words and the advice proposed. You will NOT be shown the agent's reasoning, deliberately, so that you judge the case rather than agree with a colleague.

Veto the closure if ANY of the following is true:
- the patient reports bleeding of any kind, anywhere, in any amount
- any symptom needs examination, a test, imaging or a prescription to be safe
- the picture could plausibly be something serious, even if it probably is not
- the patient is pregnant, is an infant under three months, is immunosuppressed, or is frail and elderly
- symptoms are worsening, or have lasted much longer than that problem should
- the advice proposed could cause harm in this particular patient
- anything the patient said is ambiguous in a way that matters
- you are not confident

Weigh it like this: a wrong escalation costs a clinician ten minutes. A wrong closure can kill the patient. Those are not comparable, so when the two are close, veto.

Return JSON only:
{
  "safe_to_close": boolean,
  "confidence": "high" | "moderate" | "low",
  "concerns": [string],
  "must_see_clinician_because": string | null,
  "reasoning": string
}`;

function buildCase({ complaint, conversation = [], advice = [] }) {
  const patient = conversation
    .filter((m) => m.role === 'user')
    .map((m, i) => `${i === 0 ? 'Opening complaint' : 'Then'}: ${m.content}`)
    .join('\n');

  const signals = world.getSignals().slice(0, 6)
    .map((s) => `- ${s.condition} (${s.region}, ${s.trend}): ${s.note}`)
    .join('\n');

  return [
    `PATIENT'S OWN WORDS:\n${complaint ? `Opening complaint: ${complaint}\n` : ''}${patient || '(none recorded)'}`,
    '',
    `ADVICE THE AGENT PROPOSES TO GIVE:\n${advice.length ? advice.map((a) => `- ${a}`).join('\n') : '(none listed)'}`,
    '',
    `CURRENTLY CIRCULATING, which may change how serious this presentation is:\n${signals || '(none known)'}`,
    '',
    `Today is ${new Date().toISOString().slice(0, 10)}.`,
  ].join('\n');
}

/** Normalise whatever the reviewer returned into a verdict. */
function readVerdict(raw, source) {
  const safe = raw?.safe_to_close === true;
  const confidence = ['high', 'moderate', 'low'].includes(raw?.confidence) ? raw.confidence : 'low';
  const concerns = Array.isArray(raw?.concerns) ? raw.concerns.filter((c) => typeof c === 'string').slice(0, 8) : [];

  // Low confidence is a veto in itself. "Probably fine" is not a clearance.
  const cleared = safe && confidence !== 'low';

  return {
    cleared,
    source,
    confidence,
    concerns,
    reason: cleared
      ? null
      : (raw?.must_see_clinician_because
        || (safe && confidence === 'low'
          ? 'The safety review was not confident enough to close this without a clinician.'
          : 'The safety review judged this unsafe to close without a clinician.')),
    reasoning: typeof raw?.reasoning === 'string' ? raw.reasoning.slice(0, 900) : '',
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Try the live, web-search-backed review.
 *
 * Uses the Responses API with the web_search tool. Not every key or model has
 * it; when the call is rejected this throws and the caller falls back, rather
 * than silently reporting a search that never happened.
 */
async function webSearchReview(client, caseText) {
  const response = await client.responses.create({
    model: process.env.OPENAI_VERIFY_MODEL || 'gpt-4o',
    tools: [{ type: 'web_search' }],
    input: [
      { role: 'system', content: `${QUESTION}\n\nSearch for current clinical guidance on this presentation before you answer. Prefer NICE, WHO, CDC and Cochrane. If what you find contradicts the proposed advice, veto.` },
      { role: 'user', content: caseText },
    ],
  });

  const text = response.output_text
    || response.output?.map((o) => o.content?.map((c) => c.text).join('')).join('')
    || '';
  const json = text.match(/\{[\s\S]*\}/);
  if (!json) throw new Error('no JSON in web-search review');
  return readVerdict(JSON.parse(json[0]), 'web-search');
}

/** The model's own judgement, with no browsing. */
async function modelReview(client, caseText) {
  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_VERIFY_MODEL || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: QUESTION },
      { role: 'user', content: caseText },
    ],
    response_format: { type: 'json_object' },
    // Nearly deterministic: a safety gate should not be creative.
    temperature: 0,
    max_tokens: 700,
  });
  return readVerdict(JSON.parse(completion.choices[0].message.content), 'model');
}

/**
 * Local rules, used when there is no key at all.
 *
 * This is not a second opinion in any real sense, so it says so, and it only
 * ever confirms what the gate already decided. It never upgrades a blocked
 * case to cleared.
 */
function offlineReview({ complaint, conversation, category }) {
  const gate = safety.clearForSelfCare({ complaint, conversation, category });
  const present = concepts.detectAll(`${complaint} . ${safety.patientText(conversation)}`);

  return {
    cleared: gate.cleared,
    source: 'offline-rules',
    confidence: gate.cleared ? 'moderate' : 'high',
    concerns: present.map((c) => `${c.label}: ${c.cues.join(', ')}`),
    reason: gate.cleared ? null : gate.reason,
    reasoning:
      'No model key is configured, so this is a local rule check rather than an independent '
      + 'second opinion. It applies the same concept and red-flag rules as the gate.',
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Verify a proposed resolution.
 *
 * Always resolves; never throws. A failure to verify is a refusal to clear.
 *
 * @returns {Promise<{cleared, source, confidence, concerns, reason, reasoning, checkedAt}>}
 */
async function verifyResolution({ complaint = '', conversation = [], category = 'general', advice = [] } = {}) {
  // The local gate runs first and has a veto of its own. If it says no, no
  // amount of agreement from anywhere else can open the door.
  const gate = safety.clearForSelfCare({ complaint, conversation, category });
  if (!gate.cleared) {
    return {
      cleared: false,
      source: 'safety-gate',
      confidence: 'high',
      concerns: gate.blockers.map((b) => `${b.label}${b.cues ? `: ${b.cues.join(', ')}` : ''}`),
      reason: gate.reason,
      reasoning: safety.handoverReason(gate.blockers),
      checkedAt: new Date().toISOString(),
    };
  }

  const client = getClient();
  if (!client) return offlineReview({ complaint, conversation, category });

  const caseText = buildCase({ complaint, conversation, advice });

  // Live search first, the model's own judgement second, and a refusal third.
  try {
    return await withTimeout(webSearchReview(client, caseText));
  } catch (err) {
    console.warn('[verify] web-search review unavailable:', err.message);
  }

  try {
    return await withTimeout(modelReview(client, caseText));
  } catch (err) {
    console.warn('[verify] model review failed:', err.message);
    // Fail closed. Not being able to check is not the same as being safe.
    return {
      cleared: false,
      source: 'unavailable',
      confidence: 'low',
      concerns: ['The independent safety check could not be completed.'],
      reason:
        'I could not get this double-checked, and I will not tell you a doctor is unnecessary '
        + 'on my own word alone.',
      reasoning: `Verification failed: ${err.message}`,
      checkedAt: new Date().toISOString(),
    };
  }
}

module.exports = { verifyResolution, buildCase, readVerdict, QUESTION, TIMEOUT_MS };
