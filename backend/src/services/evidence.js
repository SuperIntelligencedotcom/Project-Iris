/**
 * The evidence base.
 *
 * When Iris tells a patient they do not need a doctor, that is a clinical
 * decision and it has to be defensible. Previously the agent recited a fixed
 * array of bullet points: every patient with a headache received the same five
 * sentences, in the same order, asserting things with no stated basis. That is
 * a script, not advice.
 *
 * Each item here carries what to do, WHY it works, how good the evidence
 * actually is, and where it comes from. The honesty rules matter:
 *
 *   - `source.verified` is true only where the specific guideline or review
 *     was checked against the published source. Everywhere else the basis is
 *     described truthfully as pharmacology, physiology or standard practice,
 *     and no citation is invented to dress it up.
 *   - `caveat` is displayed, never hidden. Evidence that only holds in some
 *     populations has to say so, several of these reviews draw on
 *     high-income settings, and this platform does not serve only those.
 *   - `strength` is the real strength, including when it is weak.
 *
 * `services/compose.js` selects from these per patient; nothing here is a
 * fixed script, and no item is ever given to the same patient twice.
 */

/** @typedef {'high'|'moderate'|'low'|'pharmacology'|'physiology'|'consensus'} Strength */

/** How each strength should be described to a patient, in plain words. */
const STRENGTH_WORDS = {
  high:         'Strong evidence from randomised trials',
  moderate:     'Reasonable evidence from randomised trials',
  low:          'Limited evidence, the trials are small or imperfect',
  pharmacology: 'Established drug dosing, not a trial result',
  physiology:   'Follows from how the body works',
  consensus:    'Standard clinical practice rather than trial evidence',
};

/**
 * Advice items, grouped by the playbook that may offer them.
 *
 * `weight` orders them when several apply. `when` is an optional predicate
 * over the conversation text, so an item only appears where it is relevant, * which is a second reason two patients rarely get the same set.
 */
