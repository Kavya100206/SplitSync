# AI_CONTEXT.md

> Source of truth for the Splitwise-clone internship assignment.
> Another developer or AI agent should be able to rebuild a similar app from this file alone.
> This file is updated continuously as requirements, schema, API, UI, or logic change.

---

## 1. Product Understanding

Splitwise is a shared-expense tracker. People who spend money together (roommates, trips, groups) record who paid for what and how it should be split, and the app keeps a running tally of who owes whom. Instead of settling every single transaction, balances accumulate and users settle up periodically.

Core mental model:
- An **expense** is money one person *paid* on behalf of a group, plus a rule for how the cost is *shared*.
- A **balance** is never stored as a fact you enter. It is *derived* from all expenses and settlements.
- A **settlement** is a real cash transfer that pays down a balance. It is not an expense.

The single most important invariant: within any group, the sum of all members' net balances is always `0`. Money is conserved. Every feature must respect this.

## 2. Product Scope

### In scope (MVP, build target)
1. **Auth / Login module** — email + password register and login, JWT sessions.
2. **Groups** — create a group, view my groups, add members by email, remove members, invite by shareable token link.
3. **Expenses** — create/edit/delete an expense in a group with four split modes:
   - Equal
   - Unequal (exact amounts)
   - Percentage
   - Share (weights)
4. **Expense chat** — real-time messages scoped to a single expense (Socket.IO).
5. **Balances** — group-wide net balance per member, and an individual "you owe / you are owed" pairwise summary.
6. **Settlements** — record a payment from one member to another, which adjusts balances.

### Out of scope (explicit non-goals)
- Debt simplification algorithm (minimize number of transactions). We record payments directly instead.
- Multi-currency. Single currency, integer-safe money handling.
- Real email sending (no SMTP). Invites are token links surfaced in the UI.
- Password reset / email verification / OAuth.
- Receipt image uploads, comments on groups, activity feed, push notifications.
- Mobile native apps. Responsive web only.

## 3. User Personas

- **Group creator** — makes a group, invites people, usually records most expenses.
- **Group member** — joins via invite or is added by email, records and views expenses, settles up.

There is no admin/role hierarchy beyond `OWNER` vs `MEMBER` on a group, where only the owner (or the member themselves) can remove a member.

## 4. Core Workflows

1. **Onboarding**: register → land on dashboard (list of my groups, empty at first).
2. **Create group**: name it → become OWNER and first member.
3. **Add people**: add an existing user by email, or generate an invite link that a logged-in user can accept to join.
4. **Add expense**: pick payer (defaults to me), enter amount + description, choose split type, choose participants, the UI computes/validates per-person owed amounts.
5. **View balances**: open a group → see each member's net balance and a "you owe X / Y owes you" summary for the current user.
6. **Chat on an expense**: open an expense → real-time message thread with other members.
7. **Settle up**: record that member A paid member B an amount → balances update.

## 5. Tech Stack

**Frontend**
- React + TypeScript
- Vite (build/dev server)
- Tailwind CSS (styling)
- React Router (routing)
- Axios (REST client)
- Socket.IO client (real-time chat)
- ESLint (linting; Vite React+TS preset + `react-hooks` + `react-refresh`)

**Backend**
- Node.js + Express + TypeScript
- Socket.IO (real-time server)
- JWT (auth tokens)
- bcrypt (password hashing)

**Database**
- PostgreSQL
- Prisma (ORM + migrations)

**Deployment**
- Frontend → Vercel
- Backend (Express + Socket.IO) → Render (web service)
- Database → Neon (serverless Postgres)

## 6. Money Handling Decision

All monetary amounts are stored as **integer minor units** (`Int`), never floats. For the current UI (Indian Rupees, INR) that minor unit is **paise** — a `₹10.00` expense is stored as `1000`. The math is identical for any 100-based minor unit, so the storage layer is currency-agnostic; only the frontend display layer chooses the symbol/locale. This avoids floating-point rounding drift, which matters because the zero-sum invariant must hold exactly.

**Remainder rule for splits**: when a division does not split evenly (e.g. `1000 / 3`), each participant gets `floor`, and the leftover cents are distributed one cent at a time to the first N participants (deterministic order = participant order). This guarantees the splits sum *exactly* to the expense total.

Example: `1000` split equally among 3 → `[334, 333, 333]`, sums to `1000`.

## 7. Database Schema (Prisma)

