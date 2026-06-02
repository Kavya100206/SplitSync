# Deployment Guide

End-to-end deployment of SplitSync to production:

| Layer | Provider | Cost |
|---|---|---|
| Database | [Neon](https://neon.tech) | Free tier |
| Backend (REST + Socket.IO) | [Render](https://render.com) | Free tier |
| Frontend (React) | [Vercel](https://vercel.com) | Free tier |

Time: ~30 minutes if nothing breaks.

---

## Pre-flight check

Before you start, confirm:

- [ ] `npm test` passes in `backend/` locally
- [ ] `npm run dev` in both `backend/` and `frontend/` work locally
- [ ] You have **GitHub**, **Neon**, **Render**, and **Vercel** accounts (all free)
- [ ] No `.env` files or `node_modules/` are about to be committed (check with `git status` after the next step)

---

## 0. Push the code to GitHub

From the project root in PowerShell:

```powershell
cd e:\SCALER\Projects\SplitSync
git init
git add -A
git status
```

Review the list — you should see source files and `.env.example` files, but **not** any `.env`, `node_modules/`, or `dist/`. If you do, stop and fix `.gitignore`.

```powershell
git commit -m "Initial commit"
```

Create a new repository on GitHub (do NOT initialize it with a README/license/gitignore — the repo is already populated), then:

```powershell
git remote add origin https://github.com/YOUR_USERNAME/splitsync.git
git branch -M main
git push -u origin main
```

---

## 1. Generate the initial Prisma migration

Render's build step runs `npx prisma migrate deploy`, which **applies committed migration files**. You need to generate those files locally first.

```powershell
cd backend
npx prisma migrate dev --name init
```

This creates `backend/prisma/migrations/<timestamp>_init/migration.sql`. Commit and push:

```powershell
cd ..
git add backend/prisma/migrations
git commit -m "chore: initial prisma migration"
git push
```

> **Already ran `migrate dev` before?** Skip this step — your migrations are already committed.

---

## 2. Create the Neon Postgres database

1. Sign in at <https://neon.tech>.
2. Create a new project. Pick a region close to where you'll host the backend (e.g. `us-east-1` if you'll use Render's Oregon/Virginia regions).
3. From the project dashboard, copy the **direct connection string** (not the pooled one). Looks like:
   ```
   postgresql://USER:PASS@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require
   ```
   At MVP scale, the direct URL works for both runtime queries and migrations — no need for a separate `DIRECT_URL`.

Save this string. You'll paste it into Render in the next step.

---

## 3. Deploy the backend to Render

1. Sign in at <https://render.com> with GitHub.
2. Click **New +** → **Web Service** → connect the `splitsync` repo you just pushed.
3. Configure:
   | Field | Value |
   |---|---|
   | **Name** | `splitsync-backend` (or any) |
   | **Region** | Same region you picked for Neon |
   | **Branch** | `main` |
   | **Root Directory** | `backend` |
   | **Runtime** | Node |
   | **Build Command** | `npm install && npx prisma generate && npx prisma migrate deploy && npm run build` |
   | **Start Command** | `node dist/index.js` |
   | **Plan** | Free |

4. Under **Environment Variables**, add:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | The Neon connection string from step 2 |
   | `JWT_SECRET` | A long random string — generate one with the snippet below |
   | `CLIENT_ORIGIN` | `*` (temporary — we'll fix this in step 5) |

   PowerShell snippet to generate a JWT secret:
   ```powershell
   [Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
   ```

   Do **not** set `PORT` — Render injects it automatically.

5. Click **Create Web Service**. First build takes ~5-10 min (Prisma generate + migrate deploy + tsc).

6. When the deploy goes green, copy the Render URL — looks like `https://splitsync-backend.onrender.com`.

7. **Verify**: open `https://YOUR-RENDER-URL.onrender.com/health` in a browser. You should see `{"ok":true}`. If not, check Render logs.

---

## 4. Deploy the frontend to Vercel

1. Sign in at <https://vercel.com> with GitHub.
2. Click **Add New** → **Project** → import the `splitsync` repo.
3. Configure:
   | Field | Value |
   |---|---|
   | **Framework Preset** | Vite (auto-detected) |
   | **Root Directory** | `frontend` |
   | **Build Command** | `npm run build` (default) |
   | **Output Directory** | `dist` (default) |

4. Expand **Environment Variables** and add:

   | Key | Value |
   |---|---|
   | `VITE_API_URL` | `https://YOUR-RENDER-URL.onrender.com/api` |
   | `VITE_SOCKET_URL` | `https://YOUR-RENDER-URL.onrender.com` |

   (Use the actual Render URL from step 3.7. No trailing slash. `VITE_API_URL` *includes* `/api`; `VITE_SOCKET_URL` does NOT.)

5. Click **Deploy**. First build takes ~1-2 min.

6. Copy the Vercel URL — looks like `https://splitsync.vercel.app`.

---

## 5. Set `CLIENT_ORIGIN` on Render (finalize CORS)

Now that you have the real Vercel URL, lock down the backend's CORS + Socket.IO origin.

1. Open your Render service → **Environment**.
2. Update `CLIENT_ORIGIN`:
   ```
   CLIENT_ORIGIN = https://YOUR-VERCEL-URL.vercel.app
   ```
   No trailing slash. Must match exactly what the browser sends as `Origin`.
3. Save — Render redeploys automatically. Wait ~2 min for green.

**Why this matters**: both `Express CORS` and `Socket.IO` read from this single env var. If it's wrong, the browser will block API calls with "blocked by CORS" and the socket handshake will fail.

---

## 6. Update `README.md` with live URLs

From the project root:

```powershell
# Edit README.md → "Live URLs" section
# Replace the placeholders with your actual URLs:
#   - App: https://YOUR-VERCEL-URL.vercel.app
#   - API: https://YOUR-RENDER-URL.onrender.com

git add README.md
git commit -m "docs: add live URLs"
git push
```

---

## 7. Smoke test the live app

Open the Vercel URL in **two different browsers** (Chrome + Chrome Incognito works) — same-browser tabs share `localStorage` and will both log in as the same user.

1. **Browser A** — Register account, create a group "Test trip".
2. **Browser A** — In the group, click **Create invite link** and copy it.
3. **Browser B** — Register account, paste the invite link → should auto-join the group.
4. **Browser A** — Add an expense for `₹1,500` paid by you, split equally → balances update for both users.
5. **Both browsers** — Open the expense → send a chat message in one → it appears live in the other.
6. **Browser B** — Click **Settle up** → balance returns to `₹0`.

If anything fails:
- Open browser DevTools → **Network** tab. CORS errors mean `CLIENT_ORIGIN` is wrong on Render.
- **Render → Logs** show backend errors (auth failures, DB errors, etc.).
- **Vercel → Deployments → latest → Build Logs** show frontend build errors.

---

## Known free-tier gotchas

- **Render cold starts** — Free tier spins the service down after ~15 min of no requests. The first request after that takes ~30 sec to wake. The Socket.IO handshake may time out the first time — refresh the expense page once and it'll connect.
- **Neon idle** — Free tier suspends the database after a few min of no queries; the first query takes a second or two to wake. Usually invisible to the user.
- **CLIENT_ORIGIN mismatch** is the most common failure mode. Trailing slashes, `http` vs `https`, and `www.` vs no-www all matter.

---

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `/health` returns 502 | Backend crashed on boot — check Render logs for missing env vars |
| "blocked by CORS" in browser | `CLIENT_ORIGIN` on Render doesn't match the Vercel URL exactly |
| Socket says "Connecting…" forever | Same as above — Socket.IO uses the same env var |
| `prisma migrate deploy` fails on Render | `backend/prisma/migrations/` is empty — re-run step 1 locally and push |
| Login works but `/me` returns 401 | `JWT_SECRET` is missing or changed between deploys |
| Frontend shows "Cannot reach the server" | `VITE_API_URL` is wrong, or the Render service is still cold-starting |