const ITEMS = {
  // ─── Headache ───────────────────────────────────────────────────────────────
  headache: [
    {
      id: 'hydrate',
      claim: 'Drink a large glass of water now, and keep sipping through the day.',
      because: 'Even mild dehydration reduces blood volume and is one of the most common triggers for a headache like this.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Fluid balance and headache', verified: false },
      weight: 8,
      when: (t) => /water|drink|fluid|shift|hot|dehydrat|work/.test(t) || true,
    },
    {
      id: 'dark-quiet',
      claim: 'Sit somewhere quiet and dim for twenty to thirty minutes.',
      because: 'Reducing light and sound lowers the sensory load that keeps a tension or migraine headache going.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Non-drug management of headache', verified: false },
      weight: 6,
    },
    {
      id: 'paracetamol-adult',
      claim: 'Paracetamol 500mg to 1g, up to four times a day, with at least four hours between doses.',
      because: 'It works centrally on pain signalling and is the safest first-line painkiller for most adults.',
      strength: 'pharmacology',
      source: { body: 'Manufacturer labelling', ref: 'Standard adult paracetamol dosing, maximum 4g in 24 hours', verified: false },
      caveat: 'Never exceed 4g in 24 hours. Count anything else you take that contains paracetamol, including cold and flu sachets.',
      weight: 9,
    },
    {
      id: 'medication-overuse',
      claim: 'Do not take painkillers for more than three days in a row for this.',
      because: 'Taking painkillers regularly for headache causes medication-overuse headache, the treatment becomes the cause.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Medication-overuse headache', verified: false },
      weight: 7,
    },
    {
      id: 'screen-breaks',
      claim: 'Every twenty minutes, look at something about six metres away for twenty seconds.',
      because: 'It releases the sustained focusing effort that builds eye strain over a long shift at a screen.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Visual ergonomics', verified: false },
      weight: 3,
      when: (t) => /screen|computer|phone|laptop|read|office|shift/.test(t),
    },
    {
      id: 'caffeine-steady',
      claim: 'Keep your caffeine the same each day rather than skipping it or doubling it.',
      because: 'Caffeine withdrawal is itself a common cause of a dull, bilateral headache.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Caffeine withdrawal headache', verified: false },
      weight: 4,
      when: (t) => /coffee|caffeine|tea|energy drink/.test(t),
    },
    {
      id: 'headache-diary',
      claim: 'Note the date, the time it started, and what you had been doing, for the next two weeks.',
      because: 'Headache patterns are diagnosed on their history. A fortnight of notes is worth more than any single consultation.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Headache diary', verified: false },
      weight: 5,
      when: (t) => /often|again|every|keeps|recurr|month|week/.test(t),
    },
  ],

  // ─── Respiratory ────────────────────────────────────────────────────────────
  respiratory: [
    {
      id: 'honey-cough',
      claim: 'Honey, on its own or in warm water with lemon, for the cough.',
      because: 'A Cochrane review of six randomised trials in 899 children found honey probably relieves cough and the disturbance to sleep better than no treatment or placebo.',
      strength: 'moderate',
      source: {
        body: 'Cochrane',
        ref: 'Honey for acute cough in children (CD007094)',
        url: 'https://www.cochrane.org/evidence/CD007094/honey-acute-cough-children',
        verified: true,
      },
      caveat: 'The effect was shown over about three days, not beyond, and the evidence was rated low to moderate quality. Never give honey to a child under one year, infant botulism.',
      weight: 8,
      when: (t) => /cough|throat/.test(t),
    },
    {
      id: 'paracetamol-adult',
      claim: 'Paracetamol 500mg to 1g up to four times daily for the fever and the aches.',
      because: 'It brings a temperature down and relieves the muscle aches that come with a viral illness.',
      strength: 'pharmacology',
      source: { body: 'Manufacturer labelling', ref: 'Standard adult paracetamol dosing, maximum 4g in 24 hours', verified: false },
      caveat: 'Treat how you feel, not the number on a thermometer. A fever is part of the immune response, not the illness itself.',
      weight: 7,
    },
    {
      id: 'steam',
      claim: 'Lean over a bowl of hot water with a towel over your head for ten minutes, twice a day.',
      because: 'Warm moist air loosens nasal secretions so they drain, which is what relieves the blockage.',
      strength: 'low',
      source: { body: 'Standard practice', ref: 'Steam inhalation, widely used, trial evidence weak', verified: false },
      caveat: 'The trial evidence for steam is genuinely thin. It is offered because it is safe and many people find it helps, not because it is proven.',
      weight: 4,
      when: (t) => /nose|blocked|congest|sinus|snuffl/.test(t),
    },
    {
      id: 'rest-fluids',
      claim: 'Rest, and drink more than you feel like drinking.',
      because: 'Fever increases fluid loss through sweating and breathing, and dehydration makes every other symptom worse.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Insensible losses in febrile illness', verified: false },
      weight: 6,
    },
    {
      id: 'stay-home',
      claim: 'Stay away from work or school while you have a fever, and cover your mouth when you cough.',
      because: 'You shed the most virus in the first few days, which is exactly when you feel able to push through it.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Respiratory infection control', verified: false },
      weight: 5,
    },
  ],

  // ─── Stomach ────────────────────────────────────────────────────────────────
  stomach: [
    {
      id: 'ors',
      claim: 'Oral rehydration salts in clean water after every loose stool. If you have no sachets: half a level teaspoon of salt and six of sugar in one litre of clean water.',
      because: 'Glucose and sodium are absorbed together in the gut, and that co-transport keeps working even while the gut is inflamed. Replacing fluid is the treatment; stopping the diarrhoea is not.',
      strength: 'high',
      source: {
        body: 'WHO / UNICEF',
        ref: 'Low-osmolarity ORS, recommended since 2003 to 245 mOsm/L, 75 mEq/L sodium, 75 mmol/L glucose',
        url: 'https://www.who.int/publications/i/item/the-treatment-of-diarrhoea',
        verified: true,
      },
      caveat: 'The low-osmolarity formula reduced the need for intravenous fluids by about a third compared with the older recipe. Use sachets if you can get them, the home recipe is a fallback, and the proportions matter.',
      weight: 10,
      when: (t) => /diarr|loose|stool|watery|vomit|dehydrat/.test(t),
    },
    {
      id: 'eat-normally',
      claim: 'Eat small plain meals as soon as you feel able, rice, bread, bananas, soup.',
      because: 'Food in the gut maintains the lining and speeds recovery. Starving yourself through gastroenteritis prolongs it.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Early refeeding in gastroenteritis', verified: false },
      weight: 7,
      when: (t) => /diarr|loose|stool|vomit|appetite|eat/.test(t),
    },
    {
      id: 'reflux-posture',
      claim: 'Do not lie down for three hours after eating, and raise the head of your bed.',
      because: 'Reflux is mechanical. Gravity keeps stomach contents down; lying flat after a meal removes it.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Postural management of reflux', verified: false },
      weight: 9,
      when: (t) => /reflux|burning|heartburn|lying|lie down|night|acid|upper/.test(t),
    },
    {
      id: 'smaller-meals',
      claim: 'Eat smaller meals more often rather than large ones.',
      because: 'A full stomach raises the pressure across the valve at its top, which is what lets acid through.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Gastric distension and reflux', verified: false },
      weight: 6,
      when: (t) => /reflux|burning|heartburn|acid|upper|meal|eat/.test(t),
    },
    {
      id: 'avoid-nsaid-gastric',
      claim: 'Use paracetamol rather than ibuprofen or aspirin while your stomach is upset.',
      because: 'Ibuprofen and aspirin block the prostaglandins that protect the stomach lining, so they make gastric symptoms worse and can cause bleeding.',
      strength: 'pharmacology',
      source: { body: 'Pharmacology', ref: 'NSAID gastric mucosal injury', verified: false },
      weight: 8,
    },
  ],

  // ─── Musculoskeletal ────────────────────────────────────────────────────────
  musculoskeletal: [
    {
      id: 'move-gently',
      claim: 'Rest it from whatever hurts, but keep moving it gently within comfort.',
      because: 'Complete immobility stiffens the joint and weakens the muscle around it, which lengthens recovery rather than shortening it.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Early controlled mobilisation in soft-tissue injury', verified: false },
      weight: 9,
    },
    {
      id: 'ice-then-heat',
      claim: 'Ice wrapped in a cloth for fifteen minutes, three or four times a day, for the first two days. Heat after that.',
      because: 'Cold reduces blood flow and the swelling in the acute phase; heat relaxes the muscle guarding that follows it.',
      strength: 'low',
      source: { body: 'Standard practice', ref: 'Cryotherapy in acute soft-tissue injury, widely used, trial evidence modest', verified: false },
      caveat: 'The evidence for ice is weaker than its popularity suggests. It is safe and it helps the pain; it probably does not change how fast you heal.',
      weight: 6,
    },
    {
      id: 'ibuprofen-adult',
      claim: 'Ibuprofen 400mg three times a day, with food.',
      because: 'It blocks the prostaglandins driving both the pain and the swelling, so it treats two things at once here.',
      strength: 'pharmacology',
      source: { body: 'Manufacturer labelling', ref: 'Standard adult ibuprofen dosing', verified: false },
      caveat: 'Not if you are pregnant, have stomach ulcers, kidney disease, or asthma made worse by anti-inflammatories. Paracetamol instead in any of those cases.',
      weight: 8,
    },
    {
      id: 'elevate-support',
      claim: 'Elevate the limb when you are sitting, and support it with a firm bandage if it feels unstable.',
      because: 'Raising it above the heart lets gravity drain the swelling instead of adding to it.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Venous and lymphatic drainage', verified: false },
      weight: 7,
      when: (t) => /ankle|foot|leg|knee|wrist|hand|arm|swollen|swelling/.test(t),
    },
    {
      id: 'graded-return',
      claim: 'From day three, start slow movement through the full range, a little more each day.',
      because: 'Loading a healing tendon or ligament is what tells it to remodel along the lines of stress. It will not regain strength by being protected.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Graded loading in soft-tissue healing', verified: false },
      weight: 5,
    },
  ],

  // ─── Back ───────────────────────────────────────────────────────────────────
  back: [
    {
      id: 'stay-active-back',
      claim: 'Keep moving and carry on with your normal activities as far as you can. Do not go to bed with it.',
      because: 'NICE reviewed this and recommends reassurance, staying active and self-management for back pain likely to settle. Bed rest is specifically not recommended, it makes back pain worse, and the evidence on that is strong.',
      strength: 'high',
      source: {
        body: 'NICE',
        ref: 'NG59, Low back pain and sciatica in over 16s',
        url: 'https://www.nice.org.uk/guidance/ng59',
        verified: true,
      },
      weight: 10,
    },
    {
      id: 'heat-back',
      claim: 'Heat on the area for fifteen to twenty minutes, a few times a day.',
      because: 'It relaxes the protective muscle spasm that forms around an irritated back, which is often most of the pain.',
      strength: 'low',
      source: { body: 'Standard practice', ref: 'Superficial heat for low back pain', verified: false },
      weight: 5,
    },
    {
      id: 'ibuprofen-adult',
      claim: 'Ibuprofen 400mg three times a day with food, for a few days rather than indefinitely.',
      because: 'Short courses control the pain enough to let you keep moving, which is the part that actually treats it.',
      strength: 'pharmacology',
      source: { body: 'Manufacturer labelling', ref: 'Standard adult ibuprofen dosing', verified: false },
      caveat: 'Not if you are pregnant or have stomach, kidney or asthma problems. Paracetamol instead.',
      weight: 7,
    },
    {
      id: 'sleep-position',
      claim: 'Sleep on your side with a pillow between your knees, or on your back with one underneath them.',
      because: 'Both positions reduce the forward tilt of the pelvis and the strain that puts through the lower back overnight.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Lumbar lordosis and sleeping posture', verified: false },
      weight: 4,
      when: (t) => /sleep|night|bed|wake/.test(t),
    },
  ],

  // ─── Skin ───────────────────────────────────────────────────────────────────
  skin: [
    {
      id: 'stop-irritant',
      claim: 'Stop whatever is new, the soap, the cream, the washing powder, and wash in plain water for a few days. Rewash anything already washed in it.',
      because: 'Removing the cause is the treatment for contact irritation. Nothing applied on top works while the exposure continues.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Contact irritant removal', verified: false },
      weight: 10,
      when: (t) => /soap|cream|powder|detergent|new|product|changed|lotion/.test(t),
    },
    {
      id: 'emollient',
      claim: 'An unperfumed emollient or plain petroleum jelly, generously, twice a day.',
      because: 'It restores the skin barrier, which is what stops the water loss that drives the itch.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Emollient therapy', verified: false },
      weight: 8,
    },
    {
      id: 'antihistamine-night',
      claim: 'An over-the-counter antihistamine at night.',
      because: 'The sedating ones help you sleep through the itch, which is usually worse at night and is what breaks sleep.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Sedating antihistamines for nocturnal pruritus', verified: false },
      caveat: 'It works mainly by making you drowsy. Do not drive after taking it.',
      weight: 6,
      when: (t) => /itch|night|sleep|scratch/.test(t),
    },
    {
      id: 'nails-short',
      claim: 'Keep your nails short and try not to scratch.',
      because: 'Scratching breaks the skin, and broken skin is how a simple rash becomes an infection that does need treatment.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Secondary bacterial infection of excoriated skin', verified: false },
      weight: 7,
      when: (t) => /itch|scratch/.test(t),
    },
  ],

  // ─── Urinary ────────────────────────────────────────────────────────────────
  urinary: [
    {
      id: 'fluids-urinary',
      claim: 'Drink more water than feels necessary, a glass every hour while you are awake.',
      because: 'Flushing the bladder mechanically reduces the bacterial load, and more dilute urine stings less passing through an inflamed urethra.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Urinary flushing and bacterial clearance', verified: false },
      weight: 9,
    },
    {
      id: 'void-habits',
      claim: 'Pass urine as soon as you feel the need rather than holding on, and empty your bladder after sex.',
      because: 'Urine sitting in the bladder is where bacteria multiply. Frequent emptying removes them before they establish.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Urinary stasis', verified: false },
      weight: 7,
    },
    {
      id: 'avoid-irritants-urinary',
      claim: 'Leave caffeine, alcohol and very sweet drinks for a few days.',
      because: 'All three irritate the bladder lining directly and worsen the urgency, without affecting the infection either way.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Bladder irritants', verified: false },
      weight: 5,
    },
  ],

  // ─── Ear ────────────────────────────────────────────────────────────────────
  ear: [
    {
      id: 'ear-analgesia-regular',
      claim: 'Take paracetamol or ibuprofen regularly for the first two days, rather than waiting for the pain to build.',
      because: 'A Cochrane review of antibiotics for middle-ear infection found about 60% of children recovered or improved within 24 hours regardless, and antibiotics made no difference to pain at 24 hours. Pain relief is the treatment that matters.',
      strength: 'high',
      source: {
        body: 'Cochrane',
        ref: 'Antibiotics for acute otitis media in children (CD000219)',
        url: 'https://www.cochrane.org/CD000219/ARI_antibiotics-acute-otitis-media-children',
        verified: true,
      },
      caveat: 'That review drew mainly on high-income settings, where complications are rarer, so it is a reason not to expect antibiotics, not a reason to ignore someone getting worse. One child in fourteen given antibiotics had a side effect from them.',
      weight: 10,
    },
    {
      id: 'ear-keep-dry',
      claim: 'Keep the ear dry, and put nothing into it, no cotton buds, no oil.',
      because: 'Anything inserted can push wax inward or damage an already inflamed eardrum.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Aural hygiene', verified: false },
      weight: 7,
    },
    {
      id: 'ear-upright',
      claim: 'Sit upright during the day and sleep propped up.',
      because: 'It helps the middle ear drain down the Eustachian tube and reduces the pressure behind the drum.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Eustachian tube drainage', verified: false },
      weight: 5,
    },
  ],

  // ─── Paediatric ─────────────────────────────────────────────────────────────
  paediatric: [
    {
      id: 'child-how-they-are',
      claim: 'Watch how your child is in themselves, not the thermometer. A child who is drinking, passing urine and interested in things is usually not in danger, even with a high temperature.',
      because: 'NICE assesses fever in under-5s with a traffic-light system built on exactly these features, behaviour, colour, hydration and activity, rather than on the height of the temperature.',
      strength: 'high',
      source: {
        body: 'NICE',
        ref: 'NG143, Fever in under 5s: assessment and initial management (replaced CG160)',
        url: 'https://www.nice.org.uk/guidance/ng143',
        verified: true,
      },
      weight: 10,
    },
    {
      id: 'child-glass-test',
      claim: 'If a rash appears, press a clear glass firmly against it. If the spots do not fade under the glass, go to emergency care immediately.',
      because: 'A non-blanching rash is a red feature in the NICE traffic-light system, it can mean meningococcal disease, and it is time-critical.',
      strength: 'high',
      source: {
        body: 'NICE',
        ref: 'NG143 traffic-light system, non-blanching rash is a red (high-risk) feature',
        url: 'https://www.nice.org.uk/guidance/ng143',
        verified: true,
      },
      weight: 10,
      when: (t) => /rash|spot|mark|blotch/.test(t),
    },
    {
      id: 'child-fluids',
      claim: 'Offer small amounts of fluid often rather than large amounts occasionally.',
      because: 'A child who is refusing a cup will usually take sips, and keeping them hydrated is what prevents most deterioration at home.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Paediatric oral hydration', verified: false },
      weight: 8,
    },
    {
      id: 'child-dosing',
      claim: 'Paracetamol or ibuprofen at the dose for their weight on the bottle, for distress rather than for the number.',
      because: 'Bringing a temperature down makes a child more comfortable. It does not treat the illness or prevent a febrile convulsion.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Antipyretics in children', verified: false },
      caveat: 'Dose by weight, not age. Do not alternate the two without advice.',
      weight: 7,
    },
    {
      id: 'child-no-wrapping',
      claim: 'Do not over-wrap them, and do not sponge them with cold water.',
      because: 'Both interfere with how a child loses heat, cold water causes shivering, which raises the core temperature instead of lowering it.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Thermoregulation in febrile children', verified: false },
      weight: 6,
    },
  ],

  // ─── Dizziness ──────────────────────────────────────────────────────────────
  dizziness: [
    {
      id: 'two-stage-standing',
      claim: 'Get up in two stages, sit on the edge of the bed for a count of ten, then stand.',
      because: 'It gives the circulation time to compensate. A postural drop happens because blood pools in the legs faster than the reflexes correct for it.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Orthostatic compensation', verified: false },
      weight: 10,
      when: (t) => /stand|standing|getting up|get up|bed|lightheaded|light.?head/.test(t),
    },
    {
      id: 'fluids-salt',
      claim: 'Drink more through the day and do not skip meals.',
      because: 'Both low fluid volume and a drop in blood sugar produce exactly this feeling, and both are easy to correct.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Volume status and postural tolerance', verified: false },
      weight: 8,
    },
    {
      id: 'move-head-slowly',
      claim: 'Move your head slowly and deliberately rather than avoiding movement altogether.',
      because: 'Inner-ear dizziness settles as the brain recalibrates, and that recalibration needs movement to happen. Avoiding it prolongs the problem.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Vestibular compensation', verified: false },
      weight: 7,
      when: (t) => /spin|room|turning|rolling|vertigo|head mov/.test(t),
    },
    {
      id: 'dizzy-safety',
      claim: 'Sit or lie down the moment it starts, and do not drive, climb or carry a child while this is happening.',
      because: 'The injury from falling is the actual danger here, and it is entirely preventable.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Falls prevention', verified: false },
      weight: 9,
    },
  ],

  // ─── Mental health ──────────────────────────────────────────────────────────
  mental_health: [
    {
      id: 'sleep-anchor',
      claim: 'Get up at the same time every day, get daylight early, and keep screens out of the last hour.',
      because: 'Low mood and broken sleep hold each other up. A fixed wake time is the single strongest lever on the sleep side, because it anchors the body clock.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Sleep hygiene and circadian anchoring', verified: false },
      weight: 9,
    },
    {
      id: 'movement-mood',
      claim: 'Twenty minutes of walking most days. It does not need to be exercise, movement and daylight are the active parts.',
      because: 'Regular physical activity has a measurable effect on mood in randomised trials, though the studies are varied in quality and in what they compare against.',
      strength: 'moderate',
      source: { body: 'Standard practice', ref: 'Physical activity and depressive symptoms, consistent trial signal, varied quality', verified: false },
      caveat: 'Described honestly: the trials are positive but heterogeneous, and this is support alongside other help rather than a replacement for it.',
      weight: 8,
    },
    {
      id: 'tell-one-person',
      claim: 'Tell one person you trust, this week.',
      because: 'Isolation is what makes this heavier, and the first telling is the hardest. After that it gets easier.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Social support', verified: false },
      weight: 7,
    },
    {
      id: 'alcohol-mood',
      claim: 'Cut alcohol right back while you feel like this.',
      because: 'It reliably worsens mood and sleep the following day, so it trades an easier evening for a harder morning.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Alcohol and mood', verified: false },
      weight: 6,
      when: (t) => /alcohol|drink|beer|wine|spirit/.test(t),
    },
  ],

  // ─── Dental ─────────────────────────────────────────────────────────────────
  dental: [
    {
      id: 'dental-combination',
      claim: 'Paracetamol 1g together with ibuprofen 400mg, up to three times a day with food.',
      because: 'The two work by different mechanisms, so taken together they control dental pain better than either alone at the same dose.',
      strength: 'moderate',
      source: { body: 'Pharmacology', ref: 'Combined paracetamol and ibuprofen in acute dental pain', verified: false },
      caveat: 'Not if ibuprofen is unsuitable for you, pregnancy, stomach ulcers, kidney disease, asthma made worse by anti-inflammatories.',
      weight: 10,
    },
    {
      id: 'salt-rinse',
      claim: 'Rinse with warm salty water, half a teaspoon in a cup, several times a day.',
      because: 'It is soothing and keeps the area clean. It does not treat the cause.',
      strength: 'low',
      source: { body: 'Standard practice', ref: 'Saline mouth rinse', verified: false },
      weight: 5,
    },
    {
      id: 'dental-dentist',
      claim: 'Book a dentist regardless of whether the pain settles.',
      because: 'Pain stopping does not mean the cause has gone, a dying nerve stops hurting. This is the one piece of advice here that is not optional.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Dental caries and pulp necrosis', verified: false },
      weight: 9,
    },
  ],

  // ─── Eye ────────────────────────────────────────────────────────────────────
  eye: [
    {
      id: 'eye-bathe',
      claim: 'Bathe the eye with cooled boiled water on clean cotton wool, from the inner corner outwards, several times a day.',
      because: 'It clears the discharge that causes the gritty feeling and the lids sticking together.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Lid hygiene in conjunctivitis', verified: false },
      weight: 8,
    },
    {
      id: 'eye-hygiene',
      claim: 'Use your own towel, and wash your hands often.',
      because: 'Infective conjunctivitis spreads readily by hand and shared cloth, usually to the household first.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Contact transmission', verified: false },
      weight: 7,
    },
    {
      id: 'eye-no-lenses',
      claim: 'Leave contact lenses out until it has been completely settled for a full day, and never use anyone else’s drops.',
      because: 'A lens over an inflamed cornea is how a minor eye infection becomes a sight-threatening one.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Contact lens-related keratitis', verified: false },
      weight: 9,
      when: (t) => /lens|contact|glasses/.test(t),
    },
  ],

  // ─── Gynae ──────────────────────────────────────────────────────────────────
  gynae: [
    {
      id: 'period-nsaid-early',
      claim: 'Ibuprofen 400mg three times daily with food, started at the first sign rather than once the pain is bad.',
      because: 'Period pain is driven by prostaglandins. Anti-inflammatories block their production, so taking them before the cascade is established works considerably better than catching up with it.',
      strength: 'moderate',
      source: { body: 'Pharmacology', ref: 'Prostaglandin synthesis inhibition in primary dysmenorrhoea', verified: false },
      caveat: 'Not if you are pregnant or ibuprofen is otherwise unsuitable for you.',
      weight: 10,
      when: (t) => /period|cramp|pain|menstr/.test(t),
    },
    {
      id: 'heat-cramp',
      claim: 'Heat on the lower abdomen, and gentle movement.',
      because: 'Both reduce the cramping, and they can be used alongside anything else without interacting.',
      strength: 'low',
      source: { body: 'Standard practice', ref: 'Local heat for dysmenorrhoea', verified: false },
      weight: 6,
    },
    {
      id: 'wash-plain-water',
      claim: 'Wash with plain water only, no soaps, no douches.',
      because: 'They strip the normal vaginal flora, and the overgrowth that follows is usually what made the discharge worse in the first place.',
      strength: 'physiology',
      source: { body: 'Physiology', ref: 'Vaginal flora disruption', verified: false },
      weight: 8,
      when: (t) => /discharge|smell|wash|itch|soap/.test(t),
    },
    {
      id: 'cycle-diary',
      claim: 'Track the dates and the pattern over the next two cycles.',
      because: 'Almost every decision about periods is made on the pattern rather than on a single month, so this is the thing that makes a later consultation useful.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Menstrual diary', verified: false },
      weight: 5,
    },
  ],

  // ─── General ────────────────────────────────────────────────────────────────
  general: [
    {
      id: 'symptom-diary',
      claim: 'Keep a short daily note for a week, what you felt, when, and what you were doing.',
      because: 'Vague symptoms are diagnosed on their pattern, not on a snapshot. A week of notes often contains the answer, and it makes any consultation far more productive.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Symptom diary', verified: false },
      weight: 9,
    },
    {
      id: 'basics',
      claim: 'Protect the basics while you work this out, regular sleep, regular meals, water, daylight.',
      because: 'A large share of vague unwellness traces back to one of those four, and all four are free to correct.',
      strength: 'consensus',
      source: { body: 'Standard practice', ref: 'Non-specific symptoms', verified: false },
      weight: 7,
    },
  ],
};

