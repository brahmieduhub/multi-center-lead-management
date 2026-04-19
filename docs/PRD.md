# Product Requirements Document — BRAHMI EduHUB Lead Management

**Source:** Repository `lead-processing-agent` (Next.js app)  
**Document type:** As-built PRD (reflects shipped behavior)

---

## 1. Executive summary

The product is an internal **lead management system** for **BRAHMI EduHUB** (“Lead Management” in the shell). It supports **multi-branch** education centers, **role-based access**, **lead CRUD**, **interactions** (calls / walk-ins), **assignments**, **call lists**, **reporting**, optional **pivot/SQL dashboards**, and an **admin SQL console**. A **marketing-style landing page** (`/`) is separate from the authenticated **app shell** (sidebar + top bar).

---

## 2. Goals & problems addressed (inferred from implementation)

| Goal | How the codebase addresses it |
|------|-------------------------------|
| Centralize inquiry/leads across branches | `branch_id` on leads, schools, call lists; branch selector & session `current_branch_id` |
| Control who sees what | Roles + `user_branches`; staff scoped to assignments; admins see branch scope |
| Counselor workflow | Assignments, “next lead”, call lists with sequences and completion |
| Visibility for managers | Dashboard stats, EOD reports, delayed follow-ups, staff summary, leads report |
| Operability without a separate BI tool (optional) | Pivot dashboards (`/reports/framework`), raw SQL console for admins |

---

## 3. Personas & roles

Implemented in `UserRole`: **`super_admin`**, **`branch_admin`**, **`staff`**.

| Role | Typical access (from `AppSidebar` + API patterns) |
|------|---------------------------------------------------|
| **Super admin** | Full nav including **Branches**; broad data access |
| **Branch admin** | Dashboard, leads, users, assignments, call lists, reports, pivot dashboards, SQL console — **not** branches admin page |
| **Staff** | Dashboard, leads, call lists, profile — **no** users/assignments/reports/branches/SQL |

**Branch context:** Users may have multiple branches via `user_branches`; the UI can **switch current branch** (`/api/branches/switch`), which narrows lead listing when a branch is selected.

---

## 4. Core domain objects

Derived from `lib/types.ts` and DB layer usage:

- **Branch** — `code`, `name` (e.g. seeded: SUNCITY, SHAIKPET, MADHAPUR).
- **User** — name, email, role; linked to branches; optional **current branch** on session.
- **Lead** — student/parent/contact fields, **status** (`new` \| `in progress` \| `closed` \| `admitted`), **gender**, **school**, **follow-up date**, **assignment** (`assignedUserId`, `assignedDate`), **branch**, comments/source, timestamps.
- **School** — name, scoped to branch.
- **Interaction** — type `call` \| `walkin`; notes; extended call fields (call level, connected option, stream, interest, next action, follow-up, remarks, not-interested reason).
- **Call list** — named list per **branch**, owned by user, created by admin; **items** link leads with sequence and **pending/done** status.

---

## 4b. Call priority scoring (rule-based)

Leads can be listed with **Sort → Call priority (score)** (`GET /api/leads?sort=priority`). Higher scores are intended to be contacted sooner.

Factors (see `lib/lead-scoring.ts`): **school tier** (JSON map env `LEAD_SCORE_SCHOOL_WEIGHTS`), **due/overdue follow-up date**, **interaction engagement** (count + connected calls + Positive/Warm, capped), **staleness** (days since last interaction **before** the cooldown window — interactions in the last N days do not count toward “how long waiting”), **cooldown penalty** if **any** interaction occurred in the last N days (default **2** via `LEAD_SCORE_COOLDOWN_DAYS`), and a small boost for **status `new`**.

Staff **Next lead** (`/api/leads/next`) picks the assigned lead with the **highest priority score** (same rules). Optional env tunables include `LEAD_SCORE_STALENESS_PER_DAY`, `LEAD_SCORE_COOLDOWN_PENALTY`, `LEAD_SCORE_MAX_INTERACTION_BONUS`, etc.

---

## 5. Functional requirements (as implemented)

### 5.1 Authentication & session

- **Login** via email/password (`/api/auth/login`).
- Passwords stored with **scrypt** (`salt:hash`) in `lib/auth.ts`.
- **HTTP-only session cookie** (~30 days), server-side sessions in DB.
- **Logout**, **current user** (`/api/auth/me`).
- **`getCurrentUser`** gates most APIs.

### 5.2 Marketing / entry

- **`/`** — Static “portal” sections (programs, features, testimonials, footer). **“Leads Login”** links to `/leads` (not a dedicated `/login` in the samples reviewed).

### 5.3 Dashboard

- **`/dashboard`** — Uses **`/api/dashboard`** → `getDashboardStats` scoped by **current branch** when present.
- Visualizations (donut/bar-style widgets) driven by API stats.

### 5.4 Leads

