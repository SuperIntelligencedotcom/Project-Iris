/**
 * World health signals.
 *
 * A fever in a dengue surge is not the same clinical object as a fever on a
 * quiet week, and a doctor's queue should know the difference. This service
 * keeps a small, continuously refreshed picture of what is actually
 * circulating — outbreaks, seasonal surges, regional alerts — and hands it to
 * the priority engine.
 *
 * Two sources, in order of preference:
 *   1. A live research pass through the model (needs OPENAI_API_KEY). The
 *      model is asked to report current, dated outbreak and surge
 *      information with the regions affected.
 *   2. A built-in epidemiological baseline, keyed by calendar month and
 *      region. Not live, but it is real seasonality rather than a stub, so
 *      the feature works offline and in a demo with no keys set.
 *
 * Refresh is lazy and background: nothing in a request path ever waits on it.
 */

const { HealthSignal } = require('../models');
const { mentionsAffirmatively } = require('./negation');

const REFRESH_MS = 1000 * 60 * 60 * 6;   // six hours
let lastRefresh = 0;
let refreshing = false;
let cache = [];

// ─── Baseline seasonality ─────────────────────────────────────────────────────
// Month-indexed (0 = January). Weight is the bump a matching complaint gets,
// out of a 0–30 band. These are the patterns that drive most of the volume in
// the regions this platform serves.
const BASELINE = [
  { condition: 'Malaria',                 region: 'sub-saharan africa', months: [3,4,5,6,7,8,9,10], weight: 22, trend: 'surging',
    keywords: 'fever,chills,sweating,headache,body aches,shivering,hot and cold,rigors,joint pain',
    note: 'Rainy-season malaria transmission peak. Fever with chills warrants same-day testing.' },
  { condition: 'Cholera / acute watery diarrhoea', region: 'global', months: [0,1,2,3,4,5,6,7,8,9,10,11], weight: 24, trend: 'rising',
    keywords: 'watery diarrhoea,watery diarrhea,rice water stool,vomiting,dehydration,cramps,sunken eyes,no urine',
    note: 'Multi-country cholera activity remains elevated. Rapid rehydration assessment is the priority.' },
  { condition: 'Dengue',                  region: 'global', months: [0,1,2,3,9,10,11], weight: 20, trend: 'surging',
    keywords: 'fever,rash,severe headache,pain behind eyes,bone pain,bleeding gums,nosebleed,joint pain',
    note: 'Record global dengue activity. Fever with rash or bleeding needs urgent review.' },
  { condition: 'Measles',                 region: 'global', months: [0,1,2,3,4,11], weight: 18, trend: 'rising',
    keywords: 'rash,fever,red eyes,cough,runny nose,white spots in mouth,child rash',
    note: 'Measles resurgence following immunisation gaps. Rash plus fever in a child is time-critical.' },
  { condition: 'Respiratory virus season',region: 'global', months: [0,1,10,11,5,6,7], weight: 12, trend: 'rising',
    keywords: 'cough,sore throat,fever,blocked nose,runny nose,breathless,wheeze,chest tightness',
    note: 'Seasonal influenza and RSV circulation. Breathlessness in the very young or old escalates quickly.' },
  { condition: 'Meningitis belt season',  region: 'west africa', months: [0,1,2,3,4], weight: 26, trend: 'surging',
    keywords: 'stiff neck,neck stiffness,headache,fever,light hurts,photophobia,confusion,rash,drowsy',
    note: 'Dry-season meningococcal risk. Fever with neck stiffness is an emergency, not an appointment.' },
  { condition: 'Heat stress',             region: 'global', months: [2,3,4,5,6,7], weight: 10, trend: 'rising',
    keywords: 'dizzy,faint,no sweat,cramps,exhaustion,headache,confusion,hot skin',
    note: 'Extreme heat episodes. Dizziness and confusion in outdoor workers should be seen the same day.' },
  { condition: 'Typhoid',                 region: 'global', months: [4,5,6,7,8,9], weight: 16, trend: 'steady',
    keywords: 'fever,stomach pain,constipation,diarrhoea,loss of appetite,weakness,rose spots',
    note: 'Enteric fever risk where water supply is affected. Prolonged fever needs blood culture.' },
  { condition: 'Mpox',                    region: 'central africa', months: [0,1,2,3,4,5,6,7,8,9,10,11], weight: 20, trend: 'rising',
    keywords: 'rash,blisters,lesions,swollen glands,fever,sores,genital sores',
    note: 'Ongoing clade I mpox transmission. New vesicular rash requires isolation advice at first contact.' },
  { condition: 'Hypertension & stroke risk', region: 'global', months: [0,1,2,3,4,5,6,7,8,9,10,11], weight: 14, trend: 'steady',
    keywords: 'blood pressure,headache,blurred vision,chest pain,numb,weakness one side,slurred speech',
    note: 'Undiagnosed hypertension is the largest silent driver of acute presentations in this population.' },
];