/** Every advice item, flattened and indexed by id. */
const BY_ID = {};
Object.entries(ITEMS).forEach(([category, items]) => {
  items.forEach((item) => {
    // The same id can appear under several categories, paracetamol dosing is
    // the same fact wherever it is given. Keep the first definition.
    if (!BY_ID[item.id]) BY_ID[item.id] = { ...item, category };
  });
});

/**
 * The items available for a category, filtered by relevance to what the
 * patient actually said and ordered by weight.
 *
 * @param {string} category
 * @param {string} text   everything the patient has said, lower-cased
 * @param {string[]} exclude  ids already given to this patient before
 */
function itemsFor(category, text, exclude = []) {
  const pool = ITEMS[category] || ITEMS.general;
  const skip = new Set(exclude);
  return pool
    .filter((item) => !skip.has(item.id))
    .filter((item) => (item.when ? item.when(text || '') : true))
    .sort((a, b) => (b.weight || 0) - (a.weight || 0));
}

/** How many items a category can offer at all, before any filtering. */
const poolSize = (category) => (ITEMS[category] || ITEMS.general).length;

const strengthWord = (strength) => STRENGTH_WORDS[strength] || 'Standard clinical practice';

module.exports = { ITEMS, BY_ID, itemsFor, poolSize, strengthWord, STRENGTH_WORDS };
