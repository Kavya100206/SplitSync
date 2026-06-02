# Splitwise Clone

A simplified Splitwise-inspired shared-expense tracker. Create groups, add expenses with flexible split rules, chat on an expense in real time, track who owes whom, and settle up.

Built as an internship assignment using **Claude Code** as the primary development collaborator.

## Features

- Email/password auth (JWT + bcrypt)
- Groups: create, add members by email, remove members, invite via token link
- Expenses with four split modes: equal, unequal, by percentage, by share
- Real-time chat scoped to each expense (Socket.IO)
- Group-wide net balances and an individual "you owe / you are owed" summary
- Record settlements that pay down balances

## Tech Stack

| Layer       | Tech                                                              |
|-------------|-------------------------------------------------------------------|
| Frontend    | React, TypeScript, Vite, Tailwind, React Router, Axios, Socket.IO |
| Backend     | Node.js, Express, TypeScript, Socket.IO, JWT, bcrypt              |
| Database    | PostgreSQL, Prisma                                                |
| Deployment  | Vercel (frontend), Render (backend), Neon (Postgres)             |

## AI Tool Used

**Claude Code** was used as the primary development collaborator. The full working context, interview answers, decisions, schema, and prompts are captured in `AI_CONTEXT.md`, with the planning summary in `BUILD_PLAN.md` and key prompts in `KEY_PROMPTS.md`.

## Repository Layout

```
.
├── backend/        # Express + Socket.IO + Prisma API
├── frontend/       # React + Vite client
├── AI_CONTEXT.md   # source of truth (product, schema, API, decisions)
├── BUILD_PLAN.md   # product research, architecture, AI process, tradeoffs
├── KEY_PROMPTS.md  # the prompts that drove the build
└── README.md
```

## Prerequisites

- Node.js 18+
- A PostgreSQL database (local, or a free Neon project)

## Local Setup

### 1. Database

Use a local Postgres instance or create a free database at [neon.tech](https://neon.tech) and copy the connection string.

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env
# edit .env with your values (see below)
npx prisma migrate dev      # creates tables
npm run dev                 # starts API + Socket.IO on http://localhost:4000
```

`backend/.env`:

```
DATABASE_URL="postgresql://user:pass@host:5432/dbname"
JWT_SECRET="a-long-random-string"
CLIENT_ORIGIN="http://localhost:5173"
PORT=4000
```

> When using Neon, run `prisma migrate` against the **direct** (non-pooled) URL, and use the pooled URL at runtime.

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev                 # http://localhost:5173
```

`frontend/.env`:

```
VITE_API_URL="http://localhost:4000/api"
VITE_SOCKET_URL="http://localhost:4000"
```

Open http://localhost:5173, register two accounts in two browsers to test groups, splits, balances, settlements, and real-time chat.

## Deployment

**Database — Neon**
1. Create a Postgres project, copy the pooled connection string.

**Backend — Render** (Web Service from `backend/`)
- Build: `npm install && npx prisma generate && npx prisma migrate deploy && npm run build`
- Start: `node dist/index.js`
- Env: `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN` (your Vercel URL), `PORT`

**Frontend — Vercel** (from `frontend/`)
- Build: `npm run build`, output dir `dist`
- Env: `VITE_API_URL` (Render URL + `/api`), `VITE_SOCKET_URL` (Render URL)

Make sure `CLIENT_ORIGIN` on the backend matches the deployed Vercel URL so CORS and the Socket.IO handshake succeed.

## Testing

```bash
cd backend
npm test     # unit tests for split resolution + balance calc (Vitest)
```

The split and balance tests assert the zero-sum invariant: within any group the sum of all member balances is always 0.

## Live URLs

- App: _<deployed Vercel URL>_
- API: _<deployed Render URL>_