```prisma
// schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id           String          @id @default(cuid())
  email        String          @unique
  name         String
  passwordHash String
  createdAt    DateTime        @default(now())

  memberships  GroupMember[]
  paidExpenses Expense[]       @relation("ExpensePayer")
  splits       ExpenseSplit[]
  messages     Message[]
  settleFrom   Settlement[]    @relation("SettlementFrom")
  settleTo     Settlement[]    @relation("SettlementTo")
}

model Group {
  id          String        @id @default(cuid())
  name        String
  createdById String
  createdAt   DateTime      @default(now())

  members     GroupMember[]
  expenses    Expense[]
  settlements Settlement[]
  invites     Invite[]
}

enum GroupRole {
  OWNER
  MEMBER
}

model GroupMember {
  id       String    @id @default(cuid())
  groupId  String
  userId   String
  role     GroupRole @default(MEMBER)
  joinedAt DateTime  @default(now())

  group    Group     @relation(fields: [groupId], references: [id], onDelete: Cascade)
  user     User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([groupId, userId])
}

model Invite {
  id        String   @id @default(cuid())
  groupId   String
  token     String   @unique @default(cuid())
  createdAt DateTime @default(now())
  acceptedAt DateTime?

  group     Group    @relation(fields: [groupId], references: [id], onDelete: Cascade)
}

enum SplitType {
  EQUAL
  UNEQUAL
  PERCENTAGE
  SHARE
}

model Expense {
  id          String         @id @default(cuid())
  groupId     String
  paidById    String
  description String
  // total amount in integer cents
  amount      Int
  splitType   SplitType
  createdAt   DateTime       @default(now())

  group       Group          @relation(fields: [groupId], references: [id], onDelete: Cascade)
  paidBy      User           @relation("ExpensePayer", fields: [paidById], references: [id])
  splits      ExpenseSplit[]
  messages    Message[]
}

model ExpenseSplit {
  id         String  @id @default(cuid())
  expenseId  String
  userId     String
  // resolved amount this user owes for this expense, in integer cents
  amountOwed Int
  // raw input for the chosen split type, kept for editing/recompute:
  // EQUAL -> null, UNEQUAL -> cents, PERCENTAGE -> basis points, SHARE -> share weight
  rawValue   Int?

  expense    Expense @relation(fields: [expenseId], references: [id], onDelete: Cascade)
  user       User    @relation(fields: [userId], references: [id])

  @@unique([expenseId, userId])
}

model Settlement {
  id         String   @id @default(cuid())
  groupId    String
  fromUserId String
  toUserId   String
  // amount in integer cents
  amount     Int
  createdAt  DateTime @default(now())

  group      Group    @relation(fields: [groupId], references: [id], onDelete: Cascade)
  fromUser   User     @relation("SettlementFrom", fields: [fromUserId], references: [id])
  toUser     User     @relation("SettlementTo", fields: [toUserId], references: [id])
}

model Message {
  id        String   @id @default(cuid())
  expenseId String
  userId    String
  content   String
  createdAt DateTime @default(now())

  expense   Expense  @relation(fields: [expenseId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id])
}
```

### Schema design notes
- **Splits are the source of truth, not splitType.** Every split mode resolves down to `ExpenseSplit.amountOwed` rows in cents. `splitType` + `rawValue` are kept only so the form can be re-edited and recomputed. Balance math only ever reads `amountOwed`.
- `@@unique([groupId, userId])` prevents duplicate membership; `@@unique([expenseId, userId])` prevents a user appearing twice in one expense's split.
- `onDelete: Cascade` from Group → members/expenses/settlements/invites keeps cleanup simple.
- Settlements are first-class rows, not expenses, so balance code treats them separately.

## 8. Balance Calculation (the core algorithm)

Net balance is **derived on read**, never stored. Convention: a **positive** balance means the group owes the user (they are owed money); **negative** means the user owes the group.

For a user `u` in a group:

```
paid_u   = sum(Expense.amount where paidById = u)
owed_u   = sum(ExpenseSplit.amountOwed where userId = u)
settledOut_u = sum(Settlement.amount where fromUserId = u)   // u paid cash to someone
settledIn_u  = sum(Settlement.amount where toUserId = u)      // u received cash

net_u = paid_u - owed_u + settledOut_u - settledIn_u
```

Worked example. A pays a $100 dinner (10000 cents) split equally between A and B:
- `paid_A = 10000`, `owed_A = 5000` → before settlement `net_A = +5000` (B owes A $50)
- `paid_B = 0`, `owed_B = 5000` → `net_B = -5000`

B settles by paying A $50 (settlement from=B, to=A, amount=5000):
- `net_A = 10000 - 5000 + 0 - 5000 = 0`
- `net_B = 0 - 5000 + 5000 - 0 = 0`

Invariant check: `net_A + net_B = 0` at every step.

### Pairwise summary (for "you owe X / Y owes you")
Build a directed debt map from expenses, then net it and apply settlements:

```
For each expense E with payer P:
  for each split S in E (where S.userId != P):
    debt[S.userId][P] += S.amountOwed     // participant owes payer

For each settlement (from F, to T, amount X):
  debt[F][T] -= X                          // F paid down what F owed T

Net each pair: pairNet(X, Y) = debt[X][Y] - debt[Y][X]
  if pairNet > 0  -> X owes Y that amount
```

The current user's individual summary is the list of pairs involving them with non-zero net.

## 9. Split Resolution Logic

All four modes produce `ExpenseSplit.amountOwed` (cents) for each selected participant, and the result MUST sum exactly to `Expense.amount`.

- **EQUAL**: `base = floor(amount / n)`, distribute `amount - base*n` leftover cents one each to the first participants. `rawValue = null`.
- **UNEQUAL**: user enters exact cents per participant. Validate `sum == amount`, reject otherwise. `amountOwed = rawValue`.
- **PERCENTAGE**: user enters percentages (store as basis points in `rawValue`, e.g. 33.33% = 3333). Validate `sum == 10000` bps. Compute `floor(amount * bps / 10000)` per user, then distribute leftover cents to largest remainders. 
- **SHARE**: user enters integer weights (`rawValue`). `amountOwed = floor(amount * share_i / totalShares)`, distribute leftover cents to largest remainders.

Leftover-cent distribution keeps the zero-sum invariant exact. Validation lives in a single `resolveSplits()` function on the backend; the frontend mirrors it for live preview but the backend is authoritative.

## 10. API Design (REST)

Base path `/api`. All routes except auth require `Authorization: Bearer <jwt>`.

### Auth
- `POST /api/auth/register` — `{ name, email, password }` → `{ token, user }`
- `POST /api/auth/login` — `{ email, password }` → `{ token, user }`
- `GET  /api/auth/me` — → `{ user }`

### Groups
- `POST   /api/groups` — `{ name }` → group (creator becomes OWNER + member)
- `GET    /api/groups` — my groups with member count
- `GET    /api/groups/:id` — group detail (members, expenses summary)
- `POST   /api/groups/:id/members` — `{ email }` add an existing user
- `DELETE /api/groups/:id/members/:userId` — remove member (owner or self only)
- `POST   /api/groups/:id/invites` — create invite → `{ token, url }`
- `POST   /api/invites/:token/accept` — current user joins the group