function baselineSignals() {
  const month = new Date().getMonth();
  return BASELINE
    .filter((b) => b.months.includes(month))
    .map((b) => ({
      condition: b.condition,
      region: b.region,
      keywords: b.keywords,
      trend: b.trend,
      weight: b.weight,
      note: b.note,
      source: 'seasonal baseline',
      fetchedAt: new Date(),
    }));
}

// ─── Live research pass ───────────────────────────────────────────────────────
function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  const OpenAI = require('openai');
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

async function researchSignals() {
  const client = getClient();
  if (!client) return null;

  const today = new Date().toISOString().slice(0, 10);
  const completion = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content:
          'You are a public-health surveillance analyst. Report what is currently driving acute ' +
          'primary-care presentations worldwide: active outbreaks, seasonal surges, and regional alerts. ' +
          'Return JSON: { "signals": [ { "condition": string, "region": string, "keywords": string ' +
          '(comma-separated patient-language symptom terms a triage system can match on), ' +
          '"trend": "surging"|"rising"|"steady"|"falling", "weight": number 0-30 (how much a matching ' +
          'complaint should be prioritised), "note": string (one sentence a doctor can act on) } ] }. ' +
          'Give 6 to 12 signals. Use patient language in keywords, not ICD terms.',
      },
      { role: 'user', content: `Today is ${today}. What should a triage queue be prioritising right now?` },
    ],
    response_format: { type: 'json_object' },
    max_tokens: 1400,
    temperature: 0.2,
  });

  const parsed = JSON.parse(completion.choices[0].message.content);
  const signals = Array.isArray(parsed.signals) ? parsed.signals : [];
  return signals
    .filter((s) => s.condition && s.keywords)
    .map((s) => ({
      condition: String(s.condition).slice(0, 120),
      region: String(s.region || 'global').toLowerCase().slice(0, 80),
      keywords: String(s.keywords).toLowerCase().slice(0, 600),
      trend: ['surging', 'rising', 'steady', 'falling'].includes(s.trend) ? s.trend : 'steady',
      weight: Math.max(0, Math.min(30, Number(s.weight) || 10)),
      note: String(s.note || '').slice(0, 400),
      source: 'live research',
      fetchedAt: new Date(),
    }));
}

// ─── Refresh ──────────────────────────────────────────────────────────────────
async function refresh({ force = false } = {}) {
  if (refreshing) return cache;
  if (!force && Date.now() - lastRefresh < REFRESH_MS && cache.length) return cache;

  refreshing = true;
  try {
    let signals = null;
    try {
      signals = await researchSignals();
    } catch (err) {
      console.warn('[worldHealth] live research unavailable:', err.message);
    }
    if (!signals || !signals.length) signals = baselineSignals();

    await HealthSignal.destroy({ where: {} });
    const rows = await HealthSignal.bulkCreate(signals);
    cache = rows.map((r) => r.toJSON());
    lastRefresh = Date.now();
    console.log(`[worldHealth] ${cache.length} signals (${cache[0]?.source || 'none'})`);
  } catch (err) {
    console.warn('[worldHealth] refresh failed:', err.message);
    if (!cache.length) cache = baselineSignals();
  } finally {
    refreshing = false;
  }
  return cache;
}

/** Signals as last refreshed. Never blocks; triggers a background refresh. */
function getSignals() {
  if (!cache.length) {
    cache = baselineSignals();
    refresh().catch(() => {});
  } else if (Date.now() - lastRefresh > REFRESH_MS) {
    refresh().catch(() => {});
  }
  return cache;
}

/**
 * Which current signals a complaint matches, and by how much.
 * Region is matched loosely — a signal scoped to 'global' always applies.
 */
function matchSignals(text, region = '') {
  const t = (text || '').toLowerCase();
  if (!t.trim()) return [];
  const r = (region || '').toLowerCase();

  return getSignals()
    .map((sig) => {
      const terms = (sig.keywords || '').split(',').map((k) => k.trim()).filter(Boolean);
      // Same negation rule as the red flags — "no fever" is not a fever.
      const hits = terms.filter((term) => term.length > 2 && mentionsAffirmatively(t, term));
      if (!hits.length) return null;

      const regional = sig.region === 'global' || !r || r.includes(sig.region) || sig.region.includes(r);
      // Two or more symptom hits means the picture fits, not just a word.
      const confidence = Math.min(1, hits.length / 3);
      const trendFactor = { surging: 1, rising: 0.8, steady: 0.5, falling: 0.25 }[sig.trend] ?? 0.5;

      return {
        condition: sig.condition,
        trend: sig.trend,
        note: sig.note,
        matched: hits,
        points: sig.weight * confidence * trendFactor * (regional ? 1 : 0.5),
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.points - a.points);
}

/** Start the background loop. Called once at boot. */
function start() {
  refresh({ force: true }).catch(() => {});
  const timer = setInterval(() => refresh().catch(() => {}), REFRESH_MS);
  timer.unref?.();
  return timer;
}

module.exports = { start, refresh, getSignals, matchSignals, baselineSignals };
