# CertPilot MVP — Design Specification

**Date:** 2026-03-31  
**Status:** Approved  
**Builder:** Solo developer with AI agent-assisted development  
**Technical Spec Reference:** `research/2026-03-31-certpilot-technical-spec.md`

---

## 1. Problem

Independent insurance agents spend 15-20 hours/week manually processing Certificate of Insurance (COI) requests — reading emails, verifying coverage, filling ACORD 25 forms, emailing PDFs, and tracking expirations. Each certificate takes 15-30 minutes. Missed renewals expose agencies to E&O liability.

## 2. Solution

CertPilot automates the COI lifecycle: email intake, AI extraction, coverage verification, ACORD 25 generation, human approval, delivery, and tracking. The agent's role reduces to reviewing and clicking Approve (~30 seconds per cert).

## 3. Target Customer

- Independent P&C insurance agencies (3-15 employees)
- 1,000-5,000 active policies
- Using EZLynx, HawkSoft, or NowCerts (not giant Applied Epic shops)
- Owner is tech-curious, frustrated with manual COI work

## 4. Market Position

Every existing COI platform (Certificial, myCOI, TrustLayer) sells to the people who **request** certificates (property managers, GCs, risk teams). Nobody has built for the people who **create** certificates — the insurance agents. CertPilot fills the supply side.

## 5. Architecture

### 5.1 Tech Stack

| Layer | Technology | Hosting |
|-------|-----------|---------|
| Frontend | React + Next.js 15 (App Router) | Vercel |
| Backend | Encore.ts (8 services) | Encore Cloud |
| Database | Single PostgreSQL | Encore Cloud |
| AI | Claude API (Anthropic) | Anthropic Cloud |
| PDF | pdf-lib | Backend (in-process) |
| Email | Gmail API + Microsoft Graph API | Google / Microsoft |
| Auth | Clerk | Clerk Cloud |
| Payments | Stripe | Stripe Cloud |

### 5.2 Backend Services (Encore.ts)

| Service | Responsibility |
|---------|---------------|
| **auth** | Clerk webhook handler, JWT validation, user resolution |
| **agency** | Agency CRUD, settings, Stripe billing |
| **client** | Client + policy + carrier CRUD, fuzzy name matching |
| **email** | Gmail/Outlook OAuth, inbox polling (CronJob every 2 min) |
| **ai** | Claude API classification + extraction, coverage gap rules engine |
| **certificate** | ACORD 25 generation, certificate CRUD, request queue |
| **tracking** | Certificate holder management, expiration monitoring, renewal |
| **notification** | Outbound email sending (cert delivery, reminders) |

### 5.3 Pub/Sub Topics

| Topic | Publisher | Subscriber | Purpose |
|-------|----------|------------|---------|
| `email.incoming` | email | ai | New email → classify + extract |
| `coi.request.parsed` | ai | certificate | Parsed request → prepare draft |
| `certificate.approved` | certificate | notification | Approved cert → send via email |
| `policy.renewed` | tracking | tracking, notification | Renewed → regenerate certs |
| `activity.logged` | all services | tracking | Audit trail writer |

### 5.4 Database

Single PostgreSQL database with 10 tables: agencies, users, carriers, clients, policies, certificate_holders, email_connections, certificate_requests, certificates, activity_log. Full schema in technical spec Section 3.

### 5.5 Frontend Pages

