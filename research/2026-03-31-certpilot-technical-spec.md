# CertPilot Technical Specification — MVP

**Version:** 1.0  
**Date:** 2026-03-31  
**Status:** Draft  
**Author:** Architecture Team

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Architecture](#2-system-architecture)
3. [Database Schema](#3-database-schema)
4. [Encore Services (Backend)](#4-encore-services-backend)
5. [AI Pipeline](#5-ai-pipeline)
6. [PDF Generation](#6-pdf-generation)
7. [Email Integration](#7-email-integration)
8. [Frontend Pages (Next.js App Router)](#8-frontend-pages-nextjs-app-router)
9. [API Flow Diagrams](#9-api-flow-diagrams)
10. [Security Considerations](#10-security-considerations)
11. [MVP Build Timeline](#11-mvp-build-timeline)
12. [Appendix](#12-appendix)

---

## 1. Executive Summary

### Problem

Independent insurance agents spend 15-20 hours per week manually processing Certificate of Insurance (COI) requests. Each certificate requires reading an email request, verifying client coverage, filling out an ACORD 25 form by hand, and emailing the completed PDF. This takes 15-30 minutes per certificate and is error-prone, with missed renewals exposing agencies to E&O liability.

### Solution

CertPilot automates the entire COI lifecycle: email intake, AI-powered data extraction, coverage verification, ACORD 25 PDF generation, delivery, tracking, and auto-renewal. The human agent's role is reduced to a single step -- review and approve -- taking approximately 30 seconds per certificate.

### Core Workflow

```
REQUEST --> VERIFY --> GENERATE --> APPROVE --> SEND --> TRACK --> AUTO-RENEW
   |          |          |           |          |        |           |
   AI        AI         AI        HUMAN       AI       AI          AI
 reads     checks     fills     reviews     sends   monitors   regenerates
 email    coverage   ACORD 25   & signs     email  expirations  on renewal
```

### Tech Stack

| Layer          | Technology                           | Hosting           |
|----------------|--------------------------------------|--------------------|
| Frontend       | React + Next.js 15 (App Router)      | Vercel             |
| Backend        | Encore.ts                            | Encore Cloud       |
| Database       | PostgreSQL (single, Encore-managed)  | Encore Cloud       |
| AI             | Claude API (Anthropic)               | Anthropic Cloud    |
| PDF            | pdf-lib                              | Backend (in-process)|
| Email In/Out   | Gmail API + Microsoft Graph API      | Google/Microsoft   |
| Auth           | Clerk                                | Clerk Cloud        |
| Payments       | Stripe                               | Stripe Cloud       |

---

## 2. System Architecture

### 2.1 High-Level Architecture Diagram

```
                            +------------------+
                            |    CLERK AUTH     |
                            |  (User Identity)  |
                            +--------+---------+
                                     |
                                     | JWT
                                     v
+---------------------+    +---------------------+    +---------------------+
|                     |    |                     |    |                     |
|   NEXT.JS FRONTEND  |--->|   ENCORE.TS BACKEND |<---|   EXTERNAL APIs    |
|   (Vercel)          |    |   (Encore Cloud)    |    |                     |
|                     |    |                     |    |  - Claude API       |
|  /dashboard         |    |  auth service       |    |  - Gmail API        |
|  /requests          |    |  agency service     |    |  - MS Graph API     |
|  /requests/[id]     |    |  client service     |    |  - Stripe API       |
|  /clients           |    |  email service      |    |  - Clerk Webhooks   |
|  /clients/[id]      |    |  ai service         |    |                     |
|  /certificates      |    |  certificate service|    +---------------------+
|  /holders           |    |  tracking service   |
|  /settings          |    |  notification svc   |
|                     |    |                     |
+---------------------+    +--------+------------+
                                     |
                            +--------+---------+
                            |   POSTGRESQL     |
                            | (Single Database)|
                            | (Encore-managed) |
                            +------------------+
```

### 2.2 Service Architecture (Encore.ts)

Encore.ts organizes the backend into services, each a folder at the project root. All services share a single PostgreSQL database.

```
certpilot-backend/
|-- encore.app.toml
|-- auth/
|   |-- auth.ts              # Clerk webhook handler, user lookup
|   |-- migrations/
|-- agency/
|   |-- agency.ts            # Agency CRUD, settings
|   |-- migrations/
|-- client/
|   |-- client.ts            # Client, policy, carrier CRUD
|   |-- migrations/
|-- email/
|   |-- email.ts             # OAuth flows, inbox polling, sending
|   |-- gmail.ts             # Gmail-specific logic
|   |-- outlook.ts           # Microsoft Graph-specific logic
|   |-- migrations/
|-- ai/
|   |-- ai.ts                # Claude API integration
|   |-- prompts.ts           # Prompt templates
|   |-- classifier.ts        # Email classification
|   |-- extractor.ts         # COI data extraction
|-- certificate/
|   |-- certificate.ts       # ACORD 25 generation, cert CRUD
|   |-- pdf.ts               # pdf-lib template filling
|   |-- acord25-fields.ts    # Field mapping constants
|   |-- migrations/
|-- tracking/
|   |-- tracking.ts          # Holder management, expiration monitoring
|   |-- migrations/
|-- notification/
|   |-- notification.ts      # Email sending, reminders
|-- shared/
|   |-- db.ts                # Shared SQLDatabase declaration
|   |-- types.ts             # Shared TypeScript types
|   |-- errors.ts            # Shared error types
```

### 2.3 Database Declaration (Shared)

All services reference the same database via a shared declaration.

```typescript
// shared/db.ts
import { SQLDatabase } from "encore.dev/storage/sqldb";

export const db = new SQLDatabase("certpilot", {
  migrations: "./migrations",
});
```

Each service imports from `../shared/db` and runs its own migrations subfolder. Encore merges all migrations into the single `certpilot` database.

**Important Encore.ts convention:** Migrations are colocated with the service that owns the tables, but all target the same database instance. The shared `db` reference is imported by every service.

### 2.4 Frontend-Backend Communication

Encore.ts automatically generates a type-safe TypeScript client from the backend API definitions. The Next.js frontend imports this generated client.

```typescript
// Frontend: lib/certpilot-client.ts
import Client from "@certpilot/backend/client"; // auto-generated

export const certpilot = new Client({
  baseURL: process.env.NEXT_PUBLIC_ENCORE_API_URL,
  auth: {
    type: "bearer",
    token: async () => {
      // Get Clerk session token
      const { getToken } = useAuth();
      return (await getToken()) ?? "";
    },
  },
});
```

The generated client provides full type safety -- request and response types are shared between frontend and backend without manual duplication.

### 2.5 Pub/Sub Topics

Encore.ts Pub/Sub is used for asynchronous workflows that should not block API responses.

```
TOPICS:
  email.incoming         --> Triggers: ai.classify, ai.extract
  coi.request.parsed     --> Triggers: certificate.prepare-draft
  certificate.approved   --> Triggers: notification.send-cert
  policy.renewed         --> Triggers: tracking.regenerate-certs
  activity.logged        --> Triggers: (consumed by activity_log writer)
```

---

## 3. Database Schema

### 3.1 Enums

```sql
-- Enum types used across tables

CREATE TYPE email_provider AS ENUM ('gmail', 'outlook');

CREATE TYPE request_status AS ENUM (
  'new',              -- Just parsed from email, not yet reviewed
  'in_review',        -- Agent is looking at it
  'pending_info',     -- Waiting for more info from requestor or client
  'coverage_gap',     -- Coverage does not meet requirements
  'ready',            -- Draft cert generated, ready for approval
  'approved',         -- Agent approved the cert
  'sent',             -- Cert emailed to holder
  'rejected'          -- Agent rejected the request
);

CREATE TYPE certificate_status AS ENUM (
  'draft',
  'approved',
  'sent',
  'expired',
  'superseded'        -- Replaced by a newer cert (renewal)
);

CREATE TYPE policy_type AS ENUM (
  'gl',               -- General Liability
  'auto',             -- Commercial Auto
  'wc',               -- Workers Compensation
  'umbrella',         -- Umbrella / Excess Liability
  'property',         -- Commercial Property
  'professional',     -- Professional Liability / E&O
  'inland_marine',    -- Inland Marine
  'cyber',            -- Cyber Liability
  'epli'              -- Employment Practices Liability
);

CREATE TYPE activity_action AS ENUM (
  'cert_request_received',
  'cert_request_reviewed',
  'cert_generated',
  'cert_approved',
  'cert_sent',
  'cert_rejected',
  'client_created',
  'client_updated',
  'policy_created',
  'policy_updated',
  'policy_renewed',
  'holder_created',
  'holder_updated',
  'email_connected',
  'email_disconnected',
  'coverage_gap_detected',
  'settings_updated'
);

CREATE TYPE subscription_tier AS ENUM ('starter', 'professional', 'agency');

CREATE TYPE subscription_status AS ENUM ('trialing', 'active', 'past_due', 'canceled');
```

### 3.2 Tables

```sql
-- ============================================================
-- AGENCIES
-- ============================================================
CREATE TABLE agencies (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  legal_name      TEXT,
  address_line1   TEXT,
  address_line2   TEXT,
  city            TEXT,
  state           VARCHAR(2),
  zip             VARCHAR(10),
  phone           VARCHAR(20),
  fax             VARCHAR(20),
  email           TEXT,
  website         TEXT,
  license_number  TEXT,                -- State insurance license

  -- Subscription / billing
  stripe_customer_id    TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  subscription_tier     subscription_tier NOT NULL DEFAULT 'starter',
  subscription_status   subscription_status NOT NULL DEFAULT 'trialing',
  trial_ends_at         TIMESTAMPTZ,
  certs_this_month      INTEGER NOT NULL DEFAULT 0,
  monthly_cert_limit    INTEGER NOT NULL DEFAULT 50,

  -- Settings
  default_description_template TEXT,   -- Default "Description of Operations" boilerplate
  auto_send_enabled     BOOLEAN NOT NULL DEFAULT false,  -- Auto-send after approval?
  timezone              TEXT NOT NULL DEFAULT 'America/New_York',

  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_agencies_stripe ON agencies (stripe_customer_id);


-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id   TEXT NOT NULL UNIQUE,     -- Clerk external ID
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  first_name      TEXT,
  last_name       TEXT,
  role            TEXT NOT NULL DEFAULT 'member',  -- 'owner', 'admin', 'member'
  is_active       BOOLEAN NOT NULL DEFAULT true,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_clerk ON users (clerk_user_id);
CREATE INDEX idx_users_agency ON users (agency_id);


-- ============================================================
-- CARRIERS
-- ============================================================
CREATE TABLE carriers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  naic_number     VARCHAR(10),              -- NAIC company code
  am_best_rating  VARCHAR(10),              -- e.g., "A+ XV"
  phone           VARCHAR(20),
  email           TEXT,
  website         TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE(agency_id, naic_number)
);

CREATE INDEX idx_carriers_agency ON carriers (agency_id);
CREATE INDEX idx_carriers_naic ON carriers (naic_number);


-- ============================================================
-- CLIENTS (Insured companies)
-- ============================================================
CREATE TABLE clients (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,             -- Business / legal name
  dba             TEXT,                      -- "Doing Business As" name
  address_line1   TEXT,
  address_line2   TEXT,
  city            TEXT,
  state           VARCHAR(2),
  zip             VARCHAR(10),
  phone           VARCHAR(20),
  email           TEXT,
  contact_name    TEXT,                      -- Primary contact person
  industry        TEXT,                      -- e.g., "Plumbing Contractor"
  notes           TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_clients_agency ON clients (agency_id);
CREATE INDEX idx_clients_name ON clients (agency_id, name);
CREATE INDEX idx_clients_name_trgm ON clients USING gin (name gin_trgm_ops);


-- ============================================================
-- POLICIES (Insurance policies linked to clients)
-- ============================================================
CREATE TABLE policies (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  client_id       UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  carrier_id      UUID REFERENCES carriers(id) ON DELETE SET NULL,

  policy_type     policy_type NOT NULL,
  policy_number   TEXT NOT NULL,
  effective_date  DATE NOT NULL,
  expiration_date DATE NOT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT true,

  -- General Liability limits (stored in cents to avoid floating point)
  gl_each_occurrence        BIGINT,     -- Per occurrence limit
  gl_general_aggregate      BIGINT,     -- General aggregate
  gl_products_comp_op_agg   BIGINT,     -- Products/completed ops aggregate
  gl_personal_adv_injury    BIGINT,     -- Personal & advertising injury
  gl_damage_rented_premises BIGINT,     -- Damage to rented premises
  gl_medical_expense        BIGINT,     -- Medical expense (any one person)
  gl_claims_made            BOOLEAN DEFAULT false,  -- true = claims-made, false = occurrence

  -- Auto limits
  auto_combined_single_limit    BIGINT,
  auto_bodily_injury_per_person BIGINT,
  auto_bodily_injury_per_accident BIGINT,
  auto_property_damage          BIGINT,
  auto_any_auto               BOOLEAN DEFAULT false,
  auto_all_owned               BOOLEAN DEFAULT false,
  auto_hired                   BOOLEAN DEFAULT false,
  auto_non_owned               BOOLEAN DEFAULT false,
  auto_scheduled               BOOLEAN DEFAULT false,

  -- Workers Comp limits
  wc_statutory               BOOLEAN DEFAULT false,
  wc_el_each_accident        BIGINT,     -- Employers Liability each accident
  wc_el_disease_each         BIGINT,     -- EL disease each employee
  wc_el_disease_policy       BIGINT,     -- EL disease policy limit

  -- Umbrella / Excess limits
  umbrella_each_occurrence   BIGINT,
  umbrella_aggregate         BIGINT,
  umbrella_retention         BIGINT,     -- Self-insured retention / deductible
  umbrella_is_excess         BOOLEAN DEFAULT false,  -- Umbrella vs. Excess

  -- Endorsements (stored as JSONB for flexibility)
  -- e.g., [{"type": "additional_insured", "description": "Blanket AI endorsement"},
  --        {"type": "waiver_of_subrogation", "description": "Blanket WOS"}]
  endorsements    JSONB DEFAULT '[]'::jsonb,

  -- Additional info
  premium         BIGINT,           -- Annual premium in cents
  deductible      BIGINT,           -- Deductible in cents
  notes           TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_policies_client ON policies (client_id);
CREATE INDEX idx_policies_agency ON policies (agency_id);
CREATE INDEX idx_policies_expiration ON policies (expiration_date) WHERE is_active = true;
CREATE INDEX idx_policies_type ON policies (agency_id, policy_type);
CREATE INDEX idx_policies_number ON policies (agency_id, policy_number);


-- ============================================================
-- CERTIFICATE HOLDERS (Who receives certs + their requirements)
-- ============================================================
CREATE TABLE certificate_holders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,

  name            TEXT NOT NULL,
  address_line1   TEXT,
  address_line2   TEXT,
  city            TEXT,
  state           VARCHAR(2),
  zip             VARCHAR(10),
  email           TEXT,                      -- Where to send the cert
  phone           VARCHAR(20),
  contact_name    TEXT,

  -- Default requirements this holder typically needs
  -- (saved so we don't re-extract them each time)
  default_requirements JSONB DEFAULT '{}'::jsonb,
  -- e.g., {
  --   "additional_insured": true,
  --   "waiver_of_subrogation": true,
  --   "gl_each_occurrence_min": 100000000,   (cents = $1M)
  --   "auto_csl_min": 100000000,
  --   "wc_required": true,
  --   "umbrella_min": 500000000
  -- }

  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_holders_agency ON certificate_holders (agency_id);
CREATE INDEX idx_holders_name ON certificate_holders (agency_id, name);
CREATE INDEX idx_holders_name_trgm ON certificate_holders USING gin (name gin_trgm_ops);


-- ============================================================
-- CERTIFICATE REQUESTS (Incoming COI requests parsed from email)
-- ============================================================
CREATE TABLE certificate_requests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,

  -- Source email info
  source_email_id     TEXT,              -- Gmail/Outlook message ID
  source_email_from   TEXT,
  source_email_subject TEXT,
  source_email_body   TEXT,
  source_email_date   TIMESTAMPTZ,
  email_connection_id UUID REFERENCES email_connections(id) ON DELETE SET NULL,

  -- AI-extracted data
  client_id           UUID REFERENCES clients(id) ON DELETE SET NULL,
  client_name_raw     TEXT,              -- Raw name extracted from email (before matching)
  holder_id           UUID REFERENCES certificate_holders(id) ON DELETE SET NULL,
  holder_name_raw     TEXT,              -- Raw holder name from email
  holder_address_raw  TEXT,              -- Raw holder address from email

  -- Extracted requirements (what the holder is asking for)
  requirements        JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- {
  --   "additional_insured": true,
  --   "waiver_of_subrogation": true,
  --   "primary_noncontributory": false,
  --   "gl_per_occurrence": 100000000,
  --   "gl_aggregate": 200000000,
  --   "auto_csl": 100000000,
  --   "wc_required": true,
  --   "umbrella_required": false,
  --   "umbrella_min": null,
  --   "project_description": "123 Main Street renovation",
  --   "special_instructions": "Must include per-project aggregate"
  -- }

  -- AI metadata
  ai_confidence_score   REAL,             -- 0.0 to 1.0
  ai_classification     TEXT,             -- "coi_request", "renewal_notice", etc.
  ai_raw_response       JSONB,            -- Full AI response for debugging

  -- Coverage gap analysis results
  coverage_gaps         JSONB DEFAULT '[]'::jsonb,
  -- [
  --   {"type": "limit_shortfall", "policy_type": "auto",
  --    "field": "auto_csl", "required": 100000000, "actual": 50000000,
  --    "message": "Auto CSL is $500K, holder requires $1M"},
  --   {"type": "missing_endorsement", "endorsement": "waiver_of_subrogation",
  --    "message": "Waiver of subrogation not on GL policy"}
  -- ]
  has_coverage_gaps     BOOLEAN NOT NULL DEFAULT false,

  -- Workflow
  status              request_status NOT NULL DEFAULT 'new',
  assigned_to         UUID REFERENCES users(id) ON DELETE SET NULL,
  deadline            TIMESTAMPTZ,
  reviewed_at         TIMESTAMPTZ,
  reviewed_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason    TEXT,
  notes               TEXT,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_cert_requests_agency ON certificate_requests (agency_id);
CREATE INDEX idx_cert_requests_status ON certificate_requests (agency_id, status);
CREATE INDEX idx_cert_requests_client ON certificate_requests (client_id);
CREATE INDEX idx_cert_requests_created ON certificate_requests (created_at DESC);
CREATE INDEX idx_cert_requests_source ON certificate_requests (source_email_id);


-- ============================================================
-- CERTIFICATES (Generated ACORD 25 certs)
-- ============================================================
CREATE TABLE certificates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  request_id      UUID REFERENCES certificate_requests(id) ON DELETE SET NULL,
  client_id       UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  holder_id       UUID REFERENCES certificate_holders(id) ON DELETE SET NULL,

  -- Certificate data (snapshot at time of generation)
  certificate_number  TEXT NOT NULL,        -- Human-readable cert number, e.g., "CERT-2026-001234"
  issue_date          DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Snapshot of all policy data included on the cert
  -- Stored as JSONB so the cert remains an immutable record
  -- even if underlying policies change later
  policy_snapshot     JSONB NOT NULL,
  -- {
  --   "producer": { "name": "...", "address": "...", ... },
  --   "insured": { "name": "...", "address": "...", ... },
  --   "insurers": [
  --     { "letter": "A", "name": "Hartford", "naic": "19682" },
  --     ...
  --   ],
  --   "coverages": {
  --     "gl": { "insurer_letter": "A", "policy_number": "GL-123", ... },
  --     "auto": { ... },
  --     "wc": { ... },
  --     "umbrella": { ... }
  --   },
  --   "description_of_operations": "...",
  --   "certificate_holder": { "name": "...", "address": "..." }
  -- }

  -- Requirements applied to this cert
  requirements_applied JSONB DEFAULT '{}'::jsonb,

  -- Description of operations (free text for the cert)
  description_of_operations TEXT,

  -- PDF storage
  pdf_storage_path    TEXT,                 -- Path/key in object storage or base64 in DB
  pdf_generated_at    TIMESTAMPTZ,

  -- Status
  status              certificate_status NOT NULL DEFAULT 'draft',
  sent_at             TIMESTAMPTZ,
  sent_to_email       TEXT,
  sent_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at         TIMESTAMPTZ,
  approved_by         UUID REFERENCES users(id) ON DELETE SET NULL,

  -- Renewal tracking
  superseded_by       UUID REFERENCES certificates(id) ON DELETE SET NULL,
  renewal_of          UUID REFERENCES certificates(id) ON DELETE SET NULL,
  auto_renewed        BOOLEAN NOT NULL DEFAULT false,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_certificates_agency ON certificates (agency_id);
CREATE INDEX idx_certificates_client ON certificates (client_id);
CREATE INDEX idx_certificates_holder ON certificates (holder_id);
CREATE INDEX idx_certificates_status ON certificates (agency_id, status);
CREATE INDEX idx_certificates_number ON certificates (certificate_number);
CREATE INDEX idx_certificates_request ON certificates (request_id);


-- ============================================================
-- EMAIL CONNECTIONS (Gmail/Outlook OAuth tokens)
-- ============================================================
CREATE TABLE email_connections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  provider        email_provider NOT NULL,
  email_address   TEXT NOT NULL,

  -- OAuth tokens (encrypted at rest -- see Security section)
  access_token_encrypted    BYTEA NOT NULL,
  refresh_token_encrypted   BYTEA NOT NULL,
  token_expires_at          TIMESTAMPTZ NOT NULL,

  -- Polling state
  last_polled_at            TIMESTAMPTZ,
  last_history_id           TEXT,           -- Gmail historyId / Outlook deltaLink
  polling_enabled           BOOLEAN NOT NULL DEFAULT true,
  poll_errors_count         INTEGER NOT NULL DEFAULT 0,
  last_poll_error           TEXT,

  -- Scopes granted
  scopes                    TEXT[],

  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_email_conn_agency ON email_connections (agency_id);
CREATE INDEX idx_email_conn_polling ON email_connections (polling_enabled, is_active)
  WHERE polling_enabled = true AND is_active = true;


-- ============================================================
-- ACTIVITY LOG (Audit trail for E&O protection)
-- ============================================================
CREATE TABLE activity_log (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,  -- NULL = system action

  action          activity_action NOT NULL,
  entity_type     TEXT NOT NULL,          -- 'certificate', 'client', 'policy', etc.
  entity_id       UUID,                   -- ID of the affected entity

  -- Snapshot of what changed
  details         JSONB DEFAULT '{}'::jsonb,
  -- e.g., {"certificate_number": "CERT-2026-001234",
  --        "holder": "ABC Property Management",
  --        "client": "Johnson Plumbing",
  --        "action_details": "Certificate approved and sent via email"}

  ip_address      INET,
  user_agent      TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Partition by month for large agencies (optional, defer to post-MVP)
CREATE INDEX idx_activity_agency ON activity_log (agency_id, created_at DESC);
CREATE INDEX idx_activity_entity ON activity_log (entity_type, entity_id);
CREATE INDEX idx_activity_action ON activity_log (action);


-- ============================================================
-- TRIGRAM EXTENSION (for fuzzy client/holder name matching)
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

### 3.3 Entity Relationship Summary

```
agencies
  |-- 1:N --> users
  |-- 1:N --> carriers
  |-- 1:N --> clients
  |       |-- 1:N --> policies (each linked to a carrier)
  |-- 1:N --> certificate_holders
  |-- 1:N --> certificate_requests
  |       |-- N:1 --> clients (matched)
  |       |-- N:1 --> certificate_holders (matched)
  |-- 1:N --> certificates
  |       |-- N:1 --> certificate_requests
  |       |-- N:1 --> clients
  |       |-- N:1 --> certificate_holders
  |-- 1:N --> email_connections
  |-- 1:N --> activity_log
```

---

## 4. Encore Services (Backend)

### 4.1 Auth Service

Handles Clerk webhook events and user session validation.

```typescript
// auth/auth.ts
import { api } from "encore.dev/api";
import { secret } from "encore.dev/config";

const clerkWebhookSecret = secret("ClerkWebhookSecret");

// ----- Interfaces -----

interface ClerkWebhookEvent {
  type: string; // "user.created", "user.updated", "user.deleted"
  data: {
    id: string;
    email_addresses: { email_address: string; id: string }[];
    first_name: string | null;
    last_name: string | null;
    public_metadata: Record<string, unknown>;
  };
}

interface UserResponse {
  id: string;
  clerkUserId: string;
  agencyId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}

interface CurrentUserResponse {
  user: UserResponse;
  agency: {
    id: string;
    name: string;
    subscriptionTier: string;
    subscriptionStatus: string;
  };
}

// ----- API Endpoints -----

// POST /auth/webhook -- Clerk webhook handler (no auth required)
export const handleClerkWebhook = api(
  { method: "POST", path: "/auth/webhook", expose: true, auth: false },
  async (req: ClerkWebhookEvent): Promise<{ received: boolean }> => {
    // 1. Verify webhook signature using clerkWebhookSecret
    // 2. Handle user.created -> create user row (and agency if first user)
    // 3. Handle user.updated -> update user row
    // 4. Handle user.deleted -> deactivate user row
  }
);

// GET /auth/me -- Get current authenticated user + agency
export const getCurrentUser = api(
  { method: "GET", path: "/auth/me", expose: true, auth: true },
  async (): Promise<CurrentUserResponse> => {
    // 1. Extract Clerk user ID from auth context
    // 2. Look up user + agency from DB
    // 3. Return combined response
  }
);
```

### 4.2 Agency Service

```typescript
// agency/agency.ts
import { api } from "encore.dev/api";

// ----- Interfaces -----

interface Agency {
  id: string;
  name: string;
  legalName: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  website: string | null;
  licenseNumber: string | null;
  subscriptionTier: string;
  subscriptionStatus: string;
  certsThisMonth: number;
  monthlyCertLimit: number;
  autoSendEnabled: boolean;
  timezone: string;
}

interface UpdateAgencyRequest {
  name?: string;
  legalName?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  fax?: string;
  email?: string;
  website?: string;
  licenseNumber?: string;
  autoSendEnabled?: boolean;
  timezone?: string;
  defaultDescriptionTemplate?: string;
}

interface AgencyStatsResponse {
  totalClients: number;
  totalPolicies: number;
  totalCertificates: number;
  totalHolders: number;
  certsThisMonth: number;
  pendingRequests: number;
  expiringPolicies30Days: number;
}

// ----- API Endpoints -----

// GET /agency -- Get current user's agency
export const getAgency = api(
  { method: "GET", path: "/agency", expose: true, auth: true },
  async (): Promise<Agency> => { /* ... */ }
);

// PUT /agency -- Update agency details
export const updateAgency = api(
  { method: "PUT", path: "/agency", expose: true, auth: true },
  async (req: UpdateAgencyRequest): Promise<Agency> => { /* ... */ }
);

// GET /agency/stats -- Dashboard statistics
export const getAgencyStats = api(
  { method: "GET", path: "/agency/stats", expose: true, auth: true },
  async (): Promise<AgencyStatsResponse> => { /* ... */ }
);

// POST /agency/stripe-webhook -- Stripe webhook handler
export const handleStripeWebhook = api(
  { method: "POST", path: "/agency/stripe-webhook", expose: true, auth: false },
  async (req: StripeWebhookEvent): Promise<{ received: boolean }> => {
    // Handle: checkout.session.completed, invoice.paid, invoice.payment_failed,
    //         customer.subscription.updated, customer.subscription.deleted
  }
);

// POST /agency/create-checkout -- Create Stripe checkout session
export const createCheckoutSession = api(
  { method: "POST", path: "/agency/create-checkout", expose: true, auth: true },
  async (req: { tier: string }): Promise<{ checkoutUrl: string }> => { /* ... */ }
);

// POST /agency/create-portal -- Create Stripe billing portal session
export const createBillingPortal = api(
  { method: "POST", path: "/agency/create-portal", expose: true, auth: true },
  async (): Promise<{ portalUrl: string }> => { /* ... */ }
);
```

### 4.3 Client Service

```typescript
// client/client.ts
import { api } from "encore.dev/api";

// ----- Interfaces -----

interface Client {
  id: string;
  name: string;
  dba: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  email: string | null;
  contactName: string | null;
  industry: string | null;
  isActive: boolean;
  policyCount: number;
  certificateCount: number;
}

interface CreateClientRequest {
  name: string;
  dba?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  contactName?: string;
  industry?: string;
}

interface Policy {
  id: string;
  clientId: string;
  carrierId: string | null;
  carrierName: string | null;
  carrierNaic: string | null;
  policyType: string;
  policyNumber: string;
  effectiveDate: string;
  expirationDate: string;
  isActive: boolean;
  limits: PolicyLimits;
  endorsements: Endorsement[];
}

interface PolicyLimits {
  // GL
  glEachOccurrence?: number;
  glGeneralAggregate?: number;
  glProductsCompOpAgg?: number;
  glPersonalAdvInjury?: number;
  glDamageRentedPremises?: number;
  glMedicalExpense?: number;
  glClaimsMade?: boolean;
  // Auto
  autoCombinedSingleLimit?: number;
  autoBodilyInjuryPerPerson?: number;
  autoBodilyInjuryPerAccident?: number;
  autoPropertyDamage?: number;
  autoAnyAuto?: boolean;
  autoAllOwned?: boolean;
  autoHired?: boolean;
  autoNonOwned?: boolean;
  // WC
  wcStatutory?: boolean;
  wcElEachAccident?: number;
  wcElDiseaseEach?: number;
  wcElDiseasePolicy?: number;
  // Umbrella
  umbrellaEachOccurrence?: number;
  umbrellaAggregate?: number;
  umbrellaRetention?: number;
  umbrellaIsExcess?: boolean;
}

interface Endorsement {
  type: string;    // "additional_insured", "waiver_of_subrogation", "primary_noncontributory"
  description: string;
}

interface Carrier {
  id: string;
  name: string;
  naicNumber: string | null;
  amBestRating: string | null;
  phone: string | null;
  email: string | null;
}

interface SearchClientsRequest {
  query?: string;         // Fuzzy search on name
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ----- API Endpoints -----

// Client CRUD
// GET    /clients                 -- List/search clients
// POST   /clients                 -- Create client
// GET    /clients/:id             -- Get client by ID
// PUT    /clients/:id             -- Update client
// DELETE /clients/:id             -- Soft-delete (set is_active = false)

export const listClients = api(
  { method: "GET", path: "/clients", expose: true, auth: true },
  async (req: SearchClientsRequest): Promise<PaginatedResponse<Client>> => { /* ... */ }
);

export const createClient = api(
  { method: "POST", path: "/clients", expose: true, auth: true },
  async (req: CreateClientRequest): Promise<Client> => { /* ... */ }
);

export const getClient = api(
  { method: "GET", path: "/clients/:id", expose: true, auth: true },
  async (params: { id: string }): Promise<Client & { policies: Policy[] }> => { /* ... */ }
);

export const updateClient = api(
  { method: "PUT", path: "/clients/:id", expose: true, auth: true },
  async (params: { id: string }, req: Partial<CreateClientRequest>): Promise<Client> => { /* ... */ }
);

// Policy CRUD (nested under clients)
// GET    /clients/:clientId/policies              -- List policies for client
// POST   /clients/:clientId/policies              -- Create policy
// GET    /clients/:clientId/policies/:policyId     -- Get policy
// PUT    /clients/:clientId/policies/:policyId     -- Update policy
// DELETE /clients/:clientId/policies/:policyId     -- Deactivate policy

export const listPolicies = api(
  { method: "GET", path: "/clients/:clientId/policies", expose: true, auth: true },
  async (params: { clientId: string }): Promise<Policy[]> => { /* ... */ }
);

export const createPolicy = api(
  { method: "POST", path: "/clients/:clientId/policies", expose: true, auth: true },
  async (params: { clientId: string }, req: CreatePolicyRequest): Promise<Policy> => { /* ... */ }
);

export const updatePolicy = api(
  { method: "PUT", path: "/clients/:clientId/policies/:policyId", expose: true, auth: true },
  async (params: { clientId: string; policyId: string }, req: Partial<CreatePolicyRequest>): Promise<Policy> => { /* ... */ }
);

// Carrier CRUD
// GET    /carriers         -- List carriers
// POST   /carriers         -- Create carrier
// PUT    /carriers/:id     -- Update carrier

export const listCarriers = api(
  { method: "GET", path: "/carriers", expose: true, auth: true },
  async (): Promise<Carrier[]> => { /* ... */ }
);

export const createCarrier = api(
  { method: "POST", path: "/carriers", expose: true, auth: true },
  async (req: CreateCarrierRequest): Promise<Carrier> => { /* ... */ }
);

// Fuzzy client name matching (used by AI service for email matching)
// GET /clients/match?name=Johnson+Plumbing
export const matchClientByName = api(
  { method: "GET", path: "/clients/match", expose: true, auth: true },
  async (req: { name: string }): Promise<{ client: Client | null; confidence: number }> => {
    // Uses pg_trgm similarity() function for fuzzy matching
    // Returns best match above 0.3 similarity threshold
  }
);
```

### 4.4 Email Service

```typescript
// email/email.ts
import { api } from "encore.dev/api";
import { CronJob } from "encore.dev/cron";
import { Topic } from "encore.dev/pubsub";
import { secret } from "encore.dev/config";

const gmailClientId = secret("GmailClientId");
const gmailClientSecret = secret("GmailClientSecret");
const outlookClientId = secret("OutlookClientId");
const outlookClientSecret = secret("OutlookClientSecret");
const tokenEncryptionKey = secret("TokenEncryptionKey");

// ----- Pub/Sub Topic -----

export interface IncomingEmailEvent {
  emailConnectionId: string;
  agencyId: string;
  messageId: string;          // Provider-specific message ID
  from: string;
  subject: string;
  body: string;               // Plain text body
  htmlBody: string | null;
  receivedAt: string;         // ISO 8601
  provider: "gmail" | "outlook";
}

export const incomingEmailTopic = new Topic<IncomingEmailEvent>("email.incoming", {
  deliveryGuarantee: "at-least-once",
});

// ----- Interfaces -----

interface EmailConnection {
  id: string;
  provider: string;
  emailAddress: string;
  isActive: boolean;
  pollingEnabled: boolean;
  lastPolledAt: string | null;
  pollErrorsCount: number;
}

interface OAuthCallbackRequest {
  code: string;
  state: string;       // Encrypted: { userId, agencyId, provider }
}

// ----- API Endpoints -----

// GET /email/connections -- List connected email accounts
export const listConnections = api(
  { method: "GET", path: "/email/connections", expose: true, auth: true },
  async (): Promise<EmailConnection[]> => { /* ... */ }
);

// GET /email/connect/gmail -- Initiate Gmail OAuth2 flow
export const connectGmail = api(
  { method: "GET", path: "/email/connect/gmail", expose: true, auth: true },
  async (): Promise<{ authUrl: string }> => {
    // Build Google OAuth2 authorization URL with scopes:
    //   https://www.googleapis.com/auth/gmail.readonly
    //   https://www.googleapis.com/auth/gmail.send
    //   https://www.googleapis.com/auth/gmail.modify (to mark as read)
    // state parameter = encrypted { userId, agencyId, provider: "gmail" }
  }
);

// GET /email/connect/outlook -- Initiate Microsoft OAuth2 flow
export const connectOutlook = api(
  { method: "GET", path: "/email/connect/outlook", expose: true, auth: true },
  async (): Promise<{ authUrl: string }> => {
    // Build Microsoft OAuth2 authorization URL with scopes:
    //   Mail.Read, Mail.Send, offline_access
  }
);

// GET /email/callback -- OAuth2 callback (both Gmail and Outlook)
export const oauthCallback = api(
  { method: "GET", path: "/email/callback", expose: true, auth: false },
  async (req: OAuthCallbackRequest): Promise<{ success: boolean }> => {
    // 1. Decrypt state to get userId, agencyId, provider
    // 2. Exchange code for access_token + refresh_token
    // 3. Encrypt tokens with TokenEncryptionKey (AES-256-GCM)
    // 4. Store in email_connections table
    // 5. Redirect user back to /settings with success message
  }
);

// DELETE /email/connections/:id -- Disconnect email account
export const disconnectEmail = api(
  { method: "DELETE", path: "/email/connections/:id", expose: true, auth: true },
  async (params: { id: string }): Promise<{ success: boolean }> => {
    // 1. Revoke OAuth tokens with provider
    // 2. Delete from email_connections
  }
);

// ----- Cron Job: Poll Inboxes Every 2 Minutes -----

const pollInboxes = new CronJob("poll-inboxes", {
  title: "Poll connected email inboxes for new messages",
  schedule: "*/2 * * * *",  // Every 2 minutes
  endpoint: pollAllInboxes,
});

// Internal API (not exposed to frontend)
export const pollAllInboxes = api(
  { method: "POST", path: "/email/poll", expose: false },
  async (): Promise<{ polled: number; newMessages: number }> => {
    // 1. Query all active email_connections where polling_enabled = true
    // 2. For each connection:
    //    a. Decrypt access token
    //    b. Check if token expired -> refresh if needed
    //    c. Fetch new messages since last_history_id (Gmail) or deltaLink (Outlook)
    //    d. For each new message: publish to incomingEmailTopic
    //    e. Update last_polled_at and last_history_id
    //    f. On error: increment poll_errors_count, disable after 10 consecutive errors
  }
);
```

### 4.5 AI Service

```typescript
// ai/ai.ts
import { api } from "encore.dev/api";
import { Subscription } from "encore.dev/pubsub";
import { secret } from "encore.dev/config";
import { incomingEmailTopic, IncomingEmailEvent } from "../email/email";

const anthropicApiKey = secret("AnthropicApiKey");

// ----- Pub/Sub Subscription -----

// Subscribe to incoming emails and classify/extract them
const processIncomingEmail = new Subscription(incomingEmailTopic, "ai-process-email", {
  handler: async (event: IncomingEmailEvent) => {
    // 1. Classify email (COI request? renewal? other?)
    // 2. If COI request: extract structured data
    // 3. Match client name to database
    // 4. Match or create certificate holder
    // 5. Run coverage gap analysis
    // 6. Create certificate_request record
    // 7. Publish to coi.request.parsed topic
  },
});

// ----- Interfaces -----

interface ClassificationResult {
  type: "coi_request" | "renewal_notice" | "policy_change" | "claim" | "general_inquiry" | "spam" | "other";
  confidence: number;    // 0.0 to 1.0
  reasoning: string;
}

interface COIExtractionResult {
  clientName: string | null;
  holderName: string | null;
  holderAddress: {
    line1: string | null;
    line2: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
  } | null;
  holderEmail: string | null;
  requirements: {
    additionalInsured: boolean;
    waiverOfSubrogation: boolean;
    primaryNoncontributory: boolean;
    glPerOccurrence: number | null;       // In cents
    glAggregate: number | null;
    autoCsl: number | null;
    wcRequired: boolean;
    umbrellaRequired: boolean;
    umbrellaMin: number | null;
    projectDescription: string | null;
    specialInstructions: string | null;
  };
  deadline: string | null;               // ISO 8601 or natural language
  confidence: number;
}

interface CoverageGap {
  type: "limit_shortfall" | "missing_endorsement" | "expired_policy" | "missing_coverage";
  policyType: string;
  field: string;
  required: number | boolean | string;
  actual: number | boolean | string | null;
  message: string;
  severity: "critical" | "warning";
}

interface AnalyzeCoverageRequest {
  requestId: string;
  clientId: string;
}

interface AnalyzeCoverageResponse {
  gaps: CoverageGap[];
  allRequirementsMet: boolean;
  summary: string;
}

// ----- API Endpoints -----

// POST /ai/classify -- Classify an email (also used for manual re-classification)
export const classifyEmail = api(
  { method: "POST", path: "/ai/classify", expose: true, auth: true },
  async (req: { subject: string; body: string }): Promise<ClassificationResult> => { /* ... */ }
);

// POST /ai/extract-coi -- Extract COI data from email text
export const extractCOIData = api(
  { method: "POST", path: "/ai/extract-coi", expose: true, auth: true },
  async (req: { subject: string; body: string }): Promise<COIExtractionResult> => { /* ... */ }
);

// POST /ai/analyze-coverage -- Run coverage gap analysis
export const analyzeCoverage = api(
  { method: "POST", path: "/ai/analyze-coverage", expose: true, auth: true },
  async (req: AnalyzeCoverageRequest): Promise<AnalyzeCoverageResponse> => {
    // 1. Fetch certificate_request requirements
    // 2. Fetch client's active policies
    // 3. Run rules engine comparison (NOT AI -- deterministic rules)
    // 4. Return gaps
  }
);

// POST /ai/reparse -- Manually re-parse a request (if AI got it wrong)
export const reparseRequest = api(
  { method: "POST", path: "/ai/reparse", expose: true, auth: true },
  async (req: { requestId: string }): Promise<COIExtractionResult> => { /* ... */ }
);
```

### 4.6 Certificate Service

```typescript
// certificate/certificate.ts
import { api } from "encore.dev/api";
import { Topic, Subscription } from "encore.dev/pubsub";

// ----- Pub/Sub -----

export interface CertificateApprovedEvent {
  certificateId: string;
  agencyId: string;
  holderEmail: string;
  clientName: string;
}

export const certificateApprovedTopic = new Topic<CertificateApprovedEvent>(
  "certificate.approved",
  { deliveryGuarantee: "at-least-once" }
);

// ----- Interfaces -----

interface CertificateDetail {
  id: string;
  certificateNumber: string;
  requestId: string | null;
  clientId: string;
  clientName: string;
  holderId: string | null;
  holderName: string | null;
  issueDate: string;
  status: string;
  descriptionOfOperations: string | null;
  requirementsApplied: Record<string, unknown>;
  policySnapshot: Record<string, unknown>;
  pdfUrl: string | null;
  sentAt: string | null;
  sentToEmail: string | null;
  approvedAt: string | null;
  createdAt: string;
}

interface GenerateCertRequest {
  requestId: string;                       // The certificate_request to generate from
  clientId: string;
  holderId?: string;
  descriptionOfOperations?: string;
  overrides?: {                            // Agent can override AI-extracted data
    holderName?: string;
    holderAddress?: {
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      zip?: string;
    };
  };
}

interface CertificatePreview {
  certificateId: string;
  pdfBase64: string;                       // Base64-encoded PDF for preview
  policySnapshot: Record<string, unknown>;
  coverageGaps: CoverageGap[];
}

interface ListCertificatesRequest {
  clientId?: string;
  holderId?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

// ----- API Endpoints -----

// POST /certificates/generate -- Generate a draft certificate from a request
export const generateCertificate = api(
  { method: "POST", path: "/certificates/generate", expose: true, auth: true },
  async (req: GenerateCertRequest): Promise<CertificatePreview> => {
    // 1. Fetch certificate_request
    // 2. Fetch client + active policies
    // 3. Fetch carrier info for each policy
    // 4. Build policy_snapshot JSONB
    // 5. Fill ACORD 25 template using pdf-lib (see Section 6)
    // 6. Store PDF (base64 in DB for MVP; move to object storage later)
    // 7. Create certificates row with status = 'draft'
    // 8. Return preview
  }
);

// GET /certificates/:id -- Get certificate detail
export const getCertificate = api(
  { method: "GET", path: "/certificates/:id", expose: true, auth: true },
  async (params: { id: string }): Promise<CertificateDetail> => { /* ... */ }
);

// GET /certificates/:id/pdf -- Download certificate PDF
export const getCertificatePdf = api(
  { method: "GET", path: "/certificates/:id/pdf", expose: true, auth: true },
  async (params: { id: string }): Promise<{ pdf: string; filename: string }> => {
    // Return base64 PDF + suggested filename
  }
);

// POST /certificates/:id/approve -- Approve a draft certificate
export const approveCertificate = api(
  { method: "POST", path: "/certificates/:id/approve", expose: true, auth: true },
  async (params: { id: string }): Promise<CertificateDetail> => {
    // 1. Set status = 'approved', approved_at = now(), approved_by = current user
    // 2. Update certificate_request status to 'approved'
    // 3. Publish to certificateApprovedTopic (triggers send if auto_send_enabled)
    // 4. Log activity
  }
);

// POST /certificates/:id/approve-and-send -- Approve + immediately send
export const approveAndSend = api(
  { method: "POST", path: "/certificates/:id/approve-and-send", expose: true, auth: true },
  async (params: { id: string }, req: { recipientEmail?: string }): Promise<CertificateDetail> => {
    // 1. Approve (same as above)
    // 2. Immediately trigger notification service to send
  }
);

// POST /certificates/:id/reject -- Reject a certificate / request
export const rejectCertificate = api(
  { method: "POST", path: "/certificates/:id/reject", expose: true, auth: true },
  async (params: { id: string }, req: { reason: string }): Promise<CertificateDetail> => { /* ... */ }
);

// GET /certificates -- List certificates with filters
export const listCertificates = api(
  { method: "GET", path: "/certificates", expose: true, auth: true },
  async (req: ListCertificatesRequest): Promise<PaginatedResponse<CertificateDetail>> => { /* ... */ }
);

// POST /certificates/:id/regenerate -- Regenerate PDF (after policy update)
export const regenerateCertificate = api(
  { method: "POST", path: "/certificates/:id/regenerate", expose: true, auth: true },
  async (params: { id: string }): Promise<CertificatePreview> => { /* ... */ }
);

// ----- Certificate Requests (COI Queue) -----

// GET /requests -- List incoming COI requests (the queue)
export const listRequests = api(
  { method: "GET", path: "/requests", expose: true, auth: true },
  async (req: { status?: string; page?: number; pageSize?: number }): Promise<PaginatedResponse<CertificateRequest>> => { /* ... */ }
);

// GET /requests/:id -- Get single request detail
export const getRequest = api(
  { method: "GET", path: "/requests/:id", expose: true, auth: true },
  async (params: { id: string }): Promise<CertificateRequestDetail> => { /* ... */ }
);

// PUT /requests/:id -- Update request (assign client, modify extracted data)
export const updateRequest = api(
  { method: "PUT", path: "/requests/:id", expose: true, auth: true },
  async (params: { id: string }, req: UpdateRequestBody): Promise<CertificateRequestDetail> => { /* ... */ }
);

// POST /requests/:id/assign-client -- Manually assign a client to a request
export const assignClient = api(
  { method: "POST", path: "/requests/:id/assign-client", expose: true, auth: true },
  async (params: { id: string }, req: { clientId: string }): Promise<CertificateRequestDetail> => { /* ... */ }
);
```

### 4.7 Tracking Service

```typescript
// tracking/tracking.ts
import { api } from "encore.dev/api";
import { CronJob } from "encore.dev/cron";
import { Topic } from "encore.dev/pubsub";

// ----- Pub/Sub -----

export interface PolicyRenewedEvent {
  policyId: string;
  clientId: string;
  agencyId: string;
  oldExpirationDate: string;
  newExpirationDate: string;
}

export const policyRenewedTopic = new Topic<PolicyRenewedEvent>(
  "policy.renewed",
  { deliveryGuarantee: "at-least-once" }
);

// ----- Interfaces -----

interface HolderWithCerts {
  holder: CertificateHolder;
  activeCertificates: CertificateSummary[];  // Current active certs for this holder
  clients: string[];                          // Client names linked via certs
}

interface ExpiringPolicy {
  policyId: string;
  clientId: string;
  clientName: string;
  policyType: string;
  policyNumber: string;
  expirationDate: string;
  daysUntilExpiration: number;
  affectedCertificates: number;    // How many certs depend on this policy
  affectedHolders: number;
}

// ----- API Endpoints -----

// Certificate Holder CRUD
// GET    /holders          -- List all certificate holders
// POST   /holders          -- Create holder
// GET    /holders/:id      -- Get holder with linked certificates
// PUT    /holders/:id      -- Update holder
// DELETE /holders/:id      -- Delete holder

export const listHolders = api(
  { method: "GET", path: "/holders", expose: true, auth: true },
  async (req: { query?: string; page?: number; pageSize?: number }): Promise<PaginatedResponse<CertificateHolder>> => { /* ... */ }
);

export const getHolder = api(
  { method: "GET", path: "/holders/:id", expose: true, auth: true },
  async (params: { id: string }): Promise<HolderWithCerts> => { /* ... */ }
);

export const createHolder = api(
  { method: "POST", path: "/holders", expose: true, auth: true },
  async (req: CreateHolderRequest): Promise<CertificateHolder> => { /* ... */ }
);

export const updateHolder = api(
  { method: "PUT", path: "/holders/:id", expose: true, auth: true },
  async (params: { id: string }, req: Partial<CreateHolderRequest>): Promise<CertificateHolder> => { /* ... */ }
);

// Expiration monitoring
// GET /tracking/expiring -- Get policies expiring in the next N days
export const getExpiringPolicies = api(
  { method: "GET", path: "/tracking/expiring", expose: true, auth: true },
  async (req: { daysAhead?: number }): Promise<ExpiringPolicy[]> => {
    // Default: 30 days ahead
    // Includes count of affected certificates and holders
  }
);

// POST /tracking/renew-policy -- Mark a policy as renewed (new dates)
export const renewPolicy = api(
  { method: "POST", path: "/tracking/renew-policy", expose: true, auth: true },
  async (req: {
    policyId: string;
    newEffectiveDate: string;
    newExpirationDate: string;
    newPolicyNumber?: string;
    updatedLimits?: Partial<PolicyLimits>;
  }): Promise<{ renewedCertificates: number }> => {
    // 1. Update policy with new dates/limits
    // 2. Find all active certificates that use this policy
    // 3. Mark old certs as 'superseded'
    // 4. Generate new draft certs for each holder
    // 5. Queue new certs for agent batch approval
    // 6. Publish policyRenewedTopic event
    // 7. Return count of regenerated certs
  }
);

// ----- Cron Job: Daily Expiration Check -----

const checkExpirations = new CronJob("check-expirations", {
  title: "Check for expiring policies and send reminders",
  schedule: "0 8 * * *",     // Every day at 8 AM
  endpoint: runExpirationCheck,
});

export const runExpirationCheck = api(
  { method: "POST", path: "/tracking/check-expirations", expose: false },
  async (): Promise<{ notificationsSent: number }> => {
    // 1. Find policies expiring in 30, 14, and 7 days
    // 2. For each: check if notification already sent for this threshold
    // 3. If not: send notification to agency users
    // 4. Log activity
  }
);
```

### 4.8 Notification Service

```typescript
// notification/notification.ts
import { api } from "encore.dev/api";
import { Subscription } from "encore.dev/pubsub";
import { certificateApprovedTopic, CertificateApprovedEvent } from "../certificate/certificate";

// ----- Pub/Sub Subscription -----

// When a certificate is approved, send it via email
const onCertApproved = new Subscription(certificateApprovedTopic, "notification-send-cert", {
  handler: async (event: CertificateApprovedEvent) => {
    // 1. Fetch certificate + PDF
    // 2. Fetch agency's email connection
    // 3. Compose email with PDF attachment
    // 4. Send via Gmail API or Microsoft Graph API
    // 5. Update certificate: status = 'sent', sent_at = now()
    // 6. Log activity
  },
});

// ----- Interfaces -----

interface SendCertificateRequest {
  certificateId: string;
  recipientEmail: string;
  ccEmails?: string[];
  customMessage?: string;
}

// ----- API Endpoints -----

// POST /notifications/send-certificate -- Manually send a certificate email
export const sendCertificate = api(
  { method: "POST", path: "/notifications/send-certificate", expose: true, auth: true },
  async (req: SendCertificateRequest): Promise<{ sent: boolean; messageId: string }> => {
    // 1. Fetch certificate + PDF from DB
    // 2. Fetch agency's active email connection
    // 3. Build email:
    //    To: recipientEmail
    //    CC: ccEmails (typically the client)
    //    Subject: "Certificate of Insurance - [Client Name]"
    //    Body: Professional template with agency branding
    //    Attachment: ACORD 25 PDF
    // 4. Send via provider API (Gmail or Outlook)
    // 5. Update certificate status to 'sent'
    // 6. Log activity
  }
);

// POST /notifications/send-reminder -- Send expiration reminder to agency
export const sendExpirationReminder = api(
  { method: "POST", path: "/notifications/send-reminder", expose: false },
  async (req: {
    agencyId: string;
    expiringPolicies: ExpiringPolicy[];
    daysThreshold: number;
  }): Promise<{ sent: boolean }> => { /* ... */ }
);
```

---

## 5. AI Pipeline

### 5.1 Email Classification

The first stage determines whether an incoming email is a COI request.

**Claude API Call -- Classification:**

```typescript
// ai/classifier.ts
import Anthropic from "@anthropic-ai/sdk";

const CLASSIFICATION_PROMPT = `You are an email classifier for an independent insurance agency.

Classify the following email into exactly ONE of these categories:
- "coi_request": A request for a Certificate of Insurance (COI) or proof of insurance
- "renewal_notice": A policy renewal notice from a carrier
- "policy_change": A request to change/update an existing policy
- "claim": A claim notification or claim-related communication
- "general_inquiry": A general question or communication
- "spam": Spam, marketing, or irrelevant email
- "other": Anything that does not fit the above categories

Look for these signals that indicate a COI request:
- Phrases like "certificate of insurance", "COI", "proof of insurance", "proof of coverage"
- "additional insured", "certificate holder"
- Requests mentioning specific coverage limits (e.g., "$1M general liability")
- References to ACORD 25 or ACORD 28 forms
- Language like "please provide", "we need", "send us" combined with insurance terms

Respond with valid JSON only. No other text.

{
  "type": "<category>",
  "confidence": <0.0 to 1.0>,
  "reasoning": "<one sentence explaining your classification>"
}`;

export async function classifyEmail(
  subject: string,
  body: string
): Promise<ClassificationResult> {
  const client = new Anthropic();
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 256,
    messages: [
      {
        role: "user",
        content: `${CLASSIFICATION_PROMPT}\n\n--- EMAIL ---\nSubject: ${subject}\n\n${body}\n--- END EMAIL ---`,
      },
    ],
  });
  return JSON.parse(response.content[0].text);
}
```

### 5.2 COI Data Extraction

When an email is classified as a COI request, the AI extracts structured data.

**Claude API Call -- Extraction:**

```typescript
// ai/extractor.ts

const COI_EXTRACTION_PROMPT = `You are a data extraction specialist for an insurance agency.
You are reading an email that has been identified as a Certificate of Insurance (COI) request.

Extract ALL of the following information from the email. If a field is not mentioned, set it to null.

Return valid JSON matching this exact schema:

{
  "client_name": "<name of the insured company/person who needs the cert>",
  "holder_name": "<name of the certificate holder — the entity requesting the cert>",
  "holder_address": {
    "line1": "<street address>",
    "line2": "<suite, unit, etc.>",
    "city": "<city>",
    "state": "<2-letter state code>",
    "zip": "<zip code>"
  },
  "holder_email": "<email address to send the cert to, if mentioned>",
  "requirements": {
    "additional_insured": <true/false — is the holder requesting to be named as additional insured?>,
    "waiver_of_subrogation": <true/false — is waiver of subrogation requested?>,
    "primary_noncontributory": <true/false — is primary and noncontributory wording requested?>,
    "gl_per_occurrence": <number in cents, e.g., 100000000 for $1,000,000. null if not specified>,
    "gl_aggregate": <number in cents. null if not specified>,
    "auto_csl": <number in cents — combined single limit for auto. null if not specified>,
    "wc_required": <true/false — is workers compensation coverage required?>,
    "umbrella_required": <true/false — is umbrella/excess liability required?>,
    "umbrella_min": <number in cents. null if not specified>,
    "project_description": "<project name, job site address, or scope of work if mentioned>",
    "special_instructions": "<any other special requirements or instructions>"
  },
  "deadline": "<deadline if mentioned, in ISO 8601 format if a specific date, or the exact text if relative like 'ASAP' or 'end of day'>"
}

IMPORTANT RULES:
1. Dollar amounts MUST be converted to cents (multiply by 100). $1,000,000 = 100000000.
2. "GL" or "CGL" = General Liability.
3. "CSL" = Combined Single Limit (for auto).
4. "WOS" = Waiver of Subrogation.
5. "AI" in insurance context = Additional Insured (NOT artificial intelligence).
6. If the email says "per ACORD 25 requirements" without specifying limits, set limits to null.
7. The "client" (insured) is NOT the same as the "holder" (who receives the cert).
   The client is the agency's customer. The holder is who asked for the cert.
8. If someone says "I need a cert for ABC Company", then ABC Company is likely the CLIENT,
   and the SENDER is likely the holder or is requesting on behalf of the holder.
   Use context clues to determine which is which.

Respond with valid JSON only. No other text.`;

export async function extractCOIData(
  subject: string,
  body: string
): Promise<COIExtractionResult> {
  const client = new Anthropic();
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `${COI_EXTRACTION_PROMPT}\n\n--- EMAIL ---\nSubject: ${subject}\n\n${body}\n--- END EMAIL ---`,
      },
    ],
  });
  return JSON.parse(response.content[0].text);
}
```

### 5.3 Coverage Gap Analysis (Rules Engine -- Not AI)

Coverage gap detection is deterministic, not AI-driven. This avoids hallucination risk on critical compliance checks.

```typescript
// ai/coverage-rules.ts

interface CoverageGap {
  type: "limit_shortfall" | "missing_endorsement" | "expired_policy" | "missing_coverage";
  policyType: string;
  field: string;
  required: number | boolean | string;
  actual: number | boolean | string | null;
  message: string;
  severity: "critical" | "warning";
}

export function analyzeCoverageGaps(
  requirements: COIRequirements,
  policies: Policy[]
): CoverageGap[] {
  const gaps: CoverageGap[] = [];
  const today = new Date();

  // --- General Liability Checks ---
  const glPolicy = policies.find(p => p.policyType === "gl" && p.isActive);

  if (!glPolicy) {
    if (requirements.glPerOccurrence || requirements.glAggregate) {
      gaps.push({
        type: "missing_coverage",
        policyType: "gl",
        field: "policy",
        required: "General Liability policy",
        actual: null,
        message: "No active General Liability policy found. Holder requires GL coverage.",
        severity: "critical",
      });
    }
  } else {
    // Check expiration
    if (new Date(glPolicy.expirationDate) < today) {
      gaps.push({
        type: "expired_policy",
        policyType: "gl",
        field: "expiration_date",
        required: "Active policy",
        actual: glPolicy.expirationDate,
        message: `GL policy ${glPolicy.policyNumber} expired on ${glPolicy.expirationDate}.`,
        severity: "critical",
      });
    }

    // Check per-occurrence limit
    if (requirements.glPerOccurrence && glPolicy.limits.glEachOccurrence) {
      if (glPolicy.limits.glEachOccurrence < requirements.glPerOccurrence) {
        gaps.push({
          type: "limit_shortfall",
          policyType: "gl",
          field: "gl_each_occurrence",
          required: requirements.glPerOccurrence,
          actual: glPolicy.limits.glEachOccurrence,
          message: `GL per-occurrence limit is ${formatCurrency(glPolicy.limits.glEachOccurrence)}, holder requires ${formatCurrency(requirements.glPerOccurrence)}.`,
          severity: "critical",
        });
      }
    }

    // Check aggregate limit
    if (requirements.glAggregate && glPolicy.limits.glGeneralAggregate) {
      if (glPolicy.limits.glGeneralAggregate < requirements.glAggregate) {
        gaps.push({
          type: "limit_shortfall",
          policyType: "gl",
          field: "gl_general_aggregate",
          required: requirements.glAggregate,
          actual: glPolicy.limits.glGeneralAggregate,
          message: `GL aggregate limit is ${formatCurrency(glPolicy.limits.glGeneralAggregate)}, holder requires ${formatCurrency(requirements.glAggregate)}.`,
          severity: "critical",
        });
      }
    }

    // Check additional insured endorsement
    if (requirements.additionalInsured) {
      const hasAI = glPolicy.endorsements?.some(
        e => e.type === "additional_insured" || e.type === "blanket_additional_insured"
      );
      if (!hasAI) {
        gaps.push({
          type: "missing_endorsement",
          policyType: "gl",
          field: "additional_insured",
          required: true,
          actual: false,
          message: "Additional Insured endorsement not found on GL policy. May need to request from carrier.",
          severity: "warning",
        });
      }
    }

    // Check waiver of subrogation endorsement
    if (requirements.waiverOfSubrogation) {
      const hasWOS = glPolicy.endorsements?.some(
        e => e.type === "waiver_of_subrogation" || e.type === "blanket_waiver_of_subrogation"
      );
      if (!hasWOS) {
        gaps.push({
          type: "missing_endorsement",
          policyType: "gl",
          field: "waiver_of_subrogation",
          required: true,
          actual: false,
          message: "Waiver of Subrogation not found on GL policy. May need to request from carrier.",
          severity: "warning",
        });
      }
    }
  }

  // --- Auto Liability Checks ---
  const autoPolicy = policies.find(p => p.policyType === "auto" && p.isActive);

  if (!autoPolicy) {
    if (requirements.autoCsl) {
      gaps.push({
        type: "missing_coverage",
        policyType: "auto",
        field: "policy",
        required: "Commercial Auto policy",
        actual: null,
        message: "No active Commercial Auto policy found. Holder requires auto coverage.",
        severity: "critical",
      });
    }
  } else {
    if (new Date(autoPolicy.expirationDate) < today) {
      gaps.push({
        type: "expired_policy", policyType: "auto", field: "expiration_date",
        required: "Active policy", actual: autoPolicy.expirationDate,
        message: `Auto policy ${autoPolicy.policyNumber} expired on ${autoPolicy.expirationDate}.`,
        severity: "critical",
      });
    }
    if (requirements.autoCsl && autoPolicy.limits.autoCombinedSingleLimit) {
      if (autoPolicy.limits.autoCombinedSingleLimit < requirements.autoCsl) {
        gaps.push({
          type: "limit_shortfall", policyType: "auto", field: "auto_csl",
          required: requirements.autoCsl, actual: autoPolicy.limits.autoCombinedSingleLimit,
          message: `Auto CSL is ${formatCurrency(autoPolicy.limits.autoCombinedSingleLimit)}, holder requires ${formatCurrency(requirements.autoCsl)}.`,
          severity: "critical",
        });
      }
    }
  }

  // --- Workers Compensation Checks ---
  if (requirements.wcRequired) {
    const wcPolicy = policies.find(p => p.policyType === "wc" && p.isActive);
    if (!wcPolicy) {
      gaps.push({
        type: "missing_coverage", policyType: "wc", field: "policy",
        required: "Workers Compensation policy", actual: null,
        message: "No active Workers Compensation policy found. Holder requires WC coverage.",
        severity: "critical",
      });
    } else if (new Date(wcPolicy.expirationDate) < today) {
      gaps.push({
        type: "expired_policy", policyType: "wc", field: "expiration_date",
        required: "Active policy", actual: wcPolicy.expirationDate,
        message: `WC policy ${wcPolicy.policyNumber} expired on ${wcPolicy.expirationDate}.`,
        severity: "critical",
      });
    }
  }

  // --- Umbrella / Excess Checks ---
  if (requirements.umbrellaRequired) {
    const umbrellaPolicy = policies.find(
      p => (p.policyType === "umbrella") && p.isActive
    );
    if (!umbrellaPolicy) {
      gaps.push({
        type: "missing_coverage", policyType: "umbrella", field: "policy",
        required: "Umbrella/Excess Liability policy", actual: null,
        message: "No active Umbrella/Excess policy found. Holder requires umbrella coverage.",
        severity: "critical",
      });
    } else if (requirements.umbrellaMin && umbrellaPolicy.limits.umbrellaEachOccurrence) {
      if (umbrellaPolicy.limits.umbrellaEachOccurrence < requirements.umbrellaMin) {
        gaps.push({
          type: "limit_shortfall", policyType: "umbrella", field: "umbrella_each_occurrence",
          required: requirements.umbrellaMin, actual: umbrellaPolicy.limits.umbrellaEachOccurrence,
          message: `Umbrella limit is ${formatCurrency(umbrellaPolicy.limits.umbrellaEachOccurrence)}, holder requires ${formatCurrency(requirements.umbrellaMin)}.`,
          severity: "critical",
        });
      }
    }
  }

  return gaps;
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}
```

### 5.4 Confidence Scoring

The AI assigns a confidence score to each extraction. The UI uses this to guide the agent's review.

| Score Range | UI Treatment | Agent Action |
|-------------|-------------|-------------|
| 0.90 - 1.00 | Green badge: "High Confidence" | Quick review, likely one-click approve |
| 0.70 - 0.89 | Yellow badge: "Needs Review" | Agent should verify key fields |
| 0.00 - 0.69 | Red badge: "Low Confidence" | Agent must manually verify all fields |

Below 0.50 confidence, the system does not auto-match a client. The agent must manually assign the client from the dropdown.

---

## 6. PDF Generation

### 6.1 ACORD 25 Form Field Mapping

The ACORD 25 is a standard AcroForm PDF. CertPilot uses a blank ACORD 25 template PDF with named form fields. `pdf-lib` fills these fields programmatically.

```typescript
// certificate/acord25-fields.ts

// Map from our data model to ACORD 25 PDF form field names.
// Field names match the official ACORD 25 (2016/03) revision.

export const ACORD25_FIELD_MAP = {
  // Producer (Agency) Section
  producerName: "PRODUCER_NAME",
  producerAddress: "PRODUCER_ADDRESS",
  producerCity: "PRODUCER_CITY",
  producerState: "PRODUCER_STATE",
  producerZip: "PRODUCER_ZIP",
  producerPhone: "PRODUCER_PHONE",
  producerFax: "PRODUCER_FAX",
  producerEmail: "PRODUCER_EMAIL",

  // Insured Section
  insuredName: "INSURED_NAME",
  insuredAddress: "INSURED_ADDRESS",

  // Insurer Section (up to 6 insurers: A through F)
  insurerAName: "INSURER_A_NAME",
  insurerANaic: "INSURER_A_NAIC",
  insurerBName: "INSURER_B_NAME",
  insurerBNaic: "INSURER_B_NAIC",
  insurerCName: "INSURER_C_NAME",
  insurerCNaic: "INSURER_C_NAIC",
  insurerDName: "INSURER_D_NAME",
  insurerDNaic: "INSURER_D_NAIC",

  // General Liability Section
  glInsurerLetter: "GL_INSURER_LETTER",
  glPolicyNumber: "GL_POLICY_NUMBER",
  glEffectiveDate: "GL_EFF_DATE",
  glExpirationDate: "GL_EXP_DATE",
  glEachOccurrence: "GL_EACH_OCCURRENCE",
  glDamageRented: "GL_DAMAGE_RENTED",
  glMedicalExpense: "GL_MEDICAL_EXPENSE",
  glPersonalAdvInjury: "GL_PERSONAL_ADV_INJURY",
  glGeneralAggregate: "GL_GENERAL_AGGREGATE",
  glProductsCompOp: "GL_PRODUCTS_COMP_OP",
  glOccurrence: "GL_OCCURRENCE_CHECK",        // Checkbox
  glClaimsMade: "GL_CLAIMS_MADE_CHECK",        // Checkbox
  glAdditionalInsured: "GL_ADDL_INSURED_CHECK", // Checkbox
  glSubrogationWaiver: "GL_SUBR_WVD_CHECK",     // Checkbox

  // Auto Liability Section
  autoInsurerLetter: "AUTO_INSURER_LETTER",
  autoPolicyNumber: "AUTO_POLICY_NUMBER",
  autoEffectiveDate: "AUTO_EFF_DATE",
  autoExpirationDate: "AUTO_EXP_DATE",
  autoCombinedSingleLimit: "AUTO_CSL",
  autoBodilyInjuryPerson: "AUTO_BI_PERSON",
  autoBodilyInjuryAccident: "AUTO_BI_ACCIDENT",
  autoPropertyDamage: "AUTO_PD",
  autoAnyAuto: "AUTO_ANY_AUTO_CHECK",
  autoAllOwned: "AUTO_ALL_OWNED_CHECK",
  autoHired: "AUTO_HIRED_CHECK",
  autoNonOwned: "AUTO_NON_OWNED_CHECK",
  autoScheduled: "AUTO_SCHEDULED_CHECK",
  autoAdditionalInsured: "AUTO_ADDL_INSURED_CHECK",
  autoSubrogationWaiver: "AUTO_SUBR_WVD_CHECK",

  // Workers Compensation Section
  wcInsurerLetter: "WC_INSURER_LETTER",
  wcPolicyNumber: "WC_POLICY_NUMBER",
  wcEffectiveDate: "WC_EFF_DATE",
  wcExpirationDate: "WC_EXP_DATE",
  wcStatutory: "WC_STATUTORY_CHECK",
  wcElEachAccident: "WC_EL_EACH_ACCIDENT",
  wcElDiseaseEach: "WC_EL_DISEASE_EACH",
  wcElDiseasePolicy: "WC_EL_DISEASE_POLICY",
  wcSubrogationWaiver: "WC_SUBR_WVD_CHECK",

  // Umbrella / Excess Section
  umbrellaInsurerLetter: "UMBRELLA_INSURER_LETTER",
  umbrellaPolicyNumber: "UMBRELLA_POLICY_NUMBER",
  umbrellaEffectiveDate: "UMBRELLA_EFF_DATE",
  umbrellaExpirationDate: "UMBRELLA_EXP_DATE",
  umbrellaEachOccurrence: "UMBRELLA_EACH_OCCURRENCE",
  umbrellaAggregate: "UMBRELLA_AGGREGATE",
  umbrellaRetention: "UMBRELLA_RETENTION",
  umbrellaIsUmbrella: "UMBRELLA_UMBRELLA_CHECK",
  umbrellaIsExcess: "UMBRELLA_EXCESS_CHECK",
  umbrellaAdditionalInsured: "UMBRELLA_ADDL_INSURED_CHECK",
  umbrellaSubrogationWaiver: "UMBRELLA_SUBR_WVD_CHECK",

  // Description of Operations
  descriptionOfOperations: "DESCRIPTION",

  // Certificate Holder
  certificateHolderName: "HOLDER_NAME",
  certificateHolderAddress: "HOLDER_ADDRESS",

  // Certificate metadata
  certificateNumber: "CERTIFICATE_NUMBER",
  revisionNumber: "REVISION_NUMBER",
  date: "DATE",
} as const;
```

### 6.2 PDF Generation Logic

```typescript
// certificate/pdf.ts
import { PDFDocument, PDFForm, PDFTextField, PDFCheckBox } from "pdf-lib";
import * as fs from "fs";
import { ACORD25_FIELD_MAP } from "./acord25-fields";

const TEMPLATE_PATH = "./certificate/templates/acord25-blank.pdf";

export async function generateAcord25Pdf(
  snapshot: PolicySnapshot
): Promise<Uint8Array> {
  // 1. Load the blank ACORD 25 template
  const templateBytes = fs.readFileSync(TEMPLATE_PATH);
  const pdfDoc = await PDFDocument.load(templateBytes);
  const form = pdfDoc.getForm();

  // 2. Fill Producer (Agency) fields
  setTextField(form, ACORD25_FIELD_MAP.producerName, snapshot.producer.name);
  setTextField(form, ACORD25_FIELD_MAP.producerAddress,
    formatAddress(snapshot.producer));
  setTextField(form, ACORD25_FIELD_MAP.producerPhone, snapshot.producer.phone);
  setTextField(form, ACORD25_FIELD_MAP.producerFax, snapshot.producer.fax);
  setTextField(form, ACORD25_FIELD_MAP.producerEmail, snapshot.producer.email);

  // 3. Fill Insured fields
  setTextField(form, ACORD25_FIELD_MAP.insuredName, snapshot.insured.name);
  setTextField(form, ACORD25_FIELD_MAP.insuredAddress,
    formatAddress(snapshot.insured));

  // 4. Fill Insurer table (A through D)
  for (const insurer of snapshot.insurers) {
    const letterLower = insurer.letter.toLowerCase();
    const nameField = `insurer${insurer.letter}Name` as keyof typeof ACORD25_FIELD_MAP;
    const naicField = `insurer${insurer.letter}Naic` as keyof typeof ACORD25_FIELD_MAP;
    setTextField(form, ACORD25_FIELD_MAP[nameField], insurer.name);
    setTextField(form, ACORD25_FIELD_MAP[naicField], insurer.naic);
  }

  // 5. Fill GL section
  if (snapshot.coverages.gl) {
    const gl = snapshot.coverages.gl;
    setTextField(form, ACORD25_FIELD_MAP.glInsurerLetter, gl.insurerLetter);
    setTextField(form, ACORD25_FIELD_MAP.glPolicyNumber, gl.policyNumber);
    setTextField(form, ACORD25_FIELD_MAP.glEffectiveDate, gl.effectiveDate);
    setTextField(form, ACORD25_FIELD_MAP.glExpirationDate, gl.expirationDate);
    setTextField(form, ACORD25_FIELD_MAP.glEachOccurrence, formatLimit(gl.eachOccurrence));
    setTextField(form, ACORD25_FIELD_MAP.glGeneralAggregate, formatLimit(gl.generalAggregate));
    setTextField(form, ACORD25_FIELD_MAP.glProductsCompOp, formatLimit(gl.productsCompOp));
    setTextField(form, ACORD25_FIELD_MAP.glPersonalAdvInjury, formatLimit(gl.personalAdvInjury));
    setTextField(form, ACORD25_FIELD_MAP.glDamageRented, formatLimit(gl.damageRented));
    setTextField(form, ACORD25_FIELD_MAP.glMedicalExpense, formatLimit(gl.medicalExpense));
    setCheckbox(form, ACORD25_FIELD_MAP.glOccurrence, !gl.claimsMade);
    setCheckbox(form, ACORD25_FIELD_MAP.glClaimsMade, gl.claimsMade);
    setCheckbox(form, ACORD25_FIELD_MAP.glAdditionalInsured, gl.additionalInsured);
    setCheckbox(form, ACORD25_FIELD_MAP.glSubrogationWaiver, gl.waiverOfSubrogation);
  }

  // 6. Fill Auto section (similar pattern)
  if (snapshot.coverages.auto) { /* ... same pattern ... */ }

  // 7. Fill WC section
  if (snapshot.coverages.wc) { /* ... same pattern ... */ }

  // 8. Fill Umbrella section
  if (snapshot.coverages.umbrella) { /* ... same pattern ... */ }

  // 9. Fill Description of Operations
  setTextField(form, ACORD25_FIELD_MAP.descriptionOfOperations,
    snapshot.descriptionOfOperations);

  // 10. Fill Certificate Holder
  setTextField(form, ACORD25_FIELD_MAP.certificateHolderName,
    snapshot.certificateHolder.name);
  setTextField(form, ACORD25_FIELD_MAP.certificateHolderAddress,
    formatAddress(snapshot.certificateHolder));

  // 11. Fill metadata
  setTextField(form, ACORD25_FIELD_MAP.certificateNumber, snapshot.certificateNumber);
  setTextField(form, ACORD25_FIELD_MAP.date, snapshot.issueDate);

  // 12. Flatten form fields so they cannot be edited
  form.flatten();

  // 13. Save and return
  return await pdfDoc.save();
}

// ----- Helpers -----

function setTextField(form: PDFForm, fieldName: string, value: string | null | undefined): void {
  if (!value) return;
  try {
    const field = form.getTextField(fieldName);
    field.setText(value);
  } catch {
    // Field not found in template -- log warning, do not crash
    console.warn(`ACORD 25 field not found: ${fieldName}`);
  }
}

function setCheckbox(form: PDFForm, fieldName: string, checked: boolean): void {
  try {
    const field = form.getCheckBox(fieldName);
    if (checked) field.check();
    else field.uncheck();
  } catch {
    console.warn(`ACORD 25 checkbox not found: ${fieldName}`);
  }
}

function formatLimit(cents: number | null | undefined): string {
  if (cents == null) return "";
  return new Intl.NumberFormat("en-US").format(cents / 100);
}

function formatAddress(entity: { address_line1?: string; city?: string; state?: string; zip?: string }): string {
  const parts = [entity.address_line1, `${entity.city || ""}, ${entity.state || ""} ${entity.zip || ""}`];
  return parts.filter(Boolean).join("\n");
}
```

### 6.3 Preview and Editing Flow

1. Agent clicks "Generate Certificate" on a request.
2. Backend builds the `PolicySnapshot`, fills the ACORD 25 template, and returns a base64-encoded PDF.
3. Frontend renders the PDF in an inline viewer (using `react-pdf` or an `<iframe>` with a data URL).
4. Agent can edit text fields (description of operations, holder address corrections) in a sidebar form.
5. Edits trigger a re-generation of the PDF in real time (POST to `/certificates/regenerate`).
6. Agent clicks "Approve" or "Approve & Send."

---

## 7. Email Integration

### 7.1 Gmail OAuth2 Flow

```
1. Agent clicks "Connect Gmail" in /settings
2. Frontend calls GET /email/connect/gmail
3. Backend returns Google OAuth2 URL with:
     - client_id: (from Encore secret)
     - redirect_uri: https://api.certpilot.com/email/callback
     - scope: gmail.readonly gmail.send gmail.modify
     - state: encrypted { userId, agencyId, provider: "gmail" }
     - access_type: offline  (to get refresh_token)
     - prompt: consent        (force consent to ensure refresh_token)
4. Agent authorizes in Google consent screen
5. Google redirects to GET /email/callback?code=XXX&state=YYY
6. Backend:
     a. Decrypts state to get userId, agencyId
     b. Exchanges code for access_token + refresh_token
     c. Calls Gmail API to get user's email address
     d. Encrypts tokens with AES-256-GCM (TokenEncryptionKey)
     e. Stores in email_connections table
     f. Redirects to frontend /settings?emailConnected=true
7. Polling begins on next cron cycle (within 2 minutes)
```

### 7.2 Microsoft Graph OAuth2 Flow

```
1. Agent clicks "Connect Outlook" in /settings
2. Frontend calls GET /email/connect/outlook
3. Backend returns Microsoft OAuth2 URL with:
     - client_id: (from Encore secret)
     - redirect_uri: https://api.certpilot.com/email/callback
     - scope: Mail.Read Mail.Send offline_access User.Read
     - state: encrypted { userId, agencyId, provider: "outlook" }
4. Agent authorizes in Microsoft consent screen
5. Microsoft redirects to GET /email/callback?code=XXX&state=YYY
6. Backend follows same flow as Gmail (step 6 above)
```

### 7.3 Inbox Polling (Encore CronJob -- Every 2 Minutes)

```
Every 2 minutes, the "poll-inboxes" CronJob fires:

1. Query: SELECT * FROM email_connections
          WHERE polling_enabled = true AND is_active = true

2. For each connection (processed concurrently with Promise.allSettled):

   GMAIL:
     a. Decrypt access_token
     b. If expired: use refresh_token to get new access_token, re-encrypt, save
     c. Call Gmail API: users.history.list(startHistoryId = last_history_id)
        - This returns only NEW messages since last poll (efficient)
     d. For each new message: fetch full message via users.messages.get
     e. Parse: from, subject, body (prefer text/plain, fallback to text/html stripped)
     f. Publish IncomingEmailEvent to "email.incoming" topic
     g. Update last_history_id in DB

   OUTLOOK:
     a. Decrypt access_token
     b. If expired: use refresh_token to get new token
     c. Call Microsoft Graph: GET /me/mailFolders/inbox/messages/delta
        - Uses deltaLink from last_history_id for incremental sync
     d. For each new message: parse from, subject, body
     e. Publish IncomingEmailEvent to "email.incoming" topic
     f. Update last_history_id (deltaLink) in DB

3. Error handling:
     - If a connection fails 10 consecutive times:
       set polling_enabled = false, notify agency owner
     - Token refresh failures: mark connection as inactive,
       prompt user to re-authenticate
```

### 7.4 Outbound Email Sending

When a certificate is approved and ready to send:

```
GMAIL SEND:
  1. Build MIME message with:
     - To: certificate holder email
     - CC: client email (optional)
     - From: agent's connected Gmail address
     - Subject: "Certificate of Insurance - [Client Name]"
     - Body: HTML template with agency branding
     - Attachment: ACORD 25 PDF (base64 in MIME)
  2. Call Gmail API: users.messages.send (raw MIME, base64url encoded)

OUTLOOK SEND:
  1. Build Microsoft Graph message object with:
     - toRecipients, ccRecipients
     - subject, body (HTML)
     - attachments: [{ contentBytes: base64 PDF, name: "COI-ClientName.pdf" }]
  2. Call Microsoft Graph: POST /me/sendMail
```

---

## 8. Frontend Pages (Next.js App Router)

### 8.1 Route Structure

```
app/
|-- (marketing)/
|   |-- page.tsx                    # / -- Landing page (public)
|   |-- pricing/page.tsx            # /pricing (public)
|   |-- layout.tsx                  # Marketing layout (no sidebar)
|
|-- (app)/
|   |-- layout.tsx                  # App layout (sidebar + topbar, requires auth)
|   |-- dashboard/page.tsx          # /dashboard -- Main dashboard
|   |-- requests/
|   |   |-- page.tsx                # /requests -- COI request queue
|   |   |-- [id]/page.tsx           # /requests/[id] -- Request detail + cert preview
|   |-- clients/
|   |   |-- page.tsx                # /clients -- Client list
|   |   |-- [id]/page.tsx           # /clients/[id] -- Client detail with policies
|   |-- certificates/
|   |   |-- page.tsx                # /certificates -- Issued certificates history
|   |-- holders/
|   |   |-- page.tsx                # /holders -- Certificate holder directory
|   |-- settings/
|   |   |-- page.tsx                # /settings -- Agency info, email, billing
|   |   |-- billing/page.tsx        # /settings/billing -- Stripe portal
|
|-- sign-in/[[...sign-in]]/page.tsx # Clerk sign-in
|-- sign-up/[[...sign-up]]/page.tsx # Clerk sign-up
|-- api/
|   |-- clerk-webhook/route.ts      # Clerk webhook proxy (if needed)
```

### 8.2 Page Descriptions

**`/` -- Landing Page**
- Hero section: "Automate Your COI Workflow. 15 Minutes to 30 Seconds."
- Feature highlights, ROI calculator, testimonials
- CTA: "Start Free Trial" (links to Clerk sign-up)

**`/dashboard` -- Main Dashboard**
- Key metrics cards: Pending Requests, Certs This Month, Expiring Policies (30 days), Coverage Gaps
- Recent activity feed (last 20 activity_log entries)
- Quick actions: "New Client," "Manual COI Request"
- Expiring policies alert banner

**`/requests` -- COI Request Queue**
- Table/list of incoming COI requests, sorted by newest first
- Columns: Status badge, Client Name, Holder Name, Confidence Score, Deadline, Created At
- Filters: status (new, in_review, ready, coverage_gap), date range
- Clicking a row navigates to `/requests/[id]`
- Bulk actions: assign, dismiss

**`/requests/[id]` -- Request Detail + Certificate Preview**
- Left panel: Original email (collapsible), AI-extracted data in editable form fields
- Client assignment: auto-matched with confidence badge, dropdown to reassign
- Coverage gap alerts (if any) with severity badges
- Right panel: ACORD 25 PDF preview (live-updating as agent edits fields)
- Action buttons: "Generate Certificate," "Approve," "Approve & Send," "Reject"
- Activity timeline for this request

**`/clients` -- Client List**
- Searchable table: Name, Industry, Active Policies count, Certificates count
- "Add Client" button opens modal/drawer
- Click row to navigate to `/clients/[id]`

**`/clients/[id]` -- Client Detail**
- Client info header (name, address, contact, industry)
- Tabs:
  - Policies: list of all policies with type, carrier, number, dates, limits. Add/edit policy modal.
  - Certificates: all certificates issued for this client
  - Holders: certificate holders who have received certs for this client
  - Activity: activity log filtered to this client

**`/certificates` -- Certificate History**
- Table of all issued certificates
- Columns: Cert Number, Client, Holder, Issue Date, Status, Sent Date
- Filters: status, client, holder, date range
- Click to view detail or re-download PDF

**`/holders` -- Certificate Holder Directory**
- Searchable table of all certificate holders
- Columns: Name, Address, Email, Linked Clients count, Last Cert Sent
- Click to view holder detail: their default requirements + all certs sent to them
- "Add Holder" button

**`/settings` -- Settings**
- Agency Information: editable form (name, address, phone, license, etc.)
- Email Connections: list of connected accounts, connect/disconnect buttons
- Notification Preferences: auto-send toggle, reminder thresholds
- Billing: current plan, usage (certs this month / limit), upgrade button, link to Stripe portal
- Team Members: list of users, invite flow (via Clerk)

### 8.3 Shared UI Components

| Component | Description |
|-----------|-------------|
| `<Sidebar>` | Navigation sidebar with route links, agency name, user avatar |
| `<TopBar>` | Breadcrumbs, search, notification bell, user menu |
| `<DataTable>` | Reusable sortable/filterable table with pagination |
| `<StatusBadge>` | Color-coded status pill (new=blue, ready=green, gap=red, etc.) |
| `<ConfidenceBadge>` | Green/yellow/red badge based on AI confidence score |
| `<PdfViewer>` | Inline PDF viewer using `react-pdf` |
| `<CoverageGapAlert>` | Alert banner listing coverage gaps with severity icons |
| `<EmptyState>` | Illustrated empty state for lists with no data |
| `<Modal>` / `<Drawer>` | Overlay forms for create/edit operations |
| `<LoadingSkeleton>` | Skeleton screens for loading states |

### 8.4 State Management

- **Server Components** for data fetching (Next.js App Router default)
- **Client Components** only for interactive elements (forms, modals, PDF viewer)
- **React Query (TanStack Query)** for client-side data fetching, caching, and optimistic updates
- **Zustand** (optional, only if needed) for cross-component UI state (sidebar collapse, etc.)
- **No global state store** -- keep state as local as possible

---

## 9. API Flow Diagrams

### 9.1 Flow 1: New COI Request Arrives via Email

```
GMAIL/OUTLOOK INBOX
       |
       | (CronJob: every 2 minutes)
       v
[email service: pollAllInboxes]
       |
       | Fetches new messages via Gmail API / Graph API
       | Publishes IncomingEmailEvent to "email.incoming" topic
       v
[ai service: processIncomingEmail] (Pub/Sub subscriber)
       |
       | Step 1: Classify email
       |   POST to Claude API with classification prompt
       |   Result: { type: "coi_request", confidence: 0.95 }
       |
       | Step 2: Extract COI data (only if type = "coi_request")
       |   POST to Claude API with extraction prompt
       |   Result: { clientName, holderName, requirements, ... }
       |
       | Step 3: Match client
       |   Query: SELECT * FROM clients
       |          WHERE similarity(name, 'Johnson Plumbing') > 0.3
       |          ORDER BY similarity DESC LIMIT 1
       |   Result: client_id = "abc-123", confidence = 0.92
       |
       | Step 4: Match or create holder
       |   Query similar to Step 3 on certificate_holders table
       |   If no match: create new holder record
       |
       | Step 5: Coverage gap analysis (rules engine)
       |   Fetch client's active policies
       |   Compare against extracted requirements
       |   Result: [{ type: "limit_shortfall", ... }]
       |
       | Step 6: Create certificate_request record
       |   INSERT INTO certificate_requests (...)
       |   status = 'new' (or 'coverage_gap' if gaps found)
       |
       v
[certificate_requests table]
       |
       | (Real-time: frontend polls /requests every 10s or uses SSE)
       v
AGENT SEES NEW REQUEST IN /requests QUEUE
```

### 9.2 Flow 2: Agent Reviews Request, Generates Cert, Approves, Sends

```
AGENT opens /requests/[id]
       |
       | Frontend: GET /requests/:id
       | Returns: request detail + AI-extracted data + coverage gaps
       v
AGENT REVIEWS EXTRACTED DATA
       |
       | (If client not matched or wrong: agent picks correct client)
       | Frontend: POST /requests/:id/assign-client { clientId: "..." }
       |
       | (If data needs correction: agent edits fields in the form)
       | Frontend: PUT /requests/:id { requirements: { ... } }
       |
       v
AGENT CLICKS "GENERATE CERTIFICATE"
       |
       | Frontend: POST /certificates/generate
       |   { requestId, clientId, holderId, descriptionOfOperations }
       |
       | Backend:
       |   1. Builds PolicySnapshot from client's active policies
       |   2. Fills ACORD 25 template using pdf-lib
       |   3. Stores PDF as base64 in certificates table
       |   4. Creates certificate row (status = 'draft')
       |   5. Returns CertificatePreview { pdfBase64, coverageGaps }
       |
       | Frontend: renders PDF in <PdfViewer>
       v
AGENT REVIEWS PDF PREVIEW
       |
       | (If edits needed: modify description, re-generate)
       |
       v
AGENT CLICKS "APPROVE & SEND"
       |
       | Frontend: POST /certificates/:id/approve-and-send
       |   { recipientEmail: "contact@abcproperty.com" }
       |
       | Backend:
       |   1. Set certificate status = 'approved'
       |   2. Set certificate_request status = 'approved'
       |   3. Log activity (cert_approved)
       |   4. Publish CertificateApprovedEvent to "certificate.approved" topic
       v
[notification service: onCertApproved] (Pub/Sub subscriber)
       |
       | 1. Fetch certificate + PDF
       | 2. Fetch agency's email connection
       | 3. Build MIME message with PDF attachment
       | 4. Send via Gmail API or Microsoft Graph API
       | 5. Update certificate: status = 'sent', sent_at = now()
       | 6. Log activity (cert_sent)
       v
CERTIFICATE HOLDER RECEIVES EMAIL WITH ACORD 25 PDF
```

### 9.3 Flow 3: Policy Renews, System Regenerates Certs for All Holders

```
AGENT navigates to /clients/[id] -> Policies tab
       |
       | Agent clicks "Renew" on an expiring policy
       v
AGENT ENTERS NEW POLICY DATES/LIMITS
       |
       | Frontend: POST /tracking/renew-policy
       |   { policyId, newEffectiveDate, newExpirationDate, updatedLimits }
       |
       | Backend:
       |   1. Update policy with new dates + limits
       |   2. Query: SELECT DISTINCT c.id, c.holder_id
       |             FROM certificates c
       |             WHERE c.client_id = :clientId
       |             AND c.status = 'sent'
       |             AND c.policy_snapshot->'coverages' ? :policyType
       |      (Find all active certs that include this policy type)
       |
       |   3. For each affected certificate:
       |      a. Mark old cert as 'superseded'
       |      b. Create new certificate (status = 'draft')
       |         with updated policy dates/limits
       |      c. Generate new PDF
       |      d. Set renewal_of = old cert ID
       |
       |   4. Publish PolicyRenewedEvent to "policy.renewed" topic
       |   5. Return { renewedCertificates: 8 }
       v
AGENT SEES "8 CERTIFICATES REGENERATED" NOTIFICATION
       |
       | Agent navigates to /requests or /certificates
       | Sees 8 new draft certificates ready for batch review
       v
AGENT BATCH-REVIEWS AND APPROVES
       |
       | For each cert: quick review, click "Approve & Send"
       | (Or: select all, "Approve & Send All" bulk action)
       v
8 UPDATED CERTIFICATES SENT TO RESPECTIVE HOLDERS
```

---

## 10. Security Considerations

### 10.1 Authentication and Authorization

**Clerk Integration:**
- All frontend routes under `(app)/` are protected by Clerk's `<ClerkProvider>` and `<SignedIn>` components.
- All Encore API endpoints with `auth: true` validate the Clerk JWT from the `Authorization: Bearer <token>` header.
- The Encore auth handler extracts `clerk_user_id` from the JWT, looks up the `users` table, and injects `{ userId, agencyId, role }` into the request context.

**Row-Level Access Control:**
- Every database query includes `WHERE agency_id = :agencyId` (injected from auth context).
- This is enforced at the service layer, not the database layer (no Postgres RLS for simplicity in MVP).
- A user can NEVER access data from another agency.

```typescript
// Example: every service function starts with agency scoping
export const listClients = api(
  { method: "GET", path: "/clients", expose: true, auth: true },
  async (req, ctx) => {
    const { agencyId } = ctx.auth; // Injected by Encore auth handler
    const result = await db.query`
      SELECT * FROM clients WHERE agency_id = ${agencyId} AND is_active = true
      ORDER BY name ASC
    `;
    // ...
  }
);
```

**Role-Based Access:**
- `owner`: Full access, can manage billing, invite users, delete agency
- `admin`: Full operational access, cannot manage billing
- `member`: Can view and process requests/certs, cannot modify settings

### 10.2 OAuth Token Security

- All OAuth access tokens and refresh tokens are encrypted at rest using **AES-256-GCM**.
- The encryption key is stored as an Encore secret (`TokenEncryptionKey`), never in code or environment variables.
- Tokens are decrypted only in-memory, only when making API calls to Gmail/Outlook.
- Token rotation: refresh tokens are used to obtain new access tokens; the new tokens are re-encrypted and stored.
- Token revocation: when a user disconnects an email, tokens are revoked with the provider AND deleted from the database.

```typescript
// Encryption approach (illustrative)
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

function encryptToken(plaintext: string, key: Buffer): Buffer {
  const iv = randomBytes(12);     // 96-bit IV for GCM
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]); // iv(12) + tag(16) + ciphertext
}

function decryptToken(data: Buffer, key: Buffer): string {
  const iv = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const ciphertext = data.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return decipher.update(ciphertext) + decipher.final("utf8");
}
```

### 10.3 Audit Logging for E&O Protection

Every significant action is logged to the `activity_log` table:
- Who performed the action (user_id, or "system" for automated actions)
- What action was taken (activity_action enum)
- What entity was affected (entity_type + entity_id)
- When it happened (created_at)
- A JSONB details snapshot capturing the state at the time of the action

This provides a complete audit trail that protects the agency against Errors & Omissions claims. If a certificate holder disputes coverage, the agency can prove exactly what was sent, when, by whom, and what coverage was in effect.

**Retention:** Activity logs are never deleted. For compliance, they should be retained for at least 7 years (typical E&O statute of limitations).

### 10.4 Data Isolation

- Agencies cannot see each other's data (enforced by `agency_id` scoping on every query).
- Email content is stored in the database only for COI-classified emails (other emails are discarded after classification).
- PDF certificates are stored with agency_id scoping.

### 10.5 API Security

- All API endpoints use HTTPS (enforced by Encore Cloud and Vercel).
- Webhook endpoints (Clerk, Stripe) verify signatures before processing.
- Rate limiting: Encore Cloud provides built-in rate limiting. Custom limits on AI endpoints (10 requests/minute per agency) to prevent abuse.
- Input validation: All request bodies are validated against TypeScript interfaces at the Encore API boundary.

### 10.6 Secrets Management

All secrets are managed via Encore's `secret()` function:

| Secret Name | Purpose |
|-------------|---------|
| `ClerkWebhookSecret` | Verify Clerk webhook signatures |
| `ClerkSecretKey` | Server-side Clerk API calls |
| `AnthropicApiKey` | Claude API authentication |
| `GmailClientId` | Google OAuth2 client ID |
| `GmailClientSecret` | Google OAuth2 client secret |
| `OutlookClientId` | Microsoft OAuth2 client ID |
| `OutlookClientSecret` | Microsoft OAuth2 client secret |
| `TokenEncryptionKey` | AES-256 key for OAuth token encryption |
| `StripeSecretKey` | Stripe API authentication |
| `StripeWebhookSecret` | Verify Stripe webhook signatures |

---

## 11. MVP Build Timeline

### Pre-Build Setup (Week 0) -- 3 Days

| Deliverable | Details |
|-------------|---------|
| Repository setup | Monorepo: `certpilot-backend/` (Encore.ts) + `certpilot-web/` (Next.js) |
| Encore project initialization | `encore app create`, configure `encore.app.toml` |
| Next.js project initialization | `npx create-next-app@latest` with App Router, TypeScript, Tailwind |
| Clerk setup | Create Clerk application, configure sign-in/sign-up, webhook endpoint |
| Database creation | Encore SQLDatabase declaration, initial migration (agencies, users) |
| CI/CD | Encore Cloud auto-deploys backend on push; Vercel auto-deploys frontend |
| ACORD 25 template | Obtain blank ACORD 25 PDF, identify all form field names |

### Phase 1: Foundation (Weeks 1-2)

**Week 1: Auth + Agency + Client Data Model**

| Day | Deliverable |
|-----|-------------|
| 1-2 | Auth service: Clerk webhook handler, JWT validation, `getCurrentUser` endpoint |
| 2-3 | Agency service: CRUD, Stripe checkout/portal skeleton (billing deferred) |
| 3-4 | Client service: Client CRUD, carrier CRUD, policy CRUD with all limit fields |
| 5   | Database migrations for all tables. Seed data: 1 test agency, 5 clients, 10 policies, 3 carriers |

**Week 2: Frontend Shell + Client Management**

| Day | Deliverable |
|-----|-------------|
| 1   | Next.js layout: sidebar, topbar, Clerk provider, route protection |
| 2   | `/dashboard` page: static cards (wired to `/agency/stats` endpoint) |
| 3   | `/clients` page: DataTable with search, pagination. "Add Client" modal |
| 4   | `/clients/[id]` page: client detail, policies tab with add/edit policy forms |
| 5   | `/settings` page: agency info form, team members list |

### Phase 2: Email Integration (Weeks 3-4)

**Week 3: Email OAuth + Polling**

| Day | Deliverable |
|-----|-------------|
| 1-2 | Email service: Gmail OAuth2 flow (connect, callback, token encryption, storage) |
| 3   | Email service: Microsoft Graph OAuth2 flow |
| 4   | Email service: Inbox polling CronJob (every 2 min), Gmail history API integration |
| 5   | Email service: Outlook delta sync, error handling, token refresh logic |

**Week 4: AI Pipeline**

| Day | Deliverable |
|-----|-------------|
| 1   | AI service: Email classification endpoint (Claude API integration) |
| 2   | AI service: COI data extraction endpoint (Claude API with structured output) |
| 3   | AI service: Pub/Sub subscriber for `email.incoming` -- full pipeline (classify, extract, match, store) |
| 4   | AI service: Client fuzzy matching with pg_trgm. Holder matching/creation |
| 5   | AI service: Coverage gap analysis rules engine. End-to-end test: email to request row |

### Phase 3: Certificate Generation (Weeks 5-6)

**Week 5: PDF Generation + Certificate Service**

| Day | Deliverable |
|-----|-------------|
| 1-2 | Certificate service: `generateCertificate` endpoint. PolicySnapshot builder |
| 2-3 | PDF module: ACORD 25 field mapping, pdf-lib template filling, all sections (GL, auto, WC, umbrella) |
| 4   | Certificate service: approve, reject, list, get endpoints |
| 5   | Certificate service: certificate_request CRUD (list, get, update, assign-client) |

**Week 6: Request Queue + Certificate Preview UI**

| Day | Deliverable |
|-----|-------------|
| 1   | `/requests` page: COI request queue with status filters, confidence badges |
| 2-3 | `/requests/[id]` page: split-pane layout (email + extracted data on left, PDF preview on right) |
| 3   | PDF viewer component with react-pdf. Live re-generation on field edits |
| 4   | Approve / Approve & Send / Reject buttons wired to backend |
| 5   | Coverage gap alert component. End-to-end test: email to approved cert |

### Phase 4: Delivery + Tracking (Weeks 7-8)

**Week 7: Email Sending + Certificate History**

| Day | Deliverable |
|-----|-------------|
| 1-2 | Notification service: send certificate via Gmail API (MIME with PDF attachment) |
| 2-3 | Notification service: send certificate via Microsoft Graph API |
| 3   | Pub/Sub: `certificate.approved` topic and subscriber for auto-send |
| 4   | `/certificates` page: issued certificates table with download, status |
| 5   | Activity log: insert activity rows on every major action. Activity feed on dashboard |

**Week 8: Holder Management + Expiration Tracking**

| Day | Deliverable |
|-----|-------------|
| 1   | Tracking service: holder CRUD endpoints |
| 2   | `/holders` page: holder directory with search, linked certs |
| 3   | Tracking service: `getExpiringPolicies` endpoint, daily CronJob for expiration checks |
| 4   | Tracking service: `renewPolicy` endpoint -- regenerate all affected certs |
| 5   | Dashboard: expiring policies widget, coverage gap summary |

### Phase 5: Billing + Polish (Weeks 9-10)

**Week 9: Stripe Integration + Usage Tracking**

| Day | Deliverable |
|-----|-------------|
| 1-2 | Stripe: create products/prices for 3 tiers. Checkout session creation |
| 2-3 | Stripe: webhook handler (subscription lifecycle events). Update agency tier/status |
| 4   | Usage enforcement: check `certs_this_month` vs `monthly_cert_limit` before generating |
| 5   | `/settings/billing` page: current plan, usage meter, upgrade/downgrade, portal link |

**Week 10: Polish, Testing, Launch Prep**

| Day | Deliverable |
|-----|-------------|
| 1   | Error handling: user-friendly error messages, retry logic for API calls |
| 2   | Loading states: skeletons on all pages, optimistic updates for approve/send |
| 3   | Edge cases: duplicate email detection, re-parse button, manual COI request creation |
| 4   | End-to-end testing: full flow from email to sent certificate, multiple times |
| 5   | Documentation: README, env setup guide, deployment checklist |

### Post-MVP (Weeks 11-12): Beta Launch

| Item | Details |
|------|---------|
| Seed beta users | 5-10 agencies from insurance forums, IIABA contacts |
| Monitoring | Encore Cloud dashboards, error alerting |
| Feedback loop | In-app feedback widget, weekly calls with beta users |
| Iterate | Fix issues, tune AI prompts based on real email data, adjust UX based on feedback |

### What is Deferred (NOT in MVP)

| Feature | Reason for Deferral |
|---------|---------------------|
| AMS integration (EZLynx, HawkSoft) | Requires vendor partnerships, complex APIs. Phase 2. |
| ACORD 28 (property certificates) | Lower volume than ACORD 25. Phase 2. |
| Batch approve/send | Nice-to-have. Can be added quickly after MVP. |
| Email triage (non-COI classification) | MVP focuses on COI only. Phase 2. |
| Renewal manager agent | Phase 2 feature per product roadmap. |
| Real-time updates (WebSocket/SSE) | Polling every 10 seconds is sufficient for MVP. |
| Multi-agency / white-label | Overcomplicated for MVP. |
| Mobile app | Responsive web is sufficient for MVP. |
| File/object storage for PDFs | Base64 in PostgreSQL is fine for MVP scale. Move to S3/GCS later. |

---

## 12. Appendix

### A. Encore.ts Configuration

```toml
# encore.app.toml
id = "certpilot"
lang = "typescript"

[build]
  [build.typescript]
    target = "es2022"
```

### B. Environment Variables (Frontend -- Vercel)

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_ENCORE_API_URL` | `https://certpilot-XXXX.encr.app` (Encore Cloud URL) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key (server-side only) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key |

All backend secrets are managed via Encore's `secret()` function (see Section 10.6).

### C. Key npm Dependencies

**Backend (Encore.ts):**
```json
{
  "dependencies": {
    "encore.dev": "latest",
    "@anthropic-ai/sdk": "^0.39.0",
    "pdf-lib": "^1.17.1",
    "googleapis": "^144.0.0",
    "@microsoft/microsoft-graph-client": "^3.0.0",
    "@clerk/backend": "^1.0.0",
    "stripe": "^17.0.0"
  }
}
```

**Frontend (Next.js):**
```json
{
  "dependencies": {
    "next": "^15.0.0",
    "react": "^19.0.0",
    "@clerk/nextjs": "^6.0.0",
    "@tanstack/react-query": "^5.0.0",
    "react-pdf": "^9.0.0",
    "@stripe/stripe-js": "^4.0.0",
    "tailwindcss": "^4.0.0",
    "lucide-react": "^0.400.0",
    "date-fns": "^4.0.0"
  }
}
```

### D. Estimated Costs (MVP Scale -- 10 Agencies)

| Service | Estimated Monthly Cost |
|---------|----------------------|
| Encore Cloud (Hobby/Pro) | $0-50 |
| Vercel (Pro) | $20 |
| Clerk (Pro) | $25 |
| Anthropic API (Claude Sonnet) | $50-150 (est. 5,000 classifications + 2,000 extractions/month) |
| Stripe | 2.9% + $0.30 per transaction (pass-through) |
| PostgreSQL (Encore-managed) | Included in Encore Cloud |
| **Total** | **$95-245/month** |

At 10 agencies on the Professional tier ($199/month), revenue = $1,990/month. Healthy margin even at MVP scale.

### E. Monitoring and Observability

Encore Cloud provides built-in:
- **Distributed tracing** for every API call
- **Structured logging** with service/endpoint context
- **Metrics** for latency, throughput, error rates
- **Architecture diagrams** auto-generated from code

Additional monitoring:
- AI confidence score tracking (aggregate over time to detect prompt degradation)
- Email polling success/failure rates
- Certificate generation latency
- Coverage gap detection accuracy (manual review feedback loop)

---

*End of Technical Specification*
