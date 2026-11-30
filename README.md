
# Project Iris

<img width="1304" height="740" alt="Screenshot 2026-11-28 at 21 21 02" src="https://github.com/user-attachments/assets/cc2d9ddd-3e96-4f1e-b465-10c10e2f36af" />
# Care that starts with an answer

Most health worries do not need an appointment. They need a straight answer
today. So Iris inverts the usual telemedicine shape: a patient does not browse
doctors and does not pick a slot. They describe the problem, a clinical AI
agent resolves what it safely can, and a clinician is brought in only when one
is genuinely needed, and the clinician offers the call, not the other way
round.

Built for weak signals, degrades gracefully, available in 7 languages.

<img width="791" height="468" alt="Screenshot 2026-11-28 at 21 20 40" src="https://github.com/user-attachments/assets/78ae8130-3c13-411e-830f-1b2339c93ee4" />

---

## The three rules the product is built on
<img width="1304" height="745" alt="Screenshot 2026-11-28 at 21 21 57" src="https://github.com/user-attachments/assets/16a26d16-d7be-4cf4-a39b-e70e4926276b" />

**1. Access runs one way.** Clinicians see lists of patients. Patients never
see lists of clinicians, cannot read another patient's record, and cannot book
a slot. Enforced server-side in `src/middleware/auth.js` and covered by
`backend/test/access-control.test.js`.

**2. The agent resolves before it escalates, and shows its working.** Iris is
not a form that collects symptoms for a doctor to read. Its job is to close
the issue: what to do, what to expect, and the exact signs that mean come
back. When it says a doctor is not needed it has to prove that, so it states
which serious causes it considered and what rules each one out, quoting the
patient's own words where they ruled something out themselves. Every piece of
advice carries why it works and what it is based on.

**3. Calls are offered, never requested.** A clinician proposes a time. The
patient's only two moves are accept and decline, and a decline is answered
automatically with the clinician's next free slot, in a different part of the
week, up to four times before a human takes over.

---

## If the page will not load

Port 3000 is shared by every JavaScript project on a machine, so the browser
may be holding a stale service worker or an HTTPS upgrade for that origin and
refusing to load anything. That looks exactly like the app being broken.

```bash
cd frontend
npm run build && npm run serve    # http://localhost:4173, a clean origin
```

Checks, in order:

1. Type `http://` explicitly. Chrome upgrades `localhost:3000` to HTTPS and
   the dev server has no TLS, which gives "This site can't be reached".
2. Try `http://localhost:4173` from `npm run serve` above. A different port is
   a different origin, so no cached worker and no upgrade history.
3. Try a private window, which ignores both.
4. From a phone on the same wifi, use the machine's LAN address rather than
   localhost, e.g. `http://192.168.x.x:4173`.

The backend accepts any loopback or private-network origin in development, so
a build served from any port still reaches the API. In production it is pinned
to `CLIENT_URL` and nothing else.

### If the backend will not start

If `npm start` reports a SQLite sync error after an upgrade, stop the server
and re-run `node seed.js` once — SQLite cannot alter a table that other tables
reference, so the demo database is rebuilt rather than migrated.

---

## Demo accounts
<img width="1306" height="736" alt="Screenshot 2026-11-28 at 21 24 36" src="https://github.com/user-attachments/assets/42aad9a9-8ece-404e-af96-d76ad0af60b4" />

Enter the phone number and tap **Continue**, no code needed. Every account
has history behind it. `node seed.js` prints this list with live counts.

### **Patients**

