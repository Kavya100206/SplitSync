# BUILD_PLAN.md

## 1. Product Research

**How I studied Splitwise.** I used the live Splitwise web/mobile app and mapped its core loop: create a group, add expenses with a payer and a split rule, watch balances accrue, then settle up. I stripped away the secondary surface area (activity feeds, friends-without-groups, charts, reminders, premium features) to isolate the parts that make the product *work*.

**What I learned.** The product is not an expense *log*, it is a balance *engine*. The user-facing number that matters ("you owe X / Y owes you") is never entered by a human, it is computed from every expense and settlement. That reframes the whole build: the hard part is not CRUD, it is a correct, conserved balance calculation. Money must be conserved, so the sum of all members' balances in a group is always zero.

**Workflows identified.** Register/login → create group → add or invite members → add expense (choose payer, amount, split type, participants) → view group balances and personal owe/owed summary → chat on a specific expense → record a settlement that pays down a balance.

**Product assumptions made.**
- Balances are derived on read, not stored.
- A settlement is a cash transfer, modeled separately from expenses.
- Splits, regardless of input mode, resolve to a per-user owed amount that sums exactly to the expense total.
- Single currency, money stored as integer cents to avoid float drift.
- Invites are token links (no real email delivery); "add by email" assumes the user already has an account.

## 2. Architecture

**Tech stack.**
- Frontend: React + TypeScript, Vite, Tailwind, React Router, Axios, Socket.IO client.
- Backend: Node.js + Express + TypeScript, Socket.IO, JWT, bcrypt.
- Database: PostgreSQL via Prisma.
- Deployment: Vercel (frontend), Render (backend + sockets), Neon (Postgres).

**Database schema.** Eight models: `User`, `Group`, `GroupMember` (join table with `OWNER`/`MEMBER` role), `Invite`, `Expense`, `ExpenseSplit`, `Settlement`, `Message`. `ExpenseSplit.amountOwed` (integer cents) is the single source of truth for balance math; `splitType` + `rawValue` exist only to re-edit/recompute. Full Prisma schema lives in `AI_CONTEXT.md` section 7.

**API design.** REST under `/api`, JWT-guarded except auth routes. Resource groups: auth, groups, members, invites, expenses, balances, settlements, messages. Membership middleware blocks access to groups a user is not in. Full route list in `AI_CONTEXT.md` section 10.

**Frontend structure.** Page-per-route (Dashboard, Group, Expense, Login/Register, InviteAccept), an `AuthContext` for token/session, a `useSocket` hook for the chat, and feature components (`ExpenseForm` with live split preview, `BalanceSummary`, `SettleUpModal`, `ChatPanel`). Full tree in `AI_CONTEXT.md` section 12.

**Deployment approach.** Neon holds Postgres. Render runs one web service that serves both REST and Socket.IO on a single port. Vercel serves the static frontend, pointed at the Render URL via `VITE_API_URL` and `VITE_SOCKET_URL`. CORS on both Express and Socket.IO is pinned to the Vercel origin. Migrations run via `prisma migrate deploy` in the Render build step.

## 3. AI Collaboration Process

**How I instructed the AI.** I started the session with the assignment's required initial prompt, casting the AI as a junior engineer that does not assume requirements and must interview me before writing code. I made `AI_CONTEXT.md` the source of truth and required it to be updated after every decision.

**What questions the AI asked.** It interviewed across product goals, Splitwise research, core workflows, personas, MVP vs out-of-scope, the data model, auth, groups, expenses, settlements, balance calculation, UI screens, routing, frontend and backend architecture, DB choice, API design, deployment, testing, risks, and trade-offs.

**How I answered.** I made the technical calls myself (the AI was told not to recommend solutions): chose the stack, decided balances are derived not stored, chose integer-cents money handling, settled on splits-as-source-of-truth, picked single-service REST+socket deployment, and scoped out debt simplification and email.

**How the plan evolved.** Key decisions that shaped the build: (a) modeling settlements as their own table rather than negative expenses, (b) keeping `rawValue` on splits so an expense stays editable, (c) the leftover-cent distribution rule to keep splits summing exactly, (d) persist-then-broadcast ordering for chat so history and live state never diverge.

**How AI_CONTEXT.md was maintained.** Every answer and decision was folded into the relevant section, and the change log at the bottom records each shift. The file is detailed enough that pasting it into a fresh AI session reproduces a similar codebase.

## 4. Tradeoffs

**What I simplified.** Recording direct settlements instead of running Splitwise's debt-simplification algorithm. Per-page data fetching instead of a global state library. One Render service for both REST and sockets instead of separate deploys.

**What I hardcoded / constrained.** Single currency. Money as integer cents everywhere. Invites surfaced as token links in the UI rather than emailed. "Add member" requires an existing account.

**What I avoided.** Password reset, email verification, OAuth, receipt uploads, multi-currency, optimistic concurrency control, rate limiting.

**What I would improve with more time.** Add debt simplification for cleaner settle-up, real email invites, optimistic UI updates with cache invalidation, expense edit history/versioning, rate limiting and refresh tokens, and split the socket server from the REST API for independent scaling.
