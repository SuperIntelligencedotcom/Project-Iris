# Deploying Project Iris fully online

This guide produces one shareable frontend URL, a hosted API with persistent
sockets, a hosted Postgres database, and persistent uploads. No user machine or
localhost process is required after deployment.

## Recommended stack

| Layer | Host | Why |
| --- | --- | --- |
| Frontend | **Vercel** | Static Create React App build, HTTPS by default |
| Backend | **Railway** | Long-running Express + Socket.IO process |
| Database | **Railway Postgres** | Already supported through `DATABASE_URL` |
| Uploads | **Railway volume** | Files survive backend redeploys |

Reviewers only open the Vercel URL. They never need to see the API URL.

### Is Railway's free tier good enough?

For this **test application**, yes, with a caveat.

Railway's current Free plan is $0/month, needs no credit card, includes $1 of
monthly usage, allows up to 3 services, provides managed databases, and gives
each service a `*.up.railway.app` HTTPS domain. Backend + Postgres fits inside
those limits.

Free services sleep after roughly 5–10 minutes of inactivity and wake on the
next request. That is fine for a reviewer clicking through a demo, but the
first request can be slow and real-time call offers may feel delayed after a
quiet period. For a public demo where calls must feel instant, upgrade the
Railway plan (currently $5/month Hobby) or use Render/Fly always-on hosting.

---

## 1. Finish the repository state first

The merge must be committed and pushed before deployment. The user performs
this step; the agent does not commit automatically.

```bash
git commit
git push
```

Confirm `git status --short --branch` is clean and has no `MERGE_HEAD`.

---

## 2. Create the hosted backend

1. Create a Railway project.
2. Add a **Node.js service** from this repository.
3. Set its **Root Directory** to `backend`.
4. Keep the detected start command:

   ```bash
   npm start
   ```

5. Add a **Postgres** service in the same Railway project.
6. Copy the Postgres connection string. Prefer the private/internal URL shown
   under the database service's **Connect** tab.

Set these backend variables on the Node service:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Leave empty; Railway injects it |
| `DATABASE_URL` | Railway Postgres connection string |
| `DB_SSL` | `false` for Railway's private URL, `true` for providers requiring TLS |
| `JWT_SECRET` | Long random secret, e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` |
| `CLIENT_URL` | `https://your-frontend.vercel.app` (no trailing slash) |
| `UPLOAD_DIR` | `/data/uploads` |
| `MAX_FILE_SIZE` | `10485760` |
| `OPENAI_API_KEY` | Optional; omit to use the tested offline agent |

`CLIENT_URL` must exactly match the final frontend origin. In production CORS
accepts only this origin. A trailing slash or a preview deployment domain will
otherwise fail every API request.

### Persistent uploads

Add a Railway volume to the backend service:

- Mount path: `/data`
- Size: at least `0.5 GB`

`UPLOAD_DIR=/data/uploads` then stores profile photos, consultation files, and
test results somewhere that survives redeploys. Without the volume those files
work until the next deploy replaces the container filesystem.

---

## 3. Deploy and verify the API

Deploy the backend service, then open:

```text
https://your-backend.up.railway.app/api/health
https://your-backend.up.railway.app/api/auth/demo-accounts
```

Expected results:

- health: `{ "status": "ok", ... }`
- demo accounts: 19 entries

If health never comes up, check the backend logs for a database connection or
schema-sync error. If a hosted provider requires TLS and `DB_SSL` is not set,
the Postgres connection will fail.

---

## 4. Seed the hosted database once

`backend/seed.js` uses `sequelize.sync({ force: true })`. It **drops and rebuilds
all tables**, so run it only once against the empty production database and
never after users have started using the app.

From your machine, using the database's public connection string:

```powershell
$env:DATABASE_URL = "postgresql://user:password@host:5432/database"
$env:DB_SSL = "true"
cd backend
node seed.js
```

Alternatively, run `node seed.js` from the Railway service console so the
private database URL is used. After seeding, `/api/auth/demo-accounts` should
return all 19 accounts.

---

## 5. Deploy the frontend to Vercel

1. Create a Vercel project from the same repository.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Create React App**.
4. Build command:

   ```bash
   npm run build
   ```

5. Output directory:

   ```text
   build
   ```

6. Add these build-time environment variables:

| Variable | Value |
| --- | --- |
| `REACT_APP_API_URL` | `https://your-backend.up.railway.app/api` |
| `REACT_APP_SOCKET_URL` | `https://your-backend.up.railway.app` |
| `REACT_APP_BACKEND_ORIGIN` | `https://your-backend.up.railway.app` |

Create React App bakes `REACT_APP_*` values into the JavaScript bundle at
**build time**. After changing any of them, trigger a fresh Vercel deployment.

`frontend/.npmrc` already contains `legacy-peer-deps=true`, so Vercel can
install the CRA/i18next dependency tree without peer conflicts.

---

## 6. End-to-end verification

Open the Vercel URL in a private/incognito window and confirm:

1. Login with `+254712000001` and OTP `123456`.
2. Start a care request; Iris replies and the offline queue works.
3. Open a clinician demo account in another browser profile.
4. Offer a call from the clinician and accept it as the patient.
5. Confirm `/consult/:roomId` loads and Socket.IO events arrive.
6. Upload a profile photo and view it from the profile page.
7. Upload a test result and open its file link.
8. Check the browser console for CORS, mixed-content, or socket errors.
9. Check the backend logs for database or filesystem errors.

All URLs in the browser should be HTTPS. A mixed-content error means one of the
three `REACT_APP_*` variables still points at HTTP or localhost.

---

## 7. Optional production hardening

Before opening this to real patients:

- Replace `sequelize.sync()` with versioned migrations.
- Replace disk uploads with S3/R2/Cloudinary for multi-instance deployments.
- Add rate limiting to `/api/auth` and `/api/ai/agent`.
- Restrict or remove demo OTP `123456`.
- Lock admin routes behind a real admin account.
- Add uptime monitoring on `/api/health`.
- Add `OPENAI_API_KEY` only when budget for per-request model usage is intended.
- Use a custom frontend domain and update backend `CLIENT_URL` to match.

---

## 8. Optional custom domains

Use two domains for the simplest setup:

```text
iris.yourdomain.com     → Vercel frontend
iris-api.yourdomain.com → Railway backend
```

Then update all three frontend variables and backend `CLIENT_URL` to the new
domains and redeploy both services.

A same-origin `/api` proxy is possible through Vercel rewrites, but keep
`REACT_APP_SOCKET_URL` pointed directly at the backend HTTPS domain; WebSocket
proxying through platform rewrites is less reliable than a direct socket
connection.