| Name           | Phone           | What their account shows                                                                                                                                                        |
| -------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| James Mwangi   | `+254712000001` | Extensive medical history: hypertension, Type 2 diabetes, repeat prescriptions, HbA1c and lipid results, and bills. **A call offer is waiting**, and Iris has escalated a case. |
| Ngozi Obi      | `+234812000002` | **Has already declined a call**, so the automatic re-proposal is visible. Asthma is becoming less controlled. Cardiology referral and ECG report.                               |
| Amara Diallo   | `+224622000003` | Speaks French. Disc herniation with sciatica, physiotherapy referral, and MRI report.                                                                                           |
| Kebede Alemu   | `+251912000004` | Speaks Amharic. Recent, short episode of acute tonsillitis with a throat swab result.                                                                                           |
| Grace Achieng  | `+254733000005` | Speaks Swahili. Antenatal care at 26 weeks, growth scan, glucose tolerance test, and danger-sign counselling.                                                                   |
| Tunde Bakare   | `+234805000006` | Speaks Yorùbá. Psoriasis managed through photo reviews, with a hospital referral.                                                                                               |
| Sibongile Dube | `+27815000007`  | Anxiety and migraine, GAD-7 scores, and mental-health notes.                                                                                                                    |
| Moussa Traoré  | `+22376000008`  | Speaks French. COPD, spirometry, chest X-ray, rescue pack, and pulmonary rehabilitation referral.                                                                               |
| Hawa Sesay     | `+23276000009`  | A child's account managed by her mother. **Highest priority in every doctor's queue.** Four-year-old with fever and a new rash during a measles resurgence.                     |
| Chipo Banda    | `+260977000010` | Hypothyroidism, with medication dosage adjusted following a blood test.                                                                                                         |

### Doctors and staff
<img width="1305" height="740" alt="Screenshot 2026-11-28 at 21 34 28" src="https://github.com/user-attachments/assets/e8ea924a-e34f-4071-aea7-f1edba9619da" />

| Name | Phone | What they see |
|---|---|---|
| Dr. Amina Hassan | `+254700000001` | General practice, the fullest clinic list, and a ranked queue with a high-priority child at the top |
| Dr. Kwame Mensah | `+233200000002` | Cardiology, has the live call waiting |
| Fatima Ibrahim | `+234800000003` | Paediatric nurse |
| Dr. Thandiwe Nkosi | `+27820000004` | Obstetrics & gynaecology |
| Dr. Samuel Okeke | `+234810000005` | Dermatology |
| Dr. Yonas Tesfaye | `+251911000006` | Psychiatry |
| Dr. Lerato Molefe | `+27830000007` | *Awaiting approval*, sits in the admin queue |
| Joseph Kamau | `+254722000008` | *Awaiting approval*, community health worker |

### Admin

`+254700000099`, 2 credential approvals waiting.

---

## Safety: when the agent must not answer

A patient wrote **"I have stomach pain and I was bleeding"**. The agent replied
*"No doctor needed for this one"*, gave antacid advice, and stated in its
reasoning that *"nothing you have described points to a bleed in the gut"*.

Three causes, and the third is the real one:

1. The red-flag pattern for bleeding required a qualifier: `bleeding heavily`,
   `won't stop bleeding`. A plain "I am bleeding" matched nothing.
2. The escalation check searched for the substring `blood`. The word
   `bleeding` does not contain it, so that missed too.
3. **Resolution was the fall-through.** A conversation ended in self-care
   advice unless something tripped a keyword, which made every gap in the
   keyword list a patient told they did not need a doctor.

### Resolution now needs permission

`backend/src/services/safety.js` sits in front of every resolution and the
default answer is no. Fourteen concept classes forbid self-care outright,
however mildly they are phrased: bleeding, chest symptoms, breathing
difficulty, loss of consciousness, a new neurological deficit, pregnancy, an
infant under three months, risk of self-harm, severe or worst-ever pain,
alarm features, inability to stay hydrated, significant injury,
immunosuppression, and persistent fever.

The asymmetry is deliberate and stated in the code: a false escalation costs a
clinician ten minutes, a false closure can kill. So the gate is tuned for
sensitivity and will refuse cases a doctor would have been happy to close.
Unqualified bleeding is refused with no qualifier required, which also blocks
a nosebleed that has already stopped. That cost is accepted.

### Concepts, not keywords

`backend/src/services/concepts.js` matches meaning rather than text. A concept
is a set of word stems and a set of exclusions, so `bleed`, `bled`, `bleeding`,
`blood`, `bloody` and `haemorrhage` are one idea, while `blood pressure`,
`blood sugar`, `blood test` and `blood thinners` are not bleeding at all.

