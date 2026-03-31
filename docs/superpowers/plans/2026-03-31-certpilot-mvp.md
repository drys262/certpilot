# CertPilot MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build CertPilot — an AI-powered Certificate of Insurance automation platform that reads COI request emails, extracts requirements, generates ACORD 25 PDFs, and lets insurance agents approve and send certificates in 30 seconds.

**Architecture:** Encore.ts backend (8 services sharing 1 PostgreSQL database) + Next.js 15 frontend. Email intake via Gmail/Outlook APIs, AI extraction via Claude API, PDF generation via pdf-lib, auth via Clerk, billing via Stripe. Pub/Sub decouples async workflows (email → AI → certificate → notification).

**Tech Stack:** Encore.ts, Next.js 15 (App Router), PostgreSQL, Claude API (Anthropic), pdf-lib, Gmail API, Microsoft Graph API, Clerk, Stripe, TanStack Query, Tailwind CSS, react-pdf

**Design Spec:** `docs/superpowers/specs/2026-03-31-certpilot-mvp-design.md`
**Technical Spec:** `research/2026-03-31-certpilot-technical-spec.md`

---

## Dependency Graph

```
PHASE 0: Project Setup (sequential — must complete first)
    │
    ├── PHASE 1A: Backend Data Services ──────────────── PHASE 1B: Frontend Shell
    │   (auth, agency, client services)                  (layout, dashboard, clients pages)
    │   [PARALLELIZABLE]                                 [PARALLELIZABLE with 1A]
    │
    ├── Gate 1: Backend services return data, frontend renders it
    │
    ├── PHASE 2A: Email Service ──── PHASE 2B: AI Service ──── PHASE 2C: Frontend Requests UI
    │   (OAuth, polling)             (classify, extract)         (request queue page)
    │   [PARALLELIZABLE]             [PARALLELIZABLE]            [CAN START with mock data]
    │
    ├── Gate 2: Email arrives → AI processes → request appears in queue
    │
    ├── PHASE 3A: Certificate Service ──── PHASE 3B: PDF Module
    │   (generate, approve, CRUD)          (ACORD 25 filling)
    │   [PARALLELIZABLE]                   [PARALLELIZABLE]
    │
    ├── Gate 3: Request → generate cert → preview PDF → approve
    │
    ├── PHASE 4A: Notification Service ──── PHASE 4B: Tracking Service
    │   (send email with attachment)         (holders, expirations, renewal)
    │   [PARALLELIZABLE]                    [PARALLELIZABLE]
    │
    ├── Gate 4: Full end-to-end flow works
    │
    └── PHASE 5: Billing + Polish (sequential)
        (Stripe, usage limits, error handling, edge cases)
```

---

## File Structure

### Backend (`certpilot-backend/`)

```
certpilot-backend/
├── encore.app.toml
├── package.json
├── tsconfig.json
├── shared/
│   ├── db.ts                    # SQLDatabase declaration
│   ├── types.ts                 # Shared TypeScript interfaces
│   └── errors.ts                # Custom error types
├── auth/
│   ├── auth.ts                  # Clerk webhook, getCurrentUser
│   └── migrations/
│       └── 1_create_agencies_users.up.sql
├── agency/
│   ├── agency.ts                # Agency CRUD, stats, Stripe
│   └── migrations/              # (uses auth migration tables)
├── client/
│   ├── client.ts                # Client, policy, carrier CRUD
│   └── migrations/
│       └── 2_create_clients_policies_carriers.up.sql
├── email/
│   ├── email.ts                 # OAuth flows, connection CRUD, polling cron
│   ├── gmail.ts                 # Gmail API helpers
│   ├── outlook.ts               # Microsoft Graph helpers
│   ├── crypto.ts                # Token encryption/decryption
│   └── migrations/
│       └── 3_create_email_connections.up.sql
├── ai/
│   ├── ai.ts                    # API endpoints for classify, extract, analyze
│   ├── classifier.ts            # Email classification prompt + Claude call
│   ├── extractor.ts             # COI data extraction prompt + Claude call
│   ├── coverage-rules.ts        # Deterministic coverage gap engine
│   └── prompts.ts               # Prompt templates as constants
├── certificate/
│   ├── certificate.ts           # Certificate + request CRUD, generate, approve
│   ├── pdf.ts                   # pdf-lib ACORD 25 filling logic
│   ├── acord25-fields.ts        # Form field name constants
│   ├── templates/
│   │   └── acord25-blank.pdf    # Blank ACORD 25 AcroForm template
│   └── migrations/
│       └── 4_create_certificates.up.sql
├── tracking/
│   ├── tracking.ts              # Holder CRUD, expiration checks, renewal
│   └── migrations/
│       └── 5_create_holders_activity.up.sql
└── notification/
    └── notification.ts          # Send certificate emails, reminders
```

### Frontend (`certpilot-web/`)

