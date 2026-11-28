# Telemedicine

Remote healthcare built for Africa — works on a weak signal, degrades
gracefully, available in 6 languages.

---

## Quick start

```bash
# 1. Backend
cd backend
npm install
node seed.js        # builds the demo world (safe to re-run)
npm run dev         # → http://localhost:5001

# 2. Frontend — in a second terminal
cd frontend
npm install
npm start           # → http://localhost:3000
```

No PostgreSQL needed: it falls back to SQLite automatically.

---

## Seeing it without signing in

Open **http://localhost:3000/demo** — or tap *"See an example call"* on the
sign-in screen.

Two walkthroughs run with no account, no second device, no camera and no
microphone. The other person is scripted, so the screens can be demonstrated
to anyone, anywhere:

| | What it shows |
|---|---|
| **`/demo/video`** | Video consultation — self-view, live captions, mute and camera controls, chat panel, and the automatic drop to voice when the signal weakens |
| **`/demo/phone`** | Phone consultation — voice waveform, speaker and mute, the same chat panel |

Both ring, connect, run a real conversation, then show the end-of-call screen.

---

## Demo accounts

Enter the phone number and tap **Continue** — no code needed. Every account
has history behind it. `node seed.js` prints this list with live counts.

### Patients

| Name | Phone | What their account shows |
|---|---|---|
| James Mwangi | `+254712000001` | Deepest history — hypertension + Type 2 diabetes, repeat prescriptions, HbA1c and lipid results, paid and pending bills |
| Ngozi Obi | `+234812000002` | **A call already in progress.** Asthma + suspected atrial fibrillation, cardiology referral letter, ECG report |
| Amara Diallo | `+224622000003` | French. Disc herniation with sciatica, physiotherapy referral, MRI report |
| Kebede Alemu | `+251912000004` | Amharic. Acute tonsillitis — short, recent episode with a throat swab result |
| Grace Achieng | `+254733000005` | Swahili. Antenatal care at 26 weeks — growth scan, glucose tolerance test, danger-sign counselling |
| Tunde Bakare | `+234805000006` | Yorùbá. Psoriasis managed by photo review, hospital referral |
| Sibongile Dube | `+27815000007` | Anxiety + migraine — GAD-7 scores, mental-health notes |
| Moussa Traoré | `+22376000008` | French. COPD — spirometry, chest X-ray, rescue pack, rehab referral |
| Hawa Sesay | `+23276000009` | A child's account held by her mother — paediatric asthma, spacer technique |
| Chipo Banda | `+260977000010` | Hypothyroidism — dose adjusted on a blood result |

### Doctors and staff

| Name | Phone | What they see |
|---|---|---|
| Dr. Amina Hassan | `+254700000001` | General practice — the fullest clinic list |
| Dr. Kwame Mensah | `+233200000002` | Cardiology — has the live call waiting |
| Fatima Ibrahim | `+234800000003` | Paediatric nurse |
| Dr. Thandiwe Nkosi | `+27820000004` | Obstetrics & gynaecology |
| Dr. Samuel Okeke | `+234810000005` | Dermatology |
| Dr. Yonas Tesfaye | `+251911000006` | Psychiatry |
| Dr. Lerato Molefe | `+27830000007` | *Awaiting approval* — sits in the admin queue |
| Joseph Kamau | `+254722000008` | *Awaiting approval* — community health worker |

### Admin

`+254700000099` — 2 credential approvals waiting.

---

## Design

**Monochrome.** No hues anywhere. Meaning is carried by weight, fill and
contrast instead of colour:

- **Solid black** — happening now, or needs you
- **Outlined** — scheduled, nothing to do yet
- **Soft grey** — finished or inactive

Because there is no red to warn with and no green to reassure with, urgency is
spelled out in words (an `Urgent` tag, a written notice) rather than implied by
a colour an eye might miss.

The signature is a **fade between black and white** — sign-in and splash
screens run the full ramp, dashboard heroes start black and dissolve into grey,
the sidebar darkens top to bottom, and call screens sit in a black vignette.

Tokens live in **`frontend/src/theme.js`**; global styles, fade utilities and
animations in **`frontend/src/index.css`**. Change the ramp in those two files
and the whole product follows.

### Kept deliberately simple

- One screen answers one question. The patient home shows *your next
  appointment* and three shortcuts — nothing else.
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
| 500 ms – 2 s | Voice only |
| over 2 s, or offline | Text chat |

Checked every 10 seconds. Both sides adapt independently and tell each other.
Messages written offline queue in IndexedDB and send on reconnection.

---

## Project structure

```
Project-205/
├── backend/
│   ├── index.js            # entry point (port 5001)
│   ├── seed.js             # the demo world
│   └── src/
│       ├── models/         # Sequelize models
│       ├── routes/         # auth, appointments, consultations, prescriptions, admin…
│       ├── middleware/     # JWT auth, role checks
│       └── utils/          # Socket.IO handler
└── frontend/
    └── src/
        ├── theme.js        # monochrome tokens  ← start here for styling
        ├── index.css       # globals, fades, animations
        ├── pages/
        │   ├── demo/       # the example video and phone calls
        │   ├── patient/    # dashboard, booking, records, payments, profile
        │   └── doctor/     # dashboard, availability, profile
        ├── components/     # Layout, Card, AITriage, forms
        ├── services/       # offline (IndexedDB), pdf (jsPDF)
        └── i18n/           # all 6 languages
```

---

## Environment variables (`backend/.env`)

| Variable | Description |
|---|---|
| `PORT` | Backend port — **5001** |
| `DATABASE_URL` | PostgreSQL URL. Leave unset for SQLite |
| `JWT_SECRET` | Secret for signing JWTs |
| `AT_API_KEY` / `AT_USERNAME` | Africa's Talking, for real SMS. Without them the code is logged to the console |
| `CLIENT_URL` | Frontend origin, for CORS |
| `OPENAI_API_KEY` | Optional — powers the AI triage questions |

The frontend reads `REACT_APP_API_URL` and `REACT_APP_SOCKET_URL` from
`frontend/.env`.

---

## Tests

```bash
cd frontend && npm test
```
