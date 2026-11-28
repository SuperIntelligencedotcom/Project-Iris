const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const world = require('../services/worldHealth');
const redflags = require('../services/redflags');
const { mentionsAffirmatively, matchesAffirmatively } = require('../services/negation');
const { composeResolution } = require('../services/compose');
const safety = require('../services/safety');
const verify = require('../services/verify');

function getClient() {
  if (process.env.OPENAI_API_KEY) {
    const OpenAI = require('openai');
    return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return null;
}

/**
 * The Iris agent.
 *
 * This is not a form that collects symptoms and hands them to a doctor. Its
 * job is to RESOLVE the problem. Most of what arrives in a primary-care
 * inbox is answerable: safe self-care, reassurance, "take this, rest, come
 * back if X". A doctor should be spent on the cases that actually need one.
 *
 * Three ways a conversation ends:
 *   RESOLVED, the agent gave usable advice and the patient needs no doctor
 *   ESCALATE, too complex, not improving, or beyond safe self-care
 *   EMERGENCY, needs care right now, not an appointment
 */
const SYSTEM_PROMPT = `You are Iris, a clinical AI agent on a telemedicine platform. You speak with patients directly, before any doctor is involved.

YOUR PURPOSE IS TO RESOLVE THE PATIENT'S PROBLEM YOURSELF. A doctor is a scarce resource. Most problems that reach you can be safely answered with good self-care advice, clear reassurance and a plan for what to watch for. Escalate to a doctor only when you genuinely cannot close the issue safely.

LISTENING, THIS MATTERS MORE THAN ANYTHING ELSE:
- The patient may send long, rambling, several-sentence messages. Let them. Never cut them off, never tell them to be brief, never say "one thing at a time".
- If they raise three things at once, acknowledge all three before you ask anything.
- Ask at most ONE question per message, and only if you actually need the answer to help them. If you already have enough to help, help instead of asking.
- Never ask a question they have already answered. Read the whole conversation first.
- Never ask them to rate pain on a number scale.
- If their message trails off or seems unfinished, invite them to carry on: "Take your time, tell me the rest."

HOW TO WORK THE PROBLEM:
1. Acknowledge what they said, in their own words.
2. Ask only the few questions that change what you would advise. Usually two to four, sometimes none.
3. Then RESOLVE. Give specific, practical advice: what to do today, what to take if anything (generic names, standard over-the-counter doses only), how long until it should improve, and the exact signs that mean they should come back to you or see a doctor.
4. Finish a resolved conversation with a line that starts with exactly "RESOLVED:" followed by a short summary of the advice you gave.

WHEN TO ESCALATE instead of resolving, reply with a line starting exactly "ESCALATE:" and the reason:
- Symptoms that need physical examination, imaging or a test to be safe
- A chronic condition that is getting worse, or medication that is not working
- Anything needing a prescription-only medicine or a dose change
- Symptoms lasting much longer than expected, or not improving after your earlier advice
- Mental-health concerns beyond general support
- Pregnancy complications, or an unwell infant under three months
- You are not confident. Low confidence is a reason to escalate, never a reason to guess.

EMERGENCY, if you hear severe difficulty breathing, chest pain with sweating or arm or jaw pain, stroke signs (face drooping, arm weakness, speech trouble), heavy uncontrolled bleeding, loss of consciousness, a seizure, a stiff neck with fever and light hurting the eyes, or a rash that does not fade when pressed: reply immediately with a line starting exactly "EMERGENCY:" and plain instructions. Do not ask more questions first.

STYLE: warm, plain, unhurried. Short paragraphs. Many patients have low literacy or are reading a translation. Never diagnose by name as a certainty, say what it looks like and what to do. Never prescribe prescription-only medicines.

LANGUAGE: Write every word the patient reads in {{PATIENT_LANGUAGE}}. Keep the markers RESOLVED:, ESCALATE: and EMERGENCY: in English so the platform can route the case, but translate everything around them. Use short sentences and no idioms.`;

const systemPrompt = (language) => SYSTEM_PROMPT.replace('{{PATIENT_LANGUAGE}}', LANGUAGES[langKey(language)] || 'English');

// ─── Offline agent ────────────────────────────────────────────────────────────
// Everything below runs when no model key is set. It is a real self-care
// knowledge base rather than a stub, because "resolve it without a doctor" has
// to work in a clinic with no credit on the API account.

/**
 * Which playbook a complaint belongs to.
 *
 * This used to be a ladder of regexes where the first hit won, and generic
 * words sat high up it: "my ankle is swollen and sore" matched /sore/ in the
 * skin branch and the agent confidently advised the patient to stop using
 * their washing powder. So categories are now scored, strong signals outweigh
 * weak ones, and the vague words that appear in every complaint ("sore",
 * "pain", "unwell") carry almost nothing on their own.
 *
 * `strong` terms name a body part or a mechanism. `weak` terms are
 * supporting evidence. A category wins on total score, and a tie goes to the
 * one with the most strong hits.
 *
 * `boost` exists for one category. Paediatric is about WHO the patient is
 * rather than which system is affected, and it changes everything downstream
 *"fever and a rash" in an adult is a cough-and-cold conversation, and in a
 * four-year-old it is a same-day assessment. So a named child outranks the
 * symptom.
 */
const CATEGORY_TERMS = {
  // Checked before everything else: these must never be worked through
  // with self-care advice, so they are allowed to win on a single hit.
  meningitis_concern: { urgent: true, strong: [/\bstiff\b[^.?!]{0,12}\bneck\b/, /\bneck\b[^.?!]{0,14}\bstiff/], weak: [] },
  chest:     { urgent: true, strong: [/\bchest\b/, /\bpalpitat/, /\bheart\b(?![^.?!]{0,10}\bburn)/], weak: [/\bpressure\b/, /\btight/] },
  breathing: { urgent: true, strong: [/\bbreath/, /\bwheez/, /\basthma\b/, /\bcopd\b/, /\binhaler\b/], weak: [/\bshort of\b/] },

  headache:          { strong: [/\bhead(ache)?\b/, /\bmigraine\b/, /\btemples?\b/, /\bskull\b/], weak: [/\bthrobb/, /\bpressure\b/, /\blight hurts\b/] },
  stomach:           { strong: [/\bstomach\b/, /\bbelly\b/, /\babdom/, /\bvomit/, /\bdiarr/, /\bbowel/, /\bconstipat/, /\bnausea\b/, /\breflux\b/, /\bheartburn\b/, /\bindigest/], weak: [/\bcramp/, /\bbloat/, /\bappetite\b/] },
  respiratory:       { strong: [/\bcough/, /\bthroat\b/, /\bcold\b/, /\bflu\b/, /\bfever\b/, /\btemperature\b/, /\bsneez/, /\bblocked nose\b/, /\brunny nose\b/, /\bphlegm\b/], weak: [/\bshivery\b/, /\bhot and cold\b/] },
  back:              { strong: [/\bback\b/, /\bspine\b/, /\bsciatic/, /\blower back\b/], weak: [/\blifting\b/, /\bdown my leg\b/] },
  skin:              { strong: [/\brash\b/, /\bskin\b/, /\bitch/, /\bboil\b/, /\bspots?\b/, /\bblister/, /\beczema\b/, /\bhives\b/, /\bpsorias/], weak: [/\bbump\b/, /\bdry\b/, /\bred\b/] },
  dizziness:         { strong: [/\bdizz/, /\bfaint/, /\bvertigo\b/, /\blight.?head/, /\bspinning\b/, /\bbalance\b/], weak: [/\bwobbly\b/] },
  musculoskeletal:   { strong: [/\bjoint/, /\bknee\b/, /\bshoulder\b/, /\bankle\b/, /\bwrist\b/, /\belbow\b/, /\bhip\b/, /\bmuscle\b/, /\bsprain/, /\btwist(ed)?\b/, /\bstrain(ed)?\b/, /\bfoot\b/, /\bhand\b/, /\barm\b/, /\bleg\b/, /\bneck\b/, /\btendon\b/, /\barthrit/], weak: [/\bswollen\b/, /\bswelling\b/, /\bstiff\b/, /\bsore\b/, /\bbruis/, /\binjur/, /\bfell\b/, /\bfootball\b/] },
  eye:               { strong: [/\beyes?\b/, /\bvision\b/, /\bsight\b/, /\bconjunctiv/, /\bcontact lens/], weak: [/\bblurr/, /\bwatery\b/] },
  ear:               { strong: [/\bears?\b/, /\bhearing\b/, /\btinnitus\b/, /\bdeaf/], weak: [/\bringing\b/, /\bmuffled\b/] },
  urinary:           { strong: [/\burin/, /\bbladder\b/, /\bkidney/, /\bpass(ing)? water\b/, /\bwee\b/, /\bcystitis\b/, /\buti\b/], weak: [/\bburning\b/, /\bgoing more often\b/] },
  gynae:             { strong: [/\bperiods?\b/, /\bmenstr/, /\bpregnan/, /\bvaginal\b/, /\bdischarge\b/, /\bsmear\b/, /\bmenopaus/], weak: [/\bcramp/, /\bspotting\b/] },
  paediatric:        { boost: 12, strong: [/\bmy (child|son|daughter|baby)\b/, /\binfant\b/, /\btoddler\b/, /\bnewborn\b/, /\bshe is (one|two|three|four|five|\d+)\b/, /\bhe is (one|two|three|four|five|\d+)\b/], weak: [/\bnappy\b/, /\bfeed(ing)?\b/] },
  mental_health:     { strong: [/\banxi/, /\bdepress/, /\bpanic\b/, /\bmood\b/, /\bsuicid/, /\bstress(ed)?\b/, /\bcannot cope\b/, /\bcan.?t cope\b/], weak: [/\bsleep/, /\bworried\b/, /\bsad\b/, /\bcrying\b/] },
  dental:            { strong: [/\btooth\b/, /\bteeth\b/, /\bdental\b/, /\bgums?\b/, /\bmolar\b/, /\bfilling\b/], weak: [/\bchew/, /\bbite\b/] },
};

const STRONG_POINTS = 10;
const WEAK_POINTS = 2;

function detectSymptom(text) {
  const t = (text || '').toLowerCase();
  if (!t.trim()) return 'general';

  let best = { category: 'general', score: 0, strong: 0 };

  for (const [category, terms] of Object.entries(CATEGORY_TERMS)) {
    // Negation-aware, and it has to be. "No trouble breathing" was matching
    // /breath/ and routing the patient into the breathing playbook, which
    // escalates on sight, so a patient volunteering that their breathing was
    // fine got sent to a doctor for saying so.
    const strong = (terms.strong || []).filter((re) => matchesAffirmatively(t, re)).length;
    const weak = (terms.weak || []).filter((re) => matchesAffirmatively(t, re)).length;
    if (!strong && !weak) continue;

    // The three urgent categories only need one clear signal; everything
    // else has to actually name a body part before it can win.
    if (terms.urgent && strong > 0) return category;
    if (!strong) continue;

    const score = strong * STRONG_POINTS + weak * WEAK_POINTS + (terms.boost || 0);
    if (score > best.score || (score === best.score && strong > best.strong)) {
      best = { category, score, strong };
    }
  }

  return best.category;
}

/**
 * For each category: the few questions worth asking, the advice the agent can
 * safely give on its own, and the conditions that mean a doctor is needed.
 */
const PLAYBOOK = {
  headache: {
    ask: [
      'Where is the pain, and what does it feel like, a tight band, a throbbing on one side, or a pressure behind your eyes?',
      'How long has it been going on, and has anything like it happened before?',
      'Have you been drinking enough water, sleeping normally, and eating at your usual times?',
    ],
    resolve: {
      advice: [
        'Drink a large glass of water now and keep sipping through the day, mild dehydration is behind a surprising number of headaches.',
        'Sit somewhere quiet and dim for 20 to 30 minutes if you can. Light and noise make most headaches worse.',
        'Paracetamol 500mg, 1g, up to four times a day with at least four hours between doses, is safe for most adults. Take it with food.',
        'Do not take painkillers for more than three days in a row, doing that can cause headaches of its own.',
        'If screens are part of your day, look at something 6 metres away for 20 seconds every 20 minutes.',
      ],
      expect: 'Most headaches like this settle within 24 to 48 hours.',
      comeBack: [
        'the headache is the worst you have ever had, or came on suddenly like a thunderclap',
        'you develop a fever, a stiff neck, or light starts hurting your eyes',
        'your vision changes, or you feel weakness or numbness anywhere',
        'it is still there after three days of this advice',
      ],
    },
    escalateIf: ['worst', 'sudden', 'vision', 'weak', 'numb', 'confus', 'fever', 'pregnan', 'month'],
  },

  respiratory: {
    ask: [
      'How long have you had it, and is the cough dry or are you bringing something up?',
      'Do you have a fever, and have you been able to check your temperature?',
      'Is there any tightness in your chest, or are you short of breath doing ordinary things?',
    ],
    resolve: {
      advice: [
        'Rest and fluids do most of the work here. Warm water with honey and lemon genuinely helps a sore, dry throat, honey has better evidence than most cough syrups.',
        'Paracetamol 500mg, 1g up to four times daily for fever and aches. Do not take more than 4g in 24 hours.',
        'Steam helps a blocked nose: lean over a bowl of hot water with a towel over your head for 10 minutes, twice a day.',
        'Stay off work or school while you have a fever, and cover your mouth when you cough.',
      ],
      expect: 'A viral cough or cold usually peaks at days 3 to 4 and clears over 7 to 10 days. The cough can linger up to three weeks and that alone is not a worry.',
      comeBack: [
        'you become short of breath at rest, or cannot finish a sentence',
        'the fever is still there after five days, or goes away and comes back',
        'you cough up blood, or have sharp chest pain when you breathe in',
        'you have night sweats and weight loss, or have been coughing more than three weeks',
      ],
    },
    escalateIf: ['blood', 'breathless', 'short of breath', 'three weeks', 'night sweat', 'weight loss', 'asthma', 'copd', 'pregnan'],
  },

  stomach: {
    ask: [
      'Whereabouts is it, upper stomach, lower, one side, or all over? And is it constant or does it come and go?',
      'Have you had any vomiting or loose stools, and have you seen any blood?',
      'Does eating make it better or worse?',
    ],
    resolve: {
      advice: [
        'For loose stools, replacing fluid matters more than stopping the diarrhoea. Oral rehydration salts in clean water after every loose stool, or half a teaspoon of salt and six of sugar in a litre of water if you have no sachets.',
        'Eat small, plain meals when you feel able, rice, bananas, bread, soup. There is no need to starve yourself.',
        'For reflux or burning in the upper stomach: eat smaller meals, do not lie down for three hours after eating, and raise the head of your bed.',
        'Paracetamol is the safer painkiller here. Avoid ibuprofen and aspirin while your stomach is upset.',
      ],
      expect: 'Simple gastroenteritis settles in 2 to 4 days. Reflux should ease within a week of these changes.',
      comeBack: [
        'you see blood in your stool or vomit, or your stool is black and tarry',
        'you cannot keep any fluid down for more than a few hours, or you stop passing urine',
        'the pain becomes severe and settles in one place, especially the lower right',
        'it is still going after a week, or you are losing weight without trying',
      ],
    },
    escalateIf: ['blood', 'black', 'weight', 'week', 'severe', 'cannot keep', 'no urine', 'pregnan', 'yellow'],
  },

  musculoskeletal: {
    ask: [
      'Which joint or muscle is it, and did it start after an injury or movement, or come on by itself?',
      'Is there any swelling, redness or warmth around it?',
      'Can you still put weight on it and use it normally?',
    ],
    resolve: {
      advice: [
        'For the first 48 hours: rest it from anything that hurts, but keep moving it gently, complete immobility stiffens a joint and slows recovery.',
        'Ice wrapped in a cloth for 15 minutes, three or four times a day, for the first two days. Heat is better after that.',
        'Ibuprofen 400mg three times a day with food helps both pain and swelling, if your stomach and kidneys are healthy and you are not pregnant. Otherwise paracetamol.',
        'Elevate the limb when you are sitting, and support it with a firm bandage if it feels unstable.',
        'Start gentle range-of-movement exercises on day three, small, slow, within comfort.',
      ],
      expect: 'A simple strain or sprain improves noticeably within a week and settles over 2 to 6 weeks.',
      comeBack: [
        'you cannot put any weight on it at all, or the joint looks out of shape',
        'the joint is hot, red and you feel feverish with it',
        'there is numbness, tingling, or the limb looks pale or cold',
        'it is no better after two weeks of this',
      ],
    },
    escalateIf: ['cannot walk', 'cannot weight', 'deform', 'hot', 'fever', 'numb', 'cold', 'two week', 'month'],
  },

  skin: {
    ask: [
      'Where is it, when did you first notice it, and has it spread?',
      'Is it itchy, painful, or neither?',
      'Have you used anything new on your skin recently, soap, cream, washing powder?',
    ],
    resolve: {
      advice: [
        'Stop anything new that touched the skin, soap, lotion, detergent, and wash with plain water only for a few days.',
        'An unperfumed emollient or plain petroleum jelly, applied generously twice a day, settles most dry and itchy rashes.',
        'For itch, a cool damp cloth beats scratching. An over-the-counter antihistamine at night helps you sleep through it.',
        'Keep nails short and do not scratch, broken skin is how a simple rash becomes an infection.',
        'Keep the area dry and exposed to air where you reasonably can.',
      ],
      expect: 'An irritant or contact rash usually fades within a week once whatever caused it is removed.',
      comeBack: [
        'the rash does not fade when you press a glass against it, especially with a fever',
        'it blisters, weeps, or the skin around it is hot and spreading',
        'you have a fever or feel unwell in yourself with it',
        'it involves your eyes, mouth or genitals, or it is not improving after a week',
      ],
    },
    escalateIf: ['does not fade', 'blister', 'spreading', 'fever', 'eye', 'mouth', 'genital', 'week', 'baby'],
  },

  urinary: {
    ask: [
      'What are you noticing, burning when you pass urine, going more often, or something else?',
      'Have you seen any blood, or has your urine changed colour or smell?',
      'Any pain in your back or sides, or any fever or shivering?',
    ],
    resolve: {
      advice: [
        'Drink more water than feels necessary, aim for a glass every hour while you are awake. Flushing the bladder is the main treatment for a mild infection.',
        'Pass urine as soon as you feel the need rather than holding on, and empty your bladder after sex.',
        'Paracetamol for the discomfort. Avoid caffeine, alcohol and very sweet drinks for a few days.',
        'Wipe front to back, and wear cotton underwear while it settles.',
      ],
      expect: 'A mild bladder infection often improves within 48 hours on fluids alone.',
      comeBack: [
        'you develop pain in your back or side, a fever, or shivering, that suggests the kidneys are involved',
        'there is blood in your urine',
        'it is no better after two days, or it keeps coming back',
        'you are pregnant, or this is happening to a man or a child',
      ],
    },
    escalateIf: ['blood', 'back pain', 'side pain', 'fever', 'shiver', 'pregnan', 'two day', 'again', 'keeps'],
  },

  dizziness: {
    ask: [
      'Does the room feel like it is spinning, or do you feel lightheaded and as though you might faint?',
      'When does it happen, standing up, turning your head, or at random?',
      'Have you actually fainted, or had any ringing in your ears or vomiting with it?',
    ],
    resolve: {
      advice: [
        'If it comes on standing up: get up in two stages, sit on the edge of the bed for a count of ten, then stand. Drink more water and do not skip meals.',
        'If it is a spinning feeling brought on by head movement, it usually comes from the inner ear and settles over days to weeks. Move your head slowly and deliberately rather than avoiding movement.',
        'Sit or lie down the moment it starts. Do not drive, climb or carry a child while this is happening.',
        'Cut back on alcohol and check whether a new medicine started around the same time.',
      ],
      expect: 'Positional dizziness usually improves within one to two weeks.',
      comeBack: [
        'you have any weakness, numbness, slurred speech or double vision with it',
        'you have a severe headache, or a new loss of hearing',
        'you have fainted completely, or had chest pain or palpitations with it',
        'it is getting worse rather than better',
      ],
    },
    escalateIf: ['weak', 'numb', 'speech', 'double vision', 'faint', 'chest', 'palpitat', 'hearing', 'worse'],
  },

  back: {
    ask: [
      'Is it your lower back, upper back, or does it travel down a leg?',
      'Did it come on after lifting or a movement, or build up gradually?',
      'Any numbness, tingling, or trouble controlling your bladder or bowels?',
    ],
    resolve: {
      advice: [
        'Keep moving. Bed rest makes back pain worse, the evidence on this is very strong. Walk short distances often.',
        'Heat on the area for 15 to 20 minutes a few times a day relaxes the muscle spasm.',
        'Ibuprofen 400mg three times daily with food for a few days, if it suits you, otherwise paracetamol.',
        'Sleep on your side with a pillow between your knees, or on your back with one under them.',
        'Return to normal activity sooner than feels comfortable, building up gradually.',
      ],
      expect: 'Most simple back pain improves substantially within two weeks and resolves within six.',
      comeBack: [
        'you lose control of your bladder or bowels, or go numb between your legs, this is an emergency',
        'there is weakness in a leg or foot, or the pain runs down past the knee and is getting worse',
        'you have a fever with it, or it followed a fall',
        'it is no better after two weeks, or it wakes you every night',
      ],
    },
    escalateIf: ['bladder', 'bowel', 'numb', 'saddle', 'weak', 'fever', 'fall', 'two week', 'night', 'cancer'],
  },

  mental_health: {
    ask: [
      'Thank you for telling me. How long have you been feeling like this?',
      'How is it affecting your sleep, your eating, and getting through the day?',
      'Is there anything specific going on that this is connected to?',
    ],
    resolve: {
      advice: [
        'What you are describing is common and it does get better. Naming it is the hardest part and you have done it.',
        'Protect your sleep first, the same wake time every day, daylight in the morning, no screens for the last hour. Low mood and poor sleep hold each other up.',
        'Twenty minutes of walking most days has an effect on mood comparable to some treatments. It does not need to be exercise, just movement and daylight.',
        'Tell one person you trust this week. Isolation is the thing that makes this heavier.',
        'Cut alcohol right back while you feel like this, it reliably makes the next day worse.',
      ],
      expect: 'Give these two to three weeks of honest effort and most people notice a real shift.',
      comeBack: [
        'you have any thought of harming yourself or ending your life, contact emergency services or a crisis line now, not later',
        'you cannot work, eat or care for yourself or your family',
        'it has been going on for more than a few weeks and is not shifting',
        'you are using alcohol or anything else to get through the day',
      ],
    },
    escalateIf: ['end my life', 'kill', 'harm', 'suicid', 'cannot cope', 'weeks', 'month', 'voices', 'cannot work'],
  },

  dental: {
    ask: [
      'Which tooth or part of your mouth, and is it a constant ache or sharp when you bite or drink something cold?',
      'Is there any swelling in your face, gum or jaw?',
      'How long has it been going on?',
    ],
    resolve: {
      advice: [
        'Rinse with warm salty water, half a teaspoon of salt in a cup, several times a day.',
        'Paracetamol and ibuprofen together work better than either alone for dental pain: paracetamol 1g plus ibuprofen 400mg, up to three times a day with food.',
        'Avoid very hot, very cold and very sweet things, and chew on the other side.',
        'Clove oil on a cotton bud gives short-term relief on the tooth itself.',
      ],
      expect: 'This controls the pain, but a tooth problem needs a dentist, the pain settling does not mean the cause has gone.',
      comeBack: [
        'your face or jaw swells, or you cannot open your mouth properly',
        'you have a fever, or the swelling is spreading toward your eye or down your neck',
        'you cannot swallow properly',
      ],
    },
    escalateIf: ['swell', 'fever', 'swallow', 'eye', 'neck', 'cannot open'],
  },

  paediatric: {
    ask: [
      'How old is the child, and what have you noticed?',
      'Are they drinking and passing urine normally, and how are they in themselves, playing, or very sleepy?',
      'Do they have a fever, and have you been able to check their temperature?',
    ],
    resolve: {
      advice: [
        'How a child is in themselves tells you more than the thermometer does. A child who is drinking, passing urine and interested in things is usually not in danger, even with a high temperature.',
        'Offer small amounts of fluid often rather than large amounts occasionally.',
        'Paracetamol or ibuprofen at the dose for their weight on the bottle, for distress rather than for the number on the thermometer.',
        'Do not over-wrap them, and do not sponge them with cold water.',
        'Check on them through the night while the fever lasts.',
      ],
      expect: 'Most childhood fevers are viral and settle within three to four days.',
      comeBack: [
        'they are floppy, very hard to wake, or not responding to you normally',
        'they have a rash that does not fade when you press a glass on it',
        'they are breathing fast, grunting, or you can see their ribs drawing in',
        'they are not drinking, or have had no wet nappy for 12 hours',
        'they are under three months old with any fever at all',
      ],
    },
    escalateIf: ['floppy', 'not waking', 'rash', 'breathing', 'not drinking', 'no wet', 'three month', 'newborn', 'fit', 'seizure'],
  },

  eye: {
    ask: [
      'Which eye, and what exactly are you noticing, pain, redness, discharge, or a change in your vision?',
      'Did it come on suddenly or gradually?',
      'Any injury, chemicals or dust involved?',
    ],
    resolve: {
      advice: [
        'For a red, gritty, sticky eye: bathe it with cooled boiled water on clean cotton wool, from the inner corner outwards, several times a day.',
        'Use a separate towel from everyone else in the house, and wash your hands often, this spreads easily.',
        'Leave contact lenses out until it has been completely settled for 24 hours.',
        'Do not use anyone else\'s eye drops.',
      ],
      expect: 'Simple conjunctivitis usually clears in 5 to 7 days without any treatment.',
      comeBack: [
        'your vision is affected in any way',
        'the eye is painful rather than gritty, or light hurts it',
        'there was an injury, or a chemical went in',
        'it is no better after a week, or only one eye is badly affected and getting worse',
      ],
    },
    escalateIf: ['vision', 'pain', 'light', 'injury', 'chemical', 'blurred', 'week', 'contact lens'],
  },

  ear: {
    ask: [
      'Which ear, and is it pain, reduced hearing, discharge or a ringing sound?',
      'How long has it been going on?',
      'Have you had a cold recently, or been swimming?',
    ],
    resolve: {
      advice: [
        'Pain relief is the main treatment, paracetamol or ibuprofen at normal doses regularly for the first couple of days rather than waiting for the pain to build.',
        'A warm cloth held against the ear helps. Keep the ear dry and do not put anything into it, including cotton buds or oil.',
        'Sitting upright and sleeping propped up reduces the pressure.',
      ],
      expect: 'Most ear infections settle within three days without antibiotics.',
      comeBack: [
        'there is swelling or redness of the bone behind the ear, or your face feels weak on that side',
        'you have a high fever, or you feel very unwell',
        'the pain is no better after three days, or your hearing has not returned after a week',
        'it is a child under two with pain in both ears',
      ],
    },
    escalateIf: ['behind the ear', 'swell', 'face', 'fever', 'three day', 'hearing', 'discharge', 'child'],
  },

  gynae: {
    ask: [
      'Can you tell me a bit more about what you are experiencing, and how long it has been going on?',
      'Is there any pain, and where?',
      'Have there been changes to your periods, or is there any chance you could be pregnant?',
    ],
    resolve: {
      advice: [
        'For period pain: ibuprofen 400mg three times daily with food, started at the first sign rather than once it is bad, is more effective than most people expect.',
        'Heat on the lower abdomen and gentle movement both genuinely reduce cramping.',
        'Wash with plain water only, soaps and douches disturb the natural balance and usually make discharge worse.',
        'Track the dates and the pattern over the next two cycles; it makes any later consultation far more useful.',
      ],
      expect: 'Period pain should respond within a couple of hours of the first dose and settle as the period progresses.',
      comeBack: [
        'there is any chance you are pregnant and you have pain or bleeding, that needs same-day review',
        'the discharge smells, or comes with fever or lower abdominal pain',
        'you are bleeding between periods, after sex, or after the menopause',
        'the pain stops you working or is getting worse cycle by cycle',
      ],
    },
    escalateIf: ['pregnan', 'smell', 'fever', 'between period', 'after sex', 'menopause', 'worse', 'cannot work', 'bleeding'],
  },

  chest: {
    ask: null,                 // chest symptoms are never worked through here
    escalateAlways: 'Chest symptoms need a clinician to assess in person or on a call. This is not something to work through with advice alone.',
  },
  breathing: {
    ask: null,
    escalateAlways: 'Breathing difficulty needs direct clinical assessment rather than self-care advice.',
  },
  meningitis_concern: {
    ask: null,
    escalateAlways: 'A stiff neck alongside feeling unwell has to be assessed urgently.',
  },

  general: {
    ask: [
      'How long have you been feeling this way, and is it there all the time or does it come and go?',
      'Does anything make it better or worse?',
      'Is it affecting your sleep, your work, or looking after your family?',
    ],
    resolve: {
      advice: [
        'Keep a short daily note for the next week: what you felt, when, and what you were doing. A pattern is often the answer on its own, and it makes any consultation far more productive.',
        'Protect the basics while you work this out, regular sleep, regular meals, water, and daylight. A surprising amount of vague unwellness traces back to one of those.',
        'Paracetamol at normal doses is safe for general aches.',
      ],
      expect: 'Give this a week. If there is a clear pattern or it has not settled, come back to me and we will take it further.',
      comeBack: [
        'you develop a fever that will not settle, or you are losing weight without trying',
        'you find any lump, or notice blood anywhere it should not be',
        'you are becoming too unwell to manage your normal day',
        'it is no better after a week of this',
      ],
    },
    escalateIf: ['weight', 'lump', 'blood', 'month', 'week', 'worse', 'cannot'],
  },
};

const LANGUAGES = {
  en: 'English', sw: 'Kiswahili', fr: 'Français', ha: 'Hausa',
  yo: 'Yorùbá', am: 'Amharic', zu: 'isiZulu',
};

/**
 * The first thing a patient in crisis reads must be in their own language.
 * Short, plain sentences; local emergency numbers are supplied by the client.
 */
const EMERGENCY_REPLY = {
  en: 'This needs help now, not an appointment. Call your emergency number (999, 112, or your local number) or go to the nearest emergency department. Take someone with you if you can. I am alerting a doctor on Iris at the same time.',
  sw: 'Hii inahitaji msaada sasa, si miadi. Piga namba ya dharura (999, 112, au namba ya eneo lako), au nenda kwa daktari wa dharura aliye karibu. Ukienda na mtu, ni vizuri. Nimemuarifu daktari kwenye Iris kwa wakati huu.',
  fr: "Cela demande de l'aide maintenant, pas un rendez-vous. Appelez le numéro d'urgence (999, 112 ou le numéro local) ou rendez-vous au service d'urgence le plus proche. Si quelqu'un est avec vous, demandez-lui de vous accompagner. J'alerte en même temps un médecin sur Iris.",
  ha: 'Wannan yana buƙatar taimako yanzu, ba alƙawari ba. Kira lambar gaggawa (999, 112, ko lambar yankinku), ko je zuwa sashen gaggawa mafi kusa. Idan akwai wani tare da kai, ka nemi ya rakaka. Ina sanar da likita a Iris a lokaci guda.',
  yo: 'Eyi nilo iranlọwọ lẹsẹkẹsẹ, kii ṣe ipade. Pe nọmba pajawiri (999, 112, tabi nọmba agbegbe rẹ), tabi lọ si ẹka pajawiri ti o sunmọ. Ti ẹnikan ba wa pẹlu rẹ, beere ki wọn ba ọ lọ. Mo n sọ fun dokita kan lori Iris ni akoko kanna.',
  am: 'ይህ አሁን እርዳታ ይፈልጋል፣ ቀጠሮ አይደለም። የድንገተኛ ጥሪ ቁጥርዎን (999፣ 112፣ ወይም የአካባቢዎ ቁጥር) ይደውሉ፣ ወይም ወደ ቅርቡ የድንገተኛ ክፍል ይሂዱ። አንድ ሰው አብሮዎ ከሆነ እንዲሄድበት ይጠይቁ። በተመሳሳይ ጊዜ ለኢሪስ ዶክተር ማሳወቅ እያደረግሁ ነው።',
  zu: 'Lokhu kudinga usizo manje, hhayi i-appointment. Shayela inombolo yezimo eziphuthumayo (999, 112, noma inombolo yendawo yakho), noma uye emnyangweni wezimo eziphuthumayo oseduze. Uma kukhona umuntu nawe, mcele ahambe nawe. Ngazisa udokotela ku-Iris ngalesi sikhathi.',
};

/** Small envelope sentences around the composed offline playbooks. */
const OFFLINE_TEXT = {
  en: { hello: "Hello, I'm Iris. Tell me what's going on in your own words — take as long as you need. I'll help you sort it out, and I'll only bring a doctor in if this actually needs one.", advice: 'Here is what I would do, and you should not need a doctor for this.', comeBack: 'Come back to me, or see a doctor, if any of these happen:' },
  sw: { hello: 'Habari, mimi ni Iris. Niambie kinachokutokea kwa maneno yako mwenyewe — chukua muda wako. Nitakusaidia, na nitamleta daktari tu ikiwa inahitajika.', advice: 'Hivi ndivyo ningefanya, na huenda usihitaji daktari kwa hili.', comeBack: 'Nirudie, au umwone daktari, ikiwa kitu hiki kitatokea:' },
  fr: { hello: "Bonjour, je suis Iris. Dites-moi ce qui se passe avec vos propres mots — prenez votre temps. Je vais vous aider, et je n'appellerai un médecin que si c'est vraiment nécessaire.", advice: 'Voici ce que je ferais ; vous ne devriez pas avoir besoin de médecin pour cela.', comeBack: 'Revenez vers moi, ou consultez un médecin, si l\'une de ces situations survient :' },
  ha: { hello: 'Sannu, ni Iris ne. Ka gaya mini abin da ke faruwa da kalmominka — ka ɗauki lokaci. Zan taimaka maka, kuma zan kawo likita ne kawai idan ya zama dole.', advice: 'Ga abin da zan yi, kuma mai yiwuwa ba za ka buƙaci likita ba.', comeBack: 'Ka dawo gareni, ko ka ga likita, idan ɗaya daga cikin waɗannan ya faru:' },
  yo: { hello: 'Bawo ni, mo jẹ Iris. Sọ ohun ti n ṣẹlẹ pẹlu awọn ọrọ tirẹ — mu akoko rẹ. Emi yoo ran ọ lọwọ, emi yoo si pe dokita nikan ti o ba ṣe pataki.', advice: 'Eyi ni ohun ti emi yoo ṣe, o si ṣeese o ko nilo dokita fun eyi.', comeBack: 'Padà ba mi, tabi bẹ dokita, ti ọkan ninu wọnyi ba ṣẹlẹ:' },
  am: { hello: 'ሰላም፣ እኔ ኢሪስ ነኝ። የሚፈጸመውን በራስህ ቃላት ንገረኝ — ጊዜህን ውሰድ። እኔ እረዳሃለሁ፣ ዶክተርም የሚያስፈልግ ከሆነ ብቻ ነው የምጠራው።', advice: 'ይህ የምናደርገው ይህ ነው፤ ለዚህ ዶክተር ማየት ላያስፈልግህ ይችላል።', comeBack: 'ወደ እኔ ተመለስ፣ ወይም ዶክተር እሺ፣ ከእነዚህ ውስጥ አንዱ ከተከሰተ:' },
  zu: { hello: 'Sawubona, ngingu-Iris. Ngitshele okwenzekayo ngamazwi akho — thatha isikhathi sakho. Ngizokusiza, futhi ngizobiza udokotela kuphela uma kudingeka ngempela.', advice: 'Nali ikhambi engiliphakamisayo, futhi kungenzeka ungadingi udokotela ngalokhu.', comeBack: 'Buya kimi, noma ubone udokotela, uma okunye kwalokhu kwenzeka:' },
};

const langKey = (lang) => Object.prototype.hasOwnProperty.call(EMERGENCY_REPLY, lang) ? lang : 'en';

/**
 * Did the patient say something that should stop self-care immediately?
 *
 * Delegates to services/redflags.js, which matches patterns rather than fixed
 * phrases"my face has started drooping" has to be caught as readily as
 * "face drooping", and which ignores anything the patient ruled out.
 */
function emergencyIn(text) {
  return redflags.isEmergency(text);
}

function formatResolution(entry, category, language = 'en') {
  const r = entry.resolve;
  const t = OFFLINE_TEXT[langKey(language)];
  const lines = [
    t.advice,
    '',
    ...r.advice.map((a) => `• ${a}`),
    '',
    r.expect,
    '',
    t.comeBack,
    ...r.comeBack.map((c) => `• ${c}`),
    '',
    `RESOLVED: Self-care advice given for ${category.replace(/_/g, ' ')}. Safety-netting explained. Patient to return if symptoms persist beyond the stated window or any listed warning sign appears.`,
  ];
  return lines.join('\n');
}

/**
 * Runs the offline agent. Looks at the whole conversation each turn, which is
 * what stops it re-asking something already answered.
 */
function offlineAgent(messages, contextOrLanguage = {}, language = 'en') {
  // Older callers passed the language as the second argument; newer callers
  // pass the prior-conversation context there and the language third. Accept
  // both so the language-aware agent and the anti-repetition engine coexist.
  const context = typeof contextOrLanguage === 'string' ? {} : (contextOrLanguage || {});
  if (typeof contextOrLanguage === 'string') language = contextOrLanguage;
  const { priorAdvice = [], priorCategories = [], seed = '' } = context;
  const lang = langKey(language);
  const t = OFFLINE_TEXT[lang];
  const history = (messages || []).filter((m) => m.role !== 'system');
  const patientTurns = history.filter((m) => m.role === 'user');
  const agentTurns = history.filter((m) => m.role === 'assistant');
  const allPatientText = patientTurns.map((m) => m.content).join(' ').toLowerCase();
  const lastPatient = patientTurns[patientTurns.length - 1]?.content || '';

  // 1. Emergency, checked on every turn
  const flags = redflags.emergencyFlags(`${allPatientText} ${lastPatient}`);
  if (flags.length) {
    return {
      reply: `EMERGENCY: ${EMERGENCY_REPLY[lang]}`,
      phase: 'emergency',
      escalate: true,
      escalationReason: flags.map((f) => f.label).join('; '),
      triageLevel: 'emergency',
    };
  }

  // 2. Opening
  if (!agentTurns.length) {
    return {
      reply: t.hello,
      phase: 'listening',
      escalate: false,
      triageLevel: 'routine',
    };
  }

  const category = detectSymptom(patientTurns[0]?.content || lastPatient);
  const entry = PLAYBOOK[category] || PLAYBOOK.general;

  // 3. Categories that are never worked through with advice alone
  if (entry.escalateAlways) {
    return {
      reply:
        `Thank you for telling me. ${entry.escalateAlways} I am passing this to a doctor now with ` +
        'everything you have told me, so you will not have to explain it again. If it gets worse ' +
        'while you wait, especially any breathlessness, sweating or pain spreading, treat it as an emergency.\n\n' +
        `ESCALATE: ${entry.escalateAlways}`,
      phase: 'escalated',
      escalate: true,
      escalationReason: entry.escalateAlways,
      triageLevel: 'urgent',
    };
  }

  // 4a. They have been here before with this, and the advice did not hold.
  //      Re-advising the same category is the one thing that must not happen:
  //      a problem that returns after self-care needs a reason found, not the
  //      same suggestions a second time.
  if (priorCategories.includes(category) && agentTurns.length > 1) {
    const reason =
      `Recurrent ${category.replace(/_/g, ' ')}: this patient has had self-care advice for the same ` +
      'problem before and it has come back. Recurrence after advice needs a clinician, not more advice.';
    return {
      reply:
        'I can see we have been through this before, and what I suggested then has not held. '
        + 'That changes what I should do. A problem that keeps coming back after self-care needs '
        + 'someone to look into why, rather than another round of the same suggestions.\n\n'
        + 'I am passing this to a doctor along with everything you already tried, so they start '
        + 'from where you actually are.\n\n'
        + `ESCALATE: ${reason}`,
      phase: 'escalated',
      escalate: true,
      escalationReason: reason,
      triageLevel: 'routine',
    };
  }

  // 4b. Something in what they said means self-care is not safe.
  // Negation-aware: a patient saying "no blood at all" was escalating
  // themselves out of advice they could safely have had.
  const trigger = (entry.escalateIf || []).find((k) => mentionsAffirmatively(allPatientText, k));
  const askedEnough = agentTurns.length > 2;
  if (trigger && askedEnough) {
    const reason = `Patient reported "${trigger}" alongside ${category.replace(/_/g, ' ')}, beyond safe self-care advice.`;
    return {
      reply:
        'Thank you, that last part changes things. What you have described needs a clinician to look ' +
        'at properly rather than something I should advise on alone.\n\nI am passing this to a doctor with ' +
        'a full summary of everything you have told me, so you will not have to repeat yourself. ' +
        'A doctor will offer you a call, you will see it as an invitation and you can accept it or ask for a different time.\n\n' +
        `ESCALATE: ${reason}`,
      phase: 'escalated',
      escalate: true,
      escalationReason: reason,
      triageLevel: 'urgent',
    };
  }

  // 5. Ask the next question that has not effectively been answered
  const questions = entry.ask || PLAYBOOK.general.ask;
  const nextIndex = agentTurns.length - 1;   // minus the opening message
  if (nextIndex < questions.length) {
    // A short answer probably means they are still thinking, invite the rest.
    const thin = lastPatient.trim().split(/\s+/).length <= 2 && patientTurns.length > 1;
    const prefix = thin ? 'Take your time, there is no rush.\n\n' : '';
    return { reply: prefix + questions[nextIndex], phase: 'gathering', escalate: false, triageLevel: 'routine' };
  }

  // 6. Before resolving at all: is this case even allowed to be closed with
  //    advice? Resolution used to be the fall-through, which meant every gap
  //    in the keyword list became a patient told they did not need a doctor.
  //    Now it needs clearance, and the default is refusal.
  const clearance = safety.clearForSelfCare({ conversation: history, category });

  if (!clearance.cleared) {
    const reason = safety.handoverReason(clearance.blockers);

    // An emergency stops the conversation rather than joining a queue.
    if (clearance.emergency) {
      return {
        reply: `EMERGENCY: ${EMERGENCY_REPLY[lang]}`,
        phase: 'emergency',
        escalate: true,
        escalationReason: reason,
        triageLevel: 'emergency',
        blockers: clearance.blockers,
      };
    }

    // Name what the patient said that caused this, so the handover is not a
    // bare template and the patient can see they were actually heard.
    const cues = clearance.blockers
      .flatMap((b) => b.cues || [])
      .slice(0, 2);
    const heard = cues.length
      ? `You mentioned ${cues.map((q) => `"${q}"`).join(' and ')}, and that is not something I can `
        + 'safely work through with advice.'
      : 'What you have described is not something I can safely work through with advice alone.';

    return {
      reply:
        `Thank you for telling me. ${heard}\n\n`
        + 'I am not going to guess at this. I am passing it to a doctor now, with everything you '
        + 'have said, so you will not have to explain it again. A doctor will offer you a call, '
        + 'and you can accept it or ask for another time.\n\n'
        + 'If it gets worse while you wait, or you feel frightened by it, treat that as an '
        + `emergency and seek care straight away.\n\nESCALATE: ${reason}`,
      phase: 'escalated',
      escalate: true,
      escalationReason: reason,
      triageLevel: clearance.blockers.some((b) => b.kind === 'red_flag' || b.kind === 'concept') ? 'urgent' : 'routine',
      blockers: clearance.blockers,
    };
  }

  // 7. Cleared. Now compose it.
  //
  // Composed per patient by services/compose.js rather than recited from a
  // fixed array: their own words reflected back, the ruling-out that
  // justifies not involving a doctor, and advice carrying its basis and its
  // evidence strength. Anything this patient has already been told is
  // excluded, so a second visit never returns the first answer.
  const composed = composeResolution({
    category,
    conversation: history,
    priorAdvice,
    seed: seed || `${category}:${(patientTurns[0]?.content || '').slice(0, 80)}`,
  });

  // Nothing safe left to offer that has not already failed this patient.
  // Repeating it would be the scripted behaviour; escalating is honest.
  if (composed.exhausted) {
    const reason =
      `Self-care advice for ${category.replace(/_/g, ' ')} has already been given to this patient ` +
      'and the problem persists. No further safe advice to offer remotely.';
    return {
      reply:
        'I have already given you everything I safely can for this, and it has not sorted it out. '
        + 'Repeating myself would waste your time.\n\n'
        + 'So I am handing this to a doctor, with the advice you have already tried. That it did not '
        + 'work is useful information for them.\n\n'
        + `ESCALATE: ${reason}`,
      phase: 'escalated',
      escalate: true,
      escalationReason: reason,
      triageLevel: 'routine',
    };
  }

  return {
    // The composed answer carries the reasoning and the evidence. For a
    // patient using another language, lead with and close with their own
    // language rather than handing back an all-English wall of text.
    reply: lang === 'en'
      ? composed.text
      : `${t.advice}\n\n${composed.text}\n\n${t.comeBack}`,
    // 'proposed', not 'resolved': nothing is shown to a patient as closed
    // until the independent check in services/verify.js has cleared it. The
    // route does that, because it needs a network call.
    phase: 'resolved',
    escalate: false,
    resolved: true,
    proposed: true,
    triageLevel: 'routine',
    category,
    adviceIds: composed.adviceIds,
    evidence: composed.evidence,
    proof: composed.proof,
    expect: composed.expect,
    advice: composed.evidence.map((e) => e.claim),
    comeBack: composed.comeBack,
  };
}

/** Reads the markers out of a model reply and turns them into state. */
function interpret(reply) {
  const text = reply || '';
  if (/^\s*EMERGENCY:/m.test(text)) {
    return { phase: 'emergency', escalate: true, resolved: false, triageLevel: 'emergency',
             escalationReason: text.split(/EMERGENCY:/)[1]?.trim().slice(0, 400) || 'Emergency presentation' };
  }
  if (/^\s*ESCALATE:/m.test(text)) {
    return { phase: 'escalated', escalate: true, resolved: false, triageLevel: 'urgent',
             escalationReason: text.split(/ESCALATE:/)[1]?.trim().slice(0, 400) || 'Agent could not resolve' };
  }
  if (/^\s*RESOLVED:/m.test(text)) {
    return { phase: 'resolved', escalate: false, resolved: true, triageLevel: 'routine' };
  }
  return { phase: 'gathering', escalate: false, resolved: false, triageLevel: 'routine' };
}

/**
 * What this patient has already been told.
 *
 * Returns the advice ids they have had before, the problem categories they
 * have already been through, and a seed for the phrasing. The seed is the
 * care request id where there is one: stable within a conversation, different
 * between patients.
 */
async function priorContext(patientId, careRequestId) {
  const base = { priorAdvice: [], priorCategories: [], seed: careRequestId || '' };
  try {
    const { CareRequest } = require('../models');
    const { Op } = require('sequelize');
    const where = { patientId };
    if (careRequestId) where.id = { [Op.ne]: careRequestId };

    const prior = await CareRequest.findAll({
      where,
      attributes: ['adviceIds', 'agentCategory', 'resolvedByAgent', 'createdAt'],
      order: [['createdAt', 'DESC']],
      limit: 12,
    });

    const advice = new Set();
    const categories = new Set();
    prior.forEach((r) => {
      (Array.isArray(r.adviceIds) ? r.adviceIds : []).forEach((id) => advice.add(id));
      // Only a category that was actually CLOSED with advice counts as a
      // recurrence. One escalated the first time is already with a clinician.
      if (r.agentCategory && r.resolvedByAgent) categories.add(r.agentCategory);
    });

    return { priorAdvice: [...advice], priorCategories: [...categories], seed: base.seed };
  } catch {
    return base;
  }
}

/**
 * Nothing is presented to a patient as closed until it has been checked by
 * something other than the agent that proposed it.
 *
 * Applies to the model path and the offline path alike. If the check refuses,
 * or cannot run, the resolution is converted into an escalation: the patient
 * is told plainly that it is being passed on, and the verdict travels with
 * the case so the clinician can see what was nearly said to them.
 */
async function gateResolution(out, { complaint, conversation, category }) {
  if (!out.resolved) return out;

  const verdict = await verify.verifyResolution({
    complaint,
    conversation,
    category: category || out.category || 'general',
    advice: out.advice || [],
  });

  if (verdict.cleared) {
    return { ...out, proposed: false, verification: verdict };
  }

  const concerns = (verdict.concerns || []).slice(0, 2).join('; ');
  return {
    reply:
      'I had started to think this was something you could manage at home, so I had it '
      + 'double-checked before telling you that. It did not pass.\n\n'
      + `${verdict.reason || 'This needs a clinician.'}\n\n`
      + 'So I am passing you to a doctor instead, with everything you have told me. I would '
      + 'rather take up a doctor\u2019s time unnecessarily than get this wrong.\n\n'
      + `ESCALATE: Resolution vetoed by the ${verdict.source} safety check. `
      + `${verdict.reason || ''}${concerns ? ` Concerns: ${concerns}.` : ''}`,
    phase: 'escalated',
    escalate: true,
    resolved: false,
    escalationReason:
      `Agent proposed self-care; vetoed by the ${verdict.source} check. `
      + `${verdict.reason || ''}${concerns ? ` Concerns: ${concerns}.` : ''}`,
    triageLevel: out.triageLevel === 'emergency' ? 'emergency' : 'urgent',
    category: out.category,
    verification: verdict,
    // Kept so a clinician can see exactly what the patient was nearly told.
    vetoedAdvice: out.advice || [],
    vetoedAdviceIds: out.adviceIds || [],
  };
}

// ─── Routes ──────────────────────────────────────────────────────────────────

/**
 * POST /ai/agent
 * The conversation endpoint. Returns the reply plus what it means, so the
 * client never has to parse clinical intent out of prose.
 */
router.post('/agent', auth, async (req, res) => {
  try {
    const { messages, careRequestId } = req.body;
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages array required' });
    const language = langKey(req.body.language || req.user.language || 'en');

    // What this patient has already been told, so none of it is repeated.
    // The seed comes from here too: it varies per conversation, which is what
    // stops two patients with the same complaint getting the same words.
    const context = await priorContext(req.user.id, careRequestId);

    const client = getClient();
    if (!client) {
      const raw = offlineAgent(messages, context, language);
      const out = await gateResolution(raw, { conversation: messages, category: raw.category });
      return res.json({ ...out, source: 'offline', language, done: out.resolved || out.escalate });
    }

    // Tell the model what is circulating, so advice reflects now, not training time.
    const signals = world.getSignals().slice(0, 6)
      .map((s) => `- ${s.condition} (${s.region}, ${s.trend}): ${s.note}`).join('\n');

    const alreadyTried = context.priorAdvice.length
      ? `Already advised to this patient previously, do NOT repeat any of it: ${context.priorAdvice.join(', ')}.`
      : 'This patient has had no previous advice from you.';
    const recurrence = context.priorCategories.length
      ? `They have come to you before about: ${context.priorCategories.join(', ')}. If this is the same `
        + 'problem returning after advice, ESCALATE rather than advising again.'
      : '';

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt(language) },
        { role: 'system', content: `Currently circulating, relevant to your advice and your threshold for escalating:\n${signals}` },
        { role: 'system', content: `${alreadyTried} ${recurrence}` },
        ...messages,
      ],
      max_tokens: 900,
      // Some variation, so two patients with the same complaint do not get
      // the same paragraphs back.
      temperature: 0.6,
    });

    const reply = completion.choices[0].message.content;
    const meaning = interpret(reply);

    // The model's own "RESOLVED" is a proposal, not a decision. It goes
    // through the same independent check as the offline path, and the
    // category comes from the patient's words rather than the model's claim.
    const category = detectSymptom(messages.filter((m) => m.role === 'user').map((m) => m.content).join(' . '));
    const gated = await gateResolution(
      { reply, ...meaning, category, advice: [] },
      { conversation: messages, category },
    );

    res.json({ ...gated, source: 'model', language, done: gated.resolved || gated.escalate });
  } catch (err) {
    console.error('Iris agent error:', err.message);
    const language = langKey(req.body.language || req.user.language || 'en');
    const context = await priorContext(req.user.id, req.body.careRequestId).catch(() => ({}));
    const raw = offlineAgent(req.body.messages || [], context, language);
    const out = await gateResolution(raw, { conversation: req.body.messages || [], category: raw.category });
    res.json({ ...out, source: 'offline-fallback', language, done: out.resolved || out.escalate });
  }
});