```
certpilot-web/
├── package.json
├── next.config.ts
├── tailwind.config.ts
├── app/
│   ├── layout.tsx               # Root layout (Clerk provider, React Query)
│   ├── (marketing)/
│   │   ├── layout.tsx           # Marketing layout (no sidebar)
│   │   └── page.tsx             # Landing page
│   ├── (app)/
│   │   ├── layout.tsx           # App layout (sidebar + topbar, auth required)
│   │   ├── dashboard/
│   │   │   └── page.tsx         # Dashboard
│   │   ├── requests/
│   │   │   ├── page.tsx         # COI request queue
│   │   │   └── [id]/
│   │   │       └── page.tsx     # Request detail + cert preview
│   │   ├── clients/
│   │   │   ├── page.tsx         # Client list
│   │   │   └── [id]/
│   │   │       └── page.tsx     # Client detail + policies
│   │   ├── certificates/
│   │   │   └── page.tsx         # Certificates history
│   │   ├── holders/
│   │   │   └── page.tsx         # Certificate holder directory
│   │   └── settings/
│   │       └── page.tsx         # Agency settings + email + billing
│   ├── sign-in/[[...sign-in]]/
│   │   └── page.tsx             # Clerk sign-in
│   └── sign-up/[[...sign-up]]/
│       └── page.tsx             # Clerk sign-up
├── components/
│   ├── ui/                      # Reusable UI primitives (shadcn/ui)
│   ├── app-sidebar.tsx          # Navigation sidebar
│   ├── top-bar.tsx              # Breadcrumbs, search, notifications
│   ├── data-table.tsx           # Reusable sortable/filterable table
│   ├── status-badge.tsx         # Color-coded status pill
│   ├── confidence-badge.tsx     # AI confidence indicator
│   ├── coverage-gap-alert.tsx   # Coverage gap warning cards
│   ├── pdf-viewer.tsx           # Inline PDF viewer (react-pdf)
│   └── empty-state.tsx          # Illustrated empty states
└── lib/
    ├── api.ts                   # Encore generated client wrapper
    ├── utils.ts                 # Formatting helpers
    └── hooks/
        └── use-polling.ts       # Custom hook for request queue polling
```

---

## Phase 0: Project Setup

### Task 0.1: Initialize Encore.ts Backend

**Files:**
- Create: `certpilot-backend/encore.app.toml`
- Create: `certpilot-backend/package.json`
- Create: `certpilot-backend/tsconfig.json`
- Create: `certpilot-backend/shared/db.ts`
- Create: `certpilot-backend/shared/types.ts`
- Create: `certpilot-backend/shared/errors.ts`

- [ ] **Step 1: Create Encore project**

```bash
mkdir -p certpilot-backend && cd certpilot-backend
encore app create --name=certpilot --lang=ts
```

- [ ] **Step 2: Create shared database declaration**

```typescript
// shared/db.ts
import { SQLDatabase } from "encore.dev/storage/sqldb";

export const db = new SQLDatabase("certpilot", {
  migrations: "./migrations",
});
```

- [ ] **Step 3: Create shared types file**

Create `shared/types.ts` with all shared TypeScript interfaces from the technical spec Section 4 — `UserResponse`, `Agency`, `Client`, `Policy`, `PolicyLimits`, `Endorsement`, `Carrier`, `CoverageGap`, `COIRequirements`, `COIExtractionResult`, `ClassificationResult`, `PaginatedResponse<T>`.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 730-918 for all interface definitions.

- [ ] **Step 4: Create shared errors file**

```typescript
// shared/errors.ts
import { APIError } from "encore.dev/api";

export class NotFoundError extends APIError {
  constructor(entity: string, id: string) {
    super(404, `${entity} not found: ${id}`);
  }
}

export class ForbiddenError extends APIError {
  constructor(message = "Access denied") {
    super(403, message);
  }
}

export class UsageLimitError extends APIError {
  constructor(limit: number) {
    super(429, `Monthly certificate limit reached (${limit}). Upgrade your plan.`);
  }
}
```

- [ ] **Step 5: Install backend dependencies**

```bash
cd certpilot-backend
npm install @anthropic-ai/sdk pdf-lib googleapis @microsoft/microsoft-graph-client stripe @clerk/backend
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: initialize Encore.ts backend with shared db, types, errors"
```

---

### Task 0.2: Initialize Next.js Frontend

**Files:**
- Create: `certpilot-web/` (full Next.js project)
- Create: `certpilot-web/lib/api.ts`

- [ ] **Step 1: Create Next.js project**

```bash
npx create-next-app@latest certpilot-web --typescript --tailwind --app --src-dir=false --import-alias="@/*"
```

- [ ] **Step 2: Install frontend dependencies**

```bash
cd certpilot-web
npm install @clerk/nextjs @tanstack/react-query react-pdf @stripe/stripe-js lucide-react date-fns
npm install -D @types/react-pdf
```

- [ ] **Step 3: Install shadcn/ui for UI primitives**

```bash
npx shadcn@latest init
npx shadcn@latest add button card input label select table badge dialog sheet tabs textarea dropdown-menu separator skeleton toast
```

- [ ] **Step 4: Create Encore API client wrapper**

```typescript
// lib/api.ts
// This file wraps the Encore-generated client.
// After running `encore gen client certpilot-web/lib/client.ts --env=local`,
// the generated client provides type-safe access to all backend endpoints.

// For now, create a placeholder that will be replaced by the generated client:
const API_BASE = process.env.NEXT_PUBLIC_ENCORE_API_URL || "http://localhost:4000";

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(error.message || res.statusText);
  }
  return res.json();
}
```

- [ ] **Step 5: Set up Clerk provider in root layout**

```typescript
// app/layout.tsx
import { ClerkProvider } from "@clerk/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body>{children}</body>
      </html>
    </ClerkProvider>
  );
}
```

- [ ] **Step 6: Create Clerk sign-in and sign-up pages**

```typescript
// app/sign-in/[[...sign-in]]/page.tsx
import { SignIn } from "@clerk/nextjs";
export default function Page() {
  return <SignIn />;
}

// app/sign-up/[[...sign-up]]/page.tsx
import { SignUp } from "@clerk/nextjs";
export default function Page() {
  return <SignUp />;
}
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: initialize Next.js frontend with Clerk, shadcn/ui, TanStack Query"
```