### Expenses
- `POST   /api/groups/:id/expenses` — `{ description, amount, paidById, splitType, participants:[{ userId, rawValue? }] }`
- `GET    /api/groups/:id/expenses` — list
- `GET    /api/expenses/:id` — detail with splits
- `PUT    /api/expenses/:id` — edit (recomputes splits)
- `DELETE /api/expenses/:id` — delete

### Balances & Settlements
- `GET  /api/groups/:id/balances` — `{ net: [{userId, balance}], pairwise: [{from, to, amount}] }`
- `POST /api/groups/:id/settlements` — `{ fromUserId, toUserId, amount }`
- `GET  /api/groups/:id/settlements` — list

### Messages (REST history; live via socket)
- `GET /api/expenses/:id/messages` — message history (paginated, newest last)

### Validation & errors
- Zod (or manual) request validation at the route boundary.
- Standard error shape: `{ error: { code, message } }`.
- Membership check middleware: a user can only touch groups/expenses they belong to.

## 11. Real-time Design (Socket.IO)

- Single Socket.IO server attached to the same Express HTTP server on Render.
- **Handshake auth**: client sends JWT in `socket.handshake.auth.token`; server verifies and attaches `userId`.
- **Rooms**: one room per expense, named `expense:<expenseId>`.
- Client events:
  - `expense:join` `{ expenseId }` — server verifies membership, joins room.
  - `expense:leave` `{ expenseId }`
  - `message:send` `{ expenseId, content }` — server persists `Message`, then broadcasts.
- Server events:
  - `message:new` `{ id, expenseId, userId, userName, content, createdAt }` — emitted to the room.
  - `error` `{ message }`
- Messages are persisted via Prisma first, then emitted, so history and live state never diverge.

## 12. Frontend Structure

```
frontend/
  src/
    main.tsx
    App.tsx                 # router + AuthProvider
    api/
      client.ts             # axios instance, attaches JWT, base URL from env
      auth.ts groups.ts expenses.ts settlements.ts messages.ts
    context/
      AuthContext.tsx       # user + token, login/logout, persisted in localStorage
    hooks/
      useAuth.ts
      useSocket.ts          # creates/holds the socket, joins expense rooms
    pages/
      LoginPage.tsx
      RegisterPage.tsx
      DashboardPage.tsx     # list of my groups + create group
      GroupPage.tsx         # members, expenses list, balances, settle-up
      ExpensePage.tsx       # expense detail + split breakdown + chat panel
      InviteAcceptPage.tsx  # /invite/:token
    components/
      ProtectedRoute.tsx
      GroupForm.tsx MemberList.tsx AddMemberForm.tsx
      ExpenseForm.tsx       # split-type picker + live per-person preview
      ExpenseList.tsx
      BalanceSummary.tsx    # net balances + your pairwise owe/owed
      SettleUpModal.tsx
      ChatPanel.tsx         # socket-driven message thread
    types/                  # shared TS types mirroring API responses
    index.css               # tailwind directives
```

### Routing (React Router)
- `/login`, `/register` — public
- `/` — DashboardPage (protected)
- `/groups/:id` — GroupPage (protected)
- `/groups/:id/expenses/:expenseId` — ExpensePage (protected)
- `/invite/:token` — InviteAcceptPage (protected; if logged out, redirect to login then back)
- `ProtectedRoute` wraps protected routes, redirects to `/login` when no token.

### State
- Auth/token in `AuthContext` + `localStorage`.
- Server data fetched per-page with axios; kept in local component state (no Redux for MVP). Optional: lightweight refetch after mutations.

## 13. Backend Structure

```
backend/
  src/
    app.ts                  # createApp() — express + middleware + routes (no listen)
    index.ts                # http server + socket.io bootstrap, calls app.listen
    prisma.ts               # PrismaClient singleton
    env.ts                  # validated env vars
    middleware/
      auth.ts               # verifies JWT, sets req.userId; exports signToken()
      requireGroupMember.ts # 403 if not a member
      errorHandler.ts       # ApiError, asyncHandler, central error middleware
    routes/
      auth.ts groups.ts expenses.ts settlements.ts messages.ts invites.ts
    services/
      splits.ts             # resolveSplits() for all 4 modes
      balances.ts           # net + pairwise calculation
    sockets/
      index.ts              # socket auth + expense rooms + message handlers
  prisma/
    schema.prisma
    migrations/
  vitest.config.ts          # sets test env (DATABASE_URL, JWT_SECRET)
```

The `app.ts` / `index.ts` split exists so tests can `supertest(createApp())` without binding a port. `index.ts` is the only file that creates the HTTP server and starts listening.

## 14. Deployment Plan

1. **Database (Neon)**: create a Postgres project, copy the pooled connection string into `DATABASE_URL`.
2. **Backend (Render)**: deploy `backend/` as a Web Service.
   - Build: `npm install && npx prisma generate && npx prisma migrate deploy && npm run build`
   - Start: `node dist/index.js`
   - Env: `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN` (the Vercel URL), `PORT`.
   - Local default `PORT=4000`; Render injects its own `PORT`.
   - Socket.IO and REST share this one service/port.
3. **Frontend (Vercel)**: deploy `frontend/`.
   - Env: `VITE_API_URL` (Render URL + `/api`), `VITE_SOCKET_URL` (Render URL).
   - Build: `npm run build`, output `dist/`.
4. **CORS**: Express + Socket.IO both allow `CLIENT_ORIGIN`. Credentials not needed since JWT is sent in headers / socket auth.

## 15. Testing Plan

