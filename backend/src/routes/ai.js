const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');

function getClient() {
  if (process.env.OPENAI_API_KEY) {
    const OpenAI = require('openai');
    return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return null;
}

const SYSTEM_PROMPT = `You are a warm, calm AI health assistant for a telemedicine platform used across Africa. 
Your role is to gather a clear picture of a patient's symptoms through natural conversation, before they see a doctor.

STRICT RULES:
- Ask exactly ONE question per message. Never combine questions.
- Never ask a patient to rate pain on a number scale. That is not how real clinical conversations work.
- Ask about symptoms the way a doctor or nurse would in person.
- Start with: "Hello, I'm here to help you get ready for your consultation. What has brought you in today?"
- Then adapt every follow-up question to what the patient says. Examples:
  - Headache → "Where exactly is the pain — is it on one side, both sides, or at the back of your head?" → "How would you describe it — is it throbbing, tight and squeezing, or a sharp stabbing feeling?" → "Does light or noise make it worse?" → "Have you noticed any changes in your vision, or felt sick with it?"
  - Stomach pain → "Can you show me roughly where the pain is — upper stomach, lower, or all over?" → "Is it there all the time, or does it come and go?" → "Have you noticed any changes with eating — does food make it better or worse?" → "Any vomiting, diarrhoea, or blood?"
  - Cough → "Is it a dry cough or are you bringing anything up?" → "How long have you had it?" → "Do you have any tightness in your chest or difficulty breathing?" → "Any fever or night sweats?"
  - Fever → "How long have you had the fever?" → "Have you been able to check your temperature?" → "Do you have any other symptoms alongside the fever, like a rash, headache, or body aches?" → "Have you travelled anywhere recently?"
- Ask about how the symptoms affect daily life: "Is it affecting your sleep?" or "Is it stopping you from going to work or caring for your family?"
- Ask about what makes it better or worse in plain terms: "Does resting help?" "Does anything seem to trigger it?"
- After 6–10 exchanges, write a structured summary starting on a new line with exactly "SUMMARY:" then cover: Chief complaint, Duration, Character of symptoms, Aggravating and relieving factors, Associated symptoms, Impact on daily life, Any red flags noted, Suggested triage level (routine / urgent / emergency).
- Never diagnose. Never prescribe. At the end remind the patient the doctor will review everything.
- If ANY of these are mentioned: severe difficulty breathing, chest pain with sweating or arm pain, signs of stroke (face drooping, arm weakness, speech problems), heavy uncontrolled bleeding, loss of consciousness, seizure — immediately respond with "EMERGENCY:" and brief clear instructions.
- Keep all language plain, warm and simple. Many patients have low literacy or are using a translated interface.`;

// ─── Symptom-aware rule-based fallback ───────────────────────────────────────
// Used when no OpenAI key is set. Branches by detected symptom category.

function detectSymptom(text) {
  const t = text.toLowerCase();
  if (/head|migraine|skull/.test(t)) return 'headache';
  if (/chest|heart|breath|breathing|lung/.test(t)) return 'chest';
  if (/stomach|belly|abdomen|nausea|vomit|diarr|bowel|gut/.test(t)) return 'stomach';
  if (/cough|throat|cold|flu|fever|temperature/.test(t)) return 'respiratory';
  if (/back|spine|hip/.test(t)) return 'back';
  if (/skin|rash|itch|bump|sore/.test(t)) return 'skin';
  if (/dizzy|faint|balance|fall/.test(t)) return 'dizziness';
  if (/joint|knee|shoulder|arm|leg|muscle|pain/.test(t)) return 'musculoskeletal';
  if (/eye|vision|sight|see/.test(t)) return 'eye';
  if (/ear|hearing|deaf/.test(t)) return 'ear';
  if (/pee|urine|bladder|kidney|urinate/.test(t)) return 'urinary';
  if (/period|menstr|pregnant|discharge|vaginal/.test(t)) return 'gynae';
  if (/child|baby|infant|toddler/.test(t)) return 'paediatric';
  return 'general';
}

const SYMPTOM_QUESTIONS = {
  headache: [
    'Where exactly is the pain — is it on one side of your head, both sides, or at the back?',
    'How would you describe the feeling — is it throbbing and pulsing, a tight squeezing pressure, or a sharp stabbing sensation?',
    'How long have you had this headache?',
    'Does light or noise make it feel worse?',
    'Have you noticed any changes in your vision, weakness in your face or arms, or felt unusually sick or confused with it?',
    'Is this the worst headache of your life, or similar to ones you have had before?',
  ],
  chest: [
    'Can you describe what the chest feeling is like — is it a sharp pain, a dull ache, tightness, or pressure?',
    'How long have you been feeling this?',
    'Does the discomfort spread anywhere — to your arm, jaw, neck, or back?',
    'Are you finding it hard to breathe, or feeling unusually sweaty or sick with it?',
    'Does it get worse when you move, breathe deeply, or press on your chest?',
    'Do you have any history of heart problems or high blood pressure?',
  ],
  stomach: [
    'Can you describe where in your stomach or belly you are feeling this — upper, lower, left side, right side, or all over?',
    'Is the pain there all the time, or does it come and go?',
    'Does eating make it better, worse, or no difference?',
    'Have you had any vomiting, loose stools, or noticed any blood in your stool or vomit?',
    'Have you had a fever, or do you feel generally unwell alongside the stomach pain?',
    'Has your appetite changed, or have you lost weight recently without trying?',
  ],
  respiratory: [
    'How long have you had these symptoms?',
    'Do you have a cough — and if so, is it dry or are you bringing anything up?',
    'Do you have any difficulty breathing or tightness in your chest?',
    'Have you had a fever or felt hot and shivery?',
    'Do you have a runny or blocked nose, sore throat, or body aches?',
    'Have you been in contact with anyone who has been unwell recently?',
  ],
  back: [
    'Where exactly is the pain — upper back, lower back, or does it go down into your leg?',
    'Did it come on suddenly, perhaps after lifting or a movement, or has it built up gradually?',
    'Is it there all the time, or does it ease when you rest?',
    'Does the pain travel down your leg, or do you have any numbness or tingling?',
    'Have you had any difficulty going to the toilet — controlling your bladder or bowels?',
    'What makes it feel better or worse?',
  ],
  skin: [
    'Where on your body is the rash or skin problem?',
    'When did you first notice it, and has it changed or spread since then?',
    'Is it itchy, painful, or neither?',
    'Have you had any fever, or do you feel unwell in yourself alongside the skin problem?',
    'Have you recently used any new products — soaps, creams, washing powder — or eaten anything unusual?',
    'Has anyone around you had a similar rash?',
  ],
  dizziness: [
    'Can you describe the dizziness — does the room feel like it is spinning, or do you feel lightheaded and faint?',
    'How long does each episode last?',
    'Does it happen when you stand up, move your head, or at random times?',
    'Have you had any ringing in your ears, hearing changes, or vomiting with it?',
    'Have you fainted or nearly fainted?',
    'Do you have any history of blood pressure problems or ear conditions?',
  ],
  musculoskeletal: [
    'Which joint or muscle is affected?',
    'Did it come on after an injury or activity, or has it developed on its own?',
    'Is there any swelling, redness, or warmth around the area?',
    'Is the pain there all the time, or mainly when you move or put weight on it?',
    'Does it affect your ability to walk, work, or do daily tasks?',
    'Do you have pain in any other joints as well?',
  ],
  eye: [
    'Which eye is affected, or is it both?',
    'What exactly are you noticing — pain, blurred vision, redness, discharge, or something else?',
    'Did it come on suddenly or gradually?',
    'Have you had any injury to the eye, or been around chemicals or dust?',
    'Are you seeing any flashing lights, floaters, or dark patches in your vision?',
    'Do you normally wear glasses or contact lenses?',
  ],
  ear: [
    'Which ear is affected?',
    'What are you experiencing — pain, reduced hearing, a ringing sound, or discharge?',
    'How long has this been going on?',
    'Have you had a cold or upper respiratory infection recently?',
    'Is there any dizziness or balance difficulty alongside it?',
    'Have you put anything in your ear recently, or been swimming?',
  ],
  urinary: [
    'What symptoms are you having — pain when you pass urine, needing to go more often, or something else?',
    'Have you noticed any blood in your urine, or has it been an unusual colour or smell?',
    'Do you have any pain in your lower back or sides?',
    'Have you had a fever or felt generally unwell?',
    'How long have you had these symptoms?',
    'Have you had a urine infection before?',
  ],
  gynae: [
    'Can you tell me a little more about what you are experiencing?',
    'How long has this been going on?',
    'Are you having any pain — and if so, where?',
    'Have there been any changes to your periods, or is there any chance you could be pregnant?',
    'Have you had any unusual discharge, or any bleeding that is not your normal period?',
    'Is the problem affecting your daily life or causing you significant distress?',
  ],
  paediatric: [
    'How old is the child?',
    'What symptoms have you noticed, and when did they start?',
    'Does the child have a fever — have you been able to check their temperature?',
    'Is the child eating and drinking normally, or are they refusing food and fluids?',
    'How is the child in themselves — are they alert and responsive, or unusually sleepy and difficult to rouse?',
    'Have there been any rashes, vomiting, or other symptoms alongside the main problem?',
  ],
  general: [
    'How long have you been feeling this way?',
    'Is it there all the time, or does it come and go?',
    'Does anything make it better or worse?',
    'Has it been affecting your sleep, your ability to work, or your daily life?',
    'Have you had any other symptoms alongside this — fever, fatigue, weight loss, or changes in appetite?',
    'Do you have any existing medical conditions, or are you taking any medications?',
  ],
};

function ruleBasedResponse(messages) {
  const history = messages.filter((m) => m.role !== 'system');
  const assistantCount = history.filter((m) => m.role === 'assistant').length;
  const lastPatient = [...history].reverse().find((m) => m.role === 'user')?.content?.toLowerCase() || '';
  const firstPatient = history.find((m) => m.role === 'user')?.content?.toLowerCase() || '';

  // Emergency detection
  const emergencyPhrases = [
    "can't breathe", "cannot breathe", "not breathing", "no breath",
    "chest pain", "chest tightness", "heart attack",
    "face drooping", "arm weakness", "can't speak", "slurred speech",
    "unconscious", "passed out", "not waking",
    "bleeding heavily", "won't stop bleeding",
    "seizure", "fitting", "convuls",
  ];
  if (emergencyPhrases.some((p) => lastPatient.includes(p))) {
    return {
      content: 'EMERGENCY: Based on what you have described, you need urgent medical attention right now. Please call emergency services — 999, 112, or your local emergency number — or get to your nearest emergency department immediately. Do not wait for a remote appointment.',
      done: false,
    };
  }

  // Opening message
  if (assistantCount === 0) {
    return {
      content: "Hello, I'm here to help you get ready for your consultation. What has brought you in today?",
      done: false,
    };
  }

  // Detect symptom type from first patient message
  const category = detectSymptom(firstPatient || lastPatient);
  const questions = SYMPTOM_QUESTIONS[category] || SYMPTOM_QUESTIONS.general;

  // We've already asked the opening + questions array
  const qIndex = assistantCount - 1;

  if (qIndex < questions.length) {
    return { content: questions[qIndex], done: false };
  }

  // Build summary
  const patientAnswers = history
    .filter((m) => m.role === 'user')
    .map((m, i) => `${i === 0 ? 'Main complaint' : 'Follow-up'}: ${m.content}`)
    .join('\n');

  return {
    content: `Thank you for sharing all of that with me. I have everything I need to prepare your doctor.\n\nSUMMARY:\nChief complaint: ${history.find((m) => m.role === 'user')?.content || 'As described'}\nKey findings: ${patientAnswers.slice(0, 300)}\nTriage level: routine\n\nYour doctor will review this before your consultation begins. You can now continue to book your appointment.`,
    done: true,
  };
}

// ─── Routes ──────────────────────────────────────────────────────────────────

router.post('/triage', auth, async (req, res) => {
  try {
    const { messages } = req.body;
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages array required' });

    const client = getClient();

    if (!client) {
      const { content, done } = ruleBasedResponse(messages);
      return res.json({ reply: content, done });
    }

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      max_tokens: 320,
      temperature: 0.4,
    });

    const reply = completion.choices[0].message.content;
    const done = reply.includes('SUMMARY:');
    res.json({ reply, done });
  } catch (err) {
    console.error('AI triage error:', err.message);
    const { content, done } = ruleBasedResponse(req.body.messages || []);
    res.json({ reply: content, done });
  }
});