| Route | Purpose |
|-------|---------|
| `/` | Landing page (public) |
| `/dashboard` | Metrics, activity feed, expiring policies |
| `/requests` | COI request queue (agent's main work view) |
| `/requests/[id]` | Request detail + ACORD 25 preview + approve |
| `/clients` | Client list with search |
| `/clients/[id]` | Client detail with policies tab |
| `/certificates` | Issued certificates history |
| `/holders` | Certificate holder directory |
| `/settings` | Agency info, email connections, billing |

## 6. Core Workflow

```
EMAIL → CLASSIFY → EXTRACT → VERIFY → GENERATE → APPROVE → SEND → TRACK
  |        |          |         |          |          |         |       |
  AI      AI         AI      Rules       AI       HUMAN      AI      AI
 polls   Claude    Claude    Engine    pdf-lib   reviews    Gmail   CronJob
inbox   Sonnet    Sonnet  (determ.)  ACORD 25   & signs   /MSFT   monitors
```

## 7. AI Pipeline

1. **Classification** (Claude Sonnet): Is this email a COI request? Returns type + confidence.
2. **Extraction** (Claude Sonnet): Extract client name, holder, requirements, limits, deadline into structured JSON.
3. **Client matching** (pg_trgm fuzzy match): Match extracted name to clients table.
4. **Coverage gap analysis** (deterministic rules engine, NOT AI): Compare requirements vs. actual policy limits. Flag shortfalls, missing endorsements, expired policies.

Coverage gap detection is explicitly rules-based for auditability. No LLM hallucination risk on compliance decisions.

## 8. Entry Wedge Strategy

Start with COI automation → expand to full agency operations platform:

```
Month 1-3:  COI Agent (email intake + ACORD 25 generation + tracking)
Month 3-6:  Email Triage Agent (categorize all email, not just COI)
Month 6-9:  Renewal Manager Agent (track renewals, draft client emails)
Month 9-12: Proposal Agent + Commercial Submission Agent
```

## 9. Pricing

| Tier | Price | Certs/Month | Key Features |
|------|-------|-------------|-------------|
| Starter | $99/mo | 50 | Email intake, AI generation, basic tracking |
| Professional | $199/mo | 200 | + Auto-renewal, bulk operations, holder database |
| Agency | $299/mo | Unlimited | + AMS integration, compliance dashboard, team seats |

## 10. What's IN the MVP

- COI email intake (Gmail + Outlook)
- AI classification + extraction (Claude)
- Coverage gap detection (rules engine)
- ACORD 25 PDF generation (pdf-lib)
- Human-in-the-loop approval queue
- Certificate delivery via email with PDF attachment
- Certificate holder tracking + expiration monitoring
- Policy renewal → auto-regenerate affected certs
- Stripe billing (3 tiers)
- Activity audit log (E&O protection)

## 11. What's OUT of the MVP

- AMS integration (EZLynx, HawkSoft) — requires vendor partnerships
- ACORD 27/28 forms — lower volume
- Batch approve/send — add post-MVP
- Email triage for non-COI types — Phase 2
- Renewal manager agent — Phase 2
- WebSocket/SSE real-time updates — polling is sufficient
- Mobile app — responsive web is enough
- Object storage for PDFs — base64 in PostgreSQL works at MVP scale

## 12. Agent-Parallelization Strategy

The 8 backend services have minimal coupling. The build plan should leverage AI agents working in parallel on independent services, with the solo developer orchestrating integration points.

**Parallelizable groups:**
- Group A: auth + agency + client (data foundation — no external dependencies)
- Group B: email service (Gmail/Outlook OAuth — independent external API work)
- Group C: ai service (Claude API + prompts — independent, can test with mock emails)
- Group D: certificate service + pdf module (ACORD 25 generation — independent once schema exists)
- Group E: tracking + notification (depends on certificate schema but can scaffold in parallel)

**Sequential gates:**
1. Database schema must be complete before any service writes queries
2. Auth must work before any authenticated endpoint can be tested
3. Email polling must work before AI pipeline can process real emails
4. AI extraction must work before certificate generation has real data
5. Certificate generation must work before notification can send certs

## 13. Success Criteria

- An insurance agent can connect their Gmail, receive a COI request email, and have a ready-to-approve ACORD 25 certificate within 60 seconds
- Coverage gaps are correctly detected with zero false negatives on limit shortfalls
- End-to-end flow works: email → parse → generate → approve → send → track
- 5 beta agencies onboarded and processing real COIs within 12 weeks

---

*Full technical specification with database schema, API contracts, and prompts: `research/2026-03-31-certpilot-technical-spec.md`*