- **Unit (priority)**: `resolveSplits()` for all four modes including remainder cases (`1000/3`, percentage rounding, share weights). `balances` net + pairwise + post-settlement zero-sum.
- **Integration**: auth flow (register → login → me), group membership guard returns 403 for outsiders, full expense create → balances → settle → balances-to-zero path.
- **Manual smoke**: two browser sessions, real-time chat on one expense, add/remove member, invite-accept.
- Tooling: Vitest for unit tests; the zero-sum invariant is asserted in every balance test.

## 16. Trade-offs

- **Record payments instead of debt simplification.** Splitwise minimizes transactions; we just store direct settlements. Simpler, still correct balances, easy to explain.
- **Integer cents over a decimal/money library.** Fewer deps, no float drift, but caller must always think in cents.
- **No SMTP.** Invite tokens are shown as links in the UI; "add by email" requires the user to already exist. Trades real onboarding for build speed.
- **No global state lib.** Per-page fetch keeps the code small; cost is occasional manual refetch after mutations.
- **Single Render service for REST + sockets.** One deploy target, no cross-service auth; cost is no independent scaling.
- **Splits recomputed on edit, not versioned.** Editing an expense overwrites old splits; no history. Fine for MVP.

## 17. Known Limitations / Risks

- Render free tier cold starts can delay first request and the initial socket connect.
- Neon pooled connection + Prisma needs the pooled URL (and `?pgbouncer=true` style handling) or migrations can misbehave; use the direct URL for `migrate`.
- No optimistic concurrency: two people editing the same expense simultaneously, last write wins.
- Pairwise summary is direct netting, not minimized, so it can show more edges than Splitwise would.
- No rate limiting on auth endpoints (would add for production).

## 18. Change Log

> Append an entry whenever requirements, schema, API, UI, or logic change.

- `v0` — Initial context established: stack, schema, balance algorithm, API, structure, deployment, scope locked per assignment requirements 1-4.
- `v1` (2026-06-01) — Phase 1 scaffold landed.
  - Created `backend/` (Express + TS + Prisma + Socket.IO bootstrap, `/health` route, no business logic) and `frontend/` (React + Vite + TS + Tailwind + ESLint, placeholder `App.tsx`).
  - `backend/prisma/schema.prisma` written verbatim from §7.
  - Empty per-feature folders (`middleware/`, `routes/`, `services/`, `sockets/` on the backend; `api/`, `context/`, `hooks/`, `pages/`, `components/`, `types/` on the frontend) created with `.gitkeep` placeholders to be filled in later phases.
  - Tech Stack §5: added ESLint under Frontend tooling.
  - Deployment §14: locked local backend `PORT=4000` to match README.
  - `.env.example` files added to both packages.
