# 🏥 Telemedicine

Remote healthcare platform built for Africa — works on 2G, degrades gracefully, available in 6 languages.

---

## Features

- 📹 **Video → Voice → Text** auto-degradation based on signal quality
- 📵 **Offline-first** — messages queue locally (IndexedDB) and sync when back online
- 🌍 **6 languages** — English, Kiswahili, Français, Hausa, Yorùbá, አማርኛ
- 🔐 **Phone + OTP login** — no password to forget
- 🩺 **Credential verification** — doctors/nurses upload proof, admin approves
- 📋 **Full patient history** visible during consultations
- 💊 **Prescriptions** generated and downloadable as PDF
- 📱 **PWA** — installable on Android, works like a native app

---

## Quick Start

### 1. Backend

```bash
cd backend
cp .env.example .env        # edit with your values
npm install
npm run dev
```

The backend runs on **http://localhost:5000**

> **No PostgreSQL?** It auto-falls back to SQLite — no setup needed for local dev.

### 2. Frontend

```bash
cd frontend
npm install
npm start
```

The app opens at **http://localhost:3000**

---

## First Run

1. Open the app → choose your language
2. Enter your phone number → an OTP is printed to the **backend console** (dev mode)
3. Enter the OTP
4. Set your name and role:
   - **Patient** → goes straight in
   - **Doctor/Nurse/Health Worker** → upload a credential photo, then wait for admin approval

### Create an Admin

In the backend console / SQLite browser, set a user's `role` to `admin` manually, or add a seed script.

---

## Project Structure

```
Project-205/
├── backend/
│   ├── index.js              # Entry point
│   └── src/
│       ├── models/           # Sequelize models
│       ├── routes/           # auth, consultations, prescriptions, admin
│       ├── middleware/        # JWT auth, role check
│       └── utils/            # Socket.IO handler
└── frontend/
    └── src/
        ├── pages/            # Login, Dashboard, ConsultRoom, AdminPanel, PatientHistory
        ├── components/       # PrescriptionForm
        ├── hooks/            # useConnectionQuality
        ├── services/         # offline (IndexedDB), pdf (jsPDF)
        ├── context/          # AuthContext
        └── i18n/             # All 6 language translations
```

---

## Environment Variables (backend/.env)

| Variable | Description |
|---|---|
| `PORT` | Backend port (default 5000) |
| `DATABASE_URL` | PostgreSQL URL — omit to use SQLite |
| `JWT_SECRET` | Secret for signing JWTs |
| `AT_API_KEY` | Africa's Talking API key (optional — dev logs OTP to console) |
| `AT_USERNAME` | Africa's Talking username |
| `CLIENT_URL` | Frontend URL for CORS |

---

## Connection Degradation Logic

| Signal (RTT) | Mode |
|---|---|
| < 500 ms | 📹 Video call (WebRTC) |
| 500 ms – 2 s | 📞 Voice only |
| > 2 s or offline | 💬 Text chat |

Checked every 10 seconds. Both sides adapt independently and notify each other.

---

## SMS OTP (Africa)

Set `AT_API_KEY` and `AT_USERNAME` in `.env`. Without them, the OTP is printed to the backend console — perfect for development.