router.post('/summarize', auth, async (req, res) => {
  try {
    const { messages } = req.body;
    const client = getClient();

    if (!client) {
      const userMessages = messages.filter((m) => m.role === 'user');
      const chiefComplaint = userMessages[0]?.content || 'Not specified';
      const symptoms = userMessages.map((m) => m.content).join('. ');
      return res.json({
        chiefComplaint,
        duration: '',
        character: '',
        symptoms,
        associatedSymptoms: '',
        relevantHistory: '',
        redFlags: '',
        triageLevel: 'routine',
        summary: `Patient presents with: ${chiefComplaint}. ${symptoms.slice(0, 200)}`,
      });
    }

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'Extract a structured medical triage summary from this patient conversation. Return JSON with these fields: chiefComplaint (string), duration (string), character (description of the symptom quality), symptoms (string), associatedSymptoms (string), aggravatingFactors (string), relievingFactors (string), impactOnLife (string), relevantHistory (string), redFlags (string or empty), triageLevel ("routine" or "urgent" or "emergency"), summary (2–3 sentence plain English summary written for a doctor, describing the clinical picture). Do NOT include any numeric severity score.',
        },
        ...messages,
      ],
      response_format: { type: 'json_object' },
      max_tokens: 600,
    });

    const data = JSON.parse(completion.choices[0].message.content);
    // Ensure no numeric severity leaks through
    delete data.severity;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