---

### Task 0.3: Database Schema Migration

**Files:**
- Create: `certpilot-backend/auth/migrations/1_create_agencies_users.up.sql`
- Create: `certpilot-backend/client/migrations/2_create_clients_policies_carriers.up.sql`
- Create: `certpilot-backend/email/migrations/3_create_email_connections.up.sql`
- Create: `certpilot-backend/certificate/migrations/4_create_certificates.up.sql`
- Create: `certpilot-backend/tracking/migrations/5_create_holders_activity.up.sql`

- [ ] **Step 1: Write migration 1 — agencies + users + enums**

Create `auth/migrations/1_create_agencies_users.up.sql` with:
- All enum types from spec Section 3.1 (`email_provider`, `request_status`, `certificate_status`, `policy_type`, `activity_action`, `subscription_tier`, `subscription_status`)
- `CREATE EXTENSION IF NOT EXISTS pg_trgm;`
- `agencies` table with all columns from spec lines 265-298
- `users` table with all columns from spec lines 304-319

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 198-319

- [ ] **Step 2: Write migration 2 — carriers + clients + policies**

Create `client/migrations/2_create_clients_policies_carriers.up.sql` with:
- `carriers` table from spec lines 325-342
- `clients` table from spec lines 348-370
- `policies` table from spec lines 376-470 (all limit columns, endorsements JSONB)

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 325-470

- [ ] **Step 3: Write migration 3 — email_connections**

Create `email/migrations/3_create_email_connections.up.sql` with:
- `email_connections` table from spec lines 475-510

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 475-510

- [ ] **Step 4: Write migration 4 — certificate_requests + certificates**

Create `certificate/migrations/4_create_certificates.up.sql` with:
- `certificate_requests` table from spec lines 515-580
- `certificates` table from spec lines 585-650

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 515-650

- [ ] **Step 5: Write migration 5 — certificate_holders + activity_log**

Create `tracking/migrations/5_create_holders_activity.up.sql` with:
- `certificate_holders` table from spec lines 655-690
- `activity_log` table from spec lines 695-718

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 655-718

- [ ] **Step 6: Run migrations and verify**

```bash
cd certpilot-backend
encore run  # This auto-runs migrations on startup
# Verify tables exist by checking Encore dashboard at localhost:9400
```

- [ ] **Step 7: Create seed data script**