- `v2` (2026-06-01) — Phase 2 authentication landed.
  - Backend: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` per §10. Zod validation, bcrypt hashing (10 rounds), JWT `{ userId }` signed with `JWT_SECRET`, 7-day expiry.
  - `middleware/auth.ts` exposes `requireAuth` (sets `req.userId`) and `signToken()`. `middleware/errorHandler.ts` defines `ApiError`, `asyncHandler`, and emits the `{ error: { code, message } }` shape — error codes: `VALIDATION_ERROR`, `EMAIL_ALREADY_EXISTS`, `INVALID_CREDENTIALS`, `UNAUTHORIZED`, `USER_NOT_FOUND`, `INTERNAL_ERROR`.
  - Structural change to §13: split `index.ts` into `app.ts` (Express factory) + `index.ts` (HTTP + Socket.IO bootstrap) so Vitest+Supertest can test the app without binding a port.
  - Added `supertest` + `@types/supertest` and `vitest.config.ts` (test-only env). Test coverage: register success/validation/duplicate, login success/wrong-password/missing-user, `/me` without token / with bad token / with valid token.
  - Frontend: `AuthContext` (`user`, `token`, `loading`, `login`, `register`, `logout`) with `localStorage` persistence under key `splitsync.token`; `useAuth` hook; `ProtectedRoute`; pages `LoginPage`, `RegisterPage`, `DashboardPage` (placeholder); axios client with request interceptor that attaches the JWT and an `extractApiError` helper that reads the standard error body.
  - Session restore: on mount, `AuthProvider` calls `/api/auth/me`; on 401/404 it clears `localStorage` and renders public. `ProtectedRoute` shows "Loading…" during this revalidation.
  - `App.tsx` now wires `BrowserRouter` + `AuthProvider` + routes (`/login`, `/register`, `/`, fallback redirect to `/`).
- `v3` (2026-06-02) — Phase 3 groups, members, invites landed.
  - Backend routes: `POST /api/groups` (creator becomes OWNER via Prisma nested create), `GET /api/groups` (with `memberCount` and `myRole`), `GET /api/groups/:id` (members include user `{ id, name, email }`), `POST /api/groups/:id/members` (add by email), `DELETE /api/groups/:id/members/:userId` (owner OR self), `POST /api/groups/:id/invites` (returns `{ token, url }`), `POST /api/invites/:token/accept` (idempotent re-accept).
  - `middleware/requireGroupMember.ts` sets `req.membership = { groupId, userId, role }`; emits `GROUP_NOT_FOUND` (404) or `NOT_A_MEMBER` (403). New error codes: `GROUP_NOT_FOUND`, `NOT_A_MEMBER`, `ALREADY_MEMBER`, `FORBIDDEN`, `MEMBER_NOT_FOUND`, `INVITE_NOT_FOUND`.
  - Invite design: tokens are reusable; `acceptedAt` is stamped on first acceptance but does not block subsequent joins. Accept is idempotent — if the user is already a member, the endpoint returns the group without erroring or creating a duplicate row.
  - Tests cover: create-group sets OWNER, validation rejects empty name, requires auth; `requireGroupMember` returns 403/404 correctly; add-member success / `USER_NOT_FOUND` / `ALREADY_MEMBER`; remove-member OWNER-removes-other / self-removes / non-owner-blocked; create-invite returns token + URL; accept-invite joins then is idempotent; unknown token returns `INVITE_NOT_FOUND`.
  - Frontend: `api/groups.ts` (list/create/get/addMember/removeMember/createInvite/acceptInvite). New pages `GroupPage` (members list, add-by-email form, invite-link panel, leave/remove with self-redirect to dashboard) and `InviteAcceptPage` (`/invite/:token`). New components `GroupForm`, `MemberList`, `AddMemberForm`. `DashboardPage` now lists groups with member-count + role and embeds the create-group form. `App.tsx` adds protected routes `/groups/:id` and `/invite/:token` (logged-out invite hits go through `/login` and back via `ProtectedRoute`'s `state.from`).
  - New shared types: `GroupRole`, `GroupSummary`, `GroupMember`, `GroupDetail`, `InviteLink`.
- `v4` (2026-06-02) — Phase 4 splits + expenses landed (the algorithmic core).
  - `services/splits.ts` implements `resolveSplits()` for EQUAL, UNEQUAL, PERCENTAGE, SHARE per §9. All four modes produce integer-cent `amountOwed` rows that sum *exactly* to the expense total. EQUAL distributes leftover cents in participant order; PERCENTAGE / SHARE distribute by largest remainder (tiebreak = participant order). PERCENTAGE values are stored as basis points (33.33% = 3333), SHARE as positive integer weights, UNEQUAL as raw cents. Throws `ApiError(400, 'VALIDATION_ERROR')` on bad input.
  - Backend routes (`routes/expenses.ts`): `POST /api/groups/:id/expenses`, `GET /api/groups/:id/expenses`, `GET /api/expenses/:id`, `PUT /api/expenses/:id`, `DELETE /api/expenses/:id`. PUT replaces splits inside a `prisma.$transaction`. DELETE cascades to splits + messages via schema rules. Mounted at `/api` so the router can declare both `/groups/:id/expenses` and `/expenses/:id` prefixes.
  - Member-check pattern: group-scoped routes use the existing `requireGroupMember` middleware; per-expense routes use an inline `requireExpenseAccess` helper (loads expense → checks membership of `expense.groupId` → attaches `req.membership`) — kept inline to leave §13 structure unchanged.
  - New error codes: `EXPENSE_NOT_FOUND`, `PAYER_NOT_IN_GROUP`, `PARTICIPANT_NOT_IN_GROUP`.
  - Tests: unit tests in `services/splits.test.ts` cover EQUAL `1000/3`, EQUAL `101/3`, EQUAL even, single participant, UNEQUAL match/mismatch/negative, PERCENTAGE leftover-to-largest-remainder, PERCENTAGE order preservation, PERCENTAGE bps-sum guard, SHARE with mixed weights, share-rounding-with-ties, and zero-sum invariant across random amounts. Route tests in `routes/expenses.test.ts` cover create-success, payer-not-in-group, participant-not-in-group, UNEQUAL sum mismatch, membership 403, `/expenses/:id` 404/403/200, and DELETE.
  - Frontend: `lib/money.ts` (dollars↔cents, percent↔bps, share text→weight) and `lib/splits.ts` (mirror of backend algorithm — §9 prescribes this for live preview; backend remains authoritative). `api/expenses.ts` exposes list/create/get/update/delete. `components/ExpenseForm.tsx` renders the description / amount / payer / split-type picker / per-member checkbox + raw-value input, with a live per-person preview that updates as the user types; the submit button is disabled until splits validate. `components/ExpenseList.tsx` shows each expense with a "you paid / you owe / not involved" line. `pages/ExpensePage.tsx` shows detail with split breakdown, an inline edit toggle that reuses `ExpenseForm` (pre-filled), and a delete button. `pages/GroupPage.tsx` now embeds the expense list and a collapsible new-expense form.
  - `App.tsx` adds protected route `/groups/:id/expenses/:expenseId`.
  - New shared types: `SplitType`, `ExpenseSplit`, `ExpenseDetail`, `ExpenseInput`.
- `v5` (2026-06-02) — Phase 5 balances + settlements landed.
  - `services/balances.ts`: pure `computeBalances(memberIds, expenses, settlements)` implementing §8 verbatim — `net_u = paid - owed + settledOut - settledIn`; pairwise via `debt[debtor][creditor] += amountOwed` then `pairNet(X,Y) = debt[X][Y] - debt[Y][X]`, with one edge emitted per unordered pair in the direction of net debt. Asserts the zero-sum invariant as a defensive check and throws `ApiError(500, 'BALANCE_CALCULATION_ERROR')` if net balances don't sum to 0 (would indicate DB corruption). DB layer is a separate `loadGroupBalances(groupId)` so the algorithm is pure and easily unit-tested.
  - Backend routes (`routes/settlements.ts`, mounted at `/api`): `GET /api/groups/:id/balances`, `POST /api/groups/:id/settlements`, `GET /api/groups/:id/settlements`. POST validates amount > 0 (zod), rejects self-settlement (`SETTLEMENT_INVALID`), and verifies both users are members (`USER_NOT_IN_GROUP`).
  - New error codes: `SETTLEMENT_INVALID`, `USER_NOT_IN_GROUP`, `BALANCE_CALCULATION_ERROR`.
  - Tests in `services/balances.test.ts` cover: empty group, §8 worked example (equal split + full settle returns to zero), multiple-expense net + pairwise (two-user and three-user), settlement reducing debt, settlement larger than debt (flips direction), zero-sum invariant on complex scenarios, pairwise net reconstructs net balances. Route tests in `routes/settlements.test.ts` cover balance retrieval, membership 403, settlement creation, self-settlement rejection, non-positive amount rejection, non-member rejection, and history listing.
  - Frontend: `api/settlements.ts` exposes `getBalances`, `listSettlements`, `createSettlement`. New components `BalanceSummary` (your-net summary line + your-pair owe/owed list + all-members net table), `SettleUpModal` (modal form defaulting from/to/amount to the caller's largest owed debt for one-click payback), `SettlementHistory`. `GroupPage` now embeds Balances / Expenses / Settlement history / Members sections and triggers a balances + settlements refetch after any expense creation or settlement so derived state stays consistent. Edits/deletes happen on `ExpensePage`; balances refresh when the user navigates back to the group (re-fires the page-level fetch).
  - New shared types: `NetBalance`, `PairwiseDebt`, `Balances`, `Settlement`, `SettlementInput`.
- `v6` (2026-06-02) — Phase 6 real-time expense chat landed.
  - Backend `sockets/index.ts` attaches a Socket.IO server to the existing HTTP server. JWT handshake middleware verifies `socket.handshake.auth.token` and sets `socket.data.userId`; invalid/missing tokens reject the connection. Handlers per §11: `expense:join { expenseId }` (re-verifies membership of `expense.groupId`, joins room `expense:<id>`), `expense:leave { expenseId }`, `message:send { expenseId, content }` (re-verifies membership, validates content is 1–2000 chars, persists `Message` via Prisma *first* then broadcasts `message:new { id, expenseId, userId, userName, content, createdAt }` to the room — preserves the §11 "history never lags live state" invariant). Errors emit `error { message }` and respond to the client's ack callback.
  - Backend `routes/messages.ts`: `GET /api/expenses/:id/messages?limit=50&before=<ISO>` returns history newest-last (Prisma desc + reverse) with `userName` joined in. Auth + membership checks reuse the same access pattern as `requireExpenseAccess`. New tests in `routes/messages.test.ts`: history returns oldest-first / newest-last ordering; 404 when expense missing; 403 when caller is not in the expense's group.
  - `index.ts` now calls `attachSockets(server)` instead of instantiating `SocketIOServer` directly.
  - Frontend `useSocket` hook reads the JWT from `localStorage` once, creates a `socket.io-client` connection with `auth: { token }`, and tracks `connected`. Auto-disconnects on unmount.
  - Frontend `ChatPanel` loads message history via REST on mount, joins the `expense:<id>` room on socket connect, appends `message:new` events (dedup by id), and sends with `message:send`. Disabled while disconnected. Auto-scrolls to bottom on new messages.
  - `pages/ExpensePage.tsx` replaces the placeholder section with `<ChatPanel>`.
  - New shared type: `Message`.
- `v7` (2026-06-02) — Phase 7 professional UI refactor (frontend only — backend, schema, APIs, splits, balances, settlements service, sockets, and auth logic are untouched).
  - **Shell**: new `components/layout/{AppLayout,Header,Sidebar,Footer,Avatar}` provides a Header + Sidebar + Main + Footer chrome on every authenticated page. Sidebar uses `NavLink` for active highlighting, has icons for each route, sticky on desktop, slides in over a backdrop on mobile. Header has the SplitSync mark, user avatar (initials, deterministic color), name, and logout. Avatar component generates initials and a deterministic Tailwind color per name.
  - **UI primitives**: new `components/ui/{Button,Card,Input,Select,Modal,EmptyState,StatCard,PageHeader,Icons}`. `Button` has primary/secondary/ghost/danger variants and sm/md sizes. `Card` has padding presets + a `tone` prop (`default`/`positive`/`negative`) so the BalancesPage tinted cards can't be defeated by Tailwind class ordering. `Modal` is a reusable overlay (used by `SettleUpModal`). `Icons.tsx` exposes inline-SVG icons — no new dependency added.
  - **Routes** (in `App.tsx`):
    - Public: `/login`, `/register` (standalone, no shell).
    - Authenticated (wrapped in `AppRoute` = `ProtectedRoute` + `AppLayout`): `/` Dashboard, `/groups` Groups list, `/groups/:id` Group detail, `/groups/:id/expenses/:expenseId` Expense detail, `/balances`, `/settlements`, `/profile`.
    - `/invite/:token` stays standalone (transient redirect).
  - **DashboardPage** is now a true overview: 4 stat cards (Total groups · Total expenses · You owe · You are owed), Recent activity (interleaved expenses + settlements across all groups, top 8 by `createdAt`), Recent groups (top 4). Aggregation is done on the frontend by calling `listGroups` + `listExpenses` + `listSettlements` + `getBalances` per group (existing endpoints; no new backend).
  - **GroupsPage** (new): grid of group cards with member count + role; inline create-group form gated behind a button; empty state with CTA.
  - **GroupPage** is now a 3-column layout on desktop (`260px / 1fr / 300px` via `grid-template-columns`): left aside = Members + Invite link card with copy-to-clipboard, center = Expenses (+ collapsible add-expense form) and Settlement history, right aside = Balances card. Stacks cleanly on mobile.
  - **ExpensePage** is now a 2-column layout (`1fr / 380px`): main column = expense details card + split breakdown, right side = `ChatPanel` docked in a sticky 600px-tall Card. Chat redesigned Slack/Discord-style: avatars + names per message, time grouped by day ("Today" / "Yesterday" / dated), live indicator, condensed input.
  - **BalancesPage** (new): aggregate "You are owed" / "You owe" / "Net position" cards, then per-group breakdowns showing "X owes you" / "You owe Y" rows.
  - **SettlementsPage** (new): cross-group history merged and sorted newest-first, with "You paid" / "You received" totals.
  - **ProfilePage** (new): user identity card + logout + list of joined groups.
  - **Feature components refactored** (logic unchanged, presentation only): `BalanceSummary` now uses the green/red/neutral summary card with trending icons + a flat all-members list; `SettleUpModal` uses the `Modal` primitive; `ExpenseForm` uses the new Input/Select/Button primitives and segmented split-type picker; `ExpenseList`/`SettlementHistory`/`MemberList` adopt avatar-led rows; `ChatPanel` redesigned per above.
  - **Empty states** added on Dashboard activity, GroupsPage, GroupPage expenses, SettlementsPage, BalancesPage — each with a meaningful title, description, and CTA where applicable.
  - Design palette: slate-50 background, white cards, slate-200 borders, slate-900 primary actions, emerald-50/200/700/800 for positive balances, red-50/200/700/800 for negative. No gradients, no neon, no glassmorphism.
  - `ProtectedRoute` loading state now renders a centered subtle spinner instead of plain text.
  - No backend changes. No schema changes. No new npm dependencies.
- `v8` (2026-06-02) — Phase 8 visual polish pass (frontend-only; routes / APIs / data / hooks / functionality untouched).
  - **Color tokens** shifted from monochrome slate to a real palette: primary `indigo-600` (brand + active nav + primary buttons + paid-by pill + own-message chat bubbles + focus rings), positive `emerald` (you-are-owed, settle-received, lent), negative `rose` (you-owe, settle-paid), neutral `slate`. Brand gradient `from-indigo-500 to-violet-600` used in Header logo, login/register logo, ChatPanel header mark.
  - **`Button`**: primary is now indigo-600 with subtle indigo-tinted shadow; focus ring is indigo; danger is rose-toned; added `lg` size.
  - **`Card`**: gains optional `accent` prop (`indigo` / `emerald` / `rose` / `amber` / `violet`) that renders a 1px colored strip across the card top via absolute-positioned bar. Corner rounding bumped to `rounded-xl` for a slightly softer SaaS feel.
  - **`StatCard`**: full redesign — top accent strip in the metric's tone, label in `tracking-wider` small caps, colored icon chip with inset ring, larger metric (`text-3xl tabular-nums tracking-tight`), helper line. Tones: `indigo` / `slate` / `positive` / `negative`. Dashboard stats now visually distinguish "You owe" (rose) from "You are owed" (emerald) at a glance.
  - **`Header`**: gradient-mark logo (rounded square, indigo → violet), `backdrop-blur` + `bg-white/80` for a glassier feel without true glassmorphism, wordmark with `tracking-tight`, divider between user info and logout.
  - **`Sidebar`**: active item now uses indigo tint (`bg-indigo-50 text-indigo-700`) with indigo-colored icon; inactive icons muted; section header "Workspace" with letter-spacing. Spacing bumped.
  - **`Avatar`** unchanged in logic — initials + deterministic per-name color (8-color palette).
  - **`ChatPanel`** redesigned as a messaging product: gradient `#` mark in header, live-status pill with ring, own messages = indigo-600 bubbles with rounded-tr-md / rounded-br-md (right side), other messages = white bubbles with avatar + name only on the first message in a same-author run. Day separators ("Today" / "Yesterday" / weekday + date) span the column with hairlines. Friendlier empty state.
  - **`BalanceSummary`** gets a hero summary card with a soft radial blur, emerald gradient for positive / rose gradient for negative / neutral slate when settled. Pairwise rows use semantic colors and bold money. All-members list now has avatars per member.
  - **`SettlementHistory`**: arrow icon chip is colored by direction (rose for outbound, emerald for inbound), amount is colored to match. Same color logic on the dashboard activity feed.
  - **`ExpenseList`**: bolder description, money in `tabular-nums`, semantic colors for "you lent" / "you owe" / "not involved".
  - **`MemberList`**: indigo "Owner" badge with inset ring, hover removes go rose.
  - **`ExpenseForm`**: pill-style segmented split-type picker (active state lifts onto white with a thin ring), indigo accent on checkboxes, amber-toned inline validation message, rose error toast.
  - **`EmptyState`**: bigger gradient icon chip in a bordered card, slightly larger title, increased vertical padding.
  - **`PageHeader`**: page titles bumped to `text-2xl tracking-tight font-semibold`, more bottom margin so sections breathe.
  - **`lib/money`**: `formatMoney` now inserts thousands separators (`$10,000.00`), `formatRelativeDate` added for "Today / Yesterday / 3 days ago / Jun 1, 2026".
  - **`DashboardPage`**: spacing bump, stat cards tinted by tone, recent-activity card and recent-groups card have description sublines, "View all" link uses indigo.
  - **`GroupsPage`**: each group card has a deterministic gradient swatch (6-color palette), member count + expense count chips on the bottom row, relative-time "created" stamp, OWNER chip top-right, hover lifts with indigo-tinted shadow.
  - **`GroupPage`**: column widths bumped (`280px / 1fr / 320px`), gap-5, indigo accent strip on the inline add-expense card.
  - **`ExpensePage`**: amount is the visual hero (`text-5xl font-bold tabular-nums tracking-tight`), kicker label in indigo small-caps shows the split type, paid-by rendered as an indigo pill (`rounded-full bg-indigo-50 border-indigo-100`) with an avatar inside. Split breakdown rows show a small percent chip alongside the dollar amount. Chat dock height bumped to 640px and gets a subtle card shadow.
  - **`BalancesPage`**: 3 hero cards (emerald / rose / neutral) with soft radial accents; per-group rows show a colored balance pill on the right (positive emerald / negative rose / settled slate).
  - **`SettlementsPage`**: paid/received totals use `StatCard` with rose/emerald tones; history rows colored by direction.
  - **`LoginPage` / `RegisterPage`**: gradient-mark brand lockup, soft indigo blob behind the card, indigo "Log in" / "Create one" inline links, `lg` button.
  - **`ProfilePage`**: identity card now has a subtle indigo radial blur and bigger name typography; group rows show the deterministic gradient swatch.
  - **No new dependencies. No backend/API changes. No route changes. No data model changes.**