Two further classes of wording had to be handled, both found by tests:

- **Inflections.** "thinking of **ending** my life" did not match the phrase
  `end my life`.
- **Negative-polarity symptoms.** "**no feeling** down my left side" and
  "**cannot keep** water down" are findings expressed with a negative word,
  and the negation layer was cancelling them. Those are matched raw.

### Nothing closes on the agent's own word

`backend/src/services/verify.js` re-examines every proposed resolution before
the patient sees it. The reviewer gets the patient's words and the proposed
advice, and deliberately **not** the agent's reasoning, so it judges the case
rather than agreeing with a colleague. It is asked one narrow question, told to
veto on any doubt, and given the same asymmetry in writing.

It **fails closed**. No key, a timeout, an error, a malformed answer, or a
clearance returned at low confidence all mean not cleared. "Probably fine" does
not close a case, and nothing is ever closed because a check could not run.

| `source` in the verdict | What actually ran |
|---|---|
| `safety-gate` | refused locally before any model was consulted |
| `web-search` | a live search of current guidance (needs a search-capable key and model) |
| `model` | an independent second opinion, no browsing |
| `offline-rules` | local concept and red-flag rules, and it says so rather than implying a second opinion |
| `unavailable` | the check could not run, so the case was escalated |

The verdict is stored on the care request and shown in the clinician's brief,
including the advice the patient was *nearly* given.

**What this does not do:** the gate is a floor, not a ceiling. A pattern list
will always have gaps, which is exactly why the independent check exists and
why it refuses by default. Ranking between two serious cases is also
approximate: bleeding scores 28 points as a concept, and the clinician sees
every contributing reason rather than a bare number.

---

## Why the answers are not scripted

The first version of the agent recited a fixed array of bullet points. Every
patient with a headache received byte-identical text, a patient coming back a
second time got the same answer that had already failed them, and nothing
stated what any of it was based on. Three things fix that.

**It shows its working.** A resolution opens with the ruling-out: the serious
causes considered, and what excludes each. Where the patient denied a red flag
themselves, their denial is quoted back, because a documented negative is the
strongest evidence a remote consultation can produce. Where a feature was
never raised, it says that instead, and does not pretend it was denied.

```
Here is my reasoning, so you can judge it yourself:
- You told me the joint is not hot. That is what rules out a joint
  infection, where the joint is hot and red and you feel feverish with it.
- Nothing you have described points to a fracture, where you cannot bear
  weight at all, or the joint looks the wrong shape.
```

**Every claim carries its basis.** `backend/src/services/evidence.js` holds the
advice as data: what to do, why it works, how good the evidence actually is,
and where it comes from.

| Honesty rule | How it is enforced |
|---|---|
| A guideline is named only where it was checked against the published source | `source.verified`, asserted in `test/evidence.test.js` |
| An unverified item may not cite a guideline number | the same test rejects `NG`, `CG` and `CD` numbers on anything unverified |
| Weak evidence says it is weak | `strength: 'low'` plus a caveat, as with ice for a sprain |
| Evidence that does not transfer says so | the otitis media review is flagged as drawn from high-income settings |