Create a seed SQL file with 1 test agency, 2 users, 3 carriers (Hartford, Progressive, Texas Mutual), 5 clients, 10 policies across those clients, and 3 certificate holders.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: add all database migrations — 10 tables, enums, indexes, seed data"
```

---

## Phase 1A: Backend Data Services (Agent-parallelizable)

### Task 1.1: Auth Service

**Files:**
- Create: `certpilot-backend/auth/auth.ts`

- [ ] **Step 1: Implement Clerk webhook handler**

Create `auth/auth.ts` with the `handleClerkWebhook` endpoint from spec lines 768-776. Handle `user.created` (create agency + user), `user.updated` (update user), `user.deleted` (deactivate). Verify webhook signature using `ClerkWebhookSecret`.

- [ ] **Step 2: Implement getCurrentUser endpoint**

Add the `getCurrentUser` endpoint from spec lines 779-786. Query users + agencies table joined on agency_id, return `CurrentUserResponse`.

- [ ] **Step 3: Set up Encore auth handler**

Register a custom auth handler that validates Clerk JWT tokens and injects `{ userId, agencyId, role }` into the request context. All `auth: true` endpoints will use this.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 719-787

- [ ] **Step 4: Test with Encore's built-in API explorer**

```bash
encore run
# Open localhost:9400 → API explorer → test /auth/me
```

- [ ] **Step 5: Commit**

```bash
git add auth/
git commit -m "feat: auth service — Clerk webhook, JWT validation, getCurrentUser"
```

---

### Task 1.2: Agency Service

**Files:**
- Create: `certpilot-backend/agency/agency.ts`

- [ ] **Step 1: Implement agency CRUD endpoints**

Create `agency/agency.ts` with:
- `GET /agency` — return current user's agency
- `PUT /agency` — update agency fields
- `GET /agency/stats` — dashboard statistics (COUNT queries across agency-scoped tables)

All endpoints scoped by `agencyId` from auth context.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 789-887

- [ ] **Step 2: Add Stripe endpoint stubs**

Add `createCheckoutSession`, `createBillingPortal`, and `handleStripeWebhook` as stubs that return placeholder responses. Full implementation in Phase 5.

- [ ] **Step 3: Test with API explorer**

```bash
encore run
# Test GET /agency, PUT /agency, GET /agency/stats
```

- [ ] **Step 4: Commit**

```bash
git add agency/
git commit -m "feat: agency service — CRUD, stats, Stripe stubs"
```

---

### Task 1.3: Client Service

**Files:**
- Create: `certpilot-backend/client/client.ts`

- [ ] **Step 1: Implement client CRUD**

- `GET /clients` — list with search (pg_trgm fuzzy match on name), pagination
- `POST /clients` — create client
- `GET /clients/:id` — get client with policy count
- `PUT /clients/:id` — update client
- `DELETE /clients/:id` — soft delete (set is_active = false)

- [ ] **Step 2: Implement carrier CRUD**

- `GET /carriers` — list all carriers for agency
- `POST /carriers` — create carrier (name, NAIC, AM Best rating)
- `PUT /carriers/:id` — update carrier

- [ ] **Step 3: Implement policy CRUD**

- `GET /clients/:clientId/policies` — list policies for a client
- `POST /clients/:clientId/policies` — create policy with all limit fields
- `PUT /clients/:clientId/policies/:policyId` — update policy
- `DELETE /clients/:clientId/policies/:policyId` — deactivate policy

- [ ] **Step 4: Implement client name matching**

- `GET /clients/match?name=Johnson+Plumbing` — fuzzy match using `similarity()` from pg_trgm. Return best match above 0.3 threshold with confidence score.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 889-1100

- [ ] **Step 5: Test all endpoints with seed data**

```bash
encore run
# Test: GET /clients, POST /clients, GET /clients/match?name=Johnson
```

- [ ] **Step 6: Commit**

```bash
git add client/
git commit -m "feat: client service — client/carrier/policy CRUD, fuzzy name matching"
```

---

## Phase 1B: Frontend Shell (Agent-parallelizable with 1A)

### Task 1.4: App Layout + Navigation

**Files:**
- Create: `certpilot-web/app/(app)/layout.tsx`
- Create: `certpilot-web/components/app-sidebar.tsx`
- Create: `certpilot-web/components/top-bar.tsx`

- [ ] **Step 1: Create app sidebar**

Build `components/app-sidebar.tsx` — vertical navigation sidebar with:
- CertPilot logo at top
- Nav links: Dashboard, Requests (with pending count badge), Clients, Certificates, Holders, Settings
- Active state highlighting based on current route
- User avatar + name at bottom (from Clerk)
- Use lucide-react icons for each nav item

- [ ] **Step 2: Create top bar**

Build `components/top-bar.tsx` — horizontal bar with breadcrumbs (dynamic based on route), notification bell icon, and Clerk `<UserButton>`.

- [ ] **Step 3: Create app layout**

Build `app/(app)/layout.tsx` — wraps all authenticated pages with sidebar + topbar. Use Clerk's `<SignedIn>` to protect. Redirect to `/sign-in` if not authenticated.

- [ ] **Step 4: Create marketing layout**

Build `app/(marketing)/layout.tsx` — simple layout without sidebar for the public landing page.

- [ ] **Step 5: Commit**

```bash
git add app/ components/
git commit -m "feat: app shell — sidebar navigation, topbar, auth-protected layout"
```

---

### Task 1.5: Dashboard Page

**Files:**
- Create: `certpilot-web/app/(app)/dashboard/page.tsx`

- [ ] **Step 1: Build dashboard page**

Create dashboard with:
- 4 stat cards across top: Pending Requests (count, orange), Certs This Month (count/limit, blue), Coverage Gaps (count, red), Time Saved (calculated hours, green)
- Left panel: "Incoming COI Requests" showing 3 most recent requests with status badges and action buttons
- Right panel: "Expiring Soon" showing policies expiring within 30 days
- Bottom: "Connect your email" banner if no email connections exist

Wire stat cards to `GET /agency/stats`. Use TanStack Query for data fetching. Use mock data initially — replace with real API calls when backend is ready.

- [ ] **Step 2: Create reusable components**

Build `status-badge.tsx` (color-coded pills for request/cert status), `confidence-badge.tsx` (green/yellow/red AI confidence), `empty-state.tsx` (illustrated empty states with CTA).

- [ ] **Step 3: Commit**

```bash
git add app/(app)/dashboard/ components/
git commit -m "feat: dashboard page — stat cards, request preview, expiring policies"
```

---

### Task 1.6: Clients Pages

**Files:**
- Create: `certpilot-web/app/(app)/clients/page.tsx`
- Create: `certpilot-web/app/(app)/clients/[id]/page.tsx`
- Create: `certpilot-web/components/data-table.tsx`

- [ ] **Step 1: Build reusable DataTable component**

Create `components/data-table.tsx` — sortable, filterable, paginated table using shadcn Table + custom logic. Props: columns definition, data array, search placeholder, pagination config, onRowClick handler.

- [ ] **Step 2: Build clients list page**

Create `app/(app)/clients/page.tsx`:
- DataTable with columns: Name, Industry, Policies (count), Certificates (count), Status
- Search bar (triggers `GET /clients?query=...`)
- "Add Client" button opens a Sheet/Dialog with client creation form
- Row click navigates to `/clients/[id]`

- [ ] **Step 3: Build client detail page**

Create `app/(app)/clients/[id]/page.tsx`:
- Header: client name, DBA, address, contact info, industry
- Tabs component with 3 tabs:
  - **Policies**: list of policy cards (type icon, carrier, policy number, dates, limits, endorsement badges, status). "Add Policy" button with form.
  - **Certificate Holders**: list of holders who have received certs for this client
  - **Activity**: timeline of activity_log entries for this client
- Each policy card shows coverage limits, active/expiring badges, edit button

- [ ] **Step 4: Commit**

```bash
git add app/(app)/clients/ components/data-table.tsx
git commit -m "feat: clients pages — list with search, detail with policies tabs"
```

---

## GATE 1: Backend + Frontend Integration Test

- [ ] **Verify:** Backend services run (`encore run`), frontend connects, dashboard shows stats, clients page lists seed data, client detail shows policies.

---

## Phase 2A: Email Service (Agent-parallelizable)

### Task 2.1: Email OAuth + Polling

**Files:**
- Create: `certpilot-backend/email/email.ts`
- Create: `certpilot-backend/email/gmail.ts`
- Create: `certpilot-backend/email/outlook.ts`
- Create: `certpilot-backend/email/crypto.ts`

- [ ] **Step 1: Implement token encryption module**

Create `email/crypto.ts` with `encryptToken(plaintext, key)` and `decryptToken(ciphertext, key)` using Node.js `crypto` module (AES-256-GCM). Returns `Buffer` containing IV + auth tag + ciphertext.

- [ ] **Step 2: Implement Gmail OAuth flow**

In `email/email.ts`:
- `GET /email/connect/gmail` — generate Google OAuth2 authorization URL with scopes `gmail.readonly gmail.send gmail.modify`, `access_type: offline`, `prompt: consent`. State = encrypted `{userId, agencyId, provider: "gmail"}`.
- `GET /email/callback` — exchange code for tokens, encrypt tokens, store in `email_connections`, redirect to frontend.

In `email/gmail.ts`:
- Helper functions: `fetchNewMessages(connection)` using Gmail History API (`users.history.list` with `startHistoryId`), `getMessageContent(messageId)` to get full message.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 2277-2378

- [ ] **Step 3: Implement Outlook OAuth flow**

In `email/outlook.ts`:
- Same pattern as Gmail but using Microsoft Graph API
- Scopes: `Mail.Read Mail.Send offline_access User.Read`
- Delta sync using `GET /me/mailFolders/inbox/messages/delta`

- [ ] **Step 4: Implement inbox polling CronJob**

In `email/email.ts`:
- Define Pub/Sub topic: `email.incoming` with `IncomingEmailEvent` type
- `CronJob("poll-inboxes", { schedule: "*/2 * * * *" })` — polls all active connections
- For each connection: decrypt tokens, check expiry (refresh if needed), fetch new messages, publish `IncomingEmailEvent` per message
- Error handling: increment `poll_errors_count`, disable after 10 consecutive failures

- [ ] **Step 5: Implement connection CRUD**

- `GET /email/connections` — list connections for agency
- `DELETE /email/connections/:id` — revoke tokens, delete record

- [ ] **Step 6: Commit**

```bash
git add email/
git commit -m "feat: email service — Gmail/Outlook OAuth, token encryption, inbox polling CronJob"
```

---

## Phase 2B: AI Service (Agent-parallelizable)

### Task 2.2: AI Classification + Extraction

**Files:**
- Create: `certpilot-backend/ai/ai.ts`
- Create: `certpilot-backend/ai/classifier.ts`
- Create: `certpilot-backend/ai/extractor.ts`
- Create: `certpilot-backend/ai/coverage-rules.ts`
- Create: `certpilot-backend/ai/prompts.ts`

- [ ] **Step 1: Create prompts module**

Create `ai/prompts.ts` containing the classification prompt (spec lines 1687-1711) and COI extraction prompt (spec lines 1741-1788) as exported string constants.

- [ ] **Step 2: Implement email classifier**

Create `ai/classifier.ts` with `classifyEmail(subject, body)` function that calls Claude Sonnet with the classification prompt. Returns `{ type, confidence, reasoning }`. Parse JSON response, handle malformed responses gracefully.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 1675-1730

- [ ] **Step 3: Implement COI data extractor**

Create `ai/extractor.ts` with `extractCOIData(subject, body)` function that calls Claude Sonnet with the extraction prompt. Returns `COIExtractionResult` with client name, holder info, requirements, deadline.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 1732-1806

- [ ] **Step 4: Implement coverage gap rules engine**

Create `ai/coverage-rules.ts` with `analyzeCoverageGaps(requirements, policies)` — the deterministic rules engine from spec lines 1813-2018. Check GL limits, auto limits, WC existence, umbrella limits, endorsements (additional insured, waiver of subrogation), policy expiration dates. Returns `CoverageGap[]`.

This is NOT AI — it's a pure comparison function. Critical for auditability.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 1809-2018

- [ ] **Step 5: Create AI service API endpoints**

Create `ai/ai.ts` with:
- `POST /ai/classify` — classify an email
- `POST /ai/extract-coi` — extract COI data from email
- `POST /ai/analyze-coverage` — run coverage gap analysis for a request

- [ ] **Step 6: Create Pub/Sub subscriber for email.incoming**

Subscribe to `email.incoming` topic. Full pipeline:
1. Classify email → if not `coi_request`, discard
2. Extract COI data
3. Fuzzy-match client name via `GET /clients/match`
4. Find or create certificate_holder
5. Fetch matched client's policies, run coverage gap analysis
6. INSERT into `certificate_requests` with all extracted + analyzed data
7. Log activity: `cert_request_received`

- [ ] **Step 7: Test with mock email data**

Test the full pipeline by publishing a mock `IncomingEmailEvent` with a realistic COI request email body. Verify a `certificate_requests` row is created with correct extracted data.

- [ ] **Step 8: Commit**

```bash
git add ai/
git commit -m "feat: AI service — classification, extraction, coverage gap engine, email subscriber"
```

---

## Phase 2C: Frontend Requests UI (Can start with mock data)

### Task 2.3: Requests Queue Page

**Files:**
- Create: `certpilot-web/app/(app)/requests/page.tsx`

- [ ] **Step 1: Build requests queue page**

Create request queue with:
- DataTable: Status badge, Client, Holder, Requirements summary, Confidence badge, Deadline, Received time, Actions
- Filters: status dropdown, date range
- Confidence badge: green (>90%), yellow (70-89%), red (<70%)
- Action buttons: "Generate & Send" (for ready requests), "View Details" (for gaps/review)
- Auto-poll every 10 seconds using custom `usePolling` hook
- "Manual Request" button for creating COI requests without email

- [ ] **Step 2: Commit**

```bash
git add app/(app)/requests/
git commit -m "feat: requests queue page — status filters, confidence badges, auto-polling"
```

---

### Task 2.4: Request Detail Page

**Files:**
- Create: `certpilot-web/app/(app)/requests/[id]/page.tsx`
- Create: `certpilot-web/components/coverage-gap-alert.tsx`
- Create: `certpilot-web/components/pdf-viewer.tsx`

- [ ] **Step 1: Build coverage gap alert component**

Create `components/coverage-gap-alert.tsx` — card showing each gap with severity icon (red for critical, amber for warning), description, and suggested action.

- [ ] **Step 2: Build PDF viewer component**

Create `components/pdf-viewer.tsx` — inline PDF viewer using `react-pdf`. Props: `pdfBase64`, zoom controls, page navigation.

- [ ] **Step 3: Build request detail page**

Split-pane layout:
- **Left panel (50%):**
  - Original email text in collapsed gray box
  - "AI Extracted Requirements" card — editable form fields (client dropdown, holder name/address, each requirement)
  - Client assignment: auto-matched with confidence badge + dropdown to reassign
  - Coverage gap alerts (if any)
  - Buttons: "Generate Certificate", "Reject"
- **Right panel (50%):**
  - PDF preview (empty until cert generated, then shows ACORD 25)
  - "Approve & Send" button (appears after generation)
  - Delivery options: email to holder + CC to client (checkboxes)

- [ ] **Step 4: Wire up actions**

- "Generate Certificate" → `POST /certificates/generate`
- "Approve & Send" → `POST /certificates/:id/approve-and-send`
- "Reject" → `POST /certificates/:id/reject` with reason dialog
- Client reassignment → `POST /requests/:id/assign-client`

- [ ] **Step 5: Commit**

```bash
git add app/(app)/requests/ components/coverage-gap-alert.tsx components/pdf-viewer.tsx
git commit -m "feat: request detail page — split pane, extracted data, PDF preview, approve flow"
```

---

## GATE 2: Email → AI → Request Queue Integration Test

- [ ] **Verify:** Connect a test Gmail inbox, send a COI request email to it, wait for polling (2 min), confirm request appears in the queue with correct extracted data and coverage gap analysis.

---

## Phase 3A: Certificate Service (Agent-parallelizable)

### Task 3.1: Certificate Generation + CRUD

**Files:**
- Create: `certpilot-backend/certificate/certificate.ts`

- [ ] **Step 1: Implement certificate generation**

`POST /certificates/generate`:
1. Check agency cert usage vs monthly limit
2. Fetch certificate_request + client + policies + carriers
3. Build `PolicySnapshot` JSONB (immutable record of all coverage at generation time)
4. Call PDF module to fill ACORD 25 (Task 3.2)
5. Generate cert number: `CERT-{YEAR}-{SEQUENCE}`
6. INSERT into certificates (status = 'draft')
7. UPDATE certificate_requests status = 'ready'
8. Increment `agency.certs_this_month`
9. Return preview with base64 PDF

- [ ] **Step 2: Implement approve, reject, and send endpoints**

- `POST /certificates/:id/approve` — set status=approved, log activity
- `POST /certificates/:id/approve-and-send` — approve + publish `CertificateApprovedEvent`
- `POST /certificates/:id/reject` — set status, record rejection reason
- `POST /certificates/:id/regenerate` — rebuild PDF with updated data

- [ ] **Step 3: Implement certificate + request CRUD**

- `GET /certificates` — list with filters (client, holder, status), pagination
- `GET /certificates/:id` — full detail
- `GET /certificates/:id/pdf` — return base64 PDF for download
- `GET /requests` — list requests (queue view)
- `GET /requests/:id` — single request detail
- `PUT /requests/:id` — update extracted data
- `POST /requests/:id/assign-client` — reassign client, re-run coverage analysis
- `POST /requests/manual` — create manual request (not from email)

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 1100-1674

- [ ] **Step 4: Define Pub/Sub topic**

```typescript
export const certificateApprovedTopic = new Topic<CertificateApprovedEvent>(
  "certificate.approved",
  { deliveryGuarantee: "at-least-once" }
);
```

- [ ] **Step 5: Commit**

```bash
git add certificate/
git commit -m "feat: certificate service — generate, approve, reject, CRUD, request queue"
```

---

## Phase 3B: PDF Module (Agent-parallelizable)

### Task 3.2: ACORD 25 PDF Generation

**Files:**
- Create: `certpilot-backend/certificate/pdf.ts`
- Create: `certpilot-backend/certificate/acord25-fields.ts`
- Add: `certpilot-backend/certificate/templates/acord25-blank.pdf`

- [ ] **Step 1: Obtain and prepare ACORD 25 template**

Get a blank ACORD 25 AcroForm PDF. Inspect all form field names using pdf-lib:

```typescript
// Quick script to list all form fields in the template
import { PDFDocument } from "pdf-lib";
import * as fs from "fs";