- `v9` (2026-06-02) — Visual identity pivot to finance-product feel (Splitwise / Ramp / Mercury / Brex direction). Frontend-only; no routes, APIs, schema, hooks, or functionality changed.
  - **Color identity** — primary moved from indigo to **emerald-600**. Negative tone moved from rose to **orange** to feel friendlier (Splitwise convention: orange = you owe, emerald = you are owed). Rose is now reserved for true errors (delete actions, validation toasts). Neutral palette swapped from cold `slate-*` to warm **`stone-*`** everywhere for an off-white, finance-product feel.
  - **Brand mark** — gradient now `from-emerald-400 to-emerald-600` with an inline SVG "split" mark (two horizontal lines, signifying a split). Used in Header, Sidebar mobile drawer, Login, Register.
  - **Less border-heavy** — Cards use `rounded-2xl`, `bg-white`, `ring-1 ring-stone-200/70`, and a soft `shadow-sm shadow-stone-200/40` instead of hard 1px borders. Inputs use `ring-1` too with `focus:ring-2 focus:ring-emerald-500`.
  - **Bigger numbers** — `StatCard` value → `text-4xl font-bold`, ExpensePage hero amount → `text-6xl font-bold tabular-nums tracking-tighter`, balance hero cards → `text-3xl/4xl`, settlement amounts → `text-base font-bold`. All money sticks to `tabular-nums`.
  - **Softer backgrounds** — `AppLayout` switched to `bg-stone-50`; chat background to `bg-stone-50/60`; modal overlay to `bg-stone-900/40`.
  - **Bigger avatars** — `Avatar` size scale bumped (`sm: w-7`, `md: w-9`, `lg: w-12`, `xl: w-16` added for profile hero). Palette swapped to **warm-only** (emerald, amber, rose, orange, teal, yellow, pink, lime) — no cool blues or purples.
  - **More personality**:
    - **BalanceSummary** hero card is now centered, simple, color-coded (emerald / orange / stone) with the amount as the focal point — Splitwise style.
    - **ExpenseList** rows show a colored pill ("you lent $X" emerald / "you owe $X" orange / "not involved" stone) instead of plain text.
    - **GroupsPage** cards: 12×12 colored rounded tile + bold name + member/expense count chips + relative date stamp; OWNER badge stylized.
    - **ChatPanel** own messages are emerald-600 bubbles, others are white with stone ring; input pill (`rounded-full`) like Discord/Slack.
    - **SettlementHistory** rows: colored direction circle (orange outbound / emerald inbound) + bold amount in matching color.
    - **MemberList** OWNER badge: emerald solid pill ("OWNER" caps).
    - **Empty states** use an emerald-tinted icon chip and friendlier copy.
  - **Typography** — page titles → `text-2xl font-bold tracking-tight` (was semibold); `CardHeader` titles → `text-base font-semibold tracking-tight`; inputs and labels jumped from `text-xs` to `text-sm` for better legibility; "OWNER" / category badges use bold caps + colored pill.
  - **Spacing** — `main` vertical padding bumped to `py-8 lg:py-12`. Card padding `lg` raised. Card-to-card gaps `gap-5`.
  - **Settle-up button** is full-width inside the balance card, `lg` size — primary action on the page.
  - Sidebar active state uses emerald (`bg-emerald-50 text-emerald-800` with emerald-600 icon). Inactive icons stay stone.
  - **No purple, indigo, or violet anywhere.** Removed all gradient overlays / radial blur ornaments that read as "marketing".
  - No dependency changes. No backend changes.
