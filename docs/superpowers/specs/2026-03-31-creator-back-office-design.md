# Creator Back Office -- Technical Design Specification

**Date:** 2026-03-31
**Status:** Draft
**Author:** Engineering Team
**Version:** 1.0

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Data Model](#3-data-model)
4. [API Design](#4-api-design)
5. [Integrations Architecture](#5-integrations-architecture)
6. [AI Features Specification](#6-ai-features-specification)
7. [Authentication & Authorization](#7-authentication--authorization)
8. [MVP Scope & Phasing](#8-mvp-scope--phasing)
9. [Encore.ts Specific Patterns](#9-encorets-specific-patterns)
10. [Security Considerations](#10-security-considerations)
11. [Pricing & Billing](#11-pricing--billing)
12. [Success Metrics](#12-success-metrics)

---

## 1. Executive Summary

### What We Are Building

Creator Back Office is a SaaS dashboard purpose-built for content creators (solo operators and mid-tier creators with 1K-500K followers) to manage the business side of their creative work. Creators today juggle brand deals across email threads, track payments in spreadsheets, manually update media kits, and scramble during tax season with shoeboxes of receipts. Creator Back Office consolidates all of this into a single, intelligent platform.

### Why It Matters

The creator economy has over 50 million participants, yet most creators lack the tools to run their business professionally. Enterprise tools (Salesforce, QuickBooks) are overkill and expensive. Consumer tools (spreadsheets, Notion templates) break down at scale. Creator Back Office fills this gap with a purpose-built solution that understands the unique workflows of content creators: brand deal pipelines, usage rights tracking, multi-platform income, and quarterly tax obligations.

### Core Value Propositions

- **Brand Deal Pipeline:** A CRM designed specifically for creator-brand relationships, from inbound pitch to final payment, with exclusivity conflict detection and usage rights tracking.
- **Smart Invoicing:** Generate professional invoices tied to deals, track payment status, and send automated reminders when payments are overdue.
- **Financial Command Center:** Unified view of income from YouTube AdSense, brand deals, affiliate commissions, course sales, merchandise, and more, with expense tracking and P&L reporting.
- **Tax Automation:** Quarterly estimated tax calculations, deduction categorization, 1099 reconciliation, and Schedule C export readiness.
- **Contract Intelligence:** AI-powered contract review that flags risky clauses (perpetuity usage rights, broad exclusivity, missing kill fees), tracks usage windows, and detects exclusivity conflicts across active deals.
- **Dynamic Media Kit:** Auto-syncing stats from connected platforms, shareable links with view tracking, and rate cards that reflect current market positioning.

### Target Users

- **Solo creators** (1K-50K followers): Need basic deal tracking, invoicing, and tax help.
- **Growing creators** (50K-200K followers): Need multi-platform management, contract review, and financial oversight.
- **Mid-tier creators** (200K-500K followers): Need full pipeline management, team features, and advanced analytics.

---

## 2. Architecture Overview

### High-Level Architecture Diagram

```
+-------------------------------------------------------------------+
|                        CLIENTS                                     |
|                                                                   |
|   +---------------------+       +-----------------------------+   |
|   |  Next.js Frontend   |       |  Brand/Agency Portal        |   |
|   |  (Vercel)           |       |  (Public media kit view)    |   |
|   +----------+----------+       +-------------+---------------+   |
|              |                                |                   |
+--------------+--------------------------------+-------------------+
               |                                |
               |  Type-safe generated client    |  Public share links
               |  (encore-ts client)            |
               v                                v
+-------------------------------------------------------------------+
|                     ENCORE.TS BACKEND                               |
|                     (Encore Cloud)                                  |
|                                                                   |
|   +----------+  +----------+  +-----------+  +----------------+   |
|   |   auth   |  |  deals   |  | invoices  |  |   finances     |   |
|   | service  |  | service  |  | service   |  |   service      |   |
|   +----+-----+  +----+-----+  +-----+-----+  +-------+--------+   |
|        |             |              |                 |            |
|   +----+-----+  +----+-----+  +----+------+  +------+---------+  |
|   |contracts |  | mediakit |  |    tax    |  | integrations   |  |
|   | service  |  | service  |  |  service  |  |   service      |  |
|   +----+-----+  +----+-----+  +----+------+  +------+---------+  |
|        |             |              |                 |            |
|   +----+-------------+--------------+-----------------+--------+  |
|   |                  notifications service                     |  |
|   +------------------------------------------------------------+  |
|                                                                   |
|   +------------------------------------------------------------+  |
|   |              SHARED POSTGRESQL DATABASE                     |  |
|   |              (Encore-managed, single instance)              |  |
|   +------------------------------------------------------------+  |
|                                                                   |
|   +--------------------+  +------------------+  +--------------+  |
|   | Encore Pub/Sub     |  | Encore Cron Jobs |  | Encore       |  |
|   | (Event Bus)        |  | (Scheduled Tasks)|  | Secrets      |  |
|   +--------------------+  +------------------+  +--------------+  |
|                                                                   |
+-------------------------------------------------------------------+
               |                    |                    |
               v                    v                    v
+-------------------------------------------------------------------+
|                    EXTERNAL SERVICES                               |
|                                                                   |
|   +-----------+  +-----------+  +-----------+  +-----------+      |
|   | YouTube   |  | Instagram |  | TikTok    |  | Gmail     |      |
|   | Data API  |  | Graph API |  | API       |  | API       |      |
|   +-----------+  +-----------+  +-----------+  +-----------+      |
|                                                                   |
|   +-----------+  +-----------+  +-----------+                     |
|   | Claude    |  | Stripe    |  | DocuSign  |                     |
|   | API       |  | Billing   |  | (Future)  |                     |
|   +-----------+  +-----------+  +-----------+                     |
|                                                                   |
+-------------------------------------------------------------------+
```

### Encore.ts Service Structure

Encore.ts organizes code into **services** -- logical groupings of related functionality. Each service gets its own directory under the project root and can define API endpoints, cron jobs, Pub/Sub topics, and subscribers. Critically, all services share a single PostgreSQL database defined once and imported wherever needed.

```
creator-back-office/
  encore.app                    # Encore app config
  package.json
  tsconfig.json
  shared/
    db.ts                       # Shared database definition
    types.ts                    # Shared TypeScript types
    errors.ts                   # Shared error types
  auth/
    encore.service.ts           # Service definition
    auth.ts                     # Auth handler + endpoints
    auth.test.ts
  deals/
    encore.service.ts
    deals.ts                    # Deal CRUD endpoints
    conflicts.ts               # Exclusivity conflict detection
    deals.test.ts
  invoices/
    encore.service.ts
    invoices.ts                 # Invoice CRUD + reminders
    invoices.test.ts
  finances/
    encore.service.ts
    finances.ts                 # Income, expenses, P&L
    finances.test.ts
  contracts/
    encore.service.ts
    contracts.ts                # Contract storage + AI review
    rights.ts                  # Usage rights tracking
    contracts.test.ts
  mediakit/
    encore.service.ts
    mediakit.ts                 # Media kit builder + sharing
    mediakit.test.ts
  tax/
    encore.service.ts
    tax.ts                      # Quarterly estimates, deductions
    reconciliation.ts          # 1099 reconciliation
    tax.test.ts
  integrations/
    encore.service.ts
    integrations.ts             # OAuth flows, stats syncing
    platforms/
      youtube.ts
      instagram.ts
      tiktok.ts
      gmail.ts
    integrations.test.ts
  notifications/
    encore.service.ts
    notifications.ts            # Email/in-app notifications
    templates/
      payment-reminder.ts
      rights-expiring.ts
      deal-deadline.ts
    notifications.test.ts
  migrations/
    1_create_initial_schema.up.sql
    2_add_media_kits.up.sql
    ...
```

### Frontend-Backend Communication

Encore.ts generates a fully type-safe TypeScript client from the backend API definitions. The Next.js frontend imports this generated client, gaining autocomplete and compile-time type checking for every API call.

```typescript
// In the Next.js frontend
import Client from "@/lib/encore-client";

const client = new Client({ baseURL: process.env.NEXT_PUBLIC_API_URL });

// Fully typed -- params and response inferred from backend definitions
const deals = await client.deals.listDeals({ stage: "negotiating" });
const deal = await client.deals.createDeal({
  brandName: "Nike",
  title: "Summer Campaign",
  value: 5000,
  platform: "instagram",
});
```

### Single Shared Database in Encore.ts

Unlike microservice architectures that isolate databases per service, Creator Back Office uses a single shared PostgreSQL database. This simplifies joins across entity boundaries (e.g., joining deals with contracts for exclusivity checks) and avoids the operational complexity of distributed transactions.

```typescript
// shared/db.ts -- Single database definition imported by all services
import { SQLDatabase } from "encore.dev/storage/sqldb";

export const db = new SQLDatabase("creatorbackoffice", {
  migrations: "./migrations",
});
```

Each service imports `db` from the shared module and runs queries against the same database instance:

```typescript
// deals/deals.ts
import { db } from "../shared/db";

const deals = await db.query`
  SELECT * FROM deals WHERE user_id = ${userId} AND stage = ${stage}
`;
```

### Service Communication Patterns

Services communicate through three mechanisms:

1. **Direct API calls** -- One service calls another's exported API function. Encore handles this as an internal RPC call with full type safety.
2. **Pub/Sub events** -- For async, event-driven workflows (e.g., "deal moved to invoiced stage" triggers invoice creation).
3. **Shared database queries** -- Services can read tables managed by other services for cross-cutting queries (e.g., tax service reads income_entries and expenses).

```
                    +------------------+
                    |   deals service  |
                    +--------+---------+
                             |
              deal.stage -> "invoiced"
                             |
                    Pub/Sub: DealStageChanged
                             |
              +--------------+---------------+
              |                              |
    +---------v----------+      +------------v---------+
    | invoices service   |      | notifications service|
    | (auto-create inv.) |      | (notify creator)     |
    +--------------------+      +----------------------+
```

### Encore Services Summary

| Service          | Responsibility                                                             |
|------------------|----------------------------------------------------------------------------|
| `auth`           | User registration, login, JWT management, OAuth social login, auth handler |
| `deals`          | Brand deal CRUD, pipeline stages, exclusivity conflict detection           |
| `invoices`       | Invoice generation, status tracking, payment reminders                     |
| `finances`       | Income aggregation, expense tracking, P&L reports, revenue breakdown       |
| `contracts`      | Contract upload/storage, AI review via Claude, usage rights tracking       |
| `mediakit`       | Media kit builder, rate cards, share links with view tracking              |
| `tax`            | Quarterly estimates, deduction tracking, 1099 reconciliation, Schedule C   |
| `integrations`   | Social platform OAuth, stats fetching, Gmail connectivity                  |
| `notifications`  | Email/in-app notifications, deadline reminders, payment reminders          |

---

## 3. Data Model

### Database Schema

All tables live in the single shared PostgreSQL database. Migrations are managed through Encore's built-in migration system in the `migrations/` directory.

#### Enums

```sql
-- Platform enum for social media platforms
CREATE TYPE platform AS ENUM (
  'youtube',
  'instagram',
  'tiktok',
  'twitter',
  'linkedin',
  'podcast',
  'other'
);

-- Deal pipeline stages
CREATE TYPE deal_stage AS ENUM (
  'inbound',
  'evaluating',
  'negotiating',
  'contracted',
  'creating',
  'delivered',
  'invoiced',
  'paid'
);

-- Invoice lifecycle
CREATE TYPE invoice_status AS ENUM (
  'draft',
  'sent',
  'pending',
  'overdue',
  'paid'
);

-- Income sources (superset of platforms)
CREATE TYPE income_source AS ENUM (
  'brand_deal',
  'adsense',
  'affiliate',
  'course',
  'merchandise',
  'membership',
  'consulting',
  'speaking',
  'other'
);

-- Expense categories for tax deduction purposes
CREATE TYPE expense_category AS ENUM (
  'software',
  'equipment',
  'travel',
  'home_office',
  'internet_phone',
  'education',
  'meals',
  'contractors',
  'advertising',
  'insurance',
  'other'
);

-- Contract lifecycle
CREATE TYPE contract_status AS ENUM (
  'draft',
  'active',
  'expired',
  'terminated'
);

-- Deliverable status within a deal
CREATE TYPE deliverable_status AS ENUM (
  'pending',
  'in_progress',
  'submitted',
  'approved',
  'revision_requested'
);

-- Communication types for deal history
CREATE TYPE communication_type AS ENUM (
  'email',
  'note',
  'call',
  'meeting'
);

-- User subscription plans
CREATE TYPE user_plan AS ENUM (
  'free',
  'starter',
  'professional',
  'business'
);

-- Tax estimate status
CREATE TYPE tax_estimate_status AS ENUM (
  'estimated',
  'finalized',
  'paid'
);

-- Notification channel types
CREATE TYPE notification_type AS ENUM (
  'payment_reminder',
  'deal_deadline',
  'rights_expiring',
  'exclusivity_conflict',
  'tax_deadline',
  'stats_synced',
  'contract_review_complete',
  'media_kit_viewed'
);
```

#### Users

```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT,                          -- NULL if OAuth-only signup
  name            TEXT NOT NULL,
  avatar_url      TEXT,
  bio             TEXT,
  plan            user_plan NOT NULL DEFAULT 'free',
  stripe_customer_id TEXT,                       -- Stripe customer for billing
  google_id       TEXT UNIQUE,                   -- For Google OAuth login
  timezone        TEXT NOT NULL DEFAULT 'America/New_York',
  business_name   TEXT,                          -- Optional DBA name
  business_ein    TEXT,                          -- EIN for tax purposes (encrypted at app layer)
  default_payment_instructions TEXT,             -- Default wire/ACH details for invoices
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL;
CREATE INDEX idx_users_stripe_customer_id ON users(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
```

#### Platform Connections

```sql
CREATE TABLE platform_connections (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform          platform NOT NULL,
  access_token      TEXT NOT NULL,               -- Encrypted at app layer
  refresh_token     TEXT,                         -- Encrypted at app layer
  token_expires_at  TIMESTAMPTZ,
  platform_user_id  TEXT NOT NULL,                -- External platform user/channel ID
  platform_username TEXT,                         -- Display username on that platform
  stats_json        JSONB NOT NULL DEFAULT '{}',  -- Latest fetched stats snapshot
  last_synced_at    TIMESTAMPTZ,
  connected_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(user_id, platform)
);

CREATE INDEX idx_platform_connections_user ON platform_connections(user_id);
CREATE INDEX idx_platform_connections_sync ON platform_connections(last_synced_at);
```

**`stats_json` structure (example for YouTube):**
```json
{
  "subscribers": 125000,
  "totalViews": 45000000,
  "videosPublished": 320,
  "avgViewsLast30": 150000,
  "engagementRate": 4.2,
  "demographics": {
    "topCountries": ["US", "UK", "CA"],
    "ageRanges": {"18-24": 35, "25-34": 40, "35-44": 15, "45+": 10},
    "genderSplit": {"male": 55, "female": 42, "other": 3}
  }
}
```

#### Deals

```sql
CREATE TABLE deals (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_name            TEXT NOT NULL,
  brand_logo_url        TEXT,
  brand_contact_name    TEXT,
  brand_contact_email   TEXT,
  title                 TEXT NOT NULL,
  description           TEXT,
  value                 NUMERIC(12,2),            -- Deal monetary value
  currency              TEXT NOT NULL DEFAULT 'USD',
  platform              platform,                  -- Primary platform for this deal
  stage                 deal_stage NOT NULL DEFAULT 'inbound',
  deadline              DATE,                      -- Content delivery deadline
  exclusivity_category  TEXT,                       -- e.g., "athletic_apparel", "energy_drinks"
  exclusivity_end_date  DATE,
  usage_rights_days     INTEGER,                    -- Number of days brand can use content
  usage_rights_type     TEXT,                       -- e.g., "organic_only", "paid_media", "all"
  notes                 TEXT,
  source                TEXT,                       -- How the deal came in: "email", "dm", "agent", "manual"
  agent_name            TEXT,                       -- Talent agent/manager name if applicable
  agent_email           TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deals_user ON deals(user_id);
CREATE INDEX idx_deals_user_stage ON deals(user_id, stage);
CREATE INDEX idx_deals_exclusivity ON deals(user_id, exclusivity_category, exclusivity_end_date)
  WHERE exclusivity_category IS NOT NULL AND exclusivity_end_date IS NOT NULL;
CREATE INDEX idx_deals_created ON deals(user_id, created_at DESC);
```

#### Deal Deliverables

```sql
CREATE TABLE deal_deliverables (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id     UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  platform    platform,
  content_type TEXT,                              -- "video", "post", "story", "reel", "short"
  status      deliverable_status NOT NULL DEFAULT 'pending',
  due_date    DATE,
  submitted_url TEXT,                             -- Link to the published content
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deal_deliverables_deal ON deal_deliverables(deal_id);
CREATE INDEX idx_deal_deliverables_due ON deal_deliverables(due_date) WHERE status != 'approved';
```

#### Deal Communications

```sql
CREATE TABLE deal_communications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id     UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  type        communication_type NOT NULL,
  subject     TEXT,
  content     TEXT NOT NULL,
  direction   TEXT NOT NULL DEFAULT 'inbound',     -- 'inbound' or 'outbound'
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata    JSONB                                 -- Email headers, call duration, etc.
);

CREATE INDEX idx_deal_comms_deal ON deal_communications(deal_id);
CREATE INDEX idx_deal_comms_timestamp ON deal_communications(deal_id, timestamp DESC);
```

#### Invoices

```sql
CREATE TABLE invoices (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id           UUID REFERENCES deals(id) ON DELETE SET NULL,
  invoice_number    TEXT NOT NULL,                 -- User-facing: "INV-2026-001"
  brand_name        TEXT NOT NULL,
  brand_contact_email TEXT,
  amount            NUMERIC(12,2) NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'USD',
  description       TEXT,                          -- Line item description
  date_issued       DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date          DATE NOT NULL,
  status            invoice_status NOT NULL DEFAULT 'draft',
  payment_method    TEXT,                          -- "wire", "paypal", "check", "zelle"
  payment_instructions TEXT,                       -- Wire details, PayPal address, etc.
  paid_date         DATE,
  paid_amount       NUMERIC(12,2),                 -- Actual paid amount (may differ from invoiced)
  reminder_count    INTEGER NOT NULL DEFAULT 0,
  last_reminder_at  TIMESTAMPTZ,
  notes             TEXT,
  pdf_url           TEXT,                          -- Generated PDF stored in object storage
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(user_id, invoice_number)
);

CREATE INDEX idx_invoices_user ON invoices(user_id);
CREATE INDEX idx_invoices_user_status ON invoices(user_id, status);
CREATE INDEX idx_invoices_due ON invoices(due_date) WHERE status IN ('sent', 'pending', 'overdue');
CREATE INDEX idx_invoices_deal ON invoices(deal_id) WHERE deal_id IS NOT NULL;
```

#### Income Entries

```sql
CREATE TABLE income_entries (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source              income_source NOT NULL,
  platform            platform,                    -- Applicable if source is platform-specific
  amount              NUMERIC(12,2) NOT NULL,
  currency            TEXT NOT NULL DEFAULT 'USD',
  date                DATE NOT NULL,
  description         TEXT,
  invoice_id          UUID REFERENCES invoices(id) ON DELETE SET NULL,
  deal_id             UUID REFERENCES deals(id) ON DELETE SET NULL,
  is_1099_reportable  BOOLEAN NOT NULL DEFAULT TRUE,
  payer_name          TEXT,                        -- For 1099 matching
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_income_user ON income_entries(user_id);
CREATE INDEX idx_income_user_date ON income_entries(user_id, date DESC);
CREATE INDEX idx_income_user_source ON income_entries(user_id, source);
CREATE INDEX idx_income_1099 ON income_entries(user_id, is_1099_reportable, payer_name)
  WHERE is_1099_reportable = TRUE;
CREATE INDEX idx_income_invoice ON income_entries(invoice_id) WHERE invoice_id IS NOT NULL;
```

#### Expenses

```sql
CREATE TABLE expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category        expense_category NOT NULL,
  amount          NUMERIC(12,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  date            DATE NOT NULL,
  description     TEXT NOT NULL,
  vendor          TEXT,
  receipt_url     TEXT,                           -- Uploaded receipt image/PDF
  is_deductible   BOOLEAN NOT NULL DEFAULT TRUE,
  tax_year        INTEGER NOT NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_expenses_user ON expenses(user_id);
CREATE INDEX idx_expenses_user_date ON expenses(user_id, date DESC);
CREATE INDEX idx_expenses_user_category ON expenses(user_id, category);
CREATE INDEX idx_expenses_user_tax_year ON expenses(user_id, tax_year);
```

#### Contracts

```sql
CREATE TABLE contracts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id               UUID REFERENCES deals(id) ON DELETE SET NULL,
  brand_name            TEXT NOT NULL,
  file_url              TEXT NOT NULL,             -- S3/GCS URL to the uploaded contract file
  file_name             TEXT NOT NULL,
  file_type             TEXT NOT NULL,             -- "pdf", "docx"
  file_size_bytes       INTEGER,
  ai_review_json        JSONB,                     -- Claude AI review output (structured)
  ai_review_status      TEXT DEFAULT 'pending',    -- 'pending', 'processing', 'complete', 'failed'
  ai_reviewed_at        TIMESTAMPTZ,
  usage_rights_start    DATE,
  usage_rights_end      DATE,
  usage_rights_type     TEXT,                      -- "organic", "paid_media", "all_media", "perpetuity"
  exclusivity_category  TEXT,
  exclusivity_start     DATE,
  exclusivity_end       DATE,
  key_terms_json        JSONB,                     -- Extracted key terms for quick reference
  compensation          NUMERIC(12,2),
  kill_fee_percentage   NUMERIC(5,2),              -- Kill fee as percentage of deal value
  revision_limit        INTEGER,
  status                contract_status NOT NULL DEFAULT 'draft',
  signed_date           DATE,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_contracts_user ON contracts(user_id);
CREATE INDEX idx_contracts_deal ON contracts(deal_id) WHERE deal_id IS NOT NULL;
CREATE INDEX idx_contracts_usage_rights ON contracts(user_id, usage_rights_end)
  WHERE usage_rights_end IS NOT NULL AND status = 'active';
CREATE INDEX idx_contracts_exclusivity ON contracts(user_id, exclusivity_category, exclusivity_end)
  WHERE exclusivity_category IS NOT NULL AND exclusivity_end IS NOT NULL AND status = 'active';
CREATE INDEX idx_contracts_ai_review ON contracts(ai_review_status)
  WHERE ai_review_status IN ('pending', 'processing');
```

**`ai_review_json` structure:**
```json
{
  "overallRiskScore": 7,
  "summary": "Standard influencer agreement with some concerning clauses around usage rights.",
  "flaggedClauses": [
    {
      "clause": "Section 4.2 - Content License",
      "text": "Creator grants Brand a perpetual, irrevocable license...",
      "risk": "high",
      "category": "perpetuity_rights",
      "recommendation": "Negotiate a time-limited license (12-24 months is standard)."
    },
    {
      "clause": "Section 6.1 - Exclusivity",
      "text": "Creator shall not promote any competing product...",
      "risk": "medium",
      "category": "broad_exclusivity",
      "recommendation": "Narrow the exclusivity scope to specific product categories."
    }
  ],
  "missingClauses": [
    {
      "clause": "Kill Fee",
      "recommendation": "Add a kill fee clause (50% is standard) in case the brand cancels."
    }
  ],
  "keyTerms": {
    "compensation": "$5,000",
    "deliverables": "1 YouTube video, 2 Instagram posts",
    "deadline": "2026-05-15",
    "paymentTerms": "Net 30 after delivery",
    "usageRights": "Perpetual (flagged)",
    "exclusivity": "Athletic apparel for 6 months"
  }
}
```

**`key_terms_json` structure:**
```json
{
  "compensation": 5000,
  "paymentTerms": "net_30",
  "deliverables": ["1 YouTube video (min 60s)", "2 Instagram feed posts", "3 Instagram stories"],
  "revisionLimit": 2,
  "approvalProcess": "Brand reviews within 3 business days",
  "cancellationTerms": "Either party with 14 days notice",
  "ftcDisclosure": "Required per FTC guidelines"
}
```

#### Media Kits

```sql
CREATE TABLE media_kits (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title                       TEXT NOT NULL DEFAULT 'My Media Kit',
  bio                         TEXT,
  tagline                     TEXT,
  profile_image_url           TEXT,
  banner_image_url            TEXT,
  niche_tags                  TEXT[] NOT NULL DEFAULT '{}',  -- e.g., {"tech", "gaming", "lifestyle"}
  audience_demographics_json  JSONB NOT NULL DEFAULT '{}',
  past_collaborations_json    JSONB NOT NULL DEFAULT '[]',
  rate_tiers_json             JSONB NOT NULL DEFAULT '[]',
  custom_sections_json        JSONB NOT NULL DEFAULT '[]',    -- User-defined extra sections
  theme                       TEXT NOT NULL DEFAULT 'default', -- Visual theme
  accent_color                TEXT DEFAULT '#6366f1',
  is_active                   BOOLEAN NOT NULL DEFAULT TRUE,
  share_token                 TEXT NOT NULL UNIQUE,            -- Random token for share URLs
  custom_domain               TEXT,                            -- Optional custom subdomain
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_media_kits_user ON media_kits(user_id);
CREATE INDEX idx_media_kits_share_token ON media_kits(share_token) WHERE is_active = TRUE;
```

**`rate_tiers_json` structure:**
```json
[
  {
    "platform": "youtube",
    "contentType": "Dedicated Video",
    "rate": 5000,
    "notes": "60+ second integration"
  },
  {
    "platform": "youtube",
    "contentType": "Integrated Mention",
    "rate": 2500,
    "notes": "30-60 second mention within existing content"
  },
  {
    "platform": "instagram",
    "contentType": "Feed Post",
    "rate": 1500,
    "notes": "Single image or carousel"
  },
  {
    "platform": "instagram",
    "contentType": "Story Set (3-5 frames)",
    "rate": 800
  }
]
```

**`past_collaborations_json` structure:**
```json
[
  {
    "brandName": "Nike",
    "logoUrl": "https://...",
    "description": "Summer fitness campaign",
    "platform": "instagram",
    "date": "2025-06"
  }
]
```

#### Media Kit Views

```sql
CREATE TABLE media_kit_views (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_kit_id        UUID NOT NULL REFERENCES media_kits(id) ON DELETE CASCADE,
  viewer_identifier   TEXT,                        -- Email, company name, or IP-based fingerprint
  viewer_ip           INET,
  viewer_user_agent   TEXT,
  referrer            TEXT,
  viewed_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_seconds    INTEGER,                     -- Approximate time spent viewing
  pages_viewed        TEXT[] DEFAULT '{}'           -- Which sections were viewed
);

CREATE INDEX idx_media_kit_views_kit ON media_kit_views(media_kit_id);
CREATE INDEX idx_media_kit_views_time ON media_kit_views(media_kit_id, viewed_at DESC);
```

#### Tax Estimates

```sql
CREATE TABLE tax_estimates (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quarter           INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  year              INTEGER NOT NULL,
  gross_income      NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_deductions  NUMERIC(12,2) NOT NULL DEFAULT 0,
  taxable_income    NUMERIC(12,2) NOT NULL DEFAULT 0,
  self_employment_tax NUMERIC(12,2) NOT NULL DEFAULT 0,
  estimated_income_tax NUMERIC(12,2) NOT NULL DEFAULT 0,
  estimated_amount  NUMERIC(12,2) NOT NULL,        -- Total estimated tax payment
  effective_rate    NUMERIC(5,2),                    -- Effective tax rate percentage
  status            tax_estimate_status NOT NULL DEFAULT 'estimated',
  due_date          DATE NOT NULL,                  -- IRS quarterly due date
  paid_date         DATE,
  paid_amount       NUMERIC(12,2),
  notes             TEXT,
  calculation_json  JSONB,                           -- Detailed calculation breakdown
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(user_id, quarter, year)
);

CREATE INDEX idx_tax_estimates_user ON tax_estimates(user_id);
CREATE INDEX idx_tax_estimates_user_year ON tax_estimates(user_id, year, quarter);
CREATE INDEX idx_tax_estimates_due ON tax_estimates(due_date) WHERE status != 'paid';
```

#### Deductions

```sql
CREATE TABLE deductions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expense_id  UUID REFERENCES expenses(id) ON DELETE SET NULL,
  category    expense_category NOT NULL,
  amount      NUMERIC(12,2) NOT NULL,
  tax_year    INTEGER NOT NULL,
  description TEXT NOT NULL,
  schedule_c_line TEXT,                           -- Schedule C line number mapping
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deductions_user ON deductions(user_id);
CREATE INDEX idx_deductions_user_year ON deductions(user_id, tax_year);
CREATE INDEX idx_deductions_expense ON deductions(expense_id) WHERE expense_id IS NOT NULL;
```

#### Form 1099s

```sql
CREATE TABLE form_1099s (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payer_name      TEXT NOT NULL,                   -- Company name on the 1099
  payer_ein       TEXT,                             -- Payer's EIN
  expected_amount NUMERIC(12,2) NOT NULL,          -- Amount creator expects to receive on 1099
  received_amount NUMERIC(12,2),                   -- Actual amount on received 1099
  received        BOOLEAN NOT NULL DEFAULT FALSE,
  received_date   DATE,
  tax_year        INTEGER NOT NULL,
  matched_income  NUMERIC(12,2),                   -- Sum of matched income_entries
  match_status    TEXT DEFAULT 'unmatched',        -- 'unmatched', 'partial', 'matched', 'discrepancy'
  discrepancy_amount NUMERIC(12,2),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_1099s_user ON form_1099s(user_id);
CREATE INDEX idx_1099s_user_year ON form_1099s(user_id, tax_year);
CREATE INDEX idx_1099s_unmatched ON form_1099s(user_id, tax_year)
  WHERE match_status IN ('unmatched', 'partial', 'discrepancy');
```

#### Notification Preferences

```sql
CREATE TABLE notification_preferences (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        notification_type NOT NULL,
  email_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
  in_app_enabled  BOOLEAN NOT NULL DEFAULT TRUE,
  config_json JSONB NOT NULL DEFAULT '{}',         -- Type-specific config (e.g., reminder days)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(user_id, type)
);

CREATE INDEX idx_notif_prefs_user ON notification_preferences(user_id);
```

**`config_json` example for payment_reminder:**
```json
{
  "reminderDaysBefore": [7, 3, 1],
  "reminderDaysAfterDue": [1, 7, 14, 30],
  "maxReminders": 5,
  "includeLateFee": false
}
```

#### Notifications (Sent)

```sql
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        notification_type NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  channel     TEXT NOT NULL,                       -- 'email', 'in_app'
  reference_type TEXT,                             -- 'deal', 'invoice', 'contract', etc.
  reference_id   UUID,                             -- ID of the referenced entity
  read        BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at     TIMESTAMPTZ
);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_user_unread ON notifications(user_id, sent_at DESC) WHERE read = FALSE;
CREATE INDEX idx_notifications_reference ON notifications(reference_type, reference_id);
```

### Entity Relationship Summary

```
users
  |-- 1:N --> platform_connections
  |-- 1:N --> deals
  |              |-- 1:N --> deal_deliverables
  |              |-- 1:N --> deal_communications
  |              |-- 1:N --> invoices (optional link)
  |              |-- 1:N --> contracts (optional link)
  |-- 1:N --> invoices
  |-- 1:N --> income_entries
  |              |-- N:1 --> invoices (optional link)
  |-- 1:N --> expenses
  |              |-- 1:1 --> deductions (optional link)
  |-- 1:N --> contracts
  |-- 1:N --> media_kits
  |              |-- 1:N --> media_kit_views
  |-- 1:N --> tax_estimates
  |-- 1:N --> deductions
  |-- 1:N --> form_1099s
  |-- 1:N --> notification_preferences
  |-- 1:N --> notifications
```

---

## 4. API Design

All endpoints are defined using Encore.ts's `api()` function. Endpoints marked `auth: true` require a valid JWT and pass through the Encore auth handler. The auth handler injects an `AuthData` context containing the authenticated user's ID.

### Shared Types

```typescript
// shared/types.ts

export interface PaginationParams {
  page?: number;    // Default: 1
  limit?: number;   // Default: 20, max: 100
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface DateRangeParams {
  startDate?: string;  // ISO date
  endDate?: string;    // ISO date
}
```

### Auth Service

```typescript
// auth/auth.ts
import { api, APIError } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { secret } from "encore.dev/config";

// ------- Auth Handler (middleware) -------

interface AuthData {
  userId: string;
  email: string;
  plan: string;
}

export const auth = authHandler(
  async (token: string): Promise<AuthData> => {
    // Verify JWT, extract claims, return user context
    // Throws Unauthenticated error if token is invalid
  }
);

// ------- Endpoints -------

interface RegisterRequest {
  email: string;
  password: string;
  name: string;
  timezone?: string;
}

interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  plan: string;
  timezone: string;
  businessName: string | null;
  createdAt: string;
}

// Register a new user with email and password
export const register = api(
  { method: "POST", path: "/auth/register", auth: false, expose: true },
  async (params: RegisterRequest): Promise<AuthResponse> => { /* ... */ }
);

interface LoginRequest {
  email: string;
  password: string;
}

// Login with email and password
export const login = api(
  { method: "POST", path: "/auth/login", auth: false, expose: true },
  async (params: LoginRequest): Promise<AuthResponse> => { /* ... */ }
);

interface GoogleOAuthRequest {
  code: string;        // OAuth authorization code
  redirectUri: string;
}

// Login or register via Google OAuth
export const googleAuth = api(
  { method: "POST", path: "/auth/google", auth: false, expose: true },
  async (params: GoogleOAuthRequest): Promise<AuthResponse> => { /* ... */ }
);

interface RefreshRequest {
  refreshToken: string;
}

interface RefreshResponse {
  accessToken: string;
  expiresAt: string;
}

// Refresh an expired access token
export const refreshToken = api(
  { method: "POST", path: "/auth/refresh", auth: false, expose: true },
  async (params: RefreshRequest): Promise<RefreshResponse> => { /* ... */ }
);

// Get current authenticated user profile
export const getCurrentUser = api(
  { method: "GET", path: "/auth/me", auth: true, expose: true },
  async (): Promise<UserProfile> => { /* ... */ }
);

interface UpdateProfileRequest {
  name?: string;
  avatarUrl?: string;
  timezone?: string;
  businessName?: string;
  defaultPaymentInstructions?: string;
}

// Update current user's profile
export const updateProfile = api(
  { method: "PATCH", path: "/auth/me", auth: true, expose: true },
  async (params: UpdateProfileRequest): Promise<UserProfile> => { /* ... */ }
);

interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// Change password for the current user
export const changePassword = api(
  { method: "POST", path: "/auth/change-password", auth: true, expose: true },
  async (params: ChangePasswordRequest): Promise<void> => { /* ... */ }
);
```

### Deals Service

```typescript
// deals/deals.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface Deal {
  id: string;
  userId: string;
  brandName: string;
  brandLogoUrl: string | null;
  brandContactName: string | null;
  brandContactEmail: string | null;
  title: string;
  description: string | null;
  value: number | null;
  currency: string;
  platform: string | null;
  stage: string;
  deadline: string | null;
  exclusivityCategory: string | null;
  exclusivityEndDate: string | null;
  usageRightsDays: number | null;
  usageRightsType: string | null;
  notes: string | null;
  source: string | null;
  deliverables: Deliverable[];
  createdAt: string;
  updatedAt: string;
}

interface Deliverable {
  id: string;
  dealId: string;
  description: string;
  platform: string | null;
  contentType: string | null;
  status: string;
  dueDate: string | null;
  submittedUrl: string | null;
  notes: string | null;
}

interface CreateDealRequest {
  brandName: string;
  brandLogoUrl?: string;
  brandContactName?: string;
  brandContactEmail?: string;
  title: string;
  description?: string;
  value?: number;
  currency?: string;
  platform?: string;
  deadline?: string;
  exclusivityCategory?: string;
  exclusivityEndDate?: string;
  usageRightsDays?: number;
  usageRightsType?: string;
  notes?: string;
  source?: string;
  agentName?: string;
  agentEmail?: string;
  deliverables?: CreateDeliverableRequest[];
}

interface CreateDeliverableRequest {
  description: string;
  platform?: string;
  contentType?: string;
  dueDate?: string;
}

interface UpdateDealRequest {
  id: string;
  brandName?: string;
  brandLogoUrl?: string;
  brandContactName?: string;
  brandContactEmail?: string;
  title?: string;
  description?: string;
  value?: number;
  platform?: string;
  stage?: string;
  deadline?: string;
  exclusivityCategory?: string;
  exclusivityEndDate?: string;
  usageRightsDays?: number;
  usageRightsType?: string;
  notes?: string;
}

interface ListDealsRequest {
  stage?: string;
  platform?: string;
  brandName?: string;
  page?: number;
  limit?: number;
}

interface TransitionStageRequest {
  id: string;
  newStage: string;
}

interface ExclusivityConflict {
  conflictingDealId: string;
  conflictingDealTitle: string;
  brandName: string;
  category: string;
  exclusivityEnd: string;
  overlap: string;        // Description of the conflict
}

interface CheckExclusivityRequest {
  category: string;
  startDate?: string;
  endDate?: string;
  excludeDealId?: string;  // Exclude this deal from conflict check (for edits)
}

// ------- Endpoints -------

// List deals with optional filters
export const listDeals = api(
  { method: "GET", path: "/deals", auth: true, expose: true },
  async (params: ListDealsRequest): Promise<PaginatedResponse<Deal>> => { /* ... */ }
);

// Get a single deal by ID with deliverables and communications
export const getDeal = api(
  { method: "GET", path: "/deals/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<Deal> => { /* ... */ }
);

// Create a new deal (optionally with deliverables)
export const createDeal = api(
  { method: "POST", path: "/deals", auth: true, expose: true },
  async (params: CreateDealRequest): Promise<Deal> => { /* ... */ }
);

// Update an existing deal
export const updateDeal = api(
  { method: "PATCH", path: "/deals/:id", auth: true, expose: true },
  async (params: UpdateDealRequest): Promise<Deal> => { /* ... */ }
);

// Delete a deal (soft delete or cascade)
export const deleteDeal = api(
  { method: "DELETE", path: "/deals/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);

// Move a deal to a new pipeline stage
export const transitionStage = api(
  { method: "POST", path: "/deals/:id/transition", auth: true, expose: true },
  async (params: TransitionStageRequest): Promise<Deal> => { /* ... */ }
);

// Check for exclusivity conflicts before creating/accepting a deal
export const checkExclusivity = api(
  { method: "POST", path: "/deals/check-exclusivity", auth: true, expose: true },
  async (params: CheckExclusivityRequest): Promise<{ conflicts: ExclusivityConflict[] }> => { /* ... */ }
);

// ------- Deliverable Endpoints -------

// Add a deliverable to a deal
export const addDeliverable = api(
  { method: "POST", path: "/deals/:dealId/deliverables", auth: true, expose: true },
  async (params: { dealId: string } & CreateDeliverableRequest): Promise<Deliverable> => { /* ... */ }
);

// Update a deliverable's status or details
export const updateDeliverable = api(
  { method: "PATCH", path: "/deals/:dealId/deliverables/:id", auth: true, expose: true },
  async (params: { dealId: string; id: string; status?: string; submittedUrl?: string; notes?: string }): Promise<Deliverable> => { /* ... */ }
);

// Delete a deliverable
export const deleteDeliverable = api(
  { method: "DELETE", path: "/deals/:dealId/deliverables/:id", auth: true, expose: true },
  async (params: { dealId: string; id: string }): Promise<void> => { /* ... */ }
);

// ------- Communication Endpoints -------

interface AddCommunicationRequest {
  dealId: string;
  type: string;
  subject?: string;
  content: string;
  direction?: string;
}

// Add a communication entry to a deal's history
export const addCommunication = api(
  { method: "POST", path: "/deals/:dealId/communications", auth: true, expose: true },
  async (params: AddCommunicationRequest): Promise<void> => { /* ... */ }
);

// List communications for a deal
export const listCommunications = api(
  { method: "GET", path: "/deals/:dealId/communications", auth: true, expose: true },
  async (params: { dealId: string }): Promise<{ communications: DealCommunication[] }> => { /* ... */ }
);

// ------- Pipeline Summary -------

interface PipelineSummary {
  stages: {
    stage: string;
    count: number;
    totalValue: number;
  }[];
  totalActiveDeals: number;
  totalPipelineValue: number;
}

// Get pipeline summary for the Kanban board header
export const getPipelineSummary = api(
  { method: "GET", path: "/deals/pipeline/summary", auth: true, expose: true },
  async (): Promise<PipelineSummary> => { /* ... */ }
);
```

### Invoices Service

```typescript
// invoices/invoices.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface Invoice {
  id: string;
  userId: string;
  dealId: string | null;
  invoiceNumber: string;
  brandName: string;
  brandContactEmail: string | null;
  amount: number;
  currency: string;
  description: string | null;
  dateIssued: string;
  dueDate: string;
  status: string;
  paymentMethod: string | null;
  paymentInstructions: string | null;
  paidDate: string | null;
  paidAmount: number | null;
  reminderCount: number;
  lastReminderAt: string | null;
  notes: string | null;
  pdfUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CreateInvoiceRequest {
  dealId?: string;
  brandName: string;
  brandContactEmail?: string;
  amount: number;
  currency?: string;
  description?: string;
  dueDate: string;
  paymentMethod?: string;
  paymentInstructions?: string;
  notes?: string;
}

interface UpdateInvoiceRequest {
  id: string;
  brandName?: string;
  brandContactEmail?: string;
  amount?: number;
  description?: string;
  dueDate?: string;
  paymentMethod?: string;
  paymentInstructions?: string;
  notes?: string;
}

interface ListInvoicesRequest {
  status?: string;
  brandName?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

interface MarkPaidRequest {
  id: string;
  paidDate: string;
  paidAmount?: number;    // Defaults to invoice amount
  paymentMethod?: string;
}

// ------- Endpoints -------

// List invoices with optional filters
export const listInvoices = api(
  { method: "GET", path: "/invoices", auth: true, expose: true },
  async (params: ListInvoicesRequest): Promise<PaginatedResponse<Invoice>> => { /* ... */ }
);

// Get a single invoice by ID
export const getInvoice = api(
  { method: "GET", path: "/invoices/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<Invoice> => { /* ... */ }
);

// Create a new invoice (auto-generates invoice number)
export const createInvoice = api(
  { method: "POST", path: "/invoices", auth: true, expose: true },
  async (params: CreateInvoiceRequest): Promise<Invoice> => { /* ... */ }
);

// Update a draft invoice
export const updateInvoice = api(
  { method: "PATCH", path: "/invoices/:id", auth: true, expose: true },
  async (params: UpdateInvoiceRequest): Promise<Invoice> => { /* ... */ }
);

// Send an invoice (changes status from draft to sent, emails brand contact)
export const sendInvoice = api(
  { method: "POST", path: "/invoices/:id/send", auth: true, expose: true },
  async (params: { id: string }): Promise<Invoice> => { /* ... */ }
);

// Mark an invoice as paid (creates income_entry automatically)
export const markPaid = api(
  { method: "POST", path: "/invoices/:id/mark-paid", auth: true, expose: true },
  async (params: MarkPaidRequest): Promise<Invoice> => { /* ... */ }
);

// Manually send a payment reminder for a specific invoice
export const sendReminder = api(
  { method: "POST", path: "/invoices/:id/send-reminder", auth: true, expose: true },
  async (params: { id: string }): Promise<{ reminderCount: number }> => { /* ... */ }
);

// Delete a draft invoice
export const deleteInvoice = api(
  { method: "DELETE", path: "/invoices/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);

// Get the next invoice number for the current user
export const getNextInvoiceNumber = api(
  { method: "GET", path: "/invoices/next-number", auth: true, expose: true },
  async (): Promise<{ invoiceNumber: string }> => { /* ... */ }
);

// Get invoice summary stats (total outstanding, overdue amount, etc.)
export const getInvoiceSummary = api(
  { method: "GET", path: "/invoices/summary", auth: true, expose: true },
  async (): Promise<InvoiceSummary> => { /* ... */ }
);
```

### Finances Service

```typescript
// finances/finances.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface FinanceDashboard {
  currentMonth: {
    totalIncome: number;
    totalExpenses: number;
    netProfit: number;
    incomeChange: number;       // Percentage change vs previous month
  };
  yearToDate: {
    totalIncome: number;
    totalExpenses: number;
    netProfit: number;
  };
  outstandingInvoices: number;   // Total $ outstanding
  overdueInvoices: number;       // Total $ overdue
  revenueBySource: { source: string; amount: number; percentage: number }[];
  revenueByPlatform: { platform: string; amount: number; percentage: number }[];
  monthlyTrend: { month: string; income: number; expenses: number }[];
}

interface IncomeEntry {
  id: string;
  source: string;
  platform: string | null;
  amount: number;
  currency: string;
  date: string;
  description: string | null;
  invoiceId: string | null;
  dealId: string | null;
  is1099Reportable: boolean;
  payerName: string | null;
  createdAt: string;
}

interface CreateIncomeRequest {
  source: string;
  platform?: string;
  amount: number;
  currency?: string;
  date: string;
  description?: string;
  invoiceId?: string;
  dealId?: string;
  is1099Reportable?: boolean;
  payerName?: string;
}

interface Expense {
  id: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  description: string;
  vendor: string | null;
  receiptUrl: string | null;
  isDeductible: boolean;
  taxYear: number;
  notes: string | null;
  createdAt: string;
}

interface CreateExpenseRequest {
  category: string;
  amount: number;
  currency?: string;
  date: string;
  description: string;
  vendor?: string;
  receiptUrl?: string;
  isDeductible?: boolean;
  notes?: string;
}

interface ProfitLossReport {
  period: { startDate: string; endDate: string };
  revenue: {
    bySource: { source: string; amount: number }[];
    total: number;
  };
  expenses: {
    byCategory: { category: string; amount: number }[];
    total: number;
  };
  netProfit: number;
  effectiveMargin: number;     // Net profit / revenue as percentage
}

// ------- Endpoints -------

// Get the financial dashboard overview
export const getDashboard = api(
  { method: "GET", path: "/finances/dashboard", auth: true, expose: true },
  async (): Promise<FinanceDashboard> => { /* ... */ }
);

// Get revenue breakdown by source or platform for a date range
export const getRevenueBreakdown = api(
  { method: "GET", path: "/finances/revenue", auth: true, expose: true },
  async (params: { groupBy: "source" | "platform"; startDate?: string; endDate?: string }): Promise<{ breakdown: { label: string; amount: number; percentage: number }[] }> => { /* ... */ }
);

// Get profit & loss report for a date range
export const getProfitLoss = api(
  { method: "GET", path: "/finances/profit-loss", auth: true, expose: true },
  async (params: { startDate: string; endDate: string }): Promise<ProfitLossReport> => { /* ... */ }
);

// List income entries with optional filters
export const listIncome = api(
  { method: "GET", path: "/finances/income", auth: true, expose: true },
  async (params: { source?: string; startDate?: string; endDate?: string; page?: number; limit?: number }): Promise<PaginatedResponse<IncomeEntry>> => { /* ... */ }
);

// Log a new income entry
export const createIncome = api(
  { method: "POST", path: "/finances/income", auth: true, expose: true },
  async (params: CreateIncomeRequest): Promise<IncomeEntry> => { /* ... */ }
);

// Update an income entry
export const updateIncome = api(
  { method: "PATCH", path: "/finances/income/:id", auth: true, expose: true },
  async (params: { id: string } & Partial<CreateIncomeRequest>): Promise<IncomeEntry> => { /* ... */ }
);

// Delete an income entry
export const deleteIncome = api(
  { method: "DELETE", path: "/finances/income/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);

// List expenses with optional filters
export const listExpenses = api(
  { method: "GET", path: "/finances/expenses", auth: true, expose: true },
  async (params: { category?: string; startDate?: string; endDate?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Expense>> => { /* ... */ }
);

// Log a new expense
export const createExpense = api(
  { method: "POST", path: "/finances/expenses", auth: true, expose: true },
  async (params: CreateExpenseRequest): Promise<Expense> => { /* ... */ }
);

// Update an expense
export const updateExpense = api(
  { method: "PATCH", path: "/finances/expenses/:id", auth: true, expose: true },
  async (params: { id: string } & Partial<CreateExpenseRequest>): Promise<Expense> => { /* ... */ }
);

// Delete an expense
export const deleteExpense = api(
  { method: "DELETE", path: "/finances/expenses/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);
```

### Contracts Service

```typescript
// contracts/contracts.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface Contract {
  id: string;
  userId: string;
  dealId: string | null;
  brandName: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number | null;
  aiReviewJson: object | null;
  aiReviewStatus: string;
  aiReviewedAt: string | null;
  usageRightsStart: string | null;
  usageRightsEnd: string | null;
  usageRightsType: string | null;
  exclusivityCategory: string | null;
  exclusivityStart: string | null;
  exclusivityEnd: string | null;
  keyTermsJson: object | null;
  compensation: number | null;
  killFeePercentage: number | null;
  revisionLimit: number | null;
  status: string;
  signedDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface UploadContractRequest {
  dealId?: string;
  brandName: string;
  fileUrl: string;        // Pre-signed upload URL after client uploads to storage
  fileName: string;
  fileType: string;
  fileSizeBytes?: number;
  requestAiReview?: boolean;  // Trigger AI review immediately
}

interface UpdateContractRequest {
  id: string;
  usageRightsStart?: string;
  usageRightsEnd?: string;
  usageRightsType?: string;
  exclusivityCategory?: string;
  exclusivityStart?: string;
  exclusivityEnd?: string;
  compensation?: number;
  killFeePercentage?: number;
  revisionLimit?: number;
  status?: string;
  signedDate?: string;
  notes?: string;
}

interface AIReviewResult {
  contractId: string;
  overallRiskScore: number;
  summary: string;
  flaggedClauses: {
    clause: string;
    text: string;
    risk: "low" | "medium" | "high" | "critical";
    category: string;
    recommendation: string;
  }[];
  missingClauses: {
    clause: string;
    recommendation: string;
  }[];
  keyTerms: Record<string, string>;
  reviewedAt: string;
}

interface ExpiringRight {
  contractId: string;
  dealId: string | null;
  brandName: string;
  rightType: "usage_rights" | "exclusivity";
  expiresOn: string;
  daysRemaining: number;
  details: string;
}

interface ExclusivityCheck {
  category: string;
  hasConflict: boolean;
  conflicts: {
    contractId: string;
    brandName: string;
    exclusivityStart: string;
    exclusivityEnd: string;
  }[];
}

// ------- Endpoints -------

// List contracts with optional filters
export const listContracts = api(
  { method: "GET", path: "/contracts", auth: true, expose: true },
  async (params: { status?: string; brandName?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Contract>> => { /* ... */ }
);

// Get a single contract by ID
export const getContract = api(
  { method: "GET", path: "/contracts/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<Contract> => { /* ... */ }
);

// Upload a new contract (stores metadata, optionally triggers AI review)
export const uploadContract = api(
  { method: "POST", path: "/contracts", auth: true, expose: true },
  async (params: UploadContractRequest): Promise<Contract> => { /* ... */ }
);

// Update contract metadata (manual edits to terms)
export const updateContract = api(
  { method: "PATCH", path: "/contracts/:id", auth: true, expose: true },
  async (params: UpdateContractRequest): Promise<Contract> => { /* ... */ }
);

// Delete a contract
export const deleteContract = api(
  { method: "DELETE", path: "/contracts/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);

// Trigger AI review for a contract (async -- results stored in ai_review_json)
export const requestAiReview = api(
  { method: "POST", path: "/contracts/:id/ai-review", auth: true, expose: true },
  async (params: { id: string }): Promise<{ status: string; message: string }> => { /* ... */ }
);

// Get the AI review results for a contract
export const getAiReview = api(
  { method: "GET", path: "/contracts/:id/ai-review", auth: true, expose: true },
  async (params: { id: string }): Promise<AIReviewResult> => { /* ... */ }
);

// List contracts with usage rights or exclusivity expiring soon
export const listExpiringRights = api(
  { method: "GET", path: "/contracts/expiring-rights", auth: true, expose: true },
  async (params: { withinDays?: number }): Promise<{ expiringRights: ExpiringRight[] }> => { /* ... */ }
);

// Check if a category has exclusivity conflicts with active contracts
export const checkExclusivity = api(
  { method: "POST", path: "/contracts/check-exclusivity", auth: true, expose: true },
  async (params: { category: string; startDate?: string; endDate?: string }): Promise<ExclusivityCheck> => { /* ... */ }
);

// Get a pre-signed upload URL for contract file upload
export const getUploadUrl = api(
  { method: "POST", path: "/contracts/upload-url", auth: true, expose: true },
  async (params: { fileName: string; fileType: string }): Promise<{ uploadUrl: string; fileUrl: string }> => { /* ... */ }
);
```

### Media Kit Service

```typescript
// mediakit/mediakit.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface MediaKit {
  id: string;
  userId: string;
  title: string;
  bio: string | null;
  tagline: string | null;
  profileImageUrl: string | null;
  bannerImageUrl: string | null;
  nicheTags: string[];
  audienceDemographicsJson: object;
  pastCollaborationsJson: object[];
  rateTiersJson: object[];
  customSectionsJson: object[];
  theme: string;
  accentColor: string;
  isActive: boolean;
  shareToken: string;
  customDomain: string | null;
  platformStats: PlatformStats[];    // Joined from platform_connections
  createdAt: string;
  updatedAt: string;
}

interface PlatformStats {
  platform: string;
  username: string;
  followers: number;
  engagementRate: number;
  lastSynced: string;
}

interface UpdateMediaKitRequest {
  title?: string;
  bio?: string;
  tagline?: string;
  profileImageUrl?: string;
  bannerImageUrl?: string;
  nicheTags?: string[];
  audienceDemographicsJson?: object;
  pastCollaborationsJson?: object[];
  rateTiersJson?: object[];
  customSectionsJson?: object[];
  theme?: string;
  accentColor?: string;
  isActive?: boolean;
}

interface MediaKitView {
  id: string;
  viewerIdentifier: string | null;
  viewedAt: string;
  durationSeconds: number | null;
  pagesViewed: string[];
}

interface MediaKitAnalytics {
  totalViews: number;
  uniqueViewers: number;
  avgDurationSeconds: number;
  viewsByDay: { date: string; views: number }[];
  topViewers: { identifier: string; viewCount: number }[];
}

// ------- Endpoints -------

// Get the current user's media kit (creates one if it doesn't exist)
export const getMediaKit = api(
  { method: "GET", path: "/media-kit", auth: true, expose: true },
  async (): Promise<MediaKit> => { /* ... */ }
);

// Update the current user's media kit
export const updateMediaKit = api(
  { method: "PATCH", path: "/media-kit", auth: true, expose: true },
  async (params: UpdateMediaKitRequest): Promise<MediaKit> => { /* ... */ }
);

// Generate a new share link (rotates the share token)
export const generateShareLink = api(
  { method: "POST", path: "/media-kit/share-link", auth: true, expose: true },
  async (): Promise<{ shareUrl: string; shareToken: string }> => { /* ... */ }
);

// Get view analytics for the media kit
export const getViewAnalytics = api(
  { method: "GET", path: "/media-kit/analytics", auth: true, expose: true },
  async (params: { startDate?: string; endDate?: string }): Promise<MediaKitAnalytics> => { /* ... */ }
);

// Manually trigger a stats sync from connected platforms
export const syncStats = api(
  { method: "POST", path: "/media-kit/sync-stats", auth: true, expose: true },
  async (): Promise<{ syncedPlatforms: string[]; updatedAt: string }> => { /* ... */ }
);

// ------- Public Endpoints (no auth) -------

// View a shared media kit by its share token (public, no auth required)
export const viewSharedMediaKit = api(
  { method: "GET", path: "/media-kit/public/:shareToken", auth: false, expose: true },
  async (params: { shareToken: string }): Promise<MediaKit> => { /* ... */ }
);

// Track a view on a shared media kit (fired by frontend on page load)
export const trackView = api(
  { method: "POST", path: "/media-kit/public/:shareToken/track", auth: false, expose: true },
  async (params: { shareToken: string; viewerIdentifier?: string; pagesViewed?: string[] }): Promise<void> => { /* ... */ }
);
```

### Tax Service

```typescript
// tax/tax.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface TaxEstimate {
  id: string;
  userId: string;
  quarter: number;
  year: number;
  grossIncome: number;
  totalDeductions: number;
  taxableIncome: number;
  selfEmploymentTax: number;
  estimatedIncomeTax: number;
  estimatedAmount: number;
  effectiveRate: number | null;
  status: string;
  dueDate: string;
  paidDate: string | null;
  paidAmount: number | null;
  notes: string | null;
  calculationJson: object | null;
  createdAt: string;
  updatedAt: string;
}

interface Deduction {
  id: string;
  userId: string;
  expenseId: string | null;
  category: string;
  amount: number;
  taxYear: number;
  description: string;
  scheduleCLine: string | null;
  createdAt: string;
}

interface Form1099 {
  id: string;
  userId: string;
  payerName: string;
  payerEin: string | null;
  expectedAmount: number;
  receivedAmount: number | null;
  received: boolean;
  receivedDate: string | null;
  taxYear: number;
  matchedIncome: number | null;
  matchStatus: string;
  discrepancyAmount: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TaxSummary {
  year: number;
  totalIncome: number;
  totalDeductions: number;
  estimatedTaxableIncome: number;
  estimatedTotalTax: number;
  totalPaid: number;
  remainingDue: number;
  quarters: TaxEstimate[];
  deductionsByCategory: { category: string; amount: number }[];
  form1099Status: {
    expected: number;
    received: number;
    totalExpectedAmount: number;
    totalReceivedAmount: number;
    discrepancies: number;
  };
}

interface ScheduleCExport {
  year: number;
  businessName: string;
  grossReceipts: number;
  costOfGoodsSold: number;
  grossProfit: number;
  expenses: {
    line: string;
    description: string;
    amount: number;
  }[];
  netProfit: number;
  selfEmploymentTax: number;
}

// ------- Endpoints -------

// Get tax summary for a given year
export const getTaxSummary = api(
  { method: "GET", path: "/tax/summary", auth: true, expose: true },
  async (params: { year: number }): Promise<TaxSummary> => { /* ... */ }
);

// Get or calculate quarterly tax estimate
export const getQuarterlyEstimate = api(
  { method: "GET", path: "/tax/estimates/:year/:quarter", auth: true, expose: true },
  async (params: { year: number; quarter: number }): Promise<TaxEstimate> => { /* ... */ }
);

// Recalculate quarterly tax estimate based on current income and deductions
export const recalculateEstimate = api(
  { method: "POST", path: "/tax/estimates/:year/:quarter/recalculate", auth: true, expose: true },
  async (params: { year: number; quarter: number }): Promise<TaxEstimate> => { /* ... */ }
);

// Mark a quarterly estimate as paid
export const markEstimatePaid = api(
  { method: "POST", path: "/tax/estimates/:year/:quarter/mark-paid", auth: true, expose: true },
  async (params: { year: number; quarter: number; paidDate: string; paidAmount: number }): Promise<TaxEstimate> => { /* ... */ }
);

// List deductions for a tax year
export const listDeductions = api(
  { method: "GET", path: "/tax/deductions", auth: true, expose: true },
  async (params: { taxYear: number; category?: string }): Promise<{ deductions: Deduction[]; totalAmount: number }> => { /* ... */ }
);

// Add a deduction (may be linked to an expense)
export const addDeduction = api(
  { method: "POST", path: "/tax/deductions", auth: true, expose: true },
  async (params: { expenseId?: string; category: string; amount: number; taxYear: number; description: string }): Promise<Deduction> => { /* ... */ }
);

// Delete a deduction
export const deleteDeduction = api(
  { method: "DELETE", path: "/tax/deductions/:id", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);

// List expected and received 1099s for a tax year
export const list1099s = api(
  { method: "GET", path: "/tax/1099s", auth: true, expose: true },
  async (params: { taxYear: number }): Promise<{ forms: Form1099[]; summary: object }> => { /* ... */ }
);

// Add an expected 1099
export const add1099 = api(
  { method: "POST", path: "/tax/1099s", auth: true, expose: true },
  async (params: { payerName: string; expectedAmount: number; taxYear: number; payerEin?: string }): Promise<Form1099> => { /* ... */ }
);

// Mark a 1099 as received and reconcile with income entries
export const reconcile1099 = api(
  { method: "POST", path: "/tax/1099s/:id/reconcile", auth: true, expose: true },
  async (params: { id: string; receivedAmount: number; receivedDate: string }): Promise<Form1099> => { /* ... */ }
);

// Export Schedule C data for tax filing
export const exportScheduleC = api(
  { method: "GET", path: "/tax/schedule-c", auth: true, expose: true },
  async (params: { year: number }): Promise<ScheduleCExport> => { /* ... */ }
);
```

### Integrations Service

```typescript
// integrations/integrations.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface PlatformConnection {
  id: string;
  platform: string;
  platformUsername: string | null;
  platformUserId: string;
  stats: object;
  lastSyncedAt: string | null;
  connectedAt: string;
}

interface OAuthStartResponse {
  authorizationUrl: string;
  state: string;          // CSRF state parameter
}

interface OAuthCallbackRequest {
  platform: string;
  code: string;
  state: string;
}

interface SyncResult {
  platform: string;
  success: boolean;
  stats: object | null;
  error: string | null;
  syncedAt: string;
}

interface EmailSummary {
  totalEmails: number;
  classifications: {
    brandPitch: EmailClassification[];
    followUp: EmailClassification[];
    other: number;
  };
}

interface EmailClassification {
  emailId: string;
  subject: string;
  sender: string;
  receivedAt: string;
  classification: string;
  confidence: number;
  extractedDeal: {
    brandName: string | null;
    proposedTerms: string | null;
    estimatedValue: number | null;
  } | null;
}

// ------- Endpoints -------

// List all connected platforms for the current user
export const listConnections = api(
  { method: "GET", path: "/integrations/connections", auth: true, expose: true },
  async (): Promise<{ connections: PlatformConnection[] }> => { /* ... */ }
);

// Start OAuth flow for a platform (returns authorization URL for redirect)
export const connectPlatform = api(
  { method: "POST", path: "/integrations/connect/:platform", auth: true, expose: true },
  async (params: { platform: string }): Promise<OAuthStartResponse> => { /* ... */ }
);

// Handle OAuth callback (exchange code for tokens, store connection)
export const oauthCallback = api(
  { method: "POST", path: "/integrations/callback", auth: true, expose: true },
  async (params: OAuthCallbackRequest): Promise<PlatformConnection> => { /* ... */ }
);

// Disconnect a platform (revoke tokens, remove connection)
export const disconnectPlatform = api(
  { method: "DELETE", path: "/integrations/connections/:platform", auth: true, expose: true },
  async (params: { platform: string }): Promise<void> => { /* ... */ }
);

// Manually trigger stats sync for a specific platform or all
export const syncStats = api(
  { method: "POST", path: "/integrations/sync", auth: true, expose: true },
  async (params: { platform?: string }): Promise<{ results: SyncResult[] }> => { /* ... */ }
);

// Get platform stats for a specific connection
export const getPlatformStats = api(
  { method: "GET", path: "/integrations/connections/:platform/stats", auth: true, expose: true },
  async (params: { platform: string }): Promise<{ stats: object; lastSyncedAt: string }> => { /* ... */ }
);

// Get email summary with AI classification (Gmail integration)
export const getEmailSummary = api(
  { method: "GET", path: "/integrations/email/summary", auth: true, expose: true },
  async (params: { since?: string; limit?: number }): Promise<EmailSummary> => { /* ... */ }
);

// Create a deal from a classified email
export const createDealFromEmail = api(
  { method: "POST", path: "/integrations/email/create-deal", auth: true, expose: true },
  async (params: { emailId: string }): Promise<{ dealId: string }> => { /* ... */ }
);
```

### Notifications Service

```typescript
// notifications/notifications.ts
import { api } from "encore.dev/api";

// ------- Types -------

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  channel: string;
  referenceType: string | null;
  referenceId: string | null;
  read: boolean;
  sentAt: string;
  readAt: string | null;
}

interface NotificationPreference {
  type: string;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  configJson: object;
}

// ------- Endpoints -------

// List notifications for the current user (most recent first)
export const listNotifications = api(
  { method: "GET", path: "/notifications", auth: true, expose: true },
  async (params: { unreadOnly?: boolean; page?: number; limit?: number }): Promise<PaginatedResponse<Notification>> => { /* ... */ }
);

// Get unread notification count
export const getUnreadCount = api(
  { method: "GET", path: "/notifications/unread-count", auth: true, expose: true },
  async (): Promise<{ count: number }> => { /* ... */ }
);

// Mark a notification as read
export const markRead = api(
  { method: "POST", path: "/notifications/:id/read", auth: true, expose: true },
  async (params: { id: string }): Promise<void> => { /* ... */ }
);

// Mark all notifications as read
export const markAllRead = api(
  { method: "POST", path: "/notifications/read-all", auth: true, expose: true },
  async (): Promise<void> => { /* ... */ }
);

// Get notification preferences
export const getPreferences = api(
  { method: "GET", path: "/notifications/preferences", auth: true, expose: true },
  async (): Promise<{ preferences: NotificationPreference[] }> => { /* ... */ }
);

// Update notification preferences
export const updatePreferences = api(
  { method: "PATCH", path: "/notifications/preferences", auth: true, expose: true },
  async (params: { preferences: Partial<NotificationPreference>[] }): Promise<{ preferences: NotificationPreference[] }> => { /* ... */ }
);
```

---

## 5. Integrations Architecture

### YouTube Data API

**Purpose:** Fetch channel statistics, video analytics, and audience demographics for the creator's YouTube channel.

**OAuth2 Flow:**
1. Frontend redirects to `GET /integrations/connect/youtube` which returns a Google OAuth authorization URL.
2. Google redirects back to the frontend callback URL with an authorization code.
3. Frontend sends the code to `POST /integrations/callback` with `platform: "youtube"`.
4. Backend exchanges the code for access/refresh tokens via Google's token endpoint.
5. Tokens are encrypted and stored in `platform_connections`.

**Scopes Required:**
- `https://www.googleapis.com/auth/youtube.readonly` -- Read channel data
- `https://www.googleapis.com/auth/yt-analytics.readonly` -- Read analytics

**Data Fetched (Daily Sync):**
- Channel stats: subscriber count, total view count, video count
- Recent video performance: views, likes, comments per video (last 30 days)
- Engagement rate: calculated as (likes + comments) / views
- Demographics: age ranges, gender split, top countries (from YouTube Analytics API)

**API Calls:**
```
GET https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&mine=true
GET https://youtubeanalytics.googleapis.com/v2/reports?dimensions=ageGroup,gender&metrics=viewerPercentage
```

**Token Refresh:** Access tokens expire after 1 hour. The integration service checks `token_expires_at` before each API call and refreshes using the stored refresh token if needed.

### Instagram Graph API

**Purpose:** Fetch follower count, engagement rate, audience demographics, and post performance.

**OAuth2 Flow:**
1. Uses Facebook Login (Instagram accounts are connected via Facebook Business).
2. Requires a Facebook App with Instagram Graph API permissions.
3. OAuth flow requests `instagram_basic`, `instagram_manage_insights`, `pages_show_list`.
4. After obtaining a short-lived token, exchange it for a 60-day long-lived token.

**Data Fetched (Daily Sync):**
- Account info: followers_count, media_count, follows_count
- Engagement: average likes and comments on recent posts
- Demographics: audience_city, audience_country, audience_gender_age (requires business/creator account)
- Recent media: like_count, comments_count, impressions, reach

**API Calls:**
```
GET https://graph.facebook.com/v19.0/{ig-user-id}?fields=followers_count,media_count
GET https://graph.facebook.com/v19.0/{ig-user-id}/insights?metric=audience_city,audience_country
GET https://graph.facebook.com/v19.0/{ig-user-id}/media?fields=like_count,comments_count,timestamp
```

**Token Refresh:** Long-lived tokens last 60 days. A cron job refreshes tokens when they are within 7 days of expiry.

### TikTok API

**Purpose:** Fetch follower count, video views, and engagement metrics.

**OAuth2 Flow:**
1. Uses TikTok Login Kit (OAuth2).
2. Scopes: `user.info.basic`, `user.info.stats`, `video.list`.
3. Token exchange via TikTok's token endpoint.

**Data Fetched (Daily Sync):**
- User info: display_name, avatar, follower_count, following_count, likes_count
- Video list: recent videos with view_count, like_count, comment_count, share_count
- Engagement rate: calculated from recent video performance

**API Calls:**
```
GET https://open.tiktokapis.com/v2/user/info/?fields=follower_count,following_count,likes_count
GET https://open.tiktokapis.com/v2/video/list/?fields=view_count,like_count,comment_count
```

**Token Refresh:** TikTok access tokens expire after 24 hours. Refresh tokens last 365 days. The sync job handles token refresh automatically.

### Gmail API

**Purpose:** Classify inbound emails for brand deal detection using the Claude API.

**OAuth2 Flow:**
1. Google OAuth with scopes: `https://www.googleapis.com/auth/gmail.readonly`, `https://www.googleapis.com/auth/gmail.labels`.
2. Read-only access -- Creator Back Office never sends, modifies, or deletes emails.

**Email Classification Pipeline:**
```
Gmail API (fetch unread)
    |
    v
Pre-filter (skip known newsletters, notifications)
    |
    v
Claude API (classify each email)
    |
    v
Store classifications in memory/cache
    |
    v
Surface brand pitches in dashboard
```

**Data Fetched (every 4 hours via cron job):**
1. Fetch unread emails from inbox: `GET /gmail/v1/users/me/messages?q=is:unread`.
2. For each email, fetch full content: `GET /gmail/v1/users/me/messages/{id}?format=full`.
3. Pre-filter: Skip emails from known senders (newsletters, platform notifications, receipts).
4. Send remaining emails to Claude API for classification (batched, max 20 per run).
5. Store classification results for display in the deals dashboard.

**Privacy:** Email content is processed in-memory and sent to Claude API for classification only. Raw email content is NOT stored in the database. Only the classification result and extracted deal metadata are persisted.

### Claude API (Anthropic)

**Purpose:** Powers three AI features -- contract review, email classification, and rate suggestions.

**Integration Pattern:**
```typescript
import Anthropic from "@anthropic-ai/sdk";
import { secret } from "encore.dev/config";

const anthropicApiKey = secret("AnthropicApiKey");

const anthropic = new Anthropic({
  apiKey: anthropicApiKey(),
});
```

**Usage Areas:**

1. **Contract Review** -- See Section 6 for detailed specification.
2. **Email Classification** -- See Section 6 for detailed specification.
3. **Rate Suggestions** -- See Section 6 for detailed specification.

**Rate Limits & Cost Management:**
- Use `claude-sonnet-4-20250514` for email classification (fast, cost-effective).
- Use `claude-sonnet-4-20250514` for contract review (high accuracy needed for legal analysis).
- Implement request queuing with a max concurrency of 5 parallel requests.
- Cache contract review results in the database (same file = same review).
- Estimated cost: ~$0.05 per contract review, ~$0.005 per email classification.

### Stripe

**Purpose:** Subscription billing for Creator Back Office itself (not for creators' invoices).

**Integration:**
- **Checkout Sessions** for new subscriptions.
- **Customer Portal** for plan management, payment method updates, cancellation.
- **Webhooks** for real-time subscription status updates.

**Webhook Events Handled:**
- `checkout.session.completed` -- Activate subscription, update user plan.
- `customer.subscription.updated` -- Plan changes (upgrades/downgrades).
- `customer.subscription.deleted` -- Cancellation, downgrade to free tier.
- `invoice.payment_failed` -- Notify user, retry logic.

```typescript
// Stripe webhook handler (Encore raw endpoint for webhook signature verification)
export const stripeWebhook = api.raw(
  { method: "POST", path: "/integrations/stripe/webhook", auth: false, expose: true },
  async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const event = stripe.webhooks.constructEvent(body, sig, webhookSecret());
    // Handle event...
  }
);
```

### DocuSign / eSign (Future)

**Purpose:** Enable in-app contract signing. Planned for Phase 3+.

**Planned Flow:**
1. Creator uploads a contract.
2. Contract is sent to DocuSign via API.
3. Brand signs via DocuSign.
4. Webhook notifies Creator Back Office of signature completion.
5. Contract status updated to "active" with signed date.

### Encore Cron Jobs

Scheduled tasks are defined using Encore's built-in cron job system. Each cron job is declared in the relevant service.

```typescript
// integrations/integrations.ts
import { CronJob } from "encore.dev/cron";

// Sync stats from all connected platforms daily at 3:00 AM UTC
export const dailyStatsSync = new CronJob("daily-stats-sync", {
  title: "Daily Platform Stats Sync",
  schedule: "0 3 * * *",
  endpoint: syncAllPlatformStats,
});

// contracts/rights.ts
// Check for expiring usage rights daily at 8:00 AM UTC
export const rightsExpirationCheck = new CronJob("rights-expiration-check", {
  title: "Daily Usage Rights Expiration Check",
  schedule: "0 8 * * *",
  endpoint: checkExpiringRights,
});

// invoices/invoices.ts
// Send payment reminders for overdue invoices daily at 9:00 AM UTC
export const paymentReminderJob = new CronJob("payment-reminders", {
  title: "Daily Payment Reminder Emails",
  schedule: "0 9 * * *",
  endpoint: sendOverdueReminders,
});

// tax/tax.ts
// Recalculate quarterly tax estimates weekly on Mondays at 6:00 AM UTC
export const taxRecalculation = new CronJob("tax-recalculation", {
  title: "Weekly Tax Estimate Recalculation",
  schedule: "0 6 * * 1",
  endpoint: recalculateAllEstimates,
});

// integrations/integrations.ts
// Refresh expiring OAuth tokens daily at 2:00 AM UTC
export const tokenRefresh = new CronJob("token-refresh", {
  title: "Daily OAuth Token Refresh",
  schedule: "0 2 * * *",
  endpoint: refreshExpiringTokens,
});

// invoices/invoices.ts
// Mark overdue invoices daily at midnight UTC
export const markOverdueJob = new CronJob("mark-overdue", {
  title: "Daily Overdue Invoice Marker",
  schedule: "0 0 * * *",
  endpoint: markOverdueInvoices,
});
```

---

## 6. AI Features Specification

### Contract Review AI

**Trigger:** User uploads a contract and clicks "Request AI Review" or enables auto-review on upload.

**Input:** PDF or DOCX file URL from contract storage.

**Processing Pipeline:**

```
1. Fetch contract file from storage
2. Extract text content:
   - PDF: Use pdf-parse library
   - DOCX: Use mammoth library
3. Send extracted text to Claude API with structured prompt
4. Parse Claude's response into structured JSON
5. Store results in contracts.ai_review_json
6. Update contracts.ai_review_status to 'complete'
7. Publish ContractReviewComplete event (triggers notification)
```

**Claude API Prompt:**

```typescript
const contractReviewPrompt = `You are a legal analyst specializing in influencer/creator contracts. 
Review the following contract and provide a structured analysis.

For each issue found, classify the risk level:
- "critical": Terms that could cause significant financial or legal harm
- "high": Terms significantly below industry standard that should be negotiated
- "medium": Terms that are somewhat unfavorable but common
- "low": Minor issues or suggestions for improvement

Specifically check for:
1. PERPETUITY CLAUSES: Any license or usage rights granted "in perpetuity" or "forever"
2. BROAD EXCLUSIVITY: Exclusivity clauses covering entire industries vs specific product categories
3. MISSING KILL FEE: Whether a cancellation/kill fee is specified (50% is standard)
4. AI/LIKENESS RIGHTS: Any clauses granting rights to use the creator's likeness for AI training or deepfakes
5. UNLIMITED REVISIONS: Check if revision limits are specified (2-3 rounds is standard)
6. PAYMENT TERMS: Flag anything beyond Net 30 as unfavorable
7. CONTENT OWNERSHIP: Who owns the content after the campaign
8. MORALITY CLAUSE: Overly broad morality/conduct clauses
9. NON-COMPETE: Post-campaign restrictions beyond the exclusivity period
10. INDEMNIFICATION: One-sided indemnification clauses

Respond in the following JSON structure:
{
  "overallRiskScore": <1-10>,
  "summary": "<2-3 sentence summary>",
  "flaggedClauses": [
    {
      "clause": "<section reference>",
      "text": "<exact quoted text>",
      "risk": "<critical|high|medium|low>",
      "category": "<perpetuity_rights|broad_exclusivity|missing_kill_fee|ai_likeness|unlimited_revisions|payment_terms|content_ownership|morality_clause|non_compete|indemnification|other>",
      "recommendation": "<specific negotiation recommendation>"
    }
  ],
  "missingClauses": [
    {
      "clause": "<clause name>",
      "recommendation": "<why it should be added and suggested language>"
    }
  ],
  "keyTerms": {
    "compensation": "<amount>",
    "deliverables": "<list>",
    "deadline": "<date>",
    "paymentTerms": "<terms>",
    "usageRights": "<scope and duration>",
    "exclusivity": "<scope and duration>",
    "revisionLimit": "<number or 'not specified'>",
    "killFee": "<percentage or 'not specified'>"
  }
}

CONTRACT TEXT:
---
${contractText}
---`;
```

**Implementation:**

```typescript
// contracts/contracts.ts
import Anthropic from "@anthropic-ai/sdk";
import { secret } from "encore.dev/config";

const anthropicApiKey = secret("AnthropicApiKey");

async function performContractReview(contractId: string, fileUrl: string): Promise<void> {
  // 1. Update status to processing
  await db.exec`
    UPDATE contracts SET ai_review_status = 'processing' WHERE id = ${contractId}
  `;

  try {
    // 2. Fetch and extract text from contract file
    const fileBuffer = await fetchFileFromStorage(fileUrl);
    const contractText = await extractText(fileBuffer);

    // 3. Send to Claude for analysis
    const anthropic = new Anthropic({ apiKey: anthropicApiKey() });
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: contractReviewPrompt.replace("${contractText}", contractText),
        },
      ],
    });

    // 4. Parse the structured response
    const reviewText = response.content[0].type === "text" ? response.content[0].text : "";
    const reviewJson = JSON.parse(reviewText);

    // 5. Store results
    await db.exec`
      UPDATE contracts 
      SET ai_review_json = ${JSON.stringify(reviewJson)},
          ai_review_status = 'complete',
          ai_reviewed_at = NOW(),
          key_terms_json = ${JSON.stringify(reviewJson.keyTerms)}
      WHERE id = ${contractId}
    `;

    // 6. Publish event for notification
    await contractReviewComplete.publish({
      contractId,
      riskScore: reviewJson.overallRiskScore,
      flaggedCount: reviewJson.flaggedClauses.length,
    });
  } catch (error) {
    await db.exec`
      UPDATE contracts SET ai_review_status = 'failed' WHERE id = ${contractId}
    `;
    throw error;
  }
}
```

**Cost & Performance:**
- Average contract: 3,000-8,000 tokens input, ~1,500 tokens output.
- Estimated cost per review: ~$0.04-$0.08.
- Processing time: 5-15 seconds.

### Email Deal Detection

**Trigger:** Cron job every 4 hours fetches unread emails from connected Gmail accounts.

**Input:** Email subject line and body text.

**Classification Categories:**
- `brand_pitch` -- A brand or agency reaching out about a potential sponsorship/partnership.
- `follow_up` -- A follow-up on an existing conversation about a deal.
- `negotiation` -- Response to a proposal or counter-offer.
- `admin` -- Contract, invoice, or logistical communications about an existing deal.
- `fan_mail` -- Fan or follower correspondence.
- `newsletter` -- Marketing newsletters or platform notifications.
- `spam` -- Irrelevant or unsolicited messages.

**Claude API Prompt:**

```typescript
const emailClassificationPrompt = `You are an email classifier for a content creator. 
Classify the following email and extract relevant deal information if applicable.

Classification categories:
- brand_pitch: A brand, agency, or PR firm reaching out about a potential sponsorship, collaboration, or paid partnership
- follow_up: A follow-up message about a previously discussed deal
- negotiation: Response to a proposal, counter-offer, or rate discussion
- admin: Contract, invoice, payment, or logistics about an existing deal
- fan_mail: Fan or follower correspondence
- newsletter: Marketing newsletters, platform notifications, automated emails
- spam: Irrelevant, unsolicited, or scam messages

Respond in JSON:
{
  "classification": "<category>",
  "confidence": <0.0-1.0>,
  "reasoning": "<brief explanation>",
  "extractedDeal": {
    "brandName": "<company name or null>",
    "contactName": "<person's name or null>",
    "proposedTerms": "<summary of what they are proposing or null>",
    "estimatedValue": <number or null>,
    "platform": "<youtube|instagram|tiktok|twitter|other or null>",
    "urgency": "<low|medium|high>"
  }
}

EMAIL:
From: ${sender}
Subject: ${subject}
Date: ${date}

${body}`;
```

**Batching Strategy:**
- Process up to 20 emails per cron run.
- Use `claude-sonnet-4-20250514` for fast, cost-effective classification.
- Skip emails from addresses already in the user's deals (match by `brand_contact_email`).
- Only emails classified as `brand_pitch` with confidence > 0.7 are surfaced in the dashboard.

### Rate Suggestion Engine

**Trigger:** User clicks "Get Rate Suggestion" in the media kit or deal creation flow.

**Input Data:**
- Creator's platform stats (from `platform_connections.stats_json`).
- Creator's niche tags (from `media_kits.niche_tags`).
- Historical deal values (from `deals` table, completed deals).
- Content type requested (e.g., "YouTube dedicated video").

**Algorithm (Hybrid):**

```
Step 1: Database Query
  - Fetch creator's average engagement rate per platform
  - Fetch creator's past deal values (completed deals only)
  - Calculate creator's follower-to-engagement ratio

Step 2: Formula-Based Baseline
  YouTube: $50-$100 per 1,000 subscribers (adjusted by engagement rate)
  Instagram Post: $10-$20 per 1,000 followers
  Instagram Story: $5-$10 per 1,000 followers
  TikTok: $20-$50 per 1,000 followers
  
  Adjustment factors:
  - Engagement rate > 5%: +30% premium
  - Engagement rate > 8%: +60% premium
  - Niche premium: tech (+20%), finance (+30%), luxury (+25%)
  - Past deal average anchoring: weighted 30% toward historical average

Step 3: Claude API Enhancement
  - Send stats + baseline calculation to Claude
  - Claude provides market context and refined recommendation
```

**Claude API Prompt for Rate Suggestions:**

```typescript
const rateSuggestionPrompt = `You are a talent manager advisor for content creators.
Based on the following creator profile and market data, suggest appropriate rates.

Creator Profile:
- Platforms: ${platforms.map(p => `${p.name}: ${p.followers} followers, ${p.engagementRate}% engagement`).join(", ")}
- Niches: ${niches.join(", ")}
- Past deal average: $${avgDealValue}
- Number of completed deals: ${completedDeals}

Content type requested: ${contentType}
Platform: ${platform}

Our formula-based estimate: $${baselineRate}

Please provide:
{
  "suggestedRate": <number>,
  "rateRange": { "low": <number>, "high": <number> },
  "reasoning": "<2-3 sentences explaining the rate>",
  "marketContext": "<current market conditions for this niche>",
  "negotiationTips": ["<tip1>", "<tip2>"]
}`;
```

### Exclusivity Conflict Detection

**Trigger:** Automatic check when a deal enters the `negotiating` or `contracted` stage and has an `exclusivity_category` set. Also available as an on-demand API endpoint.

**Implementation:**

```typescript
// deals/conflicts.ts

interface ConflictCheckResult {
  hasConflicts: boolean;
  conflicts: ExclusivityConflict[];
}

async function checkExclusivityConflicts(
  userId: string,
  category: string,
  startDate: string | null,
  endDate: string | null,
  excludeDealId?: string
): Promise<ConflictCheckResult> {
  // Default date range: today through exclusivity end date
  const checkStart = startDate || new Date().toISOString().split("T")[0];
  const checkEnd = endDate || "2099-12-31";

  // Query both deals and contracts for active exclusivity in the same category
  const conflictingDeals = await db.query`
    SELECT id, title, brand_name, exclusivity_category, exclusivity_end_date
    FROM deals
    WHERE user_id = ${userId}
      AND exclusivity_category = ${category}
      AND exclusivity_end_date >= ${checkStart}
      AND stage NOT IN ('paid', 'inbound')
      AND (${excludeDealId}::uuid IS NULL OR id != ${excludeDealId})
  `;

  const conflictingContracts = await db.query`
    SELECT id, brand_name, exclusivity_category, exclusivity_start, exclusivity_end
    FROM contracts
    WHERE user_id = ${userId}
      AND exclusivity_category = ${category}
      AND status = 'active'
      AND exclusivity_end >= ${checkStart}
      AND exclusivity_start <= ${checkEnd}
  `;

  const conflicts: ExclusivityConflict[] = [];

  for (const deal of conflictingDeals) {
    conflicts.push({
      conflictingDealId: deal.id,
      conflictingDealTitle: deal.title,
      brandName: deal.brand_name,
      category: deal.exclusivity_category,
      exclusivityEnd: deal.exclusivity_end_date,
      overlap: `Active exclusivity with ${deal.brand_name} in "${category}" until ${deal.exclusivity_end_date}`,
    });
  }

  // Include contract-based conflicts
  for (const contract of conflictingContracts) {
    conflicts.push({
      conflictingDealId: contract.id,
      conflictingDealTitle: `Contract: ${contract.brand_name}`,
      brandName: contract.brand_name,
      category: contract.exclusivity_category,
      exclusivityEnd: contract.exclusivity_end,
      overlap: `Active contract exclusivity with ${contract.brand_name} in "${category}" from ${contract.exclusivity_start} to ${contract.exclusivity_end}`,
    });
  }

  return { hasConflicts: conflicts.length > 0, conflicts };
}
```

### Usage Rights Expiration Monitor

**Trigger:** Daily cron job at 8:00 AM UTC.

**Implementation:**

```typescript
// contracts/rights.ts

// Internal endpoint called by the cron job
const checkExpiringRightsInternal = api(
  { method: "POST", path: "/contracts/internal/check-expiring-rights", auth: false },
  async (): Promise<void> => {
    const alertThresholds = [30, 14, 7, 1]; // Days before expiration

    for (const days of alertThresholds) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + days);
      const dateStr = targetDate.toISOString().split("T")[0];

      // Find contracts with usage rights expiring on exactly this date
      const expiringContracts = await db.query`
        SELECT c.id, c.user_id, c.brand_name, c.usage_rights_end, c.deal_id,
               d.title as deal_title
        FROM contracts c
        LEFT JOIN deals d ON c.deal_id = d.id
        WHERE c.status = 'active'
          AND c.usage_rights_end = ${dateStr}
      `;

      for (const contract of expiringContracts) {
        await rightsExpiringTopic.publish({
          userId: contract.user_id,
          contractId: contract.id,
          brandName: contract.brand_name,
          dealTitle: contract.deal_title,
          expirationDate: contract.usage_rights_end,
          daysRemaining: days,
          rightType: "usage_rights",
        });
      }

      // Same check for exclusivity expiration
      const expiringExclusivity = await db.query`
        SELECT c.id, c.user_id, c.brand_name, c.exclusivity_end, c.exclusivity_category, c.deal_id,
               d.title as deal_title
        FROM contracts c
        LEFT JOIN deals d ON c.deal_id = d.id
        WHERE c.status = 'active'
          AND c.exclusivity_end = ${dateStr}
      `;

      for (const contract of expiringExclusivity) {
        await rightsExpiringTopic.publish({
          userId: contract.user_id,
          contractId: contract.id,
          brandName: contract.brand_name,
          dealTitle: contract.deal_title,
          expirationDate: contract.exclusivity_end,
          daysRemaining: days,
          rightType: "exclusivity",
          category: contract.exclusivity_category,
        });
      }
    }
  }
);
```

---

## 7. Authentication & Authorization

### Encore.ts Auth Handler

Encore provides a first-class `authHandler` pattern that acts as middleware for all authenticated endpoints. The auth handler intercepts requests, validates the JWT token from the `Authorization` header, and injects an `AuthData` object into the request context.

```typescript
// auth/auth.ts
import { authHandler } from "encore.dev/auth";
import { Header, Gateway } from "encore.dev/api";
import { secret } from "encore.dev/config";
import * as jose from "jose";

const jwtSecret = secret("JwtSecret");
const jwtRefreshSecret = secret("JwtRefreshSecret");

interface AuthParams {
  authorization: Header<"Authorization">;
}

interface AuthData {
  userId: string;
  email: string;
  plan: string;
}

export const auth = authHandler<AuthParams, AuthData>(
  async (params): Promise<AuthData> => {
    const token = params.authorization.replace("Bearer ", "");
    
    try {
      const secretKey = new TextEncoder().encode(jwtSecret());
      const { payload } = await jose.jwtVerify(token, secretKey);
      
      return {
        userId: payload.sub as string,
        email: payload.email as string,
        plan: payload.plan as string,
      };
    } catch (error) {
      throw APIError.unauthenticated("Invalid or expired token");
    }
  }
);

// Gateway connects the auth handler to all services
export const gateway = new Gateway({
  authHandler: auth,
});
```

### JWT Token Structure

**Access Token (short-lived, 15 minutes):**
```json
{
  "sub": "550e8400-e29b-41d4-a716-446655440000",
  "email": "creator@example.com",
  "plan": "professional",
  "iat": 1711843200,
  "exp": 1711844100,
  "iss": "creator-back-office"
}
```

**Refresh Token (long-lived, 30 days):**
- Stored as a hashed value in a `refresh_tokens` table.
- Each refresh operation rotates the token (old token invalidated, new one issued).
- Supports multiple active sessions (one refresh token per device/session).

```sql
CREATE TABLE refresh_tokens (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  device_info   TEXT,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at    TIMESTAMPTZ
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens(token_hash) WHERE revoked_at IS NULL;
```

### Token Lifecycle

```
1. User logs in or registers
   -> Server creates access token (15 min) + refresh token (30 days)
   -> Refresh token hash stored in DB

2. Client sends requests with access token in Authorization header
   -> Encore auth handler validates JWT
   -> If valid, request proceeds with AuthData context
   -> If expired, client uses refresh token to get new access token

3. Token refresh flow
   -> Client sends refresh token to /auth/refresh
   -> Server validates refresh token hash against DB
   -> Old refresh token is revoked (revoked_at set)
   -> New access token + new refresh token issued
   -> New refresh token hash stored in DB

4. Logout
   -> Client calls /auth/logout
   -> All refresh tokens for user are revoked
```

### OAuth2 for Social Platform Connections

Social platform OAuth is handled differently from user authentication. These flows connect external platforms for data syncing and do NOT create user sessions.

```
1. Frontend calls POST /integrations/connect/youtube
   -> Backend generates OAuth authorization URL with state parameter
   -> State parameter stored in temporary cache (5 min TTL)

2. Backend returns { authorizationUrl, state } to frontend
   -> Frontend opens authorizationUrl in a new window/popup

3. User authorizes on YouTube/Google
   -> Google redirects to frontend callback URL with ?code=...&state=...

4. Frontend sends code + state to POST /integrations/callback
   -> Backend validates state parameter against cache
   -> Backend exchanges code for access_token + refresh_token
   -> Tokens encrypted and stored in platform_connections
   -> Initial stats sync triggered
```

### Row-Level Security

All database queries filter by `user_id` to ensure creators can only access their own data. This is enforced at the application layer rather than PostgreSQL RLS policies, since Encore services share a database connection.

```typescript
// Pattern used in every service endpoint
export const listDeals = api(
  { method: "GET", path: "/deals", auth: true, expose: true },
  async (params: ListDealsRequest): Promise<PaginatedResponse<Deal>> => {
    const authData = getAuthData()!;  // Injected by Encore auth handler
    
    // Always filter by authenticated user's ID
    const deals = await db.query`
      SELECT * FROM deals 
      WHERE user_id = ${authData.userId}
      ORDER BY created_at DESC
      LIMIT ${params.limit || 20} OFFSET ${((params.page || 1) - 1) * (params.limit || 20)}
    `;

    return { data: deals, /* ... */ };
  }
);
```

**Critical Rule:** Every query that reads or writes user data MUST include a `WHERE user_id = ${authData.userId}` clause. Code reviews should specifically check for this.

### API Key Support (Future)

For webhook and API access by third-party tools, a simple API key system can be added:

```sql
CREATE TABLE api_keys (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key_hash    TEXT NOT NULL UNIQUE,            -- SHA-256 hash of the API key
  name        TEXT NOT NULL,                   -- User-friendly label
  permissions TEXT[] NOT NULL DEFAULT '{}',    -- Scopes: {"deals:read", "invoices:write"}
  last_used_at TIMESTAMPTZ,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at  TIMESTAMPTZ
);
```

The auth handler would check for an `X-API-Key` header as a fallback when no Bearer token is present.

---

## 8. MVP Scope & Phasing

### Phase 1: Foundation (Months 1-3)

**Goal:** Launch with core deal management and basic business tools. Get creators using the platform and validate product-market fit.

**Features:**

| Feature                     | Details                                                                     |
|-----------------------------|-----------------------------------------------------------------------------|
| User Authentication         | Email/password registration and login. Google OAuth sign-in. JWT-based sessions with refresh tokens. |
| Brand Deal Pipeline         | Full CRUD for deals. Kanban board UI with drag-and-drop stage transitions. 8-stage pipeline (inbound through paid). Deal detail view with brand info, value, deadlines, deliverables, and notes. Deliverable tracking within each deal. Communication log (manual notes). |
| Basic Invoicing             | Create invoices (linked to deals or standalone). Auto-generated invoice numbers (`INV-2026-001`). Set due dates, payment methods, and instructions. Manual status tracking (draft, sent, pending, paid). PDF generation for sharing. |
| Manual Income/Expense Log   | Log income from any source with categorization. Log expenses with category, vendor, and receipt upload. Basic filtering and search. |
| Basic Media Kit             | Manual profile entry (bio, tagline, niche tags). Manual stats entry (follower counts, engagement). Rate card with customizable tiers. Shareable public link with unique token. View count tracking (basic). |
| Settings & Profile          | Profile management (name, avatar, timezone). Password change. Notification email preferences. |

**Technical Scope:**
- Encore.ts backend with `auth`, `deals`, `invoices`, `finances`, `mediakit`, and `notifications` services.
- PostgreSQL database with core tables.
- Next.js frontend with deal pipeline, invoice manager, income/expense log, and media kit editor.
- Basic email notifications (welcome, invoice sent confirmation).

**Non-Goals for Phase 1:**
- No platform integrations (no OAuth to YouTube/Instagram/TikTok).
- No AI features (no contract review, no email classification).
- No tax features.
- No automated reminders (manual only).
- No exclusivity conflict detection (manual tracking).

### Phase 2: Intelligence & Automation (Months 3-6)

**Goal:** Add automation and AI to reduce manual work. Connect to external platforms for real data.

**Features:**

| Feature                        | Details                                                                   |
|--------------------------------|---------------------------------------------------------------------------|
| YouTube Integration            | OAuth connection. Auto-fetch channel stats (subscribers, views, engagement). Daily sync via cron job. Stats displayed in media kit and dashboard. |
| Instagram Integration          | OAuth via Facebook. Auto-fetch follower count, engagement rate, demographics. Daily sync. |
| AI Contract Review             | Upload PDF/DOCX contracts. Claude API analysis with risk scoring. Flagged clauses with recommendations. Extracted key terms auto-populated in deal. |
| Automated Payment Reminders    | Configurable reminder schedule (e.g., 7 days before due, 1 day after overdue, weekly). Automatic email sending via cron job. Reminder count tracking. |
| Financial Dashboard            | Revenue breakdown by source and platform. Monthly income trend chart. Outstanding and overdue invoice totals. P&L report generation. |
| Dynamic Media Kit              | Auto-synced stats from connected YouTube and Instagram. Real-time follower counts on shared kit. Audience demographics pulled from platform APIs. |
| Deal Pipeline Enhancements     | Basic exclusivity conflict warning (checks deals table only). Deal value pipeline summary. Filterable deal list. |

**Technical Scope:**
- Add `integrations` and `contracts` services.
- YouTube and Instagram OAuth flows + API integration.
- Claude API integration for contract review.
- Cron jobs: daily stats sync, payment reminders, overdue invoice marking.
- Enhanced notification service with email templates.

### Phase 3: Business Operations (Months 6-12)

**Goal:** Full business management suite. Tax automation. Advanced intelligence features.

**Features:**

| Feature                          | Details                                                                 |
|----------------------------------|-------------------------------------------------------------------------|
| Tax Center                       | Quarterly estimated tax calculation based on income and deductions. Schedule C line mapping for deductions. IRS quarterly payment due date tracking. Tax summary dashboard. |
| 1099 Reconciliation              | Track expected 1099s by payer. Match received 1099s against income records. Flag discrepancies. Year-end reconciliation report. |
| Deduction Tracking               | Auto-categorize expenses as deductions. Schedule C line mapping. Tax year filtering. Deduction summary by category. |
| Gmail Integration                | OAuth connection for read-only email access. AI-powered email classification (brand pitch detection). One-click "create deal from email" flow. Email summary in dashboard. |
| TikTok Integration               | OAuth connection. Auto-fetch follower count, video views, engagement. Daily sync. |
| Usage Rights Tracking            | Contract-level usage rights windows. Daily expiration checks via cron job. Alerts at 30, 14, 7, and 1 day marks. Dashboard widget showing active/expiring rights. |
| Exclusivity Management           | Cross-reference deals AND contracts for conflicts. Automatic conflict detection on deal stage transition. Visual exclusivity timeline. Category-based conflict grouping. |
| Media Kit Analytics              | View tracking with viewer identification. View duration estimation. Analytics dashboard (views over time, top viewers). Notification when media kit is viewed. |
| S-Corp Readiness Assessment      | Basic questionnaire-based assessment. Revenue threshold alerts ($50K+ suggests S-Corp evaluation). Educational content links. |
| Schedule C Export                 | Generate Schedule C-ready data for tax filing. Export as CSV/PDF. Category-to-line-number mapping. |

**Technical Scope:**
- Add `tax` service with full quarterly estimate calculation.
- Gmail API integration with Claude-powered email classification.
- TikTok API integration.
- Advanced Pub/Sub event flows for cross-service notifications.
- Enhanced cron jobs: rights expiration checks, tax recalculation.
- Media kit analytics tracking and reporting.

### Release Criteria by Phase

| Criteria                  | Phase 1       | Phase 2         | Phase 3          |
|---------------------------|---------------|-----------------|------------------|
| Unit test coverage        | > 70%         | > 75%           | > 80%            |
| API response time (p95)   | < 500ms       | < 500ms         | < 500ms          |
| Uptime SLA                | 99%           | 99.5%           | 99.9%            |
| Security audit            | Basic review  | Penetration test| Full audit       |
| Load testing              | 100 users     | 1,000 users     | 10,000 users     |
| Documentation             | API docs      | + User guides   | + Tax guides     |

---

## 9. Encore.ts Specific Patterns

### Single Database Shared Across Services

In Encore.ts, a database is defined once and can be imported by any service. This avoids per-service database isolation while still maintaining logical service boundaries.

```typescript
// shared/db.ts
import { SQLDatabase } from "encore.dev/storage/sqldb";

// Single database instance -- all services import this
export const db = new SQLDatabase("creatorbackoffice", {
  migrations: "./migrations",
});
```

```typescript
// deals/deals.ts
import { db } from "../shared/db";
import { api } from "encore.dev/api";

export const listDeals = api(
  { method: "GET", path: "/deals", auth: true, expose: true },
  async (params: ListDealsRequest): Promise<PaginatedResponse<Deal>> => {
    const authData = getAuthData()!;
    const rows = await db.query`
      SELECT * FROM deals WHERE user_id = ${authData.userId}
    `;
    // ...
  }
);
```

```typescript
// finances/finances.ts
import { db } from "../shared/db";
import { api } from "encore.dev/api";

// Same db instance, can join across "service boundaries"
export const getDashboard = api(
  { method: "GET", path: "/finances/dashboard", auth: true, expose: true },
  async (): Promise<FinanceDashboard> => {
    const authData = getAuthData()!;
    
    // Cross-service query joining deals and invoices
    const revenueByDeal = await db.query`
      SELECT d.brand_name, SUM(ie.amount) as total
      FROM income_entries ie
      JOIN deals d ON ie.deal_id = d.id
      WHERE ie.user_id = ${authData.userId}
        AND ie.date >= date_trunc('month', CURRENT_DATE)
      GROUP BY d.brand_name
    `;
    // ...
  }
);
```

### Auth Handler Middleware

The auth handler is the single entry point for all authenticated requests. It is defined once in the `auth` service and automatically applied to any endpoint with `auth: true`.

```typescript
// auth/auth.ts
import { authHandler } from "encore.dev/auth";
import { Header, Gateway, APIError } from "encore.dev/api";
import * as jose from "jose";
import { secret } from "encore.dev/config";

const jwtSecret = secret("JwtSecret");

interface AuthParams {
  authorization: Header<"Authorization">;
}

interface AuthData {
  userId: string;
  email: string;
  plan: string;
}

export const auth = authHandler<AuthParams, AuthData>(
  async (params) => {
    if (!params.authorization) {
      throw APIError.unauthenticated("Missing Authorization header");
    }

    const token = params.authorization.replace("Bearer ", "");
    
    try {
      const secretKey = new TextEncoder().encode(jwtSecret());
      const { payload } = await jose.jwtVerify(token, secretKey, {
        issuer: "creator-back-office",
      });

      return {
        userId: payload.sub as string,
        email: payload.email as string,
        plan: payload.plan as string,
      };
    } catch (err) {
      if (err instanceof jose.errors.JWTExpired) {
        throw APIError.unauthenticated("Token expired");
      }
      throw APIError.unauthenticated("Invalid token");
    }
  }
);

export const gateway = new Gateway({ authHandler: auth });
```

Accessing auth data in any service:

```typescript
// Any service endpoint
import { getAuthData } from "encore.dev/auth";

export const someEndpoint = api(
  { method: "GET", path: "/something", auth: true, expose: true },
  async (): Promise<Something> => {
    const authData = getAuthData()!;
    // authData.userId, authData.email, authData.plan are available
  }
);
```

### Pub/Sub for Event-Driven Notifications

Encore.ts provides built-in Pub/Sub that works locally and in production without external message brokers.

```typescript
// shared/events.ts
import { Topic } from "encore.dev/pubsub";

// ---- Event Definitions ----

export interface DealStageChangedEvent {
  dealId: string;
  userId: string;
  dealTitle: string;
  brandName: string;
  previousStage: string;
  newStage: string;
  dealValue: number | null;
}

export const dealStageChanged = new Topic<DealStageChangedEvent>("deal-stage-changed", {
  deliveryGuarantee: "at-least-once",
});

export interface InvoiceOverdueEvent {
  invoiceId: string;
  userId: string;
  invoiceNumber: string;
  brandName: string;
  amount: number;
  dueDate: string;
  daysPastDue: number;
}

export const invoiceOverdue = new Topic<InvoiceOverdueEvent>("invoice-overdue", {
  deliveryGuarantee: "at-least-once",
});

export interface ContractReviewCompleteEvent {
  contractId: string;
  userId: string;
  brandName: string;
  riskScore: number;
  flaggedCount: number;
}

export const contractReviewComplete = new Topic<ContractReviewCompleteEvent>("contract-review-complete", {
  deliveryGuarantee: "at-least-once",
});

export interface RightsExpiringEvent {
  userId: string;
  contractId: string;
  brandName: string;
  dealTitle: string | null;
  expirationDate: string;
  daysRemaining: number;
  rightType: "usage_rights" | "exclusivity";
  category?: string;
}

export const rightsExpiring = new Topic<RightsExpiringEvent>("rights-expiring", {
  deliveryGuarantee: "at-least-once",
});

export interface MediaKitViewedEvent {
  userId: string;
  mediaKitId: string;
  viewerIdentifier: string | null;
  viewedAt: string;
}

export const mediaKitViewed = new Topic<MediaKitViewedEvent>("media-kit-viewed", {
  deliveryGuarantee: "at-least-once",
});
```

**Publishing events:**

```typescript
// deals/deals.ts
import { dealStageChanged } from "../shared/events";

export const transitionStage = api(
  { method: "POST", path: "/deals/:id/transition", auth: true, expose: true },
  async (params: TransitionStageRequest): Promise<Deal> => {
    const authData = getAuthData()!;
    
    // Fetch current deal, validate ownership, update stage...
    const deal = await db.queryRow`
      UPDATE deals SET stage = ${params.newStage}, updated_at = NOW()
      WHERE id = ${params.id} AND user_id = ${authData.userId}
      RETURNING *
    `;

    // Publish event
    await dealStageChanged.publish({
      dealId: deal.id,
      userId: deal.user_id,
      dealTitle: deal.title,
      brandName: deal.brand_name,
      previousStage: previousStage,
      newStage: params.newStage,
      dealValue: deal.value,
    });

    return mapDealRow(deal);
  }
);
```

**Subscribing to events:**

```typescript
// notifications/notifications.ts
import { Subscription } from "encore.dev/pubsub";
import { dealStageChanged, contractReviewComplete, rightsExpiring } from "../shared/events";

// Auto-create invoice when deal moves to "invoiced" stage
const _ = new Subscription(dealStageChanged, "create-invoice-on-invoiced", {
  handler: async (event) => {
    if (event.newStage === "invoiced" && event.dealValue) {
      // Call invoices service to auto-create invoice
      await invoices.createInvoice({
        dealId: event.dealId,
        brandName: event.brandName,
        amount: event.dealValue,
        dueDate: calculateDueDate(30), // Net 30
      });
    }
  },
});

// Send notification when contract review completes
const __ = new Subscription(contractReviewComplete, "notify-contract-review", {
  handler: async (event) => {
    const riskLabel = event.riskScore >= 7 ? "High Risk" : event.riskScore >= 4 ? "Medium Risk" : "Low Risk";
    
    await createNotification({
      userId: event.userId,
      type: "contract_review_complete",
      title: `Contract Review Complete: ${event.brandName}`,
      body: `AI review found ${event.flaggedCount} issues. Risk score: ${event.riskScore}/10 (${riskLabel}).`,
      channel: "in_app",
      referenceType: "contract",
      referenceId: event.contractId,
    });
  },
});

// Send alert when usage rights are expiring
const ___ = new Subscription(rightsExpiring, "notify-rights-expiring", {
  handler: async (event) => {
    const rightLabel = event.rightType === "usage_rights" ? "Usage rights" : "Exclusivity";
    
    await createNotification({
      userId: event.userId,
      type: "rights_expiring",
      title: `${rightLabel} Expiring: ${event.brandName}`,
      body: `${rightLabel} for your ${event.brandName} deal expires in ${event.daysRemaining} day(s) on ${event.expirationDate}.`,
      channel: event.daysRemaining <= 7 ? "email" : "in_app",
      referenceType: "contract",
      referenceId: event.contractId,
    });
  },
});
```

### Encore Secrets

Sensitive values (API keys, JWT secrets, OAuth client secrets) are stored using Encore's built-in secrets management. Secrets are injected at runtime and never appear in code or environment variables.

```typescript
// Setting secrets via Encore CLI:
// encore secret set --type production AnthropicApiKey
// encore secret set --type production JwtSecret
// encore secret set --type production JwtRefreshSecret
// encore secret set --type production GoogleClientId
// encore secret set --type production GoogleClientSecret
// encore secret set --type production StripeSecretKey
// encore secret set --type production StripeWebhookSecret
// encore secret set --type production YouTubeClientId
// encore secret set --type production YouTubeClientSecret
// encore secret set --type production InstagramClientId
// encore secret set --type production InstagramClientSecret
// encore secret set --type production TikTokClientId
// encore secret set --type production TikTokClientSecret
// encore secret set --type production EncryptionKey (for encrypting OAuth tokens in DB)

// Usage in code:
import { secret } from "encore.dev/config";

const anthropicApiKey = secret("AnthropicApiKey");
const jwtSecret = secret("JwtSecret");
const stripeSecretKey = secret("StripeSecretKey");

// Access the secret value:
const client = new Anthropic({ apiKey: anthropicApiKey() });
```

### Generated Client for Next.js

Encore.ts automatically generates a type-safe TypeScript client that the Next.js frontend uses. This eliminates manual API contract maintenance and ensures frontend-backend type alignment.

```typescript
// Frontend: lib/encore-client.ts
import Client, { Environment, Local } from "~encore/client";

// Development
const client = new Client(Local);

// Production (configured via environment variable)
// const client = new Client(Environment("production"));

export default client;
```

```typescript
// Frontend: app/deals/page.tsx
import client from "@/lib/encore-client";

export default async function DealsPage() {
  // Fully type-safe -- CreateDealRequest and Deal types are auto-generated
  const deals = await client.deals.listDeals({ stage: "negotiating", page: 1, limit: 20 });
  
  return (
    <div>
      {deals.data.map((deal) => (
        <DealCard key={deal.id} deal={deal} />
      ))}
    </div>
  );
}
```

```typescript
// Frontend: app/deals/[id]/actions.ts
"use server";
import client from "@/lib/encore-client";

export async function transitionDealStage(dealId: string, newStage: string) {
  // Type error if newStage is not a valid stage string
  return await client.deals.transitionStage({ id: dealId, newStage });
}

export async function checkExclusivity(category: string) {
  const result = await client.deals.checkExclusivity({ category });
  return result.conflicts;
}
```

### Testing with Encore

Encore provides built-in test support that spins up a real database and service infrastructure for each test run.

```typescript
// deals/deals.test.ts
import { describe, it, expect } from "vitest";
import { createDeal, listDeals, transitionStage, checkExclusivity } from "./deals";

describe("Deals Service", () => {
  it("should create a deal and return it", async () => {
    const deal = await createDeal({
      brandName: "TestBrand",
      title: "Summer Campaign",
      value: 5000,
      platform: "instagram",
    });

    expect(deal.brandName).toBe("TestBrand");
    expect(deal.title).toBe("Summer Campaign");
    expect(deal.value).toBe(5000);
    expect(deal.stage).toBe("inbound");
  });

  it("should transition a deal through stages", async () => {
    const deal = await createDeal({
      brandName: "TestBrand",
      title: "Pipeline Test",
      value: 3000,
    });

    const updated = await transitionStage({
      id: deal.id,
      newStage: "evaluating",
    });

    expect(updated.stage).toBe("evaluating");
  });

  it("should detect exclusivity conflicts", async () => {
    // Create a deal with exclusivity
    await createDeal({
      brandName: "Nike",
      title: "Nike Deal",
      value: 10000,
      exclusivityCategory: "athletic_apparel",
      exclusivityEndDate: "2026-12-31",
    });

    // Check for conflicts in the same category
    const result = await checkExclusivity({
      category: "athletic_apparel",
    });

    expect(result.conflicts.length).toBe(1);
    expect(result.conflicts[0].brandName).toBe("Nike");
  });

  it("should not flag different categories as conflicts", async () => {
    await createDeal({
      brandName: "Nike",
      title: "Nike Deal",
      value: 10000,
      exclusivityCategory: "athletic_apparel",
      exclusivityEndDate: "2026-12-31",
    });

    const result = await checkExclusivity({
      category: "energy_drinks",
    });

    expect(result.conflicts.length).toBe(0);
  });
});
```

Running tests:

```bash
encore test ./deals/...
encore test ./...         # Run all tests
```

---

## 10. Security Considerations

### Data Encryption

**At Rest:**
- PostgreSQL database is encrypted at rest by Encore Cloud (AES-256).
- File uploads (contracts, receipts) stored in encrypted object storage.

**In Transit:**
- All API communication over HTTPS (TLS 1.3).
- Encore Cloud enforces HTTPS by default.
- Frontend-to-backend communication is encrypted via Encore's generated client over HTTPS.

**Application-Layer Encryption:**
Sensitive fields are encrypted at the application layer before database storage using AES-256-GCM:

```typescript
// shared/encryption.ts
import { secret } from "encore.dev/config";
import * as crypto from "node:crypto";

const encryptionKey = secret("EncryptionKey");

export function encrypt(plaintext: string): string {
  const key = Buffer.from(encryptionKey(), "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString("base64");
}

export function decrypt(ciphertext: string): string {
  const key = Buffer.from(encryptionKey(), "hex");
  const buffer = Buffer.from(ciphertext, "base64");
  const iv = buffer.subarray(0, 12);
  const authTag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return decipher.update(encrypted) + decipher.final("utf8");
}
```

**Fields Encrypted at Application Layer:**
- `platform_connections.access_token`
- `platform_connections.refresh_token`
- `users.business_ein`
- `users.default_payment_instructions`
- `invoices.payment_instructions`

### OAuth Token Storage

- Access and refresh tokens for social platforms are encrypted before database storage.
- Encryption uses AES-256-GCM with a unique IV per value.
- The encryption key is stored as an Encore secret, not in code or environment variables.
- Tokens are decrypted only when needed for API calls and never logged.
- When a platform is disconnected, tokens are deleted from the database (not just nullified).

### PII Handling

Creator Back Office stores sensitive financial and personal data:

| Data Type                    | Storage Location     | Protection                                         |
|------------------------------|----------------------|---------------------------------------------------|
| Email addresses              | `users.email`        | Database encryption at rest                       |
| Financial amounts            | Various tables       | Database encryption at rest                       |
| EIN/Tax IDs                  | `users.business_ein` | Application-layer AES-256 encryption              |
| Payment instructions         | Invoices, users      | Application-layer AES-256 encryption              |
| OAuth tokens                 | platform_connections | Application-layer AES-256 encryption              |
| Contract files               | Object storage       | Server-side encryption, signed URLs for access    |
| Receipt images               | Object storage       | Server-side encryption, signed URLs for access    |

**Data Retention:**
- User data retained while account is active.
- Upon account deletion, all user data is purged within 30 days.
- Contract files and receipts are deleted from object storage.
- Audit logs of financial data retained for 7 years (tax compliance).

### GDPR/CCPA Compliance

**Data Subject Rights:**
- **Right to Access:** Users can export all their data via a "Download My Data" feature (JSON export).
- **Right to Deletion:** Account deletion removes all personal data. A confirmation email is sent.
- **Right to Rectification:** Users can edit all their profile and business data.
- **Right to Portability:** Data export in machine-readable format (JSON).

**Implementation:**

```typescript
// auth/auth.ts

// Export all user data (GDPR Article 15)
export const exportMyData = api(
  { method: "GET", path: "/auth/export-data", auth: true, expose: true },
  async (): Promise<{ downloadUrl: string }> => {
    const authData = getAuthData()!;
    // Collect all user data from all tables
    // Package as JSON
    // Upload to temporary signed URL
    // Return download link (valid for 24 hours)
  }
);

// Delete account and all associated data (GDPR Article 17)
export const deleteAccount = api(
  { method: "DELETE", path: "/auth/account", auth: true, expose: true },
  async (params: { confirmEmail: string }): Promise<void> => {
    const authData = getAuthData()!;
    // Verify confirmation email matches
    // Schedule deletion (30-day grace period)
    // Immediately revoke all tokens
    // Send confirmation email
  }
);
```

**Privacy by Design:**
- Contract file content sent to Claude API is not stored by Anthropic (usage policy compliance).
- Email content from Gmail is processed in-memory; raw content is never persisted in our database.
- Analytics tracking on public media kit views collects minimal data (no cookies, no fingerprinting beyond IP).

### Rate Limiting

| Endpoint Category           | Rate Limit              | Window |
|------------------------------|-------------------------|--------|
| Auth (login, register)       | 10 requests             | 1 min  |
| Auth (refresh token)         | 30 requests             | 1 min  |
| General API (authenticated)  | 100 requests            | 1 min  |
| AI endpoints (contract review) | 10 requests           | 1 hour |
| Public endpoints (media kit) | 60 requests             | 1 min  |
| Webhook endpoints            | 100 requests            | 1 min  |

Rate limiting is implemented using Encore's middleware or a simple token bucket algorithm backed by an in-memory store (with Redis for production scale).

### Input Validation

All API inputs are validated using TypeScript types (enforced by Encore's type-safe API layer) plus additional runtime validation:

```typescript
// shared/validation.ts

export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length <= 254;
}

export function validateAmount(amount: number): boolean {
  return amount > 0 && amount < 1_000_000_000 && Number.isFinite(amount);
}

export function validateDate(dateStr: string): boolean {
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

export function sanitizeHtml(input: string): string {
  // Strip HTML tags to prevent XSS in stored content
  return input.replace(/<[^>]*>/g, "");
}
```

**SQL Injection Prevention:** Encore's `db.query` uses tagged template literals, which automatically parameterize all interpolated values. Direct string concatenation in queries is prohibited.

```typescript
// SAFE -- parameterized via tagged template
const deals = await db.query`SELECT * FROM deals WHERE user_id = ${userId}`;

// NEVER DO THIS -- SQL injection risk
// const deals = await db.query(`SELECT * FROM deals WHERE user_id = '${userId}'`);
```

---

## 11. Pricing & Billing

### Tier Structure

| Feature                        | Free           | Starter ($29/mo) | Professional ($49/mo) | Business ($79/mo)   |
|--------------------------------|----------------|--------------------|-----------------------|---------------------|
| Active deals                   | 3              | 10                 | Unlimited             | Unlimited           |
| Invoices per month             | 5              | 20                 | Unlimited             | Unlimited           |
| Platform connections           | 0              | 1                  | All                   | All                 |
| AI contract reviews            | 0              | 3/mo               | 20/mo                 | Unlimited           |
| Media kit                      | Basic (manual) | Dynamic (1 platform) | Dynamic (all platforms) | Dynamic + custom domain |
| Auto payment reminders         | No             | Yes                | Yes                   | Yes                 |
| Financial dashboard            | Basic          | Full               | Full                  | Full                |
| Tax center                     | No             | No                 | Yes                   | Yes                 |
| Email deal detection           | No             | No                 | Yes                   | Yes                 |
| Usage rights tracking          | No             | Manual only        | Automated             | Automated           |
| Exclusivity conflict detection | No             | No                 | Yes                   | Yes                 |
| Data export                    | CSV            | CSV                | CSV + JSON            | CSV + JSON + API    |
| API access                     | No             | No                 | No                    | Yes                 |
| Support                        | Community      | Email              | Priority email        | Priority + onboarding |
| Team members (future)          | 1              | 1                  | 2                     | 5                   |

### Billing Implementation

Stripe Checkout and Customer Portal handle all billing flows:

```typescript
// auth/billing.ts
import Stripe from "stripe";
import { secret } from "encore.dev/config";

const stripeSecretKey = secret("StripeSecretKey");

const stripe = new Stripe(stripeSecretKey());

const PRICE_IDS = {
  starter_monthly: "price_starter_monthly_id",
  starter_yearly: "price_starter_yearly_id",
  professional_monthly: "price_pro_monthly_id",
  professional_yearly: "price_pro_yearly_id",
  business_monthly: "price_biz_monthly_id",
  business_yearly: "price_biz_yearly_id",
};

// Create a Stripe Checkout session for subscription
export const createCheckoutSession = api(
  { method: "POST", path: "/billing/checkout", auth: true, expose: true },
  async (params: { plan: string; interval: "monthly" | "yearly" }): Promise<{ checkoutUrl: string }> => {
    const authData = getAuthData()!;
    const priceId = PRICE_IDS[`${params.plan}_${params.interval}`];

    const session = await stripe.checkout.sessions.create({
      customer: user.stripeCustomerId || undefined,
      customer_email: user.stripeCustomerId ? undefined : authData.email,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${frontendUrl}/settings/billing?success=true`,
      cancel_url: `${frontendUrl}/settings/billing?canceled=true`,
      metadata: { userId: authData.userId },
    });

    return { checkoutUrl: session.url! };
  }
);

// Create a Stripe Customer Portal session for plan management
export const createPortalSession = api(
  { method: "POST", path: "/billing/portal", auth: true, expose: true },
  async (): Promise<{ portalUrl: string }> => {
    const authData = getAuthData()!;
    const user = await getUserById(authData.userId);

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId!,
      return_url: `${frontendUrl}/settings/billing`,
    });

    return { portalUrl: session.url };
  }
);
```

### Plan Enforcement

Plan limits are enforced at the API layer using the `plan` field from the auth data:

```typescript
// shared/plan-limits.ts

const PLAN_LIMITS = {
  free: { maxActiveDeals: 3, maxInvoicesPerMonth: 5, platformConnections: 0, aiReviewsPerMonth: 0 },
  starter: { maxActiveDeals: 10, maxInvoicesPerMonth: 20, platformConnections: 1, aiReviewsPerMonth: 3 },
  professional: { maxActiveDeals: Infinity, maxInvoicesPerMonth: Infinity, platformConnections: Infinity, aiReviewsPerMonth: 20 },
  business: { maxActiveDeals: Infinity, maxInvoicesPerMonth: Infinity, platformConnections: Infinity, aiReviewsPerMonth: Infinity },
};

export function getPlanLimits(plan: string) {
  return PLAN_LIMITS[plan] || PLAN_LIMITS.free;
}

export function checkPlanLimit(plan: string, feature: string, currentUsage: number): void {
  const limits = getPlanLimits(plan);
  const limit = limits[feature];
  if (limit !== Infinity && currentUsage >= limit) {
    throw APIError.resourceExhausted(
      `Your ${plan} plan allows ${limit} ${feature}. Please upgrade to continue.`
    );
  }
}
```

```typescript
// deals/deals.ts
export const createDeal = api(
  { method: "POST", path: "/deals", auth: true, expose: true },
  async (params: CreateDealRequest): Promise<Deal> => {
    const authData = getAuthData()!;
    
    // Check plan limits before creating
    const activeCount = await db.queryRow`
      SELECT COUNT(*) as count FROM deals 
      WHERE user_id = ${authData.userId} AND stage NOT IN ('paid')
    `;
    checkPlanLimit(authData.plan, "maxActiveDeals", activeCount.count);
    
    // Proceed with creation...
  }
);
```

### Annual Discount

Annual plans offer 2 months free (approximately 17% discount):
- Starter: $29/mo or $290/year ($24.17/mo effective)
- Professional: $49/mo or $490/year ($40.83/mo effective)
- Business: $79/mo or $790/year ($65.83/mo effective)

---

## 12. Success Metrics

### Primary KPIs

| Metric                            | Target                   | Measurement Method                                      |
|-----------------------------------|--------------------------|---------------------------------------------------------|
| Time saved per week per user      | 8+ hours                 | Pre/post user survey, task completion time tracking      |
| Deal-to-payment cycle time        | 30% reduction            | Average time from deal "contracted" to "paid" stage      |
| Invoice payment speed             | 40% faster               | Average days from invoice sent to paid vs industry avg   |
| Monthly Active Users (MAU)        | 1,000 by month 6         | Unique users with 1+ session per month                  |
| Free-to-Paid conversion rate      | 8-12%                    | Percentage of free users upgrading within 60 days        |
| Monthly Recurring Revenue (MRR)   | $25K by month 6          | Sum of all active subscriptions                          |
| User churn rate (monthly)         | Below 5%                 | Percentage of paid users canceling per month             |
| Net Promoter Score (NPS)          | 50+                      | Quarterly NPS survey                                    |

### Feature-Level Metrics

| Feature                    | Metric                                     | Target           |
|----------------------------|--------------------------------------------|------------------|
| Deal Pipeline              | Deals created per active user per month     | 3+               |
| Deal Pipeline              | % of deals progressing past "evaluating"    | 60%+             |
| Invoicing                  | Invoices sent per active user per month     | 2+               |
| Invoicing                  | % of invoices paid within terms             | 80%+             |
| Contract Review AI         | Reviews requested per user per month        | 2+ (paid users)  |
| Contract Review AI         | User satisfaction with AI review            | 4.0/5.0+         |
| Media Kit                  | Share links generated per user              | 1+ per month     |
| Media Kit                  | Views per shared media kit per month        | 10+              |
| Platform Connections       | Avg connected platforms per paid user       | 2+               |
| Tax Center                 | Users completing quarterly estimate flow    | 70% of eligible  |
| Email Detection            | Brand pitches correctly classified          | 90%+ accuracy    |

### Engagement Metrics

| Metric                        | Target          | Notes                                        |
|-------------------------------|-----------------|----------------------------------------------|
| Weekly Active Users / MAU     | 60%+            | Indicates habitual usage                     |
| Avg. session duration         | 8+ minutes      | Meaningful engagement, not just checking in  |
| Feature breadth per user      | 3+ features     | Users engaging with multiple modules         |
| Notification click-through    | 25%+            | In-app notifications driving re-engagement   |
| Payment reminder effectiveness | 30%+ of overdue invoices paid after reminder | Direct business value demonstration |

### Business Health Metrics

| Metric                          | Target (Month 12) | Notes                                                |
|---------------------------------|--------------------|------------------------------------------------------|
| Total registered users          | 10,000             | Including free tier                                  |
| Paid subscribers                | 1,000              | Across all paid tiers                                |
| Annual Recurring Revenue (ARR)  | $500K              | Based on blended $42 ARPU                            |
| Customer Acquisition Cost (CAC) | Below $50          | Organic + content marketing focus                    |
| Lifetime Value (LTV)            | $400+              | Based on 10+ month average retention                 |
| LTV:CAC Ratio                   | 8:1+               | Healthy SaaS benchmark is 3:1+                       |
| Gross Margin                    | 80%+               | SaaS standard, low COGS (hosting + AI API costs)     |

### Data Quality Metrics

| Metric                            | Target     | Notes                                              |
|-----------------------------------|------------|----------------------------------------------------|
| AI contract review accuracy       | 92%+       | Validated via user feedback on flagged clauses      |
| Email classification accuracy     | 90%+       | Measured against user corrections                  |
| Stats sync reliability            | 99%+       | Successful syncs / total sync attempts             |
| API response time (p95)           | < 300ms    | Excluding AI endpoints (which may take 5-15s)      |
| API error rate                    | < 0.1%     | Non-4xx errors                                     |
| Uptime                            | 99.9%      | Measured monthly                                   |

### Measurement Infrastructure

- **Product analytics:** PostHog or Mixpanel for user behavior tracking, funnels, and retention analysis.
- **Backend monitoring:** Encore Cloud's built-in tracing and metrics dashboard for API performance.
- **Error tracking:** Sentry for frontend and backend error monitoring.
- **User feedback:** In-app feedback widget + quarterly NPS surveys.
- **Financial metrics:** Stripe Dashboard + ProfitWell for subscription analytics.

---

## Appendix A: Migration File Reference

All migrations are sequential and idempotent. Each migration file includes both `up` and `down` scripts.

| Migration File                          | Contents                                          |
|-----------------------------------------|---------------------------------------------------|
| `1_create_enums.up.sql`                 | All custom PostgreSQL enum types                  |
| `2_create_users.up.sql`                 | users, refresh_tokens tables                      |
| `3_create_platform_connections.up.sql`  | platform_connections table                        |
| `4_create_deals.up.sql`                 | deals, deal_deliverables, deal_communications     |
| `5_create_invoices.up.sql`             | invoices table                                    |
| `6_create_finances.up.sql`             | income_entries, expenses tables                   |
| `7_create_contracts.up.sql`            | contracts table                                   |
| `8_create_media_kits.up.sql`           | media_kits, media_kit_views tables                |
| `9_create_tax.up.sql`                  | tax_estimates, deductions, form_1099s tables      |
| `10_create_notifications.up.sql`       | notifications, notification_preferences tables    |

## Appendix B: Environment-Specific Configuration

| Setting                   | Development           | Staging                | Production             |
|---------------------------|-----------------------|------------------------|------------------------|
| Database                  | Local PostgreSQL      | Encore Cloud (staging) | Encore Cloud (prod)    |
| Frontend URL              | http://localhost:3000  | https://staging.app.co | https://app.co         |
| Claude API Model          | claude-sonnet-4-20250514  | claude-sonnet-4-20250514   | claude-sonnet-4-20250514   |
| Stripe Mode               | Test mode             | Test mode              | Live mode              |
| OAuth Redirect URIs       | localhost:3000/cb     | staging.app.co/cb      | app.co/cb              |
| Cron Jobs                 | Disabled              | Enabled (lower freq)   | Enabled (full freq)    |
| Rate Limiting             | Disabled              | Relaxed                | Full enforcement       |

## Appendix C: Glossary

| Term                    | Definition                                                                                     |
|-------------------------|------------------------------------------------------------------------------------------------|
| Brand Deal              | A paid partnership between a content creator and a brand/company                               |
| Exclusivity             | A contractual restriction preventing a creator from working with competing brands               |
| Usage Rights            | The period during which a brand can use creator-produced content in their own marketing         |
| Kill Fee                | A cancellation fee (typically 50% of deal value) if a brand cancels after a contract is signed |
| Media Kit               | A portfolio document showcasing a creator's audience stats, past work, and rates               |
| Rate Card               | A pricing sheet listing the creator's fees for different types of content                      |
| 1099                    | IRS tax form reporting non-employee income (relevant for creators as independent contractors)  |
| Schedule C              | IRS form for reporting profit or loss from a sole proprietorship business                      |
| Net 30                  | Payment terms requiring payment within 30 days of invoice                                      |
| Engagement Rate         | Percentage of followers who interact with content (likes + comments / followers)               |
| CPM                     | Cost per thousand impressions; a standard advertising metric used in rate calculations          |
| S-Corp                  | A tax election allowing business owners to reduce self-employment tax at higher income levels   |

---

*End of Technical Design Specification*