/** Kept for the older triage screens. Same engine, legacy response shape. */
router.post('/triage', auth, async (req, res) => {
  try {
    const { messages } = req.body;
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages array required' });
    const language = langKey(req.body.language || req.user.language || 'en');
    const client = getClient();
    if (!client) {
      const out = offlineAgent(messages, {}, language);
      return res.json({ reply: out.reply, language, done: out.resolved || out.escalate });
    }
    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'system', content: systemPrompt(language) }, ...messages],
      max_tokens: 600,
      temperature: 0.4,
    });
    const reply = completion.choices[0].message.content;
    const meaning = interpret(reply);
    res.json({ reply, language, done: meaning.resolved || meaning.escalate });
  } catch (err) {
    const language = langKey(req.body.language || req.user.language || 'en');
    const out = offlineAgent(req.body.messages || [], {}, language);
    res.json({ reply: out.reply, language, done: out.resolved || out.escalate });
  }
});

/** POST /ai/summarize, the clinical briefing a doctor reads. */
router.post('/summarize', auth, async (req, res) => {
  try {
    const { messages } = req.body;
    const client = getClient();

    if (!client) {
      const userMessages = (messages || []).filter((m) => m.role === 'user');
      const chiefComplaint = userMessages[0]?.content || 'Not specified';
      const symptoms = userMessages.map((m) => m.content).join('. ');
      const agentText = (messages || []).filter((m) => m.role === 'assistant').map((m) => m.content).join(' ');
      return res.json({
        chiefComplaint: chiefComplaint.slice(0, 200),
        duration: '', character: '', symptoms,
        associatedSymptoms: '', relevantHistory: '',
        redFlags: /EMERGENCY:/.test(agentText) ? 'Emergency language detected in conversation' : '',
        adviceGiven: (agentText.match(/•[^\n]+/g) || []).slice(0, 6).join(' '),
        agentOutcome: /RESOLVED:/.test(agentText) ? 'resolved_by_agent' : /ESCALATE:|EMERGENCY:/.test(agentText) ? 'escalated' : 'in_progress',
        triageLevel: /EMERGENCY:/.test(agentText) ? 'emergency' : /ESCALATE:/.test(agentText) ? 'urgent' : 'routine',
        summary: `Patient presents with: ${chiefComplaint}. ${symptoms.slice(0, 300)}`,
      });
    }

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'Extract a structured clinical handover from this patient conversation with an AI agent. ' +
            'Return JSON with: chiefComplaint, duration, character, symptoms, associatedSymptoms, ' +
            'aggravatingFactors, relievingFactors, impactOnLife, relevantHistory, redFlags (string or empty), ' +
            'adviceGiven (what the agent already told the patient to do, the doctor must not repeat it), ' +
            'agentOutcome ("resolved_by_agent" | "escalated" | "in_progress"), ' +
            'escalationReason (why a doctor is needed, or empty), ' +
            'triageLevel ("routine"|"urgent"|"emergency"), ' +
            'summary (2-3 sentences written for the doctor who is about to take this call). ' +
            'No numeric severity score.',
        },
        ...(messages || []),
      ],
      response_format: { type: 'json_object' },
      max_tokens: 800,
    });

    const data = JSON.parse(completion.choices[0].message.content);
    delete data.severity;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /ai/signals, what the agent and the queue currently know about. */
router.get('/signals', auth, async (req, res) => {
  res.json(world.getSignals().map(({ condition, region, trend, weight, note, source, fetchedAt }) =>
    ({ condition, region, trend, weight, note, source, fetchedAt })));
});

module.exports = router;
module.exports.offlineAgent = offlineAgent;
module.exports.interpret = interpret;
module.exports.emergencyIn = emergencyIn;
module.exports.detectSymptom = detectSymptom;
module.exports.priorContext = priorContext;
module.exports.gateResolution = gateResolution;