- `v10` (2026-06-02) — Currency switched from USD ("$") to **Indian Rupees (₹)** at the presentation layer only. No backend / schema / split / balance / settlement changes.
  - **New `frontend/src/lib/currency.ts`** is the single source of truth for currency display. Exports:
    - `CURRENCY_CODE = 'INR'`, `CURRENCY_SYMBOL = '₹'`, `CURRENCY_LOCALE = 'en-IN'`
    - `formatCurrency(paise)` — uses `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`; divides by 100 internally so callers always pass the raw stored value
    - `formatAmount(paise)` — same number with thousands grouping but **no symbol**, used where the sign is applied externally (e.g. `+${formatAmount(net)}`)
    - `rupeesToPaise(text)` — parses user-entered text into integer paise; tolerates `₹`, commas, whitespace
    - `paiseToRupees(paise)` — plain rupee text string ("12.50") for input prefills
  - `lib/money.ts` slimmed to non-currency helpers (`percentToBps`, `bpsToPercent`, `shareToWeight`, `formatRelativeDate`) plus re-exports of the new currency helpers for backward compatibility.
  - **Storage layer is unchanged.** Backend `Expense.amount`, `ExpenseSplit.amountOwed`, `Settlement.amount` are still integer minor units. The `/100` divisor in `formatCurrency` preserves the prior convention — stored `1000` displays as `₹10.00`, not `₹1,000.00`.
  - **Removed all `formatMoney`/`dollarsToCents`/`centsToDollars` call sites** across the frontend: `BalanceSummary`, `ExpenseList`, `SettlementHistory`, `SettleUpModal`, `ExpenseForm`, `DashboardPage`, `ExpensePage`, `BalancesPage`, `SettlementsPage`. All migrated to `formatCurrency` / `rupeesToPaise` / `paiseToRupees`.
  - **Replaced brittle `formatMoney(x).slice(1)` patterns** (which dropped the `$` to apply external sign) with `formatAmount(x)` — no string slicing.
  - §6 of this doc clarified: storage is integer minor units (paise for the current UI), currency-agnostic at the backend layer.
