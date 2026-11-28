const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');

// Use OpenAI if key set, otherwise use a smart rule-based fallback
function getClient() {
  if (process.env.OPENAI_API_KEY) {
    const OpenAI = require('openai');
    return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return null;
}

const SYSTEM_PROMPT = `You are a compassionate AI medical assistant for a telemedicine platform used in Africa. 
Your job is to have a friendly, clear conversation with a patient to understand their symptoms BEFORE they see a doctor.

Rules:
- Ask ONE question at a time. Never ask multiple questions in a single message.
- Start by asking what brings them in today.
- Based on their answer, ask intelligent follow-up questions: location of pain, duration, severity (1-10), what makes it better or worse, associated symptoms, relevant medical history for that specific complaint.
- Adapt your questions entirely to what they tell you. If they say headache, ask about headache-specific things (location, type of pain, vision changes, neck stiffness, fever). If they say chest pain, ask about radiating pain, breathlessness, sweating.
- After 6-10 exchanges, produce a structured summary starting exactly with "SUMMARY:" on a new line, then list: Chief complaint, Symptom duration, Severity, Key findings, Red flags (if any), Suggested triage level (routine/urgent/emergency).
- Keep language simple and warm. This platform is for all literacy levels.
- Never diagnose. Never prescribe. Always remind the patient the doctor will review everything.
- If the patient describes emergency symptoms (severe chest pain, difficulty breathing, signs of stroke, heavy bleeding), immediately output "EMERGENCY:" followed by brief instructions to seek immediate care.`;

// Rule-based fallback when no OpenAI key
function ruleBasedResponse(messages) {
  const history = messages.filter((m) => m.role !== 'system');
  const count = history.filter((m) => m.role === 'assistant').length;
  const lastPatient = [...history].reverse().find((m) => m.role === 'user')?.content?.toLowerCase() || '';

  // Emergency keywords
  const emergencyWords = ['can\'t breathe', 'cannot breathe', 'chest pain', 'heart attack', 'stroke', 'unconscious', 'bleeding heavily', 'severe chest'];
  if (emergencyWords.some((w) => lastPatient.includes(w))) {
    return { content: 'EMERGENCY: Your symptoms sound serious. Please call emergency services (999 / 112) or go to your nearest emergency room immediately. Do not wait.', done: false };
  }

  if (count === 0) return { content: 'Hello, I\'m here to help gather some information before your doctor consultation. What is the main reason you\'re seeking care today?', done: false };

  const q = [
    'How long have you been experiencing this?',
    'On a scale of 1 to 10, how would you rate the severity — where 1 is barely noticeable and 10 is the worst you\'ve felt?',
    'Where exactly do you feel it? Can you describe the sensation — is it sharp, dull, burning, or pressure?',
    'Does anything make it better or worse?',
    'Do you have any other symptoms alongside this, such as fever, nausea, fatigue, or changes in appetite?',
    'Do you have any existing medical conditions or are you currently taking any medications?',
  ];

  if (count < q.length) return { content: q[count], done: false };

  // Build summary from conversation
  const patientMessages = history.filter((m) => m.role === 'user').map((m) => m.content).join('. ');
  return {
    content: `Thank you for sharing all of that. Here is a summary that will be sent to your doctor:\n\nSUMMARY:\nChief complaint: ${history[1]?.content || 'As described'}\nKey findings: ${patientMessages.slice(0, 200)}\nTriage level: routine\n\nYour doctor will review this before the consultation. You can now proceed to book your appointment.`,
    done: true,
  };
}

// POST /ai/triage — stateless: send full conversation history each time
router.post('/triage', auth, async (req, res) => {
  try {
    const { messages } = req.body; // [{role: 'user'|'assistant', content: '...'}]
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages array required' });

    const client = getClient();

    if (!client) {
      // Fallback: rule-based
      const { content, done } = ruleBasedResponse(messages);
      return res.json({ reply: content, done });
    }

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      max_tokens: 300,
      temperature: 0.5,
    });

    const reply = completion.choices[0].message.content;
    const done = reply.includes('SUMMARY:');
    res.json({ reply, done });
  } catch (err) {
    console.error('AI error:', err.message);
    // Graceful fallback if OpenAI call fails
    const { content, done } = ruleBasedResponse(req.body.messages || []);
    res.json({ reply: content, done });
  }
});

// POST /ai/summarize — extract structured summary from completed conversation
router.post('/summarize', auth, async (req, res) => {
  try {
    const { messages } = req.body;
    const client = getClient();

    if (!client) {
      const patientText = messages.filter((m) => m.role === 'user').map((m) => m.content).join(' | ');
      return res.json({
        chiefComplaint: messages[0]?.content || 'Not specified',
        symptoms: patientText,
        triageLevel: 'routine',
        redFlags: '',
        summary: patientText,
      });
    }

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'Extract a structured medical triage summary from this patient conversation. Return JSON with fields: chiefComplaint, duration, severity (1-10), symptoms, associatedSymptoms, relevantHistory, redFlags, triageLevel (routine/urgent/emergency), summary (2-3 sentence plain English summary for the doctor).' },
        ...messages,
      ],
      response_format: { type: 'json_object' },
      max_tokens: 500,
    });

    const data = JSON.parse(completion.choices[0].message.content);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