const pdfBytes = fs.readFileSync("./certificate/templates/acord25-blank.pdf");
const pdfDoc = await PDFDocument.load(pdfBytes);
const form = pdfDoc.getForm();
form.getFields().forEach(f => console.log(f.getName(), f.constructor.name));
```

Map each discovered field name to the constants in `acord25-fields.ts`.

- [ ] **Step 2: Create field mapping constants**

Create `certificate/acord25-fields.ts` with the full `ACORD25_FIELD_MAP` from spec lines 2042-2130. Maps logical names (producerName, glEachOccurrence, etc.) to the actual PDF form field names.

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 2035-2130

- [ ] **Step 3: Implement PDF filling logic**

Create `certificate/pdf.ts` with `generateAcord25Pdf(snapshot: PolicySnapshot): Promise<Uint8Array>`:
- Load template PDF with pdf-lib
- Fill all sections: producer (agency info), insured (client), insurers A-D (carriers + NAIC), GL coverage, auto coverage, WC coverage, umbrella coverage, description of operations, certificate holder
- Set checkboxes: occurrence/claims-made, additional insured, waiver of subrogation, auto types
- Format all monetary values from cents to display format (e.g., 100000000 → "1,000,000")
- Flatten form fields (makes PDF non-editable)
- Return PDF bytes

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 2130-2276

- [ ] **Step 4: Test PDF generation with mock data**

Generate a test certificate with sample policy data. Open the resulting PDF and visually verify all fields are correctly filled.

- [ ] **Step 5: Commit**

```bash
git add certificate/pdf.ts certificate/acord25-fields.ts certificate/templates/
git commit -m "feat: ACORD 25 PDF generation — field mapping, pdf-lib filling, all coverage sections"
```

---

## GATE 3: Certificate Generation Integration Test

- [ ] **Verify:** Create a request (manually or via email), click Generate, see the ACORD 25 PDF preview with correct data, click Approve.

---

## Phase 4A: Notification Service (Agent-parallelizable)

### Task 4.1: Email Sending

**Files:**
- Create: `certpilot-backend/notification/notification.ts`

- [ ] **Step 1: Implement certificate email sending**

`POST /notifications/send-certificate`:
1. Fetch certificate + base64 PDF
2. Fetch agency's email_connection
3. Build email (to: holder, cc: client, subject: "Certificate of Insurance - {ClientName}", professional HTML body, PDF attachment)
4. Send via Gmail API (RFC 2822 MIME, base64url-encoded) or Microsoft Graph API (JSON with base64 attachment)
5. UPDATE certificate status = 'sent', sent_at, sent_to_email
6. Log activity: cert_sent

Reference: `research/2026-03-31-certpilot-technical-spec.md` lines 2277-2378 (outbound email section)

- [ ] **Step 2: Subscribe to certificate.approved topic**

```typescript
new Subscription(certificateApprovedTopic, "send-cert-on-approve", {
  handler: async (event) => {
    if (event.sendImmediately) {
      await sendCertificateEmail(event.certificateId, event.holderEmail);
    }
  },
});
```

- [ ] **Step 3: Implement expiration reminder emails**

`POST /notifications/send-reminder` (internal) — sends agency owner an email listing policies expiring within N days and how many certificates are affected.

- [ ] **Step 4: Commit**

```bash
git add notification/
git commit -m "feat: notification service — send cert via Gmail/Outlook, auto-send on approve, reminders"
```

---

## Phase 4B: Tracking Service (Agent-parallelizable)

### Task 4.2: Holder Management + Expiration Tracking

**Files:**
- Create: `certpilot-backend/tracking/tracking.ts`

- [ ] **Step 1: Implement holder CRUD**

- `GET /holders` — list with search (pg_trgm)
- `GET /holders/:id` — detail with linked certificates
- `POST /holders` — create holder with default requirements
- `PUT /holders/:id` — update holder
- `DELETE /holders/:id` — delete holder

- [ ] **Step 2: Implement expiration monitoring**

- `GET /tracking/expiring` — returns policies expiring within N days (default 30), including count of affected certificates and holders
- CronJob `check-expirations` (daily at 8 AM) — find expiring policies at 30/14/7 day thresholds, send reminders via notification service

- [ ] **Step 3: Implement policy renewal flow**

`POST /tracking/renew-policy`:
1. Update policy with new dates/limits
2. Find all certificates with status='sent' whose `policy_snapshot` includes this policy type
3. For each: mark old cert as 'superseded', build new PolicySnapshot, generate new ACORD 25 PDF, insert new cert (status='draft', auto_renewed=true)
4. Log activity: policy_renewed
5. Return count of regenerated certs

- [ ] **Step 4: Commit**

```bash
git add tracking/
git commit -m "feat: tracking service — holder CRUD, expiration monitoring, policy renewal"
```

---

### Task 4.3: Remaining Frontend Pages

**Files:**
- Create: `certpilot-web/app/(app)/certificates/page.tsx`
- Create: `certpilot-web/app/(app)/holders/page.tsx`
- Create: `certpilot-web/app/(app)/settings/page.tsx`

- [ ] **Step 1: Build certificates history page**

DataTable showing all issued certs: Cert Number, Client, Holder, Issue Date, Status badge, Sent Date, Actions (View PDF download, Regenerate). Filters: status, client, holder, date range.

- [ ] **Step 2: Build holders directory page**

DataTable showing all certificate holders: Name, Address, Linked Clients count, Last Cert Sent date, Status. Filters: All, Active, Expiring Soon. Click to view detail with all certs sent to that holder.

- [ ] **Step 3: Build settings page**

Tabbed layout:
- **Agency Info**: editable form (name, legal name, address, phone, license)
- **Email Connections**: list connected accounts with green badges, Connect Gmail / Connect Outlook buttons, Disconnect
- **Preferences**: auto-send toggle, default description template textarea, timezone dropdown
- **Billing**: current plan badge, usage meter (certs this month / limit), Upgrade button (wired in Phase 5)

- [ ] **Step 4: Commit**

```bash
git add app/(app)/certificates/ app/(app)/holders/ app/(app)/settings/
git commit -m "feat: certificates history, holders directory, settings pages"
```

---

## GATE 4: Full End-to-End Integration Test

- [ ] **Verify the complete flow:**
1. Connect Gmail on settings page
2. Send a COI request email to connected inbox
3. Wait 2 minutes for polling
4. Request appears in queue with extracted data + coverage gaps
5. Click into request detail → see extracted requirements + coverage verification
6. Click "Generate Certificate" → see ACORD 25 PDF preview
7. Click "Approve & Send" → certificate emailed to holder with PDF attachment
8. Certificate appears in certificates history with "Sent" status
9. Holder appears in holders directory
10. Dashboard stats update

---

## Phase 5: Billing + Polish

### Task 5.1: Stripe Integration

**Files:**
- Modify: `certpilot-backend/agency/agency.ts` (replace Stripe stubs)
- Modify: `certpilot-web/app/(app)/settings/page.tsx` (billing tab)

- [ ] **Step 1: Create Stripe products and prices**

In Stripe dashboard, create:
- Product: "CertPilot Starter" → Price: $99/month
- Product: "CertPilot Professional" → Price: $199/month
- Product: "CertPilot Agency" → Price: $299/month

- [ ] **Step 2: Implement Stripe checkout and portal**

Replace stubs in `agency/agency.ts`:
- `createCheckoutSession` — create Stripe Checkout Session for subscription
- `createBillingPortal` — create Stripe Billing Portal session
- `handleStripeWebhook` — handle subscription lifecycle events (checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated, customer.subscription.deleted)

- [ ] **Step 3: Add usage enforcement**

In `certificate/certificate.ts` `generateCertificate` endpoint, add check:
```typescript
if (agency.certsThisMonth >= agency.monthlyCertLimit) {
  throw new UsageLimitError(agency.monthlyCertLimit);
}
```

- [ ] **Step 4: Wire billing tab in settings**

Show current plan, usage meter bar, "Upgrade" button (→ Stripe Checkout), "Manage Billing" button (→ Stripe Portal).

- [ ] **Step 5: Commit**

```bash
git add agency/ certificate/ app/(app)/settings/
git commit -m "feat: Stripe billing — checkout, portal, webhooks, usage enforcement"
```

---

### Task 5.2: Landing Page

**Files:**
- Create: `certpilot-web/app/(marketing)/page.tsx`

- [ ] **Step 1: Build landing page**

Create the public marketing page with:
- Hero section (dark navy bg): headline, subheadline, CTA buttons, dashboard screenshot
- Social proof bar
- 3 feature columns
- "How it works" 4-step section
- Pricing cards (3 tiers)
- Bottom CTA
- Footer

Use the Stitch designs as reference for layout and styling.

- [ ] **Step 2: Commit**

```bash
git add app/(marketing)/
git commit -m "feat: landing page — hero, features, pricing, CTA"
```

---

### Task 5.3: Polish + Edge Cases

**Files:**
- Various existing files

- [ ] **Step 1: Error handling**

Add user-friendly error messages for: network failures, auth errors, usage limits, AI parse failures. Add retry logic for Claude API calls (3 retries with exponential backoff). Add toast notifications for success/error states.

- [ ] **Step 2: Loading states**

Add skeleton screens to all pages using shadcn Skeleton. Add optimistic updates for approve/send actions.

- [ ] **Step 3: Edge cases**

- Duplicate email detection (skip emails with same `source_email_id`)
- "Re-parse" button on request detail (re-run AI extraction)
- Manual COI request creation form (for phone/walk-in requests)
- Empty states on all pages with helpful CTAs

- [ ] **Step 4: Activity logging**

Ensure all major actions log to `activity_log` table: cert generated, approved, sent, rejected, client created/updated, policy updated, email connected/disconnected. Wire activity feed on dashboard.

- [ ] **Step 5: Final end-to-end test**

Run through the complete flow 3 times with different scenarios:
1. Happy path: all requirements met, one-click approve
2. Coverage gap: auto limit short, override and generate anyway
3. Low confidence: AI can't match client, manual assignment needed

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: polish — error handling, loading states, edge cases, activity logging"
```