- **List** with pagination, filters (school, status, follow-up date, call/interest filters, search, assignment filter including “unassigned”).
- **Role behavior:** Staff typically see leads **assigned to them**; admins see branch-scoped lists per rules in `GET /api/leads`.
- **Create** (`/leads/new`), **detail** (`/leads/[id]`), **import** (`/leads/import` + `/api/leads/import`).
- **Assign** (`/api/leads/assign`, `/api/leads/assignments`).
- **Next lead** for workflow (`/api/leads/next`).
- **Stats** endpoint (`/api/leads/stats`).
- **Soft delete / restore** patterns exist in `lib/db` (trash flows).
- **Cleanup** API (`/api/leads/cleanup`) for maintenance-style operations.

### 5.5 Interactions

- CRUD-style access per lead (`/api/leads/[id]/interactions`) for logging calls/walk-ins and outcomes.

### 5.6 Users & branches

- **User management** UI (`/users`, `/users/[id]`) with APIs under `/api/users`, branch membership (`/api/users/[id]/branches`).
- **Branches** listing and detail for super admin (`/branches`, `/api/branches`, `/api/branches/[id]`).
- **Profile** (`/profile`, `/api/profile`).

### 5.7 Assignments

- **`/assignments`** + `/api/leads/assignments` — lead assignment workflows for admins.

### 5.8 Call lists

- **Manage lists** (`/call-lists`, `/api/call-lists`) and **“my”** view (`/call-lists/my`).
- List **items** APIs (`/api/call-lists/[id]/items`, list by id).

### 5.9 Reports

- **Leads report** (`/reports`) — filters by school, status, interest/call level, assignee, date range, follow-up; backed by `/api/reports/leads`.
- **EOD** (`/reports/eod`, `/api/reports/eod`, raw variant).
- **Staff summary** (`/api/reports/staff-summary`).
- **Delayed follow-ups** — summary + detail pages and APIs.
- **Pivot dashboards** (`/reports/framework`, `/reports/framework/[slug]`) — preset layouts in `lib/report-framework/dashboards/presets.ts` (e.g. “sales” demo datasets); can use **`REPORT_DATA_SOURCE=sql-postgres`** and **`REPORT_SQL_TABLES`** to point at Postgres (see `load-fact-rows` / framework page copy).

### 5.10 Admin SQL console

- **`/admin/sql`** — Executes **SELECT** (auto-`LIMIT`), **INSERT/UPDATE/DELETE**, **CREATE/ALTER/DROP** with validation; **super_admin** and **branch_admin** only (`/api/admin/sql`). Saved queries API (`/api/admin/sql/queries`).

### 5.11 Developer / operations endpoints

- **`/api/setup`** — **Bootstrap first super_admin** (documented in code as temporary; creates fixed admin user).
- **`/seed`** — DB migration button (branch schema) + seed + clear (non-production guards on seed).
- **Debug:** `/api/debug/db-env`, `/api/debug/env-all` — environment introspection (should be locked down in production in a real deployment).

---

## 6. Data & storage

- **Primary persistence:** **PostgreSQL** via `pg` `Pool` when `POSTGRES_URL` or `DATABASE_URL` is set (`lib/database-url.ts`, `lib/db.ts`).
- **Fallback:** **In-memory** store when Postgres is unavailable (`getStorageMode()`), for local/dev without DB.
- **No checked-in SQL migration folder** — one-off **branch migration** is applied via **`/api/seed/migrate-branches`** (DDL for branches / `branch_id` / junction tables / session branch).

---

## 7. Non-functional requirements (observed)

| Area | Implementation |
|------|------------------|
| **Framework** | Next.js **16**, React **18**, App Router |
| **Styling** | Tailwind CSS; sidebar shell; Recharts available |
| **Hosting assumptions** | Env vars typical of **Vercel** / hosted Postgres (`POSTGRES_URL`) |
| **Security notes** | Session cookie httpOnly; timing-safe password verify; SQL console is powerful — role-gated but high risk if exposed |

---

## 8. Explicit non-goals / gaps (from code vs. a full commercial LMS)

- Not a **student information system** or admissions portal for parents; **`/`** is marketing-style content.
- **Pivot presets** include **sample “sales” datasets** unless wired to real tables via env — treat **framework** as **pluggable analytics**, not necessarily production reporting until configured.
- **Login flow** appears coupled to **`/leads`** as entry in the home page link; there may not be a dedicated login route.
- **Setup** and **debug env** routes are **operational debt** if left enabled in production.

---

## 9. Success metrics (suggested — not codified in repo)

The codebase does not define KPIs. Product metrics you might attach in a future PRD revision: lead conversion by branch, counselor activity (interactions/day), SLA on follow-ups, call list completion rates, report usage.

---

## 10. Appendix: Primary routes map

| Area | Routes |
|------|--------|
| App home | `/dashboard` |
| Leads | `/leads`, `/leads/new`, `/leads/import`, `/leads/[id]` |
| Users / branches | `/users`, `/users/[id]`, `/branches`, `/branches/[id]` |
| Ops | `/assignments`, `/call-lists`, `/call-lists/my` |
| Reports | `/reports`, `/reports/eod`, `/reports/delayed-followups`, `/reports/framework/...` |
| Admin | `/admin/sql`, `/seed` |
| APIs | Under `/api/...` as listed in repo (auth, leads, reports, admin, seed, debug) |