Verified citations currently in the base: NICE [NG59](https://www.nice.org.uk/guidance/ng59)
(stay active for back pain; bed rest specifically not recommended), NICE
[NG143](https://www.nice.org.uk/guidance/ng143) (fever in under-5s, the
traffic-light system, non-blanching rash as a red feature), Cochrane
[CD007094](https://www.cochrane.org/evidence/CD007094/honey-acute-cough-children)
(honey for acute cough), Cochrane
[CD000219](https://www.cochrane.org/CD000219/ARI_antibiotics-acute-otitis-media-children)
(antibiotics for otitis media: about 60% of children improve within 24 hours
regardless), and [WHO/UNICEF low-osmolarity ORS](https://www.who.int/publications/i/item/the-treatment-of-diarrhoea).
Everything else is described truthfully as pharmacology, physiology or standard
practice, with no citation invented to dress it up.

**It never repeats itself.** `backend/src/services/compose.js` builds each
resolution rather than printing one:

- the patient's own account is reflected back, in reported speech
- the advice is filtered against what they actually said, so screen-break
  advice never reaches someone who never mentioned a screen
- the phrasing is chosen from a seed derived from the care request, stable
  within one conversation and different between patients
- anything this patient has already been told is excluded, and if there is
  nothing new left to safely offer, that is itself a reason to escalate
- the same problem returning after advice escalates, because recurrence needs
  a cause found rather than the same suggestions a second time

Across 200 patients with an identical complaint the suite requires more than
150 distinct resolutions.

---

## How the patient flow works

```
         "I have had a headache for three days…"
                          │
                   ┌──────▼──────┐
                   │  Iris agent │  listens, asks only what changes the advice
                   └──────┬──────┘
          ┌───────────────┼────────────────┐
          ▼               ▼                ▼
      RESOLVED        ESCALATE         EMERGENCY
   a plan for today   to a doctor    seek care now
   (most cases)       with the       + a doctor is
                      transcript     alerted
                          │
                   ┌──────▼──────────────────────┐
                   │  ranked clinical queue      │  highest need first
                   └──────┬──────────────────────┘
                          ▼
                 doctor offers a call
                          │
                 ┌────────┴────────┐
            "That works"       "Not then"
                 │                 │
            appointment      new time sent
                             automatically
```

---

## Priority: how the queue is ordered

A doctor's list reads top to bottom. Every case is scored out of 100 by
`backend/src/services/priority.js`, and every point carries a reason the
clinician can read:

| Input | Up to | What it looks at |
|---|---|---|
| Red flags | 45 | Stroke signs, cardiac pain, breathing failure, bleeding, seizure, non-blanching rash, suicidal ideation |
| World signals | 30 | What is actually circulating, see below |
| Agent triage | 20 | What Iris concluded |
| Vitals | 20 | Latest readings outside safe range |
| Vulnerability | 14 | Age, pregnancy, comorbidity load |
| Waiting | 10 | Nothing should sit unanswered |

Bands: **critical** ≥ 60 · **high** ≥ 38 · **medium** ≥ 18 · **low** below that.

### It knows what is going round

`backend/src/services/worldHealth.js` keeps a current picture of outbreaks and
seasonal surges and folds it into every score, so a fever during a dengue
surge outranks a fever on a quiet week. With `OPENAI_API_KEY` set it
researches live, every six hours. Without one it falls back to a real
month-and-region epidemiological baseline, malaria transmission peaks,
meningitis-belt dry season, cholera activity, measles resurgence, so the
feature works with no keys at all.

### "No chest pain" is not chest pain

Ruling a symptom out is the single most common thing said in a triage
transcript, and matching bare keywords put the calmest patient at the top of
the queue. `services/negation.js` reads the clause around every match, and
`services/redflags.js` holds one pattern library shared by the agent and the
queue, so "my face has started drooping" is caught as readily as "face
drooping", and "no chest pain, no weakness" scores zero.

---

## Design

**Iris**, one signature hue, and a small deliberate set of clinical tones.

The product used to be pure greyscale, which meant priority had to be spelled
out in words. Iris keeps the calm, low-contrast feel and adds colour only
where it carries clinical meaning:

| Token | Used for |
|---|---|
| **Iris** `#5b63f5` | Every action, and the medium band. An indigo-periwinkle, deliberately not the teal every other health app reaches for |
| **Critical** `#d6455d` | Red flags, failing vitals, emergencies |
| **High** `#dc8625` | Needs attention today |
| **Steady** `#17a47c` | Resolved, normal, confirmed |
| **Indigo ink** `#191d33` | Text and dark surfaces, never flat black |

Nothing outside priority, vitals and status is allowed to use a clinical tone,
which is what stops the interface becoming a wall of traffic lights.

Tokens live in **`frontend/src/theme.js`**; global styles and animations in
**`frontend/src/index.css`**. Change those two files and the whole product
follows.

### The ad
<img width="752" height="563" alt="Screenshot 2026-11-28 at 21 36 11" src="https://github.com/user-attachments/assets/bdee0993-f74e-495d-8a7f-8d1ea71f28f6" />


**`frontend/src/components/DemoAd.js`** is a fifty-second narrated spot that
plays in the page rather than loading a video file. Each scene is built from
the same components as the product, and the narration is read live by the best
speech voice the viewer's browser has installed, Apple's Siri and Enhanced
voices, Microsoft's Natural neural voices, Google's remote voices. All free,
nothing to host, and not the flat synthesiser everyone recognises as a robot.
`frontend/src/services/voice.js` ranks what is installed, avoids the novelty
voices, and reads sentence by sentence so it sounds measured rather than
breathless. Captions are on by default.

Watch it from the front page, or from **Watch the ad** in the top bar.

### Not being cut off

The old agent set `continuous = false` on speech recognition, which ends
recognition at the first pause, so a patient drawing breath mid-sentence was
treated as a patient who had finished. `services/voice.js` now keeps the
microphone open through pauses, shows a live transcript so you can see you are
being heard, and submits only after a three-second silence plus a visible
countdown with **I have not finished** on it. While Iris is speaking there is
always a **Let me speak** control that stops it mid-sentence.

### Kept deliberately simple

- One screen answers one question. The patient home shows *your next
  appointment* and three shortcuts, nothing else.
- Every button says what it does. No icon-only controls during a call.
- The join button only lights up 15 minutes before the appointment, and says
  why when it is dark.
- Plain language over clinical phrasing: *"Your signal dropped, so the picture
  was turned off to keep the call going."*

---

## How a call degrades

| Signal (round trip) | Mode |
|---|---|
| under 500 ms | Video |
| 500 ms, 2 s | Voice only |
| over 2 s, or offline | Text chat |

Checked every 10 seconds. Both sides adapt independently and tell each other.
Messages written offline queue in IndexedDB and send on reconnection.

---

## Project structure

```
Project-205/
├── backend/
│   ├── index.js              # HTTP server + socket + boot (port 5001)
│   ├── seed.js               # the demo world
│   ├── test/                 # node --test
│   │   ├── access-control.test.js   # the one-way access rules
│   │   └── agent.test.js            # the agent resolves before it escalates
│   └── src/
│       ├── app.js            # the express app, no listener  ← importable by tests
│       ├── models/           # Sequelize models
│       ├── routes/
│       │   ├── care.js       # care requests, the patient's only way in
│       │   ├── calls.js      # clinician offers, patient answers
│       │   ├── ai.js         # the Iris agent + offline self-care knowledge base
│       │   ├── doctors.js    # /me/patients, the ranked patient list
│       │   └── …             # auth, appointments, consultations, prescriptions, admin
│       ├── services/
│       │   ├── priority.js     # the 0 to 100 score and its reasons
│       │   ├── worldHealth.js  # what is circulating, live or baseline
│       │   ├── redflags.js     # one pattern library, shared
│       │   └── negation.js     # "no chest pain" is not chest pain
│       ├── middleware/       # JWT auth + the role guards
│       └── utils/            # Socket.IO handler + emit()
└── frontend/
    └── src/
        ├── theme.js          # Iris tokens  ← start here for styling
        ├── index.css         # globals, animations
        ├── pages/
        │   ├── Landing.js    # the front page
        │   ├── demo/         # the example video and phone calls
        │   ├── patient/      # Care (the front door), dashboard, records, payments
        │   └── doctor/       # Patients (the ranked list), dashboard, availability
        ├── components/
        │   ├── IrisAgent.js  # the conversation, does not interrupt
        │   ├── DemoAd.js     # the narrated spot
        │   ├── CallOffers.js # accept / decline, and the automatic new time
        │   └── Logo.js, Card.js, forms
        ├── services/
        │   ├── voice.js      # voice selection, speaking, patient listening
        │   └── offline (IndexedDB), pdf (jsPDF)
        └── i18n/             # all 7 languages
```

### API, in brief

| Route | Who | What |
|---|---|---|
| `POST /api/care-requests` | patient | Leave a complaint. The front door. |
| `PATCH /api/care-requests/:id` | patient (own) | The agent conversation and its outcome |
| `GET /api/care-requests/queue` | clinician | The ranked queue, `?q=` `?band=` |
| `GET /api/care-requests/:id/brief` | clinician | Transcript + reasoning + full history, one request |
| `GET /api/doctors/me/patients` | clinician | The patient list, `?q=` `?band=` `?scope=` |
| `GET /api/doctors` | **clinician only** | The clinician directory. 403 for a patient. |
| `POST /api/calls` | **clinician only** | Offer a call. No patient equivalent exists. |
| `PATCH /api/calls/:id/accept` | patient | Writes the appointment |
| `PATCH /api/calls/:id/decline` | patient | Returns the replacement offer |
| `POST /api/ai/agent` | both | The agent turn, `{ reply, phase, resolved, escalate }` |
| `GET /api/ai/signals` | both | What is currently circulating |

---

## Deployment

For the full Railway + Vercel walkthrough, including the free-tier tradeoff,
hosted Postgres, persistent uploads, CORS, seeding, and verification, see
[`DEPLOYMENT.md`](DEPLOYMENT.md).

## Environment variables (`backend/.env`)

| Variable | Description |
|---|---|
| `PORT` | Backend port, **5001** locally; hosted platforms inject their own |
| `NODE_ENV` | Set to `production` on the host; CORS then accepts only `CLIENT_URL` |
| `DATABASE_URL` | PostgreSQL URL. Leave unset for SQLite |
| `DB_SSL` | `true` for hosted Postgres providers that require TLS |
| `JWT_SECRET` | Secret for signing JWTs. Never leave unset in production |
| `JWT_EXPIRES_IN` | Token lifetime, defaults to `7d` |
| `AT_API_KEY` / `AT_USERNAME` | Africa's Talking, for real SMS. Without them the code is logged to the console |
| `CLIENT_URL` | Frontend origin, for CORS. No trailing slash |
| `OPENAI_API_KEY` | Optional. Powers the Iris agent and the live world-health research. Without it both fall back to the built-in knowledge base and epidemiological baseline, everything still works |
| `SQLITE_PATH` | Optional. Points SQLite at a different file; the test suite uses it for a throwaway database |
| `UPLOAD_DIR` | Upload directory. Point at a persistent volume in production |
| `MAX_FILE_SIZE` | Upload size limit in bytes, defaults to 10 MB |

The frontend reads `REACT_APP_API_URL`, `REACT_APP_SOCKET_URL`, and
`REACT_APP_BACKEND_ORIGIN` from `frontend/.env`. See `frontend/.env.example`.
These are baked into the static bundle at build time, so a fresh build is
required after changing them.

---

## Tests

A few of them exist because they caught something:

- `"My ankle is swollen and sore"` once matched `/sore/` in the skin branch
  and the agent advised the patient to change their washing powder. The
  category matcher is now scored, and generic words pick nothing on their own.
- Declining 08:00 once produced an offer of 08:30. Each refusal now moves into
  a different part of the week.
- `"No chest pain"` once scored 45 points as a cardiac event and put the
  calmest patient at the top of the queue.
- `"No trouble breathing"` routed a patient into the breathing playbook, which
  escalates on sight, so volunteering that their breathing was fine got them
  sent to a doctor for saying so.
- `"My neck is not stiff"` read as a positive finding for meningitis, because
  the pattern matched the whole phrase and the negation sat inside the match.
  Fixing that could not be allowed to cancel `"the rash does not fade"`, a red
  flag whose own wording contains a negation.
- Two patients with the same complaint got identical advice, because the
  phrasing hash finished on a multiply and a small modulo read only its low
  bits.
- `"I was bleeding"` was closed with antacid advice and the words "No doctor
  needed for this one", because the bleeding pattern wanted the word
  "heavily". `test/safety.test.js` opens with that exact input.
- `"burning in my upper stomach"` then matched `burn` in the injury concept
  and sent a reflux patient to a doctor as a burns case. A gate that refuses
  everything is safe and useless, so the suite asserts both directions:
  seven cases that must escalate, seven that must still be helped directly.