---

## Post-MVP: Beta Launch Checklist

- [ ] Deploy backend to Encore Cloud production environment
- [ ] Deploy frontend to Vercel production
- [ ] Configure production secrets (Clerk, Stripe, Anthropic, Gmail, Outlook)
- [ ] Set up error alerting (Encore Cloud monitoring)
- [ ] Write README with setup instructions
- [ ] Recruit 5-10 beta agencies from insurance communities (IIABA, Reddit, LinkedIn)
- [ ] Weekly feedback calls with beta users
- [ ] Monitor AI confidence scores for prompt degradation
- [ ] Iterate on prompts based on real email data

---

## Agent Dispatch Strategy

For each phase, here's how to dispatch agents:

| Phase | Agents to Dispatch in Parallel | Dependencies |
|-------|-------------------------------|--------------|
| **Phase 0** | Sequential — one agent for setup | None |
| **Phase 1** | Agent A: Tasks 1.1 + 1.2 + 1.3 (backend services) | Phase 0 |
|  | Agent B: Tasks 1.4 + 1.5 + 1.6 (frontend) | Phase 0 |
| **Phase 2** | Agent A: Task 2.1 (email service) | Phase 1 schema |
|  | Agent B: Task 2.2 (AI service) | Phase 1 schema |
|  | Agent C: Tasks 2.3 + 2.4 (frontend requests UI) | Phase 1 frontend shell |
| **Phase 3** | Agent A: Task 3.1 (certificate service) | Phase 2 AI service |
|  | Agent B: Task 3.2 (PDF module) | Phase 0 (independent) |
| **Phase 4** | Agent A: Task 4.1 (notification) | Phase 3 cert service |
|  | Agent B: Task 4.2 (tracking) | Phase 3 cert service |
|  | Agent C: Task 4.3 (remaining frontend) | Phase 3 |
| **Phase 5** | Sequential — you orchestrate polish | All previous phases |
