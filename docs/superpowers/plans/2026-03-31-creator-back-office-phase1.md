# Creator Back Office — Phase 1 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a working MVP with user auth, brand deal pipeline, basic invoicing, and shareable media kit.

**Architecture:** Encore.ts backend with 5 services (auth, deals, invoices, mediakit, notifications) sharing a single PostgreSQL database. Next.js frontend communicating via Encore's generated type-safe client. Deployed on Encore Cloud (backend) and Vercel (frontend).

**Tech Stack:** Encore.ts, Next.js 14+ (App Router), PostgreSQL, JWT auth, Tailwind CSS, shadcn/ui

---

## Task 1: Project Scaffolding & Shared Infrastructure

**Files to create:**
- `encore.app`
- `package.json`
- `tsconfig.json`
- `shared/db.ts`
- `shared/types.ts`
- `shared/errors.ts`
- `migrations/1_create_enums.up.sql`
- `migrations/2_create_users.up.sql`

### Steps

- [ ] **1.1 — Initialize the Encore.ts app**

Run the following command to create the project:

```bash
mkdir -p creator-back-office && cd creator-back-office
encore app create --lang=ts creator-back-office
```

Expected output:
```
Successfully created app creator-back-office.
```

- [ ] **1.2 — Create `encore.app` configuration**

Create file: `encore.app`

```json
{
  "id": "creator-back-office",
  "lang": "typescript"
}
```

- [ ] **1.3 — Update `package.json` with dependencies**

Modify file: `package.json`

```json
{
  "name": "creator-back-office",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "test": "encore test"
  },
  "dependencies": {
    "encore.dev": "^1.38.0",
    "bcryptjs": "^2.4.3",
    "jose": "^5.2.0"
  },
  "devDependencies": {
    "@types/bcryptjs": "^2.4.6",
    "@types/node": "^20.11.0",
    "typescript": "^5.3.0",
    "vitest": "^1.2.0"
  }
}
```

Then run:

```bash
npm install
```

Expected output: packages installed without errors.

- [ ] **1.4 — Create `tsconfig.json`**

Create file: `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "./dist",
    "rootDir": ".",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "paths": {
      "~/*": ["./*"]
    }
  },
  "include": ["**/*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **1.5 — Create shared database definition**

Create file: `shared/db.ts`

```typescript
import { SQLDatabase } from "encore.dev/storage/sqldb";

// Single shared PostgreSQL database for all services
const DB = new SQLDatabase("creator_back_office", {
  migrations: "./migrations",
});

export default DB;
```

- [ ] **1.6 — Create shared types**

Create file: `shared/types.ts`

```typescript
export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DateRangeParams {
  startDate?: string;
  endDate?: string;
}

export function buildPaginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  limit: number
): PaginatedResponse<T> {
  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

export function normalizePagination(params: Partial<PaginationParams>): PaginationParams {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  return { page, limit };
}
```

- [ ] **1.7 — Create shared error handling**

Create file: `shared/errors.ts`

```typescript
import { APIError } from "encore.dev/api";

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}

export function notFound(resource: string): APIError {
  return APIError.notFound(`${resource} not found`);
}

export function badRequest(message: string): APIError {
  return APIError.invalidArgument(message);
}

export function unauthorized(message: string = "Unauthorized"): APIError {
  return APIError.unauthenticated(message);
}

export function forbidden(message: string = "Forbidden"): APIError {
  return APIError.permissionDenied(message);
}

export function conflict(message: string): APIError {
  return APIError.alreadyExists(message);
}
```

- [ ] **1.8 — Create enum migration**

Create file: `migrations/1_create_enums.up.sql`

```sql
-- Deal pipeline stages
CREATE TYPE deal_stage AS ENUM (
  'lead',
  'negotiation',
  'contracted',
  'in_progress',
  'content_review',
  'completed',
  'paid',
  'lost'
);

-- Content platforms
CREATE TYPE platform_type AS ENUM (
  'youtube',
  'instagram',
  'tiktok',
  'twitter',
  'podcast',
  'blog',
  'newsletter',
  'other'
);

-- Deliverable types
CREATE TYPE deliverable_type AS ENUM (
  'video',
  'reel',
  'story',
  'post',
  'tweet',
  'blog_post',
  'podcast_episode',
  'newsletter_mention',
  'other'
);

-- Deliverable status
CREATE TYPE deliverable_status AS ENUM (
  'pending',
  'in_progress',
  'submitted',
  'revision_requested',
  'approved',
  'published'
);

-- Invoice status
CREATE TYPE invoice_status AS ENUM (
  'draft',
  'sent',
  'viewed',
  'paid',
  'overdue',
  'cancelled'
);

-- Payment method
CREATE TYPE payment_method AS ENUM (
  'bank_transfer',
  'paypal',
  'check',
  'crypto',
  'other'
);

-- Communication type
CREATE TYPE communication_type AS ENUM (
  'email',
  'meeting',
  'call',
  'message',
  'note'
);

-- Income source type
CREATE TYPE income_source AS ENUM (
  'brand_deal',
  'affiliate',
  'ad_revenue',
  'merchandise',
  'subscription',
  'other'
);

-- Notification type
CREATE TYPE notification_type AS ENUM (
  'deal_stage_changed',
  'invoice_due_soon',
  'invoice_overdue',
  'payment_received',
  'deliverable_due',
  'media_kit_viewed',
  'general'
);
```

- [ ] **1.9 — Create users table migration**

Create file: `migrations/2_create_users.up.sql`

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  avatar_url TEXT,
  bio TEXT,
  website VARCHAR(500),
  google_id VARCHAR(255) UNIQUE,
  timezone VARCHAR(100) DEFAULT 'UTC',
  currency VARCHAR(3) DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL;

CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
```

- [ ] **1.10 — Verify the app starts**

```bash
cd creator-back-office && encore run
```

Expected output:
```
Running on http://localhost:4000
```

Press Ctrl+C after verifying it starts.

- [ ] **1.11 — Commit scaffolding**

```bash
git add -A
git commit -m "feat: project scaffolding with shared DB, types, errors, and initial migrations"
```

---

## Task 2: Auth Service — Registration & Login

**Files to create:**
- `auth/encore.service.ts`
- `auth/auth.ts`
- `auth/auth.test.ts`

### Steps

- [ ] **2.1 — Create the auth service definition**

Create file: `auth/encore.service.ts`

```typescript
import { Service } from "encore.dev/service";

export default new Service("auth");
```

- [ ] **2.2 — Create the auth service implementation**

Create file: `auth/auth.ts`

```typescript
import { api, APIError } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { secret } from "encore.dev/config";
import { SignJWT, jwtVerify } from "jose";
import { hash, compare } from "bcryptjs";
import DB from "../shared/db";
import { badRequest, notFound, unauthorized, conflict } from "../shared/errors";

// ── Secrets ──────────────────────────────────────────────────────────────────

const JwtSecret = secret("JwtSecret");

// ── Auth Data (available to all services via getAuthData()) ──────────────────

export interface AuthData {
  userID: string;
  email: string;
  displayName: string;
}

// ── Request/Response Types ───────────────────────────────────────────────────

interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

interface LoginRequest {
  email: string;
  password: string;
}

interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  user: UserProfile;
}

interface RefreshTokenRequest {
  refreshToken: string;
}

interface RefreshTokenResponse {
  accessToken: string;
}

interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  website: string | null;
  timezone: string;
  currency: string;
  createdAt: string;
}

interface UpdateProfileRequest {
  displayName?: string;
  avatarUrl?: string;
  bio?: string;
  website?: string;
  timezone?: string;
  currency?: string;
}

// ── Helper Functions ─────────────────────────────────────────────────────────

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(JwtSecret());
}

async function generateAccessToken(userId: string, email: string, displayName: string): Promise<string> {
  const secretKey = getSecretKey();
  return new SignJWT({ sub: userId, email, displayName })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secretKey);
}

async function generateRefreshToken(userId: string): Promise<string> {
  const secretKey = getSecretKey();
  const token = await new SignJWT({ sub: userId, type: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secretKey);

  // Store hashed refresh token in DB
  const tokenHash = await hash(token, 10);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await DB.exec`
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}::uuid, ${tokenHash}, ${expiresAt.toISOString()}::timestamptz)
  `;

  return token;
}

async function hashPassword(password: string): Promise<string> {
  return hash(password, 12);
}

async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return compare(password, passwordHash);
}

function mapUserProfile(row: any): UserProfile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    website: row.website,
    timezone: row.timezone,
    currency: row.currency,
    createdAt: row.created_at.toISOString(),
  };
}

// ── Encore Auth Handler ──────────────────────────────────────────────────────

export const myAuthHandler = authHandler(
  async (token: string): Promise<AuthData> => {
    try {
      const secretKey = getSecretKey();
      const { payload } = await jwtVerify(token, secretKey);

      if (!payload.sub || !payload.email) {
        throw unauthorized("Invalid token payload");
      }

      return {
        userID: payload.sub,
        email: payload.email as string,
        displayName: (payload.displayName as string) || "",
      };
    } catch (err) {
      throw unauthorized("Invalid or expired token");
    }
  }
);

// ── Endpoints ────────────────────────────────────────────────────────────────

export const register = api(
  { expose: true, auth: false, method: "POST", path: "/auth/register" },
  async (req: RegisterRequest): Promise<AuthTokenResponse> => {
    if (!req.email || !req.email.includes("@")) {
      throw badRequest("Valid email is required");
    }
    if (!req.password || req.password.length < 8) {
      throw badRequest("Password must be at least 8 characters");
    }
    if (!req.displayName || req.displayName.trim().length === 0) {
      throw badRequest("Display name is required");
    }

    // Check for existing user
    const existing = await DB.queryRow`
      SELECT id FROM users WHERE email = ${req.email}
    `;
    if (existing) {
      throw conflict("A user with this email already exists");
    }

    const passwordHash = await hashPassword(req.password);

    const row = await DB.queryRow`
      INSERT INTO users (email, password_hash, display_name)
      VALUES (${req.email}, ${passwordHash}, ${req.displayName.trim()})
      RETURNING id, email, display_name, avatar_url, bio, website, timezone, currency, created_at
    `;

    if (!row) {
      throw APIError.internal("Failed to create user");
    }

    const user = mapUserProfile(row);
    const accessToken = await generateAccessToken(user.id, user.email, user.displayName);
    const refreshToken = await generateRefreshToken(user.id);

    return { accessToken, refreshToken, user };
  }
);

export const login = api(
  { expose: true, auth: false, method: "POST", path: "/auth/login" },
  async (req: LoginRequest): Promise<AuthTokenResponse> => {
    if (!req.email || !req.password) {
      throw badRequest("Email and password are required");
    }

    const row = await DB.queryRow`
      SELECT id, email, password_hash, display_name, avatar_url, bio, website, timezone, currency, created_at
      FROM users
      WHERE email = ${req.email}
    `;

    if (!row) {
      throw unauthorized("Invalid email or password");
    }

    const passwordValid = await verifyPassword(req.password, row.password_hash);
    if (!passwordValid) {
      throw unauthorized("Invalid email or password");
    }

    const user = mapUserProfile(row);
    const accessToken = await generateAccessToken(user.id, user.email, user.displayName);
    const refreshToken = await generateRefreshToken(user.id);

    return { accessToken, refreshToken, user };
  }
);

export const refreshTokenEndpoint = api(
  { expose: true, auth: false, method: "POST", path: "/auth/refresh" },
  async (req: RefreshTokenRequest): Promise<RefreshTokenResponse> => {
    if (!req.refreshToken) {
      throw badRequest("Refresh token is required");
    }

    let payload;
    try {
      const secretKey = getSecretKey();
      const result = await jwtVerify(req.refreshToken, secretKey);
      payload = result.payload;
    } catch {
      throw unauthorized("Invalid or expired refresh token");
    }

    if (!payload.sub || payload.type !== "refresh") {
      throw unauthorized("Invalid refresh token");
    }

    // Verify the refresh token exists and is not revoked
    const tokens = await DB.query`
      SELECT id, token_hash FROM refresh_tokens
      WHERE user_id = ${payload.sub}::uuid
        AND revoked_at IS NULL
        AND expires_at > NOW()
    `;

    let validTokenFound = false;
    for await (const tokenRow of tokens) {
      const isMatch = await compare(req.refreshToken, tokenRow.token_hash);
      if (isMatch) {
        validTokenFound = true;
        break;
      }
    }

    if (!validTokenFound) {
      throw unauthorized("Refresh token has been revoked or does not exist");
    }

    // Get user info for new access token
    const user = await DB.queryRow`
      SELECT id, email, display_name FROM users WHERE id = ${payload.sub}::uuid
    `;

    if (!user) {
      throw unauthorized("User not found");
    }

    const accessToken = await generateAccessToken(user.id, user.email, user.display_name);

    return { accessToken };
  }
);

export const getCurrentUser = api(
  { expose: true, auth: true, method: "GET", path: "/auth/me" },
  async (): Promise<UserProfile> => {
    const authData = myAuthHandler.userData!;

    const row = await DB.queryRow`
      SELECT id, email, display_name, avatar_url, bio, website, timezone, currency, created_at
      FROM users
      WHERE id = ${authData.userID}::uuid
    `;

    if (!row) {
      throw notFound("User");
    }

    return mapUserProfile(row);
  }
);

export const updateProfile = api(
  { expose: true, auth: true, method: "PATCH", path: "/auth/me" },
  async (req: UpdateProfileRequest): Promise<UserProfile> => {
    const authData = myAuthHandler.userData!;

    const setClauses: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (req.displayName !== undefined) {
      if (req.displayName.trim().length === 0) {
        throw badRequest("Display name cannot be empty");
      }
      setClauses.push(`display_name = $${paramIndex++}`);
      values.push(req.displayName.trim());
    }
    if (req.avatarUrl !== undefined) {
      setClauses.push(`avatar_url = $${paramIndex++}`);
      values.push(req.avatarUrl);
    }
    if (req.bio !== undefined) {
      setClauses.push(`bio = $${paramIndex++}`);
      values.push(req.bio);
    }
    if (req.website !== undefined) {
      setClauses.push(`website = $${paramIndex++}`);
      values.push(req.website);
    }
    if (req.timezone !== undefined) {
      setClauses.push(`timezone = $${paramIndex++}`);
      values.push(req.timezone);
    }
    if (req.currency !== undefined) {
      setClauses.push(`currency = $${paramIndex++}`);
      values.push(req.currency);
    }

    if (setClauses.length === 0) {
      throw badRequest("At least one field must be provided for update");
    }

    setClauses.push(`updated_at = NOW()`);

    // Use individual update queries based on what fields are provided
    // Since Encore uses tagged template literals, we build the query dynamically
    if (req.displayName !== undefined) {
      await DB.exec`UPDATE users SET display_name = ${req.displayName.trim()}, updated_at = NOW() WHERE id = ${authData.userID}::uuid`;
    }
    if (req.avatarUrl !== undefined) {
      await DB.exec`UPDATE users SET avatar_url = ${req.avatarUrl}, updated_at = NOW() WHERE id = ${authData.userID}::uuid`;
    }
    if (req.bio !== undefined) {
      await DB.exec`UPDATE users SET bio = ${req.bio}, updated_at = NOW() WHERE id = ${authData.userID}::uuid`;
    }
    if (req.website !== undefined) {
      await DB.exec`UPDATE users SET website = ${req.website}, updated_at = NOW() WHERE id = ${authData.userID}::uuid`;
    }
    if (req.timezone !== undefined) {
      await DB.exec`UPDATE users SET timezone = ${req.timezone}, updated_at = NOW() WHERE id = ${authData.userID}::uuid`;
    }
    if (req.currency !== undefined) {
      await DB.exec`UPDATE users SET currency = ${req.currency}, updated_at = NOW() WHERE id = ${authData.userID}::uuid`;
    }

    const row = await DB.queryRow`
      SELECT id, email, display_name, avatar_url, bio, website, timezone, currency, created_at
      FROM users
      WHERE id = ${authData.userID}::uuid
    `;

    if (!row) {
      throw notFound("User");
    }

    return mapUserProfile(row);
  }
);
```

- [ ] **2.3 — Set the JWT secret**

```bash
encore secret set --type dev,local,pr JwtSecret
```

When prompted, enter a secret value (at least 32 characters), e.g.: `my-super-secret-jwt-key-for-creator-back-office-2026`

Expected output:
```
Secret value saved.
```

- [ ] **2.4 — Create auth tests**

Create file: `auth/auth.test.ts`

```typescript
import { describe, it, expect } from "vitest";
import { register, login, refreshTokenEndpoint, getCurrentUser } from "./auth";

describe("Auth Service", () => {
  const testEmail = `test-${Date.now()}@example.com`;
  const testPassword = "securePassword123";
  const testDisplayName = "Test Creator";

  let accessToken: string;
  let refreshToken: string;

  it("should register a new user", async () => {
    const result = await register({
      email: testEmail,
      password: testPassword,
      displayName: testDisplayName,
    });

    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(result.user.email).toBe(testEmail);
    expect(result.user.displayName).toBe(testDisplayName);
    expect(result.user.id).toBeDefined();

    accessToken = result.accessToken;
    refreshToken = result.refreshToken;
  });

  it("should reject duplicate registration", async () => {
    await expect(
      register({
        email: testEmail,
        password: testPassword,
        displayName: testDisplayName,
      })
    ).rejects.toThrow();
  });

  it("should reject registration with short password", async () => {
    await expect(
      register({
        email: "short@test.com",
        password: "short",
        displayName: "Test",
      })
    ).rejects.toThrow();
  });

  it("should login with valid credentials", async () => {
    const result = await login({
      email: testEmail,
      password: testPassword,
    });

    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(result.user.email).toBe(testEmail);

    accessToken = result.accessToken;
    refreshToken = result.refreshToken;
  });

  it("should reject login with wrong password", async () => {
    await expect(
      login({
        email: testEmail,
        password: "wrongpassword",
      })
    ).rejects.toThrow();
  });

  it("should refresh an access token", async () => {
    const result = await refreshTokenEndpoint({
      refreshToken: refreshToken,
    });

    expect(result.accessToken).toBeDefined();
  });

  it("should reject invalid refresh token", async () => {
    await expect(
      refreshTokenEndpoint({
        refreshToken: "invalid-token",
      })
    ).rejects.toThrow();
  });
});
```

- [ ] **2.5 — Run auth tests**

```bash
encore test ./auth/...
```

Expected output:
```
PASS  auth/auth.test.ts
  Auth Service
    ✓ should register a new user
    ✓ should reject duplicate registration
    ✓ should reject registration with short password
    ✓ should login with valid credentials
    ✓ should reject login with wrong password
    ✓ should refresh an access token
    ✓ should reject invalid refresh token
```

- [ ] **2.6 — Commit auth service**

```bash
git add -A
git commit -m "feat: auth service with register, login, refresh token, and profile endpoints"
```

---

## Task 3: Database Migrations — Deals, Invoices, Media Kits

**Files to create:**
- `migrations/3_create_deals.up.sql`
- `migrations/4_create_invoices.up.sql`
- `migrations/5_create_income_entries.up.sql`
- `migrations/6_create_media_kits.up.sql`
- `migrations/7_create_notifications.up.sql`

### Steps

- [ ] **3.1 — Create deals migration**

Create file: `migrations/3_create_deals.up.sql`

```sql
CREATE TABLE deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_name VARCHAR(255) NOT NULL,
  brand_contact_name VARCHAR(255),
  brand_contact_email VARCHAR(255),
  brand_logo_url TEXT,
  platform platform_type NOT NULL DEFAULT 'other',
  stage deal_stage NOT NULL DEFAULT 'lead',
  deal_value DECIMAL(12, 2),
  currency VARCHAR(3) DEFAULT 'USD',
  description TEXT,
  contract_url TEXT,
  exclusivity_category VARCHAR(255),
  exclusivity_start_date DATE,
  exclusivity_end_date DATE,
  start_date DATE,
  end_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deals_user_id ON deals(user_id);
CREATE INDEX idx_deals_stage ON deals(user_id, stage);
CREATE INDEX idx_deals_platform ON deals(user_id, platform);
CREATE INDEX idx_deals_brand ON deals(user_id, brand_name);
CREATE INDEX idx_deals_exclusivity ON deals(user_id, exclusivity_category, exclusivity_start_date, exclusivity_end_date)
  WHERE exclusivity_category IS NOT NULL;

CREATE TABLE deal_deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  deliverable_type deliverable_type NOT NULL DEFAULT 'other',
  status deliverable_status NOT NULL DEFAULT 'pending',
  platform platform_type NOT NULL DEFAULT 'other',
  due_date DATE,
  notes TEXT,
  content_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deal_deliverables_deal_id ON deal_deliverables(deal_id);
CREATE INDEX idx_deal_deliverables_status ON deal_deliverables(deal_id, status);
CREATE INDEX idx_deal_deliverables_due_date ON deal_deliverables(due_date) WHERE due_date IS NOT NULL;

CREATE TABLE deal_communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  comm_type communication_type NOT NULL DEFAULT 'note',
  subject VARCHAR(500),
  body TEXT NOT NULL,
  contact_name VARCHAR(255),
  contact_email VARCHAR(255),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deal_communications_deal_id ON deal_communications(deal_id);
CREATE INDEX idx_deal_communications_occurred_at ON deal_communications(deal_id, occurred_at DESC);
```

- [ ] **3.2 — Create invoices migration**

Create file: `migrations/4_create_invoices.up.sql`

```sql
CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  invoice_number VARCHAR(50) NOT NULL,
  brand_name VARCHAR(255) NOT NULL,
  brand_contact_email VARCHAR(255),
  status invoice_status NOT NULL DEFAULT 'draft',
  amount DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(3) DEFAULT 'USD',
  description TEXT,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  paid_date DATE,
  payment_method payment_method,
  payment_reference VARCHAR(255),
  notes TEXT,
  reminder_count INTEGER NOT NULL DEFAULT 0,
  last_reminder_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_invoices_number ON invoices(user_id, invoice_number);
CREATE INDEX idx_invoices_user_id ON invoices(user_id);
CREATE INDEX idx_invoices_status ON invoices(user_id, status);
CREATE INDEX idx_invoices_due_date ON invoices(user_id, due_date);
CREATE INDEX idx_invoices_brand ON invoices(user_id, brand_name);
CREATE INDEX idx_invoices_deal_id ON invoices(deal_id) WHERE deal_id IS NOT NULL;
```

- [ ] **3.3 — Create income entries migration**

Create file: `migrations/5_create_income_entries.up.sql`

```sql
CREATE TABLE income_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  source income_source NOT NULL DEFAULT 'brand_deal',
  amount DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(3) DEFAULT 'USD',
  description TEXT,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  brand_name VARCHAR(255),
  platform platform_type,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_income_entries_user_id ON income_entries(user_id);
CREATE INDEX idx_income_entries_received_date ON income_entries(user_id, received_date);
CREATE INDEX idx_income_entries_source ON income_entries(user_id, source);
CREATE INDEX idx_income_entries_invoice_id ON income_entries(invoice_id) WHERE invoice_id IS NOT NULL;
```

- [ ] **3.4 — Create media kits migration**

Create file: `migrations/6_create_media_kits.up.sql`

```sql
CREATE TABLE media_kits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(255) NOT NULL,
  tagline VARCHAR(500),
  bio TEXT,
  avatar_url TEXT,
  niche_tags TEXT[] DEFAULT '{}',
  youtube_subscribers INTEGER,
  youtube_avg_views INTEGER,
  instagram_followers INTEGER,
  instagram_avg_likes INTEGER,
  tiktok_followers INTEGER,
  tiktok_avg_views INTEGER,
  twitter_followers INTEGER,
  podcast_downloads INTEGER,
  newsletter_subscribers INTEGER,
  other_platform_stats JSONB DEFAULT '{}',
  rate_collaboration DECIMAL(10, 2),
  rate_dedicated_video DECIMAL(10, 2),
  rate_short_form DECIMAL(10, 2),
  rate_social_post DECIMAL(10, 2),
  rate_podcast_episode DECIMAL(10, 2),
  rate_newsletter DECIMAL(10, 2),
  rate_custom_tiers JSONB DEFAULT '[]',
  past_collaborations JSONB DEFAULT '[]',
  share_token VARCHAR(255) UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_media_kits_user_id ON media_kits(user_id);
CREATE INDEX idx_media_kits_share_token ON media_kits(share_token) WHERE share_token IS NOT NULL;

CREATE TABLE media_kit_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_kit_id UUID NOT NULL REFERENCES media_kits(id) ON DELETE CASCADE,
  viewer_ip VARCHAR(45),
  viewer_user_agent TEXT,
  viewer_company VARCHAR(255),
  viewer_email VARCHAR(255),
  referrer TEXT,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_media_kit_views_media_kit_id ON media_kit_views(media_kit_id);
CREATE INDEX idx_media_kit_views_viewed_at ON media_kit_views(media_kit_id, viewed_at DESC);
```

- [ ] **3.5 — Create notifications migration**

Create file: `migrations/7_create_notifications.up.sql`

```sql
CREATE TABLE notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_stage_changes BOOLEAN NOT NULL DEFAULT true,
  invoice_reminders BOOLEAN NOT NULL DEFAULT true,
  payment_received BOOLEAN NOT NULL DEFAULT true,
  deliverable_deadlines BOOLEAN NOT NULL DEFAULT true,
  media_kit_views BOOLEAN NOT NULL DEFAULT true,
  email_notifications BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_notification_preferences_user_id ON notification_preferences(user_id);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_type notification_type NOT NULL,
  title VARCHAR(500) NOT NULL,
  body TEXT,
  resource_type VARCHAR(50),
  resource_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_type ON notifications(user_id, notification_type);
```

- [ ] **3.6 — Verify migrations run**

```bash
encore run &
sleep 5
encore db shell creator_back_office -c "\dt"
```

Expected output should list all tables:
```
           List of relations
 Schema |           Name            | Type  
--------+---------------------------+-------
 public | deal_communications       | table
 public | deal_deliverables         | table
 public | deals                     | table
 public | income_entries            | table
 public | invoices                  | table
 public | media_kit_views           | table
 public | media_kits                | table
 public | notification_preferences  | table
 public | notifications             | table
 public | refresh_tokens            | table
 public | users                     | table
```

- [ ] **3.7 — Commit migrations**

```bash
git add -A
git commit -m "feat: database migrations for deals, invoices, income, media kits, and notifications"
```

---

## Task 4: Deals Service — CRUD & Pipeline

**Files to create:**
- `deals/encore.service.ts`
- `deals/deals.ts`
- `deals/deals.test.ts`

### Steps

- [ ] **4.1 — Create the deals service definition**

Create file: `deals/encore.service.ts`

```typescript
import { Service } from "encore.dev/service";

export default new Service("deals");
```

- [ ] **4.2 — Create the deals service implementation**

Create file: `deals/deals.ts`

```typescript
import { api } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import DB from "../shared/db";
import { notFound, badRequest } from "../shared/errors";
import {
  PaginatedResponse,
  buildPaginatedResponse,
  normalizePagination,
} from "../shared/types";

// ── Types ────────────────────────────────────────────────────────────────────

export type DealStage =
  | "lead"
  | "negotiation"
  | "contracted"
  | "in_progress"
  | "content_review"
  | "completed"
  | "paid"
  | "lost";

export type PlatformType =
  | "youtube"
  | "instagram"
  | "tiktok"
  | "twitter"
  | "podcast"
  | "blog"
  | "newsletter"
  | "other";

export type DeliverableType =
  | "video"
  | "reel"
  | "story"
  | "post"
  | "tweet"
  | "blog_post"
  | "podcast_episode"
  | "newsletter_mention"
  | "other";

export type DeliverableStatus =
  | "pending"
  | "in_progress"
  | "submitted"
  | "revision_requested"
  | "approved"
  | "published";

export type CommunicationType = "email" | "meeting" | "call" | "message" | "note";

export interface Deal {
  id: string;
  userId: string;
  brandName: string;
  brandContactName: string | null;
  brandContactEmail: string | null;
  brandLogoUrl: string | null;
  platform: PlatformType;
  stage: DealStage;
  dealValue: number | null;
  currency: string;
  description: string | null;
  contractUrl: string | null;
  exclusivityCategory: string | null;
  exclusivityStartDate: string | null;
  exclusivityEndDate: string | null;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Deliverable {
  id: string;
  dealId: string;
  title: string;
  deliverableType: DeliverableType;
  status: DeliverableStatus;
  platform: PlatformType;
  dueDate: string | null;
  notes: string | null;
  contentUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Communication {
  id: string;
  dealId: string;
  commType: CommunicationType;
  subject: string | null;
  body: string;
  contactName: string | null;
  contactEmail: string | null;
  occurredAt: string;
  createdAt: string;
}

interface DealWithDetails extends Deal {
  deliverables: Deliverable[];
  communications: Communication[];
}

interface ListDealsRequest {
  page?: number;
  limit?: number;
  stage?: DealStage;
  platform?: PlatformType;
  brand?: string;
}

interface CreateDealRequest {
  brandName: string;
  brandContactName?: string;
  brandContactEmail?: string;
  brandLogoUrl?: string;
  platform?: PlatformType;
  stage?: DealStage;
  dealValue?: number;
  currency?: string;
  description?: string;
  contractUrl?: string;
  exclusivityCategory?: string;
  exclusivityStartDate?: string;
  exclusivityEndDate?: string;
  startDate?: string;
  endDate?: string;
  notes?: string;
  deliverables?: CreateDeliverableInput[];
}

interface CreateDeliverableInput {
  title: string;
  deliverableType?: DeliverableType;
  platform?: PlatformType;
  dueDate?: string;
  notes?: string;
}

interface UpdateDealRequest {
  id: string;
  brandName?: string;
  brandContactName?: string;
  brandContactEmail?: string;
  brandLogoUrl?: string;
  platform?: PlatformType;
  dealValue?: number;
  currency?: string;
  description?: string;
  contractUrl?: string;
  exclusivityCategory?: string;
  exclusivityStartDate?: string;
  exclusivityEndDate?: string;
  startDate?: string;
  endDate?: string;
  notes?: string;
}

interface TransitionStageRequest {
  id: string;
  newStage: DealStage;
}

interface PipelineStageSummary {
  stage: DealStage;
  count: number;
  totalValue: number;
}

interface PipelineSummaryResponse {
  stages: PipelineStageSummary[];
  totalDeals: number;
  totalValue: number;
}

interface DealIdRequest {
  id: string;
}

interface AddDeliverableRequest {
  dealId: string;
  title: string;
  deliverableType?: DeliverableType;
  platform?: PlatformType;
  dueDate?: string;
  notes?: string;
}

interface UpdateDeliverableRequest {
  dealId: string;
  id: string;
  title?: string;
  deliverableType?: DeliverableType;
  status?: DeliverableStatus;
  platform?: PlatformType;
  dueDate?: string;
  notes?: string;
  contentUrl?: string;
}

interface DeleteDeliverableRequest {
  dealId: string;
  id: string;
}

interface AddCommunicationRequest {
  dealId: string;
  commType?: CommunicationType;
  subject?: string;
  body: string;
  contactName?: string;
  contactEmail?: string;
  occurredAt?: string;
}

interface ListCommunicationsRequest {
  dealId: string;
  page?: number;
  limit?: number;
}

// ── Constants ────────────────────────────────────────────────────────────────

const VALID_STAGES: DealStage[] = [
  "lead", "negotiation", "contracted", "in_progress",
  "content_review", "completed", "paid", "lost",
];

const VALID_PLATFORMS: PlatformType[] = [
  "youtube", "instagram", "tiktok", "twitter",
  "podcast", "blog", "newsletter", "other",
];

const VALID_DELIVERABLE_TYPES: DeliverableType[] = [
  "video", "reel", "story", "post", "tweet",
  "blog_post", "podcast_episode", "newsletter_mention", "other",
];

const VALID_DELIVERABLE_STATUSES: DeliverableStatus[] = [
  "pending", "in_progress", "submitted", "revision_requested", "approved", "published",
];

const VALID_COMMUNICATION_TYPES: CommunicationType[] = [
  "email", "meeting", "call", "message", "note",
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function mapDealRow(row: any): Deal {
  return {
    id: row.id,
    userId: row.user_id,
    brandName: row.brand_name,
    brandContactName: row.brand_contact_name,
    brandContactEmail: row.brand_contact_email,
    brandLogoUrl: row.brand_logo_url,
    platform: row.platform,
    stage: row.stage,
    dealValue: row.deal_value ? parseFloat(row.deal_value) : null,
    currency: row.currency,
    description: row.description,
    contractUrl: row.contract_url,
    exclusivityCategory: row.exclusivity_category,
    exclusivityStartDate: row.exclusivity_start_date?.toISOString().split("T")[0] ?? null,
    exclusivityEndDate: row.exclusivity_end_date?.toISOString().split("T")[0] ?? null,
    startDate: row.start_date?.toISOString().split("T")[0] ?? null,
    endDate: row.end_date?.toISOString().split("T")[0] ?? null,
    notes: row.notes,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapDeliverableRow(row: any): Deliverable {
  return {
    id: row.id,
    dealId: row.deal_id,
    title: row.title,
    deliverableType: row.deliverable_type,
    status: row.status,
    platform: row.platform,
    dueDate: row.due_date?.toISOString().split("T")[0] ?? null,
    notes: row.notes,
    contentUrl: row.content_url,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapCommunicationRow(row: any): Communication {
  return {
    id: row.id,
    dealId: row.deal_id,
    commType: row.comm_type,
    subject: row.subject,
    body: row.body,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    occurredAt: row.occurred_at.toISOString(),
    createdAt: row.created_at.toISOString(),
  };
}

async function verifyDealOwnership(dealId: string, userId: string): Promise<Deal> {
  const row = await DB.queryRow`
    SELECT * FROM deals WHERE id = ${dealId}::uuid AND user_id = ${userId}::uuid
  `;
  if (!row) {
    throw notFound("Deal");
  }
  return mapDealRow(row);
}

// ── Deal CRUD Endpoints ──────────────────────────────────────────────────────

export const listDeals = api(
  { expose: true, auth: true, method: "GET", path: "/deals" },
  async (req: ListDealsRequest): Promise<PaginatedResponse<Deal>> => {
    const auth = getAuthData()!;
    const { page, limit } = normalizePagination(req);
    const offset = (page - 1) * limit;

    if (req.stage && !VALID_STAGES.includes(req.stage)) {
      throw badRequest(`Invalid stage: ${req.stage}`);
    }
    if (req.platform && !VALID_PLATFORMS.includes(req.platform)) {
      throw badRequest(`Invalid platform: ${req.platform}`);
    }

    // Build query based on filters
    if (req.stage && req.platform && req.brand) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals
        WHERE user_id = ${auth.userID}::uuid
          AND stage = ${req.stage}::deal_stage
          AND platform = ${req.platform}::platform_type
          AND brand_name ILIKE ${'%' + req.brand + '%'}
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals
        WHERE user_id = ${auth.userID}::uuid
          AND stage = ${req.stage}::deal_stage
          AND platform = ${req.platform}::platform_type
          AND brand_name ILIKE ${'%' + req.brand + '%'}
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else if (req.stage && req.platform) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals
        WHERE user_id = ${auth.userID}::uuid AND stage = ${req.stage}::deal_stage AND platform = ${req.platform}::platform_type
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid AND stage = ${req.stage}::deal_stage AND platform = ${req.platform}::platform_type
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else if (req.stage && req.brand) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals
        WHERE user_id = ${auth.userID}::uuid AND stage = ${req.stage}::deal_stage AND brand_name ILIKE ${'%' + req.brand + '%'}
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid AND stage = ${req.stage}::deal_stage AND brand_name ILIKE ${'%' + req.brand + '%'}
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else if (req.platform && req.brand) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals
        WHERE user_id = ${auth.userID}::uuid AND platform = ${req.platform}::platform_type AND brand_name ILIKE ${'%' + req.brand + '%'}
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid AND platform = ${req.platform}::platform_type AND brand_name ILIKE ${'%' + req.brand + '%'}
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else if (req.stage) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals WHERE user_id = ${auth.userID}::uuid AND stage = ${req.stage}::deal_stage
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid AND stage = ${req.stage}::deal_stage
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else if (req.platform) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals WHERE user_id = ${auth.userID}::uuid AND platform = ${req.platform}::platform_type
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid AND platform = ${req.platform}::platform_type
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else if (req.brand) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals WHERE user_id = ${auth.userID}::uuid AND brand_name ILIKE ${'%' + req.brand + '%'}
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid AND brand_name ILIKE ${'%' + req.brand + '%'}
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    } else {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM deals WHERE user_id = ${auth.userID}::uuid
      `;
      const total = countRow?.total ?? 0;
      const deals: Deal[] = [];
      const rows = DB.query`
        SELECT * FROM deals WHERE user_id = ${auth.userID}::uuid
        ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { deals.push(mapDealRow(row)); }
      return buildPaginatedResponse(deals, total, page, limit);
    }
  }
);

export const getDeal = api(
  { expose: true, auth: true, method: "GET", path: "/deals/:id" },
  async (req: DealIdRequest): Promise<DealWithDetails> => {
    const auth = getAuthData()!;
    const deal = await verifyDealOwnership(req.id, auth.userID);

    const deliverables: Deliverable[] = [];
    const delRows = DB.query`
      SELECT * FROM deal_deliverables WHERE deal_id = ${req.id}::uuid ORDER BY due_date ASC NULLS LAST, created_at ASC
    `;
    for await (const row of delRows) { deliverables.push(mapDeliverableRow(row)); }

    const communications: Communication[] = [];
    const commRows = DB.query`
      SELECT * FROM deal_communications WHERE deal_id = ${req.id}::uuid ORDER BY occurred_at DESC
    `;
    for await (const row of commRows) { communications.push(mapCommunicationRow(row)); }

    return { ...deal, deliverables, communications };
  }
);

export const createDeal = api(
  { expose: true, auth: true, method: "POST", path: "/deals" },
  async (req: CreateDealRequest): Promise<Deal> => {
    const auth = getAuthData()!;

    if (!req.brandName || req.brandName.trim().length === 0) {
      throw badRequest("Brand name is required");
    }
    if (req.platform && !VALID_PLATFORMS.includes(req.platform)) {
      throw badRequest(`Invalid platform: ${req.platform}`);
    }
    if (req.stage && !VALID_STAGES.includes(req.stage)) {
      throw badRequest(`Invalid stage: ${req.stage}`);
    }
    if (req.dealValue !== undefined && req.dealValue < 0) {
      throw badRequest("Deal value cannot be negative");
    }

    const platform = req.platform ?? "other";
    const stage = req.stage ?? "lead";
    const currency = req.currency ?? "USD";

    const row = await DB.queryRow`
      INSERT INTO deals (
        user_id, brand_name, brand_contact_name, brand_contact_email,
        brand_logo_url, platform, stage, deal_value, currency,
        description, contract_url, exclusivity_category,
        exclusivity_start_date, exclusivity_end_date,
        start_date, end_date, notes
      ) VALUES (
        ${auth.userID}::uuid, ${req.brandName.trim()}, ${req.brandContactName ?? null},
        ${req.brandContactEmail ?? null}, ${req.brandLogoUrl ?? null},
        ${platform}::platform_type, ${stage}::deal_stage,
        ${req.dealValue ?? null}, ${currency},
        ${req.description ?? null}, ${req.contractUrl ?? null},
        ${req.exclusivityCategory ?? null},
        ${req.exclusivityStartDate ?? null}::date,
        ${req.exclusivityEndDate ?? null}::date,
        ${req.startDate ?? null}::date,
        ${req.endDate ?? null}::date,
        ${req.notes ?? null}
      )
      RETURNING *
    `;

    if (!row) {
      throw badRequest("Failed to create deal");
    }

    if (req.deliverables && req.deliverables.length > 0) {
      for (const del of req.deliverables) {
        if (!del.title || del.title.trim().length === 0) continue;
        const delType = del.deliverableType ?? "other";
        const delPlatform = del.platform ?? platform;
        await DB.exec`
          INSERT INTO deal_deliverables (deal_id, title, deliverable_type, platform, due_date, notes)
          VALUES (
            ${row.id}::uuid, ${del.title.trim()},
            ${delType}::deliverable_type, ${delPlatform}::platform_type,
            ${del.dueDate ?? null}::date, ${del.notes ?? null}
          )
        `;
      }
    }

    return mapDealRow(row);
  }
);

export const updateDeal = api(
  { expose: true, auth: true, method: "PATCH", path: "/deals/:id" },
  async (req: UpdateDealRequest): Promise<Deal> => {
    const auth = getAuthData()!;
    await verifyDealOwnership(req.id, auth.userID);

    if (req.platform && !VALID_PLATFORMS.includes(req.platform)) {
      throw badRequest(`Invalid platform: ${req.platform}`);
    }
    if (req.dealValue !== undefined && req.dealValue < 0) {
      throw badRequest("Deal value cannot be negative");
    }

    if (req.brandName !== undefined) {
      await DB.exec`UPDATE deals SET brand_name = ${req.brandName.trim()}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.brandContactName !== undefined) {
      await DB.exec`UPDATE deals SET brand_contact_name = ${req.brandContactName}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.brandContactEmail !== undefined) {
      await DB.exec`UPDATE deals SET brand_contact_email = ${req.brandContactEmail}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.brandLogoUrl !== undefined) {
      await DB.exec`UPDATE deals SET brand_logo_url = ${req.brandLogoUrl}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.platform !== undefined) {
      await DB.exec`UPDATE deals SET platform = ${req.platform}::platform_type, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.dealValue !== undefined) {
      await DB.exec`UPDATE deals SET deal_value = ${req.dealValue}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.currency !== undefined) {
      await DB.exec`UPDATE deals SET currency = ${req.currency}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.description !== undefined) {
      await DB.exec`UPDATE deals SET description = ${req.description}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.contractUrl !== undefined) {
      await DB.exec`UPDATE deals SET contract_url = ${req.contractUrl}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.exclusivityCategory !== undefined) {
      await DB.exec`UPDATE deals SET exclusivity_category = ${req.exclusivityCategory}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.exclusivityStartDate !== undefined) {
      await DB.exec`UPDATE deals SET exclusivity_start_date = ${req.exclusivityStartDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.exclusivityEndDate !== undefined) {
      await DB.exec`UPDATE deals SET exclusivity_end_date = ${req.exclusivityEndDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.startDate !== undefined) {
      await DB.exec`UPDATE deals SET start_date = ${req.startDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.endDate !== undefined) {
      await DB.exec`UPDATE deals SET end_date = ${req.endDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }
    if (req.notes !== undefined) {
      await DB.exec`UPDATE deals SET notes = ${req.notes}, updated_at = NOW() WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    }

    const updated = await DB.queryRow`SELECT * FROM deals WHERE id = ${req.id}::uuid`;
    if (!updated) { throw notFound("Deal"); }
    return mapDealRow(updated);
  }
);

export const deleteDeal = api(
  { expose: true, auth: true, method: "DELETE", path: "/deals/:id" },
  async (req: DealIdRequest): Promise<{ success: boolean }> => {
    const auth = getAuthData()!;
    await verifyDealOwnership(req.id, auth.userID);
    await DB.exec`DELETE FROM deals WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    return { success: true };
  }
);

export const transitionStage = api(
  { expose: true, auth: true, method: "POST", path: "/deals/:id/transition" },
  async (req: TransitionStageRequest): Promise<Deal> => {
    const auth = getAuthData()!;
    const deal = await verifyDealOwnership(req.id, auth.userID);

    if (!VALID_STAGES.includes(req.newStage)) {
      throw badRequest(`Invalid stage: ${req.newStage}`);
    }

    const terminalStages: DealStage[] = ["paid", "lost"];
    if (terminalStages.includes(deal.stage) && req.newStage !== "lead") {
      throw badRequest(`Cannot transition from ${deal.stage} to ${req.newStage}. Only reactivation to 'lead' is allowed.`);
    }

    const row = await DB.queryRow`
      UPDATE deals SET stage = ${req.newStage}::deal_stage, updated_at = NOW()
      WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid
      RETURNING *
    `;
    if (!row) { throw notFound("Deal"); }
    return mapDealRow(row);
  }
);

export const getPipelineSummary = api(
  { expose: true, auth: true, method: "GET", path: "/deals/pipeline/summary" },
  async (): Promise<PipelineSummaryResponse> => {
    const auth = getAuthData()!;
    const stages: PipelineStageSummary[] = [];
    let totalDeals = 0;
    let totalValue = 0;

    const rows = DB.query`
      SELECT stage, COUNT(*)::int as count, COALESCE(SUM(deal_value), 0)::float as total_value
      FROM deals WHERE user_id = ${auth.userID}::uuid
      GROUP BY stage ORDER BY stage
    `;

    for await (const row of rows) {
      const summary: PipelineStageSummary = {
        stage: row.stage as DealStage,
        count: row.count,
        totalValue: parseFloat(row.total_value),
      };
      stages.push(summary);
      totalDeals += summary.count;
      totalValue += summary.totalValue;
    }

    return { stages, totalDeals, totalValue };
  }
);

// ── Deliverable Endpoints ────────────────────────────────────────────────────

export const addDeliverable = api(
  { expose: true, auth: true, method: "POST", path: "/deals/:dealId/deliverables" },
  async (req: AddDeliverableRequest): Promise<Deliverable> => {
    const auth = getAuthData()!;
    const deal = await verifyDealOwnership(req.dealId, auth.userID);

    if (!req.title || req.title.trim().length === 0) {
      throw badRequest("Deliverable title is required");
    }
    if (req.deliverableType && !VALID_DELIVERABLE_TYPES.includes(req.deliverableType)) {
      throw badRequest(`Invalid deliverable type: ${req.deliverableType}`);
    }
    if (req.platform && !VALID_PLATFORMS.includes(req.platform)) {
      throw badRequest(`Invalid platform: ${req.platform}`);
    }

    const delType = req.deliverableType ?? "other";
    const delPlatform = req.platform ?? deal.platform;

    const row = await DB.queryRow`
      INSERT INTO deal_deliverables (deal_id, title, deliverable_type, platform, due_date, notes)
      VALUES (
        ${req.dealId}::uuid, ${req.title.trim()},
        ${delType}::deliverable_type, ${delPlatform}::platform_type,
        ${req.dueDate ?? null}::date, ${req.notes ?? null}
      )
      RETURNING *
    `;
    if (!row) { throw badRequest("Failed to create deliverable"); }
    return mapDeliverableRow(row);
  }
);

export const updateDeliverable = api(
  { expose: true, auth: true, method: "PATCH", path: "/deals/:dealId/deliverables/:id" },
  async (req: UpdateDeliverableRequest): Promise<Deliverable> => {
    const auth = getAuthData()!;
    await verifyDealOwnership(req.dealId, auth.userID);

    const existing = await DB.queryRow`
      SELECT * FROM deal_deliverables WHERE id = ${req.id}::uuid AND deal_id = ${req.dealId}::uuid
    `;
    if (!existing) { throw notFound("Deliverable"); }

    if (req.deliverableType && !VALID_DELIVERABLE_TYPES.includes(req.deliverableType)) {
      throw badRequest(`Invalid deliverable type: ${req.deliverableType}`);
    }
    if (req.status && !VALID_DELIVERABLE_STATUSES.includes(req.status)) {
      throw badRequest(`Invalid status: ${req.status}`);
    }
    if (req.platform && !VALID_PLATFORMS.includes(req.platform)) {
      throw badRequest(`Invalid platform: ${req.platform}`);
    }

    if (req.title !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET title = ${req.title.trim()}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.deliverableType !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET deliverable_type = ${req.deliverableType}::deliverable_type, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.status !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET status = ${req.status}::deliverable_status, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.platform !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET platform = ${req.platform}::platform_type, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.dueDate !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET due_date = ${req.dueDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.notes !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET notes = ${req.notes}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.contentUrl !== undefined) {
      await DB.exec`UPDATE deal_deliverables SET content_url = ${req.contentUrl}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }

    const updated = await DB.queryRow`SELECT * FROM deal_deliverables WHERE id = ${req.id}::uuid`;
    if (!updated) { throw notFound("Deliverable"); }
    return mapDeliverableRow(updated);
  }
);

export const deleteDeliverable = api(
  { expose: true, auth: true, method: "DELETE", path: "/deals/:dealId/deliverables/:id" },
  async (req: DeleteDeliverableRequest): Promise<{ success: boolean }> => {
    const auth = getAuthData()!;
    await verifyDealOwnership(req.dealId, auth.userID);

    const existing = await DB.queryRow`
      SELECT id FROM deal_deliverables WHERE id = ${req.id}::uuid AND deal_id = ${req.dealId}::uuid
    `;
    if (!existing) { throw notFound("Deliverable"); }

    await DB.exec`DELETE FROM deal_deliverables WHERE id = ${req.id}::uuid`;
    return { success: true };
  }
);

// ── Communication Endpoints ──────────────────────────────────────────────────

export const addCommunication = api(
  { expose: true, auth: true, method: "POST", path: "/deals/:dealId/communications" },
  async (req: AddCommunicationRequest): Promise<Communication> => {
    const auth = getAuthData()!;
    await verifyDealOwnership(req.dealId, auth.userID);

    if (!req.body || req.body.trim().length === 0) {
      throw badRequest("Communication body is required");
    }
    if (req.commType && !VALID_COMMUNICATION_TYPES.includes(req.commType)) {
      throw badRequest(`Invalid communication type: ${req.commType}`);
    }

    const commType = req.commType ?? "note";
    const occurredAt = req.occurredAt ?? new Date().toISOString();

    const row = await DB.queryRow`
      INSERT INTO deal_communications (deal_id, comm_type, subject, body, contact_name, contact_email, occurred_at)
      VALUES (
        ${req.dealId}::uuid, ${commType}::communication_type,
        ${req.subject ?? null}, ${req.body.trim()},
        ${req.contactName ?? null}, ${req.contactEmail ?? null},
        ${occurredAt}::timestamptz
      )
      RETURNING *
    `;
    if (!row) { throw badRequest("Failed to create communication"); }
    return mapCommunicationRow(row);
  }
);

export const listCommunications = api(
  { expose: true, auth: true, method: "GET", path: "/deals/:dealId/communications" },
  async (req: ListCommunicationsRequest): Promise<PaginatedResponse<Communication>> => {
    const auth = getAuthData()!;
    await verifyDealOwnership(req.dealId, auth.userID);

    const { page, limit } = normalizePagination(req);
    const offset = (page - 1) * limit;

    const countRow = await DB.queryRow`
      SELECT COUNT(*)::int as total FROM deal_communications WHERE deal_id = ${req.dealId}::uuid
    `;
    const total = countRow?.total ?? 0;

    const communications: Communication[] = [];
    const rows = DB.query`
      SELECT * FROM deal_communications WHERE deal_id = ${req.dealId}::uuid
      ORDER BY occurred_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
    for await (const row of rows) { communications.push(mapCommunicationRow(row)); }

    return buildPaginatedResponse(communications, total, page, limit);
  }
);
```

- [ ] **4.3 — Create deals tests**

Create file: `deals/deals.test.ts`

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import {
  createDeal, getDeal, listDeals, updateDeal, deleteDeal,
  transitionStage, getPipelineSummary,
  addDeliverable, updateDeliverable, deleteDeliverable,
  addCommunication, listCommunications,
} from "./deals";

describe("Deals Service", () => {
  let dealId: string;

  it("should create a deal", async () => {
    const result = await createDeal({
      brandName: "Nike",
      brandContactName: "Jane Smith",
      brandContactEmail: "jane@nike.com",
      platform: "youtube",
      dealValue: 5000,
      description: "Sponsored video campaign",
      deliverables: [
        { title: "Main YouTube Video", deliverableType: "video", dueDate: "2026-05-01" },
        { title: "Instagram Story", deliverableType: "story", platform: "instagram" },
      ],
    });

    expect(result.id).toBeDefined();
    expect(result.brandName).toBe("Nike");
    expect(result.platform).toBe("youtube");
    expect(result.stage).toBe("lead");
    expect(result.dealValue).toBe(5000);
    dealId = result.id;
  });

  it("should reject a deal with no brand name", async () => {
    await expect(createDeal({ brandName: "" })).rejects.toThrow();
  });

  it("should get a deal with details", async () => {
    const result = await getDeal({ id: dealId });
    expect(result.id).toBe(dealId);
    expect(result.brandName).toBe("Nike");
    expect(result.deliverables).toHaveLength(2);
    expect(result.communications).toHaveLength(0);
  });

  it("should list deals with pagination", async () => {
    const result = await listDeals({ page: 1, limit: 10 });
    expect(result.data.length).toBeGreaterThanOrEqual(1);
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.page).toBe(1);
  });

  it("should filter deals by stage", async () => {
    const result = await listDeals({ stage: "lead" });
    expect(result.data.every((d) => d.stage === "lead")).toBe(true);
  });

  it("should update a deal", async () => {
    const result = await updateDeal({
      id: dealId,
      dealValue: 7500,
      description: "Updated campaign scope",
    });
    expect(result.dealValue).toBe(7500);
    expect(result.description).toBe("Updated campaign scope");
  });

  it("should transition deal stage", async () => {
    const result = await transitionStage({ id: dealId, newStage: "negotiation" });
    expect(result.stage).toBe("negotiation");
  });

  it("should get pipeline summary", async () => {
    const result = await getPipelineSummary();
    expect(result.stages).toBeDefined();
    expect(result.totalDeals).toBeGreaterThanOrEqual(1);
    expect(result.totalValue).toBeGreaterThan(0);
  });

  it("should delete a deal", async () => {
    const result = await deleteDeal({ id: dealId });
    expect(result.success).toBe(true);
  });
});

describe("Deliverables", () => {
  let dealId: string;
  let deliverableId: string;

  beforeAll(async () => {
    const deal = await createDeal({ brandName: "Adidas", platform: "instagram", dealValue: 3000 });
    dealId = deal.id;
  });

  it("should add a deliverable to a deal", async () => {
    const result = await addDeliverable({
      dealId,
      title: "Instagram Reel",
      deliverableType: "reel",
      platform: "instagram",
      dueDate: "2026-06-01",
    });
    expect(result.id).toBeDefined();
    expect(result.title).toBe("Instagram Reel");
    expect(result.deliverableType).toBe("reel");
    expect(result.status).toBe("pending");
    deliverableId = result.id;
  });

  it("should update a deliverable status", async () => {
    const result = await updateDeliverable({
      dealId,
      id: deliverableId,
      status: "in_progress",
      notes: "Started filming",
    });
    expect(result.status).toBe("in_progress");
    expect(result.notes).toBe("Started filming");
  });

  it("should delete a deliverable", async () => {
    const result = await deleteDeliverable({ dealId, id: deliverableId });
    expect(result.success).toBe(true);
  });
});

describe("Communications", () => {
  let dealId: string;

  beforeAll(async () => {
    const deal = await createDeal({ brandName: "Puma", platform: "youtube" });
    dealId = deal.id;
  });

  it("should add a communication", async () => {
    const result = await addCommunication({
      dealId,
      commType: "email",
      subject: "Initial outreach",
      body: "Hi, we'd love to collaborate on a video.",
      contactName: "Brand Manager",
      contactEmail: "manager@puma.com",
    });
    expect(result.id).toBeDefined();
    expect(result.commType).toBe("email");
    expect(result.subject).toBe("Initial outreach");
  });

  it("should list communications with pagination", async () => {
    const result = await listCommunications({ dealId, page: 1, limit: 10 });
    expect(result.data.length).toBeGreaterThanOrEqual(1);
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  it("should reject a communication with empty body", async () => {
    await expect(addCommunication({ dealId, body: "" })).rejects.toThrow();
  });
});
```

- [ ] **4.4 — Run deals tests**

```bash
encore test ./deals/...
```

Expected output:
```
PASS  deals/deals.test.ts
  Deals Service
    ✓ should create a deal
    ✓ should reject a deal with no brand name
    ✓ should get a deal with details
    ✓ should list deals with pagination
    ✓ should filter deals by stage
    ✓ should update a deal
    ✓ should transition deal stage
    ✓ should get pipeline summary
    ✓ should delete a deal
  Deliverables
    ✓ should add a deliverable to a deal
    ✓ should update a deliverable status
    ✓ should delete a deliverable
  Communications
    ✓ should add a communication
    ✓ should list communications with pagination
    ✓ should reject a communication with empty body
```

- [ ] **4.5 — Commit deals service**

```bash
git add -A
git commit -m "feat: deals service with CRUD, pipeline stages, deliverables, and communications"
```

---

## Task 5: Deals Service — Exclusivity Conflict Detection

**Files to create:**
- `deals/conflicts.ts`
- Add tests to `deals/deals.test.ts`

### Steps

- [ ] **5.1 — Create exclusivity conflict detection**

Create file: `deals/conflicts.ts`

```typescript
import { api } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import DB from "../shared/db";
import { badRequest } from "../shared/errors";

// ── Types ────────────────────────────────────────────────────────────────────

interface CheckExclusivityRequest {
  exclusivityCategory: string;
  startDate: string;
  endDate: string;
  excludeDealId?: string;
}

interface ExclusivityConflict {
  dealId: string;
  brandName: string;
  exclusivityCategory: string;
  exclusivityStartDate: string;
  exclusivityEndDate: string;
  stage: string;
}

interface CheckExclusivityResponse {
  hasConflict: boolean;
  conflicts: ExclusivityConflict[];
}

// ── Endpoint ─────────────────────────────────────────────────────────────────

export const checkExclusivity = api(
  { expose: true, auth: true, method: "POST", path: "/deals/check-exclusivity" },
  async (req: CheckExclusivityRequest): Promise<CheckExclusivityResponse> => {
    const auth = getAuthData()!;

    if (!req.exclusivityCategory || req.exclusivityCategory.trim().length === 0) {
      throw badRequest("Exclusivity category is required");
    }
    if (!req.startDate || !req.endDate) {
      throw badRequest("Start date and end date are required");
    }

    const start = new Date(req.startDate);
    const end = new Date(req.endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw badRequest("Invalid date format. Use YYYY-MM-DD");
    }
    if (start > end) {
      throw badRequest("Start date must be before end date");
    }

    const conflicts: ExclusivityConflict[] = [];

    if (req.excludeDealId) {
      const rows = DB.query`
        SELECT id, brand_name, exclusivity_category, exclusivity_start_date, exclusivity_end_date, stage
        FROM deals
        WHERE user_id = ${auth.userID}::uuid
          AND id != ${req.excludeDealId}::uuid
          AND exclusivity_category = ${req.exclusivityCategory.trim()}
          AND exclusivity_start_date IS NOT NULL
          AND exclusivity_end_date IS NOT NULL
          AND stage NOT IN ('lost', 'paid')
          AND exclusivity_start_date <= ${req.endDate}::date
          AND exclusivity_end_date >= ${req.startDate}::date
      `;
      for await (const row of rows) {
        conflicts.push({
          dealId: row.id,
          brandName: row.brand_name,
          exclusivityCategory: row.exclusivity_category,
          exclusivityStartDate: row.exclusivity_start_date.toISOString().split("T")[0],
          exclusivityEndDate: row.exclusivity_end_date.toISOString().split("T")[0],
          stage: row.stage,
        });
      }
    } else {
      const rows = DB.query`
        SELECT id, brand_name, exclusivity_category, exclusivity_start_date, exclusivity_end_date, stage
        FROM deals
        WHERE user_id = ${auth.userID}::uuid
          AND exclusivity_category = ${req.exclusivityCategory.trim()}
          AND exclusivity_start_date IS NOT NULL
          AND exclusivity_end_date IS NOT NULL
          AND stage NOT IN ('lost', 'paid')
          AND exclusivity_start_date <= ${req.endDate}::date
          AND exclusivity_end_date >= ${req.startDate}::date
      `;
      for await (const row of rows) {
        conflicts.push({
          dealId: row.id,
          brandName: row.brand_name,
          exclusivityCategory: row.exclusivity_category,
          exclusivityStartDate: row.exclusivity_start_date.toISOString().split("T")[0],
          exclusivityEndDate: row.exclusivity_end_date.toISOString().split("T")[0],
          stage: row.stage,
        });
      }
    }

    return { hasConflict: conflicts.length > 0, conflicts };
  }
);
```

- [ ] **5.2 — Add exclusivity tests**

Append to `deals/deals.test.ts`:

```typescript
import { checkExclusivity } from "./conflicts";

describe("Exclusivity Conflict Detection", () => {
  let dealId: string;

  beforeAll(async () => {
    const deal = await createDeal({
      brandName: "Coca-Cola",
      platform: "youtube",
      dealValue: 10000,
      exclusivityCategory: "beverages",
      exclusivityStartDate: "2026-04-01",
      exclusivityEndDate: "2026-06-30",
      stage: "contracted",
    });
    dealId = deal.id;
    await transitionStage({ id: dealId, newStage: "contracted" });
  });

  it("should detect an exclusivity conflict", async () => {
    const result = await checkExclusivity({
      exclusivityCategory: "beverages",
      startDate: "2026-05-01",
      endDate: "2026-07-31",
    });
    expect(result.hasConflict).toBe(true);
    expect(result.conflicts.length).toBeGreaterThanOrEqual(1);
    expect(result.conflicts[0].brandName).toBe("Coca-Cola");
  });

  it("should not detect conflict for different category", async () => {
    const result = await checkExclusivity({
      exclusivityCategory: "electronics",
      startDate: "2026-05-01",
      endDate: "2026-07-31",
    });
    expect(result.hasConflict).toBe(false);
    expect(result.conflicts).toHaveLength(0);
  });

  it("should not detect conflict for non-overlapping dates", async () => {
    const result = await checkExclusivity({
      exclusivityCategory: "beverages",
      startDate: "2026-07-01",
      endDate: "2026-09-30",
    });
    expect(result.hasConflict).toBe(false);
  });

  it("should exclude a specific deal from conflict check", async () => {
    const result = await checkExclusivity({
      exclusivityCategory: "beverages",
      startDate: "2026-05-01",
      endDate: "2026-07-31",
      excludeDealId: dealId,
    });
    expect(result.hasConflict).toBe(false);
  });
});
```

- [ ] **5.3 — Run all deals tests**

```bash
encore test ./deals/...
```

Expected output: all tests pass including exclusivity tests.

- [ ] **5.4 — Commit**

```bash
git add -A
git commit -m "feat: exclusivity conflict detection for deals service"
```

---

## Task 6: Invoices Service

**Files to create:**
- `invoices/encore.service.ts`
- `invoices/invoices.ts`
- `invoices/invoices.test.ts`

### Steps

- [ ] **6.1 — Create the invoices service definition**

Create file: `invoices/encore.service.ts`

```typescript
import { Service } from "encore.dev/service";

export default new Service("invoices");
```

- [ ] **6.2 — Create the invoices service implementation**

Create file: `invoices/invoices.ts`

```typescript
import { api } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import DB from "../shared/db";
import { notFound, badRequest } from "../shared/errors";
import {
  PaginatedResponse,
  buildPaginatedResponse,
  normalizePagination,
} from "../shared/types";

// ── Types ────────────────────────────────────────────────────────────────────

export type InvoiceStatus = "draft" | "sent" | "viewed" | "paid" | "overdue" | "cancelled";

export type PaymentMethod = "bank_transfer" | "paypal" | "check" | "crypto" | "other";

export interface Invoice {
  id: string;
  userId: string;
  dealId: string | null;
  invoiceNumber: string;
  brandName: string;
  brandContactEmail: string | null;
  status: InvoiceStatus;
  amount: number;
  currency: string;
  description: string | null;
  issueDate: string;
  dueDate: string;
  paidDate: string | null;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  notes: string | null;
  reminderCount: number;
  lastReminderAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ListInvoicesRequest {
  page?: number;
  limit?: number;
  status?: InvoiceStatus;
  brand?: string;
  startDate?: string;
  endDate?: string;
}

interface CreateInvoiceRequest {
  dealId?: string;
  brandName: string;
  brandContactEmail?: string;
  amount: number;
  currency?: string;
  description?: string;
  issueDate?: string;
  dueDate: string;
  notes?: string;
}

interface UpdateInvoiceRequest {
  id: string;
  brandName?: string;
  brandContactEmail?: string;
  amount?: number;
  currency?: string;
  description?: string;
  issueDate?: string;
  dueDate?: string;
  notes?: string;
}

interface InvoiceIdRequest {
  id: string;
}

interface MarkPaidRequest {
  id: string;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  paidDate?: string;
}

interface InvoiceSummaryResponse {
  totalOutstanding: number;
  totalOverdue: number;
  paidThisMonth: number;
  avgDaysToPayment: number;
  invoiceCount: number;
}

interface NextInvoiceNumberResponse {
  invoiceNumber: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const VALID_STATUSES: InvoiceStatus[] = ["draft", "sent", "viewed", "paid", "overdue", "cancelled"];
const VALID_PAYMENT_METHODS: PaymentMethod[] = ["bank_transfer", "paypal", "check", "crypto", "other"];

// ── Helpers ──────────────────────────────────────────────────────────────────

function mapInvoiceRow(row: any): Invoice {
  return {
    id: row.id,
    userId: row.user_id,
    dealId: row.deal_id,
    invoiceNumber: row.invoice_number,
    brandName: row.brand_name,
    brandContactEmail: row.brand_contact_email,
    status: row.status,
    amount: parseFloat(row.amount),
    currency: row.currency,
    description: row.description,
    issueDate: row.issue_date?.toISOString().split("T")[0] ?? null,
    dueDate: row.due_date?.toISOString().split("T")[0] ?? null,
    paidDate: row.paid_date?.toISOString().split("T")[0] ?? null,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    notes: row.notes,
    reminderCount: row.reminder_count,
    lastReminderAt: row.last_reminder_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function generateInvoiceNumber(userId: string): Promise<string> {
  const year = new Date().getFullYear();
  const countRow = await DB.queryRow`
    SELECT COUNT(*)::int as count FROM invoices
    WHERE user_id = ${userId}::uuid
      AND invoice_number LIKE ${'INV-' + year + '-%'}
  `;
  const nextNum = (countRow?.count ?? 0) + 1;
  return `INV-${year}-${String(nextNum).padStart(3, "0")}`;
}

async function verifyInvoiceOwnership(invoiceId: string, userId: string): Promise<Invoice> {
  const row = await DB.queryRow`
    SELECT * FROM invoices WHERE id = ${invoiceId}::uuid AND user_id = ${userId}::uuid
  `;
  if (!row) {
    throw notFound("Invoice");
  }
  return mapInvoiceRow(row);
}

// ── Endpoints ────────────────────────────────────────────────────────────────

export const listInvoices = api(
  { expose: true, auth: true, method: "GET", path: "/invoices" },
  async (req: ListInvoicesRequest): Promise<PaginatedResponse<Invoice>> => {
    const auth = getAuthData()!;
    const { page, limit } = normalizePagination(req);
    const offset = (page - 1) * limit;

    if (req.status && !VALID_STATUSES.includes(req.status)) {
      throw badRequest(`Invalid status: ${req.status}`);
    }

    if (req.status && req.brand) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM invoices
        WHERE user_id = ${auth.userID}::uuid
          AND status = ${req.status}::invoice_status
          AND brand_name ILIKE ${'%' + req.brand + '%'}
      `;
      const total = countRow?.total ?? 0;
      const invoices: Invoice[] = [];
      const rows = DB.query`
        SELECT * FROM invoices
        WHERE user_id = ${auth.userID}::uuid
          AND status = ${req.status}::invoice_status
          AND brand_name ILIKE ${'%' + req.brand + '%'}
        ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { invoices.push(mapInvoiceRow(row)); }
      return buildPaginatedResponse(invoices, total, page, limit);
    } else if (req.status) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM invoices
        WHERE user_id = ${auth.userID}::uuid AND status = ${req.status}::invoice_status
      `;
      const total = countRow?.total ?? 0;
      const invoices: Invoice[] = [];
      const rows = DB.query`
        SELECT * FROM invoices
        WHERE user_id = ${auth.userID}::uuid AND status = ${req.status}::invoice_status
        ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { invoices.push(mapInvoiceRow(row)); }
      return buildPaginatedResponse(invoices, total, page, limit);
    } else if (req.brand) {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM invoices
        WHERE user_id = ${auth.userID}::uuid AND brand_name ILIKE ${'%' + req.brand + '%'}
      `;
      const total = countRow?.total ?? 0;
      const invoices: Invoice[] = [];
      const rows = DB.query`
        SELECT * FROM invoices
        WHERE user_id = ${auth.userID}::uuid AND brand_name ILIKE ${'%' + req.brand + '%'}
        ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { invoices.push(mapInvoiceRow(row)); }
      return buildPaginatedResponse(invoices, total, page, limit);
    } else {
      const countRow = await DB.queryRow`
        SELECT COUNT(*)::int as total FROM invoices WHERE user_id = ${auth.userID}::uuid
      `;
      const total = countRow?.total ?? 0;
      const invoices: Invoice[] = [];
      const rows = DB.query`
        SELECT * FROM invoices WHERE user_id = ${auth.userID}::uuid
        ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      for await (const row of rows) { invoices.push(mapInvoiceRow(row)); }
      return buildPaginatedResponse(invoices, total, page, limit);
    }
  }
);

export const getInvoice = api(
  { expose: true, auth: true, method: "GET", path: "/invoices/:id" },
  async (req: InvoiceIdRequest): Promise<Invoice> => {
    const auth = getAuthData()!;
    return verifyInvoiceOwnership(req.id, auth.userID);
  }
);

export const createInvoice = api(
  { expose: true, auth: true, method: "POST", path: "/invoices" },
  async (req: CreateInvoiceRequest): Promise<Invoice> => {
    const auth = getAuthData()!;

    if (!req.brandName || req.brandName.trim().length === 0) {
      throw badRequest("Brand name is required");
    }
    if (req.amount === undefined || req.amount <= 0) {
      throw badRequest("Amount must be greater than zero");
    }
    if (!req.dueDate) {
      throw badRequest("Due date is required");
    }

    const dueDate = new Date(req.dueDate);
    if (isNaN(dueDate.getTime())) {
      throw badRequest("Invalid due date format. Use YYYY-MM-DD");
    }

    const invoiceNumber = await generateInvoiceNumber(auth.userID);
    const currency = req.currency ?? "USD";
    const issueDate = req.issueDate ?? new Date().toISOString().split("T")[0];

    const row = await DB.queryRow`
      INSERT INTO invoices (
        user_id, deal_id, invoice_number, brand_name, brand_contact_email,
        amount, currency, description, issue_date, due_date, notes
      ) VALUES (
        ${auth.userID}::uuid, ${req.dealId ?? null}::uuid,
        ${invoiceNumber}, ${req.brandName.trim()}, ${req.brandContactEmail ?? null},
        ${req.amount}, ${currency}, ${req.description ?? null},
        ${issueDate}::date, ${req.dueDate}::date, ${req.notes ?? null}
      )
      RETURNING *
    `;

    if (!row) {
      throw badRequest("Failed to create invoice");
    }

    return mapInvoiceRow(row);
  }
);

export const updateInvoice = api(
  { expose: true, auth: true, method: "PATCH", path: "/invoices/:id" },
  async (req: UpdateInvoiceRequest): Promise<Invoice> => {
    const auth = getAuthData()!;
    const invoice = await verifyInvoiceOwnership(req.id, auth.userID);

    if (invoice.status !== "draft") {
      throw badRequest("Only draft invoices can be edited");
    }

    if (req.amount !== undefined && req.amount <= 0) {
      throw badRequest("Amount must be greater than zero");
    }

    if (req.brandName !== undefined) {
      await DB.exec`UPDATE invoices SET brand_name = ${req.brandName.trim()}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.brandContactEmail !== undefined) {
      await DB.exec`UPDATE invoices SET brand_contact_email = ${req.brandContactEmail}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.amount !== undefined) {
      await DB.exec`UPDATE invoices SET amount = ${req.amount}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.currency !== undefined) {
      await DB.exec`UPDATE invoices SET currency = ${req.currency}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.description !== undefined) {
      await DB.exec`UPDATE invoices SET description = ${req.description}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.issueDate !== undefined) {
      await DB.exec`UPDATE invoices SET issue_date = ${req.issueDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.dueDate !== undefined) {
      await DB.exec`UPDATE invoices SET due_date = ${req.dueDate}::date, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }
    if (req.notes !== undefined) {
      await DB.exec`UPDATE invoices SET notes = ${req.notes}, updated_at = NOW() WHERE id = ${req.id}::uuid`;
    }

    const updated = await DB.queryRow`SELECT * FROM invoices WHERE id = ${req.id}::uuid`;
    if (!updated) { throw notFound("Invoice"); }
    return mapInvoiceRow(updated);
  }
);

export const sendInvoice = api(
  { expose: true, auth: true, method: "POST", path: "/invoices/:id/send" },
  async (req: InvoiceIdRequest): Promise<Invoice> => {
    const auth = getAuthData()!;
    const invoice = await verifyInvoiceOwnership(req.id, auth.userID);

    if (invoice.status !== "draft") {
      throw badRequest("Only draft invoices can be sent");
    }

    const row = await DB.queryRow`
      UPDATE invoices SET status = 'sent'::invoice_status, updated_at = NOW()
      WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid
      RETURNING *
    `;
    if (!row) { throw notFound("Invoice"); }
    return mapInvoiceRow(row);
  }
);

export const markPaid = api(
  { expose: true, auth: true, method: "POST", path: "/invoices/:id/mark-paid" },
  async (req: MarkPaidRequest): Promise<Invoice> => {
    const auth = getAuthData()!;
    const invoice = await verifyInvoiceOwnership(req.id, auth.userID);

    if (invoice.status === "paid") {
      throw badRequest("Invoice is already paid");
    }
    if (invoice.status === "cancelled") {
      throw badRequest("Cannot mark a cancelled invoice as paid");
    }

    if (req.paymentMethod && !VALID_PAYMENT_METHODS.includes(req.paymentMethod)) {
      throw badRequest(`Invalid payment method: ${req.paymentMethod}`);
    }

    const paidDate = req.paidDate ?? new Date().toISOString().split("T")[0];
    const paymentMethod = req.paymentMethod ?? null;
    const paymentReference = req.paymentReference ?? null;

    const row = await DB.queryRow`
      UPDATE invoices
      SET status = 'paid'::invoice_status,
          paid_date = ${paidDate}::date,
          payment_method = ${paymentMethod}::payment_method,
          payment_reference = ${paymentReference},
          updated_at = NOW()
      WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid
      RETURNING *
    `;
    if (!row) { throw notFound("Invoice"); }

    // Auto-create income entry
    await DB.exec`
      INSERT INTO income_entries (user_id, invoice_id, deal_id, source, amount, currency, description, received_date, brand_name)
      VALUES (
        ${auth.userID}::uuid, ${req.id}::uuid, ${invoice.dealId}::uuid,
        'brand_deal'::income_source, ${invoice.amount}, ${invoice.currency},
        ${`Payment for invoice ${invoice.invoiceNumber}`},
        ${paidDate}::date, ${invoice.brandName}
      )
    `;

    return mapInvoiceRow(row);
  }
);

export const sendReminder = api(
  { expose: true, auth: true, method: "POST", path: "/invoices/:id/send-reminder" },
  async (req: InvoiceIdRequest): Promise<Invoice> => {
    const auth = getAuthData()!;
    const invoice = await verifyInvoiceOwnership(req.id, auth.userID);

    if (invoice.status === "paid" || invoice.status === "cancelled" || invoice.status === "draft") {
      throw badRequest(`Cannot send a reminder for a ${invoice.status} invoice`);
    }

    const row = await DB.queryRow`
      UPDATE invoices
      SET reminder_count = reminder_count + 1,
          last_reminder_at = NOW(),
          updated_at = NOW()
      WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid
      RETURNING *
    `;
    if (!row) { throw notFound("Invoice"); }
    return mapInvoiceRow(row);
  }
);

export const deleteInvoice = api(
  { expose: true, auth: true, method: "DELETE", path: "/invoices/:id" },
  async (req: InvoiceIdRequest): Promise<{ success: boolean }> => {
    const auth = getAuthData()!;
    const invoice = await verifyInvoiceOwnership(req.id, auth.userID);

    if (invoice.status !== "draft") {
      throw badRequest("Only draft invoices can be deleted");
    }

    await DB.exec`DELETE FROM invoices WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid`;
    return { success: true };
  }
);

export const getNextInvoiceNumber = api(
  { expose: true, auth: true, method: "GET", path: "/invoices/next-number" },
  async (): Promise<NextInvoiceNumberResponse> => {
    const auth = getAuthData()!;
    const invoiceNumber = await generateInvoiceNumber(auth.userID);
    return { invoiceNumber };
  }
);

export const getInvoiceSummary = api(
  { expose: true, auth: true, method: "GET", path: "/invoices/summary" },
  async (): Promise<InvoiceSummaryResponse> => {
    const auth = getAuthData()!;

    // Total outstanding (sent + viewed + overdue)
    const outstandingRow = await DB.queryRow`
      SELECT COALESCE(SUM(amount), 0)::float as total
      FROM invoices
      WHERE user_id = ${auth.userID}::uuid AND status IN ('sent', 'viewed', 'overdue')
    `;

    // Total overdue
    const overdueRow = await DB.queryRow`
      SELECT COALESCE(SUM(amount), 0)::float as total
      FROM invoices
      WHERE user_id = ${auth.userID}::uuid
        AND status IN ('sent', 'viewed', 'overdue')
        AND due_date < CURRENT_DATE
    `;

    // Paid this month
    const paidRow = await DB.queryRow`
      SELECT COALESCE(SUM(amount), 0)::float as total
      FROM invoices
      WHERE user_id = ${auth.userID}::uuid
        AND status = 'paid'
        AND paid_date >= date_trunc('month', CURRENT_DATE)
        AND paid_date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
    `;

    // Average days to payment
    const avgRow = await DB.queryRow`
      SELECT COALESCE(AVG(paid_date - issue_date), 0)::float as avg_days
      FROM invoices
      WHERE user_id = ${auth.userID}::uuid
        AND status = 'paid'
        AND paid_date IS NOT NULL
    `;

    // Total invoice count
    const countRow = await DB.queryRow`
      SELECT COUNT(*)::int as count FROM invoices WHERE user_id = ${auth.userID}::uuid
    `;

    return {
      totalOutstanding: outstandingRow?.total ?? 0,
      totalOverdue: overdueRow?.total ?? 0,
      paidThisMonth: paidRow?.total ?? 0,
      avgDaysToPayment: Math.round(avgRow?.avg_days ?? 0),
      invoiceCount: countRow?.count ?? 0,
    };
  }
);
```

- [ ] **6.3 — Create invoices tests**

Create file: `invoices/invoices.test.ts`

```typescript
import { describe, it, expect } from "vitest";
import {
  createInvoice, getInvoice, listInvoices, updateInvoice,
  sendInvoice, markPaid, sendReminder, deleteInvoice,
  getNextInvoiceNumber, getInvoiceSummary,
} from "./invoices";

describe("Invoices Service", () => {
  let invoiceId: string;
  let invoiceNumber: string;

  it("should get next invoice number", async () => {
    const result = await getNextInvoiceNumber();
    expect(result.invoiceNumber).toMatch(/^INV-\d{4}-\d{3}$/);
  });

  it("should create an invoice", async () => {
    const result = await createInvoice({
      brandName: "Nike",
      brandContactEmail: "billing@nike.com",
      amount: 5000,
      dueDate: "2026-05-01",
      description: "Sponsored video - March campaign",
    });

    expect(result.id).toBeDefined();
    expect(result.invoiceNumber).toMatch(/^INV-\d{4}-\d{3}$/);
    expect(result.brandName).toBe("Nike");
    expect(result.amount).toBe(5000);
    expect(result.status).toBe("draft");
    invoiceId = result.id;
    invoiceNumber = result.invoiceNumber;
  });

  it("should reject invoice with zero amount", async () => {
    await expect(
      createInvoice({ brandName: "Test", amount: 0, dueDate: "2026-05-01" })
    ).rejects.toThrow();
  });

  it("should reject invoice with no due date", async () => {
    await expect(
      createInvoice({ brandName: "Test", amount: 100, dueDate: "" })
    ).rejects.toThrow();
  });

  it("should get an invoice", async () => {
    const result = await getInvoice({ id: invoiceId });
    expect(result.id).toBe(invoiceId);
    expect(result.brandName).toBe("Nike");
  });

  it("should list invoices", async () => {
    const result = await listInvoices({ page: 1, limit: 10 });
    expect(result.data.length).toBeGreaterThanOrEqual(1);
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  it("should update a draft invoice", async () => {
    const result = await updateInvoice({
      id: invoiceId,
      amount: 6000,
      description: "Updated scope",
    });
    expect(result.amount).toBe(6000);
    expect(result.description).toBe("Updated scope");
  });

  it("should send an invoice", async () => {
    const result = await sendInvoice({ id: invoiceId });
    expect(result.status).toBe("sent");
  });

  it("should reject editing a sent invoice", async () => {
    await expect(
      updateInvoice({ id: invoiceId, amount: 7000 })
    ).rejects.toThrow();
  });

  it("should send a reminder", async () => {
    const result = await sendReminder({ id: invoiceId });
    expect(result.reminderCount).toBe(1);
    expect(result.lastReminderAt).toBeDefined();
  });

  it("should mark invoice as paid", async () => {
    const result = await markPaid({
      id: invoiceId,
      paymentMethod: "bank_transfer",
      paymentReference: "TXN-12345",
    });
    expect(result.status).toBe("paid");
    expect(result.paymentMethod).toBe("bank_transfer");
    expect(result.paidDate).toBeDefined();
  });

  it("should reject marking already paid invoice", async () => {
    await expect(markPaid({ id: invoiceId })).rejects.toThrow();
  });

  it("should get invoice summary", async () => {
    const result = await getInvoiceSummary();
    expect(result.invoiceCount).toBeGreaterThanOrEqual(1);
    expect(result.paidThisMonth).toBeGreaterThanOrEqual(0);
  });

  it("should only delete draft invoices", async () => {
    // The invoice is now paid, so delete should fail
    await expect(deleteInvoice({ id: invoiceId })).rejects.toThrow();

    // Create a new draft and delete it
    const draft = await createInvoice({
      brandName: "Temp Brand",
      amount: 100,
      dueDate: "2026-12-31",
    });
    const result = await deleteInvoice({ id: draft.id });
    expect(result.success).toBe(true);
  });
});
```

- [ ] **6.4 — Run invoices tests**

```bash
encore test ./invoices/...
```

Expected output:
```
PASS  invoices/invoices.test.ts
  Invoices Service
    ✓ should get next invoice number
    ✓ should create an invoice
    ✓ should reject invoice with zero amount
    ✓ should reject invoice with no due date
    ✓ should get an invoice
    ✓ should list invoices
    ✓ should update a draft invoice
    ✓ should send an invoice
    ✓ should reject editing a sent invoice
    ✓ should send a reminder
    ✓ should mark invoice as paid
    ✓ should reject marking already paid invoice
    ✓ should get invoice summary
    ✓ should only delete draft invoices
```

- [ ] **6.5 — Commit invoices service**

```bash
git add -A
git commit -m "feat: invoices service with CRUD, send, mark paid, reminders, and summary"
```

---

## Task 7: Media Kit Service

**Files to create:**
- `mediakit/encore.service.ts`
- `mediakit/mediakit.ts`
- `mediakit/mediakit.test.ts`

### Steps

- [ ] **7.1 — Create the media kit service definition**

Create file: `mediakit/encore.service.ts`

```typescript
import { Service } from "encore.dev/service";

export default new Service("mediakit");
```

- [ ] **7.2 — Create the media kit service implementation**

Create file: `mediakit/mediakit.ts`

```typescript
import { api, APIError } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import DB from "../shared/db";
import { notFound, badRequest } from "../shared/errors";
import { PaginatedResponse, buildPaginatedResponse, normalizePagination } from "../shared/types";
import { randomBytes } from "crypto";

// ── Types ────────────────────────────────────────────────────────────────────

export interface RateTier {
  name: string;
  price: number;
  description?: string;
}

export interface PastCollaboration {
  brandName: string;
  platform?: string;
  description?: string;
  date?: string;
  logoUrl?: string;
}

export interface MediaKit {
  id: string;
  userId: string;
  displayName: string;
  tagline: string | null;
  bio: string | null;
  avatarUrl: string | null;
  nicheTags: string[];
  youtubeSubscribers: number | null;
  youtubeAvgViews: number | null;
  instagramFollowers: number | null;
  instagramAvgLikes: number | null;
  tiktokFollowers: number | null;
  tiktokAvgViews: number | null;
  twitterFollowers: number | null;
  podcastDownloads: number | null;
  newsletterSubscribers: number | null;
  otherPlatformStats: Record<string, any>;
  rateCollaboration: number | null;
  rateDedicatedVideo: number | null;
  rateShortForm: number | null;
  rateSocialPost: number | null;
  ratePodcastEpisode: number | null;
  rateNewsletter: number | null;
  rateCustomTiers: RateTier[];
  pastCollaborations: PastCollaboration[];
  shareToken: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MediaKitView {
  id: string;
  mediaKitId: string;
  viewerIp: string | null;
  viewerUserAgent: string | null;
  viewerCompany: string | null;
  viewerEmail: string | null;
  referrer: string | null;
  viewedAt: string;
}

interface CreateMediaKitRequest {
  displayName: string;
  tagline?: string;
  bio?: string;
  avatarUrl?: string;
  nicheTags?: string[];
  youtubeSubscribers?: number;
  youtubeAvgViews?: number;
  instagramFollowers?: number;
  instagramAvgLikes?: number;
  tiktokFollowers?: number;
  tiktokAvgViews?: number;
  twitterFollowers?: number;
  podcastDownloads?: number;
  newsletterSubscribers?: number;
  otherPlatformStats?: Record<string, any>;
  rateCollaboration?: number;
  rateDedicatedVideo?: number;
  rateShortForm?: number;
  rateSocialPost?: number;
  ratePodcastEpisode?: number;
  rateNewsletter?: number;
  rateCustomTiers?: RateTier[];
  pastCollaborations?: PastCollaboration[];
}

interface UpdateMediaKitRequest {
  displayName?: string;
  tagline?: string;
  bio?: string;
  avatarUrl?: string;
  nicheTags?: string[];
  youtubeSubscribers?: number;
  youtubeAvgViews?: number;
  instagramFollowers?: number;
  instagramAvgLikes?: number;
  tiktokFollowers?: number;
  tiktokAvgViews?: number;
  twitterFollowers?: number;
  podcastDownloads?: number;
  newsletterSubscribers?: number;
  otherPlatformStats?: Record<string, any>;
  rateCollaboration?: number;
  rateDedicatedVideo?: number;
  rateShortForm?: number;
  rateSocialPost?: number;
  ratePodcastEpisode?: number;
  rateNewsletter?: number;
  rateCustomTiers?: RateTier[];
  pastCollaborations?: PastCollaboration[];
}

interface ShareTokenRequest {
  shareToken: string;
}

interface TrackViewRequest {
  shareToken: string;
  viewerCompany?: string;
  viewerEmail?: string;
  referrer?: string;
}

interface ListViewsRequest {
  page?: number;
  limit?: number;
}

interface GenerateShareLinkResponse {
  shareToken: string;
  shareUrl: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function mapMediaKitRow(row: any): MediaKit {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    tagline: row.tagline,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    nicheTags: row.niche_tags ?? [],
    youtubeSubscribers: row.youtube_subscribers,
    youtubeAvgViews: row.youtube_avg_views,
    instagramFollowers: row.instagram_followers,
    instagramAvgLikes: row.instagram_avg_likes,
    tiktokFollowers: row.tiktok_followers,
    tiktokAvgViews: row.tiktok_avg_views,
    twitterFollowers: row.twitter_followers,
    podcastDownloads: row.podcast_downloads,
    newsletterSubscribers: row.newsletter_subscribers,
    otherPlatformStats: row.other_platform_stats ?? {},
    rateCollaboration: row.rate_collaboration ? parseFloat(row.rate_collaboration) : null,
    rateDedicatedVideo: row.rate_dedicated_video ? parseFloat(row.rate_dedicated_video) : null,
    rateShortForm: row.rate_short_form ? parseFloat(row.rate_short_form) : null,
    rateSocialPost: row.rate_social_post ? parseFloat(row.rate_social_post) : null,
    ratePodcastEpisode: row.rate_podcast_episode ? parseFloat(row.rate_podcast_episode) : null,
    rateNewsletter: row.rate_newsletter ? parseFloat(row.rate_newsletter) : null,
    rateCustomTiers: row.rate_custom_tiers ?? [],
    pastCollaborations: row.past_collaborations ?? [],
    shareToken: row.share_token,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapViewRow(row: any): MediaKitView {
  return {
    id: row.id,
    mediaKitId: row.media_kit_id,
    viewerIp: row.viewer_ip,
    viewerUserAgent: row.viewer_user_agent,
    viewerCompany: row.viewer_company,
    viewerEmail: row.viewer_email,
    referrer: row.referrer,
    viewedAt: row.viewed_at.toISOString(),
  };
}

// ── Endpoints ────────────────────────────────────────────────────────────────

export const getMediaKit = api(
  { expose: true, auth: true, method: "GET", path: "/mediakit" },
  async (): Promise<MediaKit> => {
    const auth = getAuthData()!;

    const row = await DB.queryRow`
      SELECT * FROM media_kits WHERE user_id = ${auth.userID}::uuid AND is_active = true
    `;
    if (!row) {
      throw notFound("Media kit");
    }
    return mapMediaKitRow(row);
  }
);

export const createMediaKit = api(
  { expose: true, auth: true, method: "POST", path: "/mediakit" },
  async (req: CreateMediaKitRequest): Promise<MediaKit> => {
    const auth = getAuthData()!;

    if (!req.displayName || req.displayName.trim().length === 0) {
      throw badRequest("Display name is required");
    }

    // Check if user already has a media kit
    const existing = await DB.queryRow`
      SELECT id FROM media_kits WHERE user_id = ${auth.userID}::uuid
    `;
    if (existing) {
      throw badRequest("You already have a media kit. Use update instead.");
    }

    const nicheTagsArr = req.nicheTags ?? [];
    const otherStats = JSON.stringify(req.otherPlatformStats ?? {});
    const customTiers = JSON.stringify(req.rateCustomTiers ?? []);
    const pastCollabs = JSON.stringify(req.pastCollaborations ?? []);

    const row = await DB.queryRow`
      INSERT INTO media_kits (
        user_id, display_name, tagline, bio, avatar_url, niche_tags,
        youtube_subscribers, youtube_avg_views,
        instagram_followers, instagram_avg_likes,
        tiktok_followers, tiktok_avg_views,
        twitter_followers, podcast_downloads, newsletter_subscribers,
        other_platform_stats,
        rate_collaboration, rate_dedicated_video, rate_short_form,
        rate_social_post, rate_podcast_episode, rate_newsletter,
        rate_custom_tiers, past_collaborations
      ) VALUES (
        ${auth.userID}::uuid, ${req.displayName.trim()}, ${req.tagline ?? null},
        ${req.bio ?? null}, ${req.avatarUrl ?? null}, ${nicheTagsArr},
        ${req.youtubeSubscribers ?? null}, ${req.youtubeAvgViews ?? null},
        ${req.instagramFollowers ?? null}, ${req.instagramAvgLikes ?? null},
        ${req.tiktokFollowers ?? null}, ${req.tiktokAvgViews ?? null},
        ${req.twitterFollowers ?? null}, ${req.podcastDownloads ?? null},
        ${req.newsletterSubscribers ?? null},
        ${otherStats}::jsonb,
        ${req.rateCollaboration ?? null}, ${req.rateDedicatedVideo ?? null},
        ${req.rateShortForm ?? null}, ${req.rateSocialPost ?? null},
        ${req.ratePodcastEpisode ?? null}, ${req.rateNewsletter ?? null},
        ${customTiers}::jsonb, ${pastCollabs}::jsonb
      )
      RETURNING *
    `;

    if (!row) {
      throw badRequest("Failed to create media kit");
    }
    return mapMediaKitRow(row);
  }
);

export const updateMediaKit = api(
  { expose: true, auth: true, method: "PATCH", path: "/mediakit" },
  async (req: UpdateMediaKitRequest): Promise<MediaKit> => {
    const auth = getAuthData()!;

    const existing = await DB.queryRow`
      SELECT id FROM media_kits WHERE user_id = ${auth.userID}::uuid AND is_active = true
    `;
    if (!existing) {
      throw notFound("Media kit");
    }
    const mkId = existing.id;

    if (req.displayName !== undefined) {
      await DB.exec`UPDATE media_kits SET display_name = ${req.displayName.trim()}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.tagline !== undefined) {
      await DB.exec`UPDATE media_kits SET tagline = ${req.tagline}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.bio !== undefined) {
      await DB.exec`UPDATE media_kits SET bio = ${req.bio}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.avatarUrl !== undefined) {
      await DB.exec`UPDATE media_kits SET avatar_url = ${req.avatarUrl}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.nicheTags !== undefined) {
      await DB.exec`UPDATE media_kits SET niche_tags = ${req.nicheTags}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.youtubeSubscribers !== undefined) {
      await DB.exec`UPDATE media_kits SET youtube_subscribers = ${req.youtubeSubscribers}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.youtubeAvgViews !== undefined) {
      await DB.exec`UPDATE media_kits SET youtube_avg_views = ${req.youtubeAvgViews}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.instagramFollowers !== undefined) {
      await DB.exec`UPDATE media_kits SET instagram_followers = ${req.instagramFollowers}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.instagramAvgLikes !== undefined) {
      await DB.exec`UPDATE media_kits SET instagram_avg_likes = ${req.instagramAvgLikes}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.tiktokFollowers !== undefined) {
      await DB.exec`UPDATE media_kits SET tiktok_followers = ${req.tiktokFollowers}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.tiktokAvgViews !== undefined) {
      await DB.exec`UPDATE media_kits SET tiktok_avg_views = ${req.tiktokAvgViews}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.twitterFollowers !== undefined) {
      await DB.exec`UPDATE media_kits SET twitter_followers = ${req.twitterFollowers}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.podcastDownloads !== undefined) {
      await DB.exec`UPDATE media_kits SET podcast_downloads = ${req.podcastDownloads}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.newsletterSubscribers !== undefined) {
      await DB.exec`UPDATE media_kits SET newsletter_subscribers = ${req.newsletterSubscribers}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.otherPlatformStats !== undefined) {
      const statsJson = JSON.stringify(req.otherPlatformStats);
      await DB.exec`UPDATE media_kits SET other_platform_stats = ${statsJson}::jsonb, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.rateCollaboration !== undefined) {
      await DB.exec`UPDATE media_kits SET rate_collaboration = ${req.rateCollaboration}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.rateDedicatedVideo !== undefined) {
      await DB.exec`UPDATE media_kits SET rate_dedicated_video = ${req.rateDedicatedVideo}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.rateShortForm !== undefined) {
      await DB.exec`UPDATE media_kits SET rate_short_form = ${req.rateShortForm}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.rateSocialPost !== undefined) {
      await DB.exec`UPDATE media_kits SET rate_social_post = ${req.rateSocialPost}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.ratePodcastEpisode !== undefined) {
      await DB.exec`UPDATE media_kits SET rate_podcast_episode = ${req.ratePodcastEpisode}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.rateNewsletter !== undefined) {
      await DB.exec`UPDATE media_kits SET rate_newsletter = ${req.rateNewsletter}, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.rateCustomTiers !== undefined) {
      const tiersJson = JSON.stringify(req.rateCustomTiers);
      await DB.exec`UPDATE media_kits SET rate_custom_tiers = ${tiersJson}::jsonb, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }
    if (req.pastCollaborations !== undefined) {
      const collabsJson = JSON.stringify(req.pastCollaborations);
      await DB.exec`UPDATE media_kits SET past_collaborations = ${collabsJson}::jsonb, updated_at = NOW() WHERE id = ${mkId}::uuid`;
    }

    const updated = await DB.queryRow`SELECT * FROM media_kits WHERE id = ${mkId}::uuid`;
    if (!updated) { throw notFound("Media kit"); }
    return mapMediaKitRow(updated);
  }
);

export const generateShareLink = api(
  { expose: true, auth: true, method: "POST", path: "/mediakit/share" },
  async (): Promise<GenerateShareLinkResponse> => {
    const auth = getAuthData()!;

    const existing = await DB.queryRow`
      SELECT id, share_token FROM media_kits WHERE user_id = ${auth.userID}::uuid AND is_active = true
    `;
    if (!existing) {
      throw notFound("Media kit");
    }

    // Generate a new share token
    const shareToken = randomBytes(24).toString("hex");

    await DB.exec`
      UPDATE media_kits SET share_token = ${shareToken}, updated_at = NOW()
      WHERE id = ${existing.id}::uuid
    `;

    return {
      shareToken,
      shareUrl: `/mediakit/public/${shareToken}`,
    };
  }
);

export const getPublicMediaKit = api(
  { expose: true, auth: false, method: "GET", path: "/mediakit/public/:shareToken" },
  async (req: ShareTokenRequest): Promise<MediaKit> => {
    if (!req.shareToken) {
      throw badRequest("Share token is required");
    }

    const row = await DB.queryRow`
      SELECT * FROM media_kits WHERE share_token = ${req.shareToken} AND is_active = true
    `;
    if (!row) {
      throw notFound("Media kit");
    }
    return mapMediaKitRow(row);
  }
);

export const trackView = api(
  { expose: true, auth: false, method: "POST", path: "/mediakit/public/:shareToken/view" },
  async (req: TrackViewRequest): Promise<{ success: boolean }> => {
    if (!req.shareToken) {
      throw badRequest("Share token is required");
    }

    const mediaKit = await DB.queryRow`
      SELECT id FROM media_kits WHERE share_token = ${req.shareToken} AND is_active = true
    `;
    if (!mediaKit) {
      throw notFound("Media kit");
    }

    await DB.exec`
      INSERT INTO media_kit_views (media_kit_id, viewer_company, viewer_email, referrer)
      VALUES (
        ${mediaKit.id}::uuid,
        ${req.viewerCompany ?? null},
        ${req.viewerEmail ?? null},
        ${req.referrer ?? null}
      )
    `;

    return { success: true };
  }
);

export const listViews = api(
  { expose: true, auth: true, method: "GET", path: "/mediakit/views" },
  async (req: ListViewsRequest): Promise<PaginatedResponse<MediaKitView>> => {
    const auth = getAuthData()!;
    const { page, limit } = normalizePagination(req);
    const offset = (page - 1) * limit;

    const mediaKit = await DB.queryRow`
      SELECT id FROM media_kits WHERE user_id = ${auth.userID}::uuid AND is_active = true
    `;
    if (!mediaKit) {
      throw notFound("Media kit");
    }

    const countRow = await DB.queryRow`
      SELECT COUNT(*)::int as total FROM media_kit_views WHERE media_kit_id = ${mediaKit.id}::uuid
    `;
    const total = countRow?.total ?? 0;

    const views: MediaKitView[] = [];
    const rows = DB.query`
      SELECT * FROM media_kit_views WHERE media_kit_id = ${mediaKit.id}::uuid
      ORDER BY viewed_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
    for await (const row of rows) { views.push(mapViewRow(row)); }

    return buildPaginatedResponse(views, total, page, limit);
  }
);
```

- [ ] **7.3 — Create media kit tests**

Create file: `mediakit/mediakit.test.ts`

```typescript
import { describe, it, expect } from "vitest";
import {
  createMediaKit, getMediaKit, updateMediaKit,
  generateShareLink, getPublicMediaKit, trackView, listViews,
} from "./mediakit";

describe("Media Kit Service", () => {
  let shareToken: string;

  it("should create a media kit", async () => {
    const result = await createMediaKit({
      displayName: "Tech Creator",
      tagline: "Making tech simple",
      bio: "I create tech content for everyday users.",
      nicheTags: ["tech", "reviews", "tutorials"],
      youtubeSubscribers: 150000,
      youtubeAvgViews: 50000,
      instagramFollowers: 25000,
      rateCollaboration: 2000,
      rateDedicatedVideo: 5000,
      rateShortForm: 1500,
      pastCollaborations: [
        { brandName: "Samsung", platform: "youtube", description: "Phone review" },
        { brandName: "Adobe", platform: "youtube", description: "Software tutorial" },
      ],
    });

    expect(result.id).toBeDefined();
    expect(result.displayName).toBe("Tech Creator");
    expect(result.nicheTags).toContain("tech");
    expect(result.youtubeSubscribers).toBe(150000);
    expect(result.rateCollaboration).toBe(2000);
    expect(result.pastCollaborations).toHaveLength(2);
  });

  it("should reject duplicate media kit creation", async () => {
    await expect(
      createMediaKit({ displayName: "Another Kit" })
    ).rejects.toThrow();
  });

  it("should get the current user media kit", async () => {
    const result = await getMediaKit();
    expect(result.displayName).toBe("Tech Creator");
    expect(result.isActive).toBe(true);
  });

  it("should update the media kit", async () => {
    const result = await updateMediaKit({
      tagline: "Tech made easy",
      youtubeSubscribers: 175000,
      rateCustomTiers: [
        { name: "Bundle Deal", price: 8000, description: "Video + 3 IG posts" },
      ],
    });
    expect(result.tagline).toBe("Tech made easy");
    expect(result.youtubeSubscribers).toBe(175000);
    expect(result.rateCustomTiers).toHaveLength(1);
  });

  it("should generate a share link", async () => {
    const result = await generateShareLink();
    expect(result.shareToken).toBeDefined();
    expect(result.shareToken.length).toBeGreaterThan(10);
    expect(result.shareUrl).toContain(result.shareToken);
    shareToken = result.shareToken;
  });

  it("should get public media kit by share token", async () => {
    const result = await getPublicMediaKit({ shareToken });
    expect(result.displayName).toBe("Tech Creator");
    expect(result.youtubeSubscribers).toBe(175000);
  });

  it("should track a view", async () => {
    const result = await trackView({
      shareToken,
      viewerCompany: "Brand Agency Inc",
      viewerEmail: "scout@agency.com",
    });
    expect(result.success).toBe(true);
  });

  it("should list views", async () => {
    const result = await listViews({ page: 1, limit: 10 });
    expect(result.data.length).toBeGreaterThanOrEqual(1);
    expect(result.data[0].viewerCompany).toBe("Brand Agency Inc");
  });

  it("should return 404 for invalid share token", async () => {
    await expect(
      getPublicMediaKit({ shareToken: "invalid-token-xyz" })
    ).rejects.toThrow();
  });
});
```

- [ ] **7.4 — Run media kit tests**

```bash
encore test ./mediakit/...
```

Expected output:
```
PASS  mediakit/mediakit.test.ts
  Media Kit Service
    ✓ should create a media kit
    ✓ should reject duplicate media kit creation
    ✓ should get the current user media kit
    ✓ should update the media kit
    ✓ should generate a share link
    ✓ should get public media kit by share token
    ✓ should track a view
    ✓ should list views
    ✓ should return 404 for invalid share token
```

- [ ] **7.5 — Commit media kit service**

```bash
git add -A
git commit -m "feat: media kit service with create, update, share link, public view, and view tracking"
```

---

## Task 8: Notifications Service (Basic)

**Files to create:**
- `notifications/encore.service.ts`
- `notifications/notifications.ts`
- `notifications/events.ts`
- `notifications/notifications.test.ts`

### Steps

- [ ] **8.1 — Create the notifications service definition**

Create file: `notifications/encore.service.ts`

```typescript
import { Service } from "encore.dev/service";

export default new Service("notifications");
```

- [ ] **8.2 — Create Pub/Sub topic for deal stage changes**

Create file: `notifications/events.ts`

```typescript
import { Topic, Subscription } from "encore.dev/pubsub";

// ── Event Types ──────────────────────────────────────────────────────────────

export interface DealStageChangedEvent {
  userId: string;
  dealId: string;
  brandName: string;
  fromStage: string;
  toStage: string;
  timestamp: string;
}

// ── Topics ───────────────────────────────────────────────────────────────────

export const DealStageChanged = new Topic<DealStageChangedEvent>("deal-stage-changed", {
  deliveryGuarantee: "at-least-once",
});
```

- [ ] **8.3 — Create the notifications service implementation**

Create file: `notifications/notifications.ts`

```typescript
import { api } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { Subscription } from "encore.dev/pubsub";
import DB from "../shared/db";
import { notFound, badRequest } from "../shared/errors";
import {
  PaginatedResponse,
  buildPaginatedResponse,
  normalizePagination,
} from "../shared/types";
import { DealStageChanged, DealStageChangedEvent } from "./events";

// ── Types ────────────────────────────────────────────────────────────────────

export type NotificationType =
  | "deal_stage_changed"
  | "invoice_due_soon"
  | "invoice_overdue"
  | "payment_received"
  | "deliverable_due"
  | "media_kit_viewed"
  | "general";

export interface Notification {
  id: string;
  userId: string;
  notificationType: NotificationType;
  title: string;
  body: string | null;
  resourceType: string | null;
  resourceId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

interface ListNotificationsRequest {
  page?: number;
  limit?: number;
}

interface NotificationIdRequest {
  id: string;
}

interface UnreadCountResponse {
  count: number;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function mapNotificationRow(row: any): Notification {
  return {
    id: row.id,
    userId: row.user_id,
    notificationType: row.notification_type,
    title: row.title,
    body: row.body,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    isRead: row.is_read,
    readAt: row.read_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}

// Internal function to create a notification (called by subscribers, not an API)
export async function createNotification(params: {
  userId: string;
  notificationType: NotificationType;
  title: string;
  body?: string;
  resourceType?: string;
  resourceId?: string;
}): Promise<void> {
  await DB.exec`
    INSERT INTO notifications (user_id, notification_type, title, body, resource_type, resource_id)
    VALUES (
      ${params.userId}::uuid,
      ${params.notificationType}::notification_type,
      ${params.title},
      ${params.body ?? null},
      ${params.resourceType ?? null},
      ${params.resourceId ?? null}::uuid
    )
  `;
}

// ── Pub/Sub Subscriber ───────────────────────────────────────────────────────

const _ = new Subscription(DealStageChanged, "notifications-deal-stage", {
  handler: async (event: DealStageChangedEvent) => {
    const stageLabels: Record<string, string> = {
      lead: "Lead",
      negotiation: "Negotiation",
      contracted: "Contracted",
      in_progress: "In Progress",
      content_review: "Content Review",
      completed: "Completed",
      paid: "Paid",
      lost: "Lost",
    };

    const fromLabel = stageLabels[event.fromStage] ?? event.fromStage;
    const toLabel = stageLabels[event.toStage] ?? event.toStage;

    await createNotification({
      userId: event.userId,
      notificationType: "deal_stage_changed",
      title: `Deal "${event.brandName}" moved to ${toLabel}`,
      body: `Your deal with ${event.brandName} moved from ${fromLabel} to ${toLabel}.`,
      resourceType: "deal",
      resourceId: event.dealId,
    });
  },
});

// ── Endpoints ────────────────────────────────────────────────────────────────

export const listNotifications = api(
  { expose: true, auth: true, method: "GET", path: "/notifications" },
  async (req: ListNotificationsRequest): Promise<PaginatedResponse<Notification>> => {
    const auth = getAuthData()!;
    const { page, limit } = normalizePagination(req);
    const offset = (page - 1) * limit;

    const countRow = await DB.queryRow`
      SELECT COUNT(*)::int as total FROM notifications WHERE user_id = ${auth.userID}::uuid
    `;
    const total = countRow?.total ?? 0;

    const notifications: Notification[] = [];
    const rows = DB.query`
      SELECT * FROM notifications
      WHERE user_id = ${auth.userID}::uuid
      ORDER BY is_read ASC, created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    for await (const row of rows) {
      notifications.push(mapNotificationRow(row));
    }

    return buildPaginatedResponse(notifications, total, page, limit);
  }
);

export const markRead = api(
  { expose: true, auth: true, method: "POST", path: "/notifications/:id/read" },
  async (req: NotificationIdRequest): Promise<Notification> => {
    const auth = getAuthData()!;

    const row = await DB.queryRow`
      UPDATE notifications
      SET is_read = true, read_at = NOW()
      WHERE id = ${req.id}::uuid AND user_id = ${auth.userID}::uuid
      RETURNING *
    `;

    if (!row) {
      throw notFound("Notification");
    }
    return mapNotificationRow(row);
  }
);

export const markAllRead = api(
  { expose: true, auth: true, method: "POST", path: "/notifications/read-all" },
  async (): Promise<{ success: boolean; count: number }> => {
    const auth = getAuthData()!;

    const result = await DB.queryRow`
      WITH updated AS (
        UPDATE notifications
        SET is_read = true, read_at = NOW()
        WHERE user_id = ${auth.userID}::uuid AND is_read = false
        RETURNING id
      )
      SELECT COUNT(*)::int as count FROM updated
    `;

    return { success: true, count: result?.count ?? 0 };
  }
);

export const getUnreadCount = api(
  { expose: true, auth: true, method: "GET", path: "/notifications/unread-count" },
  async (): Promise<UnreadCountResponse> => {
    const auth = getAuthData()!;

    const row = await DB.queryRow`
      SELECT COUNT(*)::int as count FROM notifications
      WHERE user_id = ${auth.userID}::uuid AND is_read = false
    `;

    return { count: row?.count ?? 0 };
  }
);
```

- [ ] **8.4 — Create notifications tests**

Create file: `notifications/notifications.test.ts`

```typescript
import { describe, it, expect } from "vitest";
import {
  listNotifications, markRead, markAllRead, getUnreadCount,
  createNotification,
} from "./notifications";

describe("Notifications Service", () => {
  let notificationId: string;

  it("should create a notification internally", async () => {
    // createNotification is an internal function, not an API
    await createNotification({
      userId: "test-user-id", // This will be the test user's ID from auth context
      notificationType: "general",
      title: "Test notification",
      body: "This is a test notification body.",
    });
    // No error means success
  });

  it("should list notifications", async () => {
    const result = await listNotifications({ page: 1, limit: 10 });
    expect(result.data).toBeDefined();
    expect(result.page).toBe(1);
  });

  it("should get unread count", async () => {
    const result = await getUnreadCount();
    expect(result.count).toBeGreaterThanOrEqual(0);
  });

  it("should mark all as read", async () => {
    const result = await markAllRead();
    expect(result.success).toBe(true);
  });
});
```

- [ ] **8.5 — Run notifications tests**

```bash
encore test ./notifications/...
```

Expected output: all tests pass.

- [ ] **8.6 — Commit notifications service**

```bash
git add -A
git commit -m "feat: notifications service with pub/sub for deal stage changes"
```

---

## Task 9: Next.js Frontend — Project Setup

**Files to create:**
- `frontend/package.json`
- `frontend/tsconfig.json`
- `frontend/next.config.js`
- `frontend/tailwind.config.ts`
- `frontend/postcss.config.js`
- `frontend/app/layout.tsx`
- `frontend/app/globals.css`
- `frontend/lib/encore-client.ts`
- `frontend/lib/auth.tsx`
- `frontend/middleware.ts`
- `frontend/components/layout/Sidebar.tsx`

### Steps

- [ ] **9.1 — Create the Next.js app**

```bash
cd creator-back-office
npx create-next-app@latest frontend --typescript --tailwind --eslint --app --src-dir=false --import-alias="@/*" --use-npm
```

Expected output: Next.js app created successfully.

- [ ] **9.2 — Install additional dependencies**

```bash
cd creator-back-office/frontend
npm install @tanstack/react-query lucide-react date-fns clsx tailwind-merge class-variance-authority
npm install @hello-pangea/dnd
npm install -D @types/node
```

- [ ] **9.3 — Set up shadcn/ui**

```bash
cd creator-back-office/frontend
npx shadcn@latest init -d
npx shadcn@latest add button card input label dialog select badge table tabs toast dropdown-menu sheet separator avatar
```

- [ ] **9.4 — Update Tailwind config with design system colors**

Modify file: `frontend/tailwind.config.ts`

```typescript
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          purple: "#6C5CE7",
          "purple-light": "#A29BFE",
          "purple-dark": "#5A4BD1",
          green: "#00B894",
          "green-light": "#55EFC4",
          amber: "#FDCB6E",
          "amber-light": "#FFEAA7",
          red: "#FF7675",
          "red-dark": "#D63031",
        },
        sidebar: {
          bg: "#1E1E2E",
          hover: "#2D2D44",
          active: "#6C5CE7",
          text: "#CDD6F4",
          "text-muted": "#6C7086",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
```

- [ ] **9.5 — Create the Encore client initialization**

Create file: `frontend/lib/encore-client.ts`

```typescript
import Client from "../__encore/client";

const encoreClient = new Client({
  baseURL: process.env.NEXT_PUBLIC_ENCORE_API_URL || "http://localhost:4000",
  auth: {
    authorization: () => {
      if (typeof window === "undefined") return undefined;
      const token = localStorage.getItem("accessToken");
      return token ? `Bearer ${token}` : undefined;
    },
  },
});

export default encoreClient;
```

> **Note:** The `__encore` directory is auto-generated by Encore when running `encore gen client frontend --lang=typescript`. Run this command after starting the Encore backend at least once.

- [ ] **9.6 — Create the auth context provider**

Create file: `frontend/lib/auth.tsx`

```typescript
"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";

interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  website: string | null;
  timezone: string;
  currency: string;
  createdAt: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = process.env.NEXT_PUBLIC_ENCORE_API_URL || "http://localhost:4000";

async function apiFetch(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("accessToken");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed with status ${res.status}`);
  }
  return res.json();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch("/auth/me");
      setUser(data);
    } catch {
      setUser(null);
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (token) {
      refreshUser().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    setUser(data.user);
    router.push("/dashboard");
  };

  const register = async (email: string, password: string, displayName: string) => {
    const data = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, displayName }),
    });
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    setUser(data.user);
    router.push("/dashboard");
  };

  const logout = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    setUser(null);
    router.push("/login");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
```

- [ ] **9.7 — Create the middleware for route protection**

Create file: `frontend/middleware.ts`

```typescript
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const publicPaths = ["/login", "/register", "/mediakit/public"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths
  if (publicPaths.some((path) => pathname.startsWith(path))) {
    return NextResponse.next();
  }

  // Allow static assets and API routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  // For client-side auth, we handle redirects in the AuthProvider
  // The middleware just lets all requests through for now
  // Client-side protection is handled by the useAuth hook
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

- [ ] **9.8 — Create the root layout**

Create file: `frontend/app/layout.tsx`

```typescript
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import { QueryProvider } from "@/lib/query-provider";
import { Toaster } from "@/components/ui/toaster";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Creator Back Office",
  description: "Manage your brand deals, invoicing, and media kit",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <QueryProvider>
          <AuthProvider>
            {children}
            <Toaster />
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
```

- [ ] **9.9 — Create QueryProvider**

Create file: `frontend/lib/query-provider.tsx`

```typescript
"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
```

- [ ] **9.10 — Create the globals.css**

Create file: `frontend/app/globals.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 262 60% 63%;
    --primary-foreground: 0 0% 100%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --destructive: 0 72% 51%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 262 60% 63%;
    --radius: 0.5rem;
  }
}

@layer base {
  * {
    @apply border-border;
  }
  body {
    @apply bg-background text-foreground;
  }
}
```

- [ ] **9.11 — Create the sidebar navigation**

Create file: `frontend/components/layout/Sidebar.tsx`

```typescript
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import {
  LayoutDashboard,
  Handshake,
  FileText,
  Palette,
  Settings,
  LogOut,
  Bell,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/deals", label: "Deals", icon: Handshake },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/mediakit", label: "Media Kit", icon: Palette },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-screen w-64 flex-col bg-sidebar-bg text-sidebar-text">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2 px-6 border-b border-sidebar-hover">
        <div className="h-8 w-8 rounded-lg bg-brand-purple flex items-center justify-center">
          <span className="text-white font-bold text-sm">CB</span>
        </div>
        <span className="text-lg font-semibold">Creator BO</span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-active text-white"
                  : "text-sidebar-text hover:bg-sidebar-hover"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div className="border-t border-sidebar-hover p-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-brand-purple flex items-center justify-center">
            <span className="text-white text-xs font-medium">
              {user?.displayName?.charAt(0)?.toUpperCase() ?? "U"}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{user?.displayName ?? "User"}</p>
            <p className="text-xs text-sidebar-text-muted truncate">{user?.email ?? ""}</p>
          </div>
          <button
            onClick={logout}
            className="text-sidebar-text-muted hover:text-white transition-colors"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
```

- [ ] **9.12 — Create authenticated layout wrapper**

Create file: `frontend/app/(authenticated)/layout.tsx`

```typescript
"use client";

import { useAuth } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Sidebar } from "@/components/layout/Sidebar";

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-purple border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 ml-64 p-8 bg-gray-50 min-h-screen">
        {children}
      </main>
    </div>
  );
}
```

- [ ] **9.13 — Verify the frontend starts**

```bash
cd creator-back-office/frontend && npm run dev
```

Expected output:
```
  ▲ Next.js 14.x
  - Local:        http://localhost:3000
```

Press Ctrl+C after verifying.

- [ ] **9.14 — Commit frontend setup**

```bash
git add -A
git commit -m "feat: Next.js frontend setup with Tailwind, shadcn/ui, auth context, and sidebar layout"
```

---

## Task 10: Frontend — Auth Pages

**Files to create:**
- `frontend/app/login/page.tsx`
- `frontend/app/register/page.tsx`
- `frontend/app/page.tsx` (root redirect)

### Steps

- [ ] **10.1 — Create the root page redirect**

Create file: `frontend/app/page.tsx`

```typescript
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/dashboard");
}
```

- [ ] **10.2 — Create the login page**

Create file: `frontend/app/login/page.tsx`

```typescript
"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useAuth();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await login(email, password);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Login failed",
        description: error.message || "Invalid email or password",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-xl bg-brand-purple flex items-center justify-center">
            <span className="text-white font-bold text-lg">CB</span>
          </div>
          <CardTitle className="text-2xl">Welcome back</CardTitle>
          <CardDescription>Sign in to your Creator Back Office account</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="creator@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button
              type="submit"
              className="w-full bg-brand-purple hover:bg-brand-purple-dark"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </Button>
            <p className="text-sm text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link href="/register" className="text-brand-purple hover:underline font-medium">
                Sign up
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
```

- [ ] **10.3 — Create the register page**

Create file: `frontend/app/register/page.tsx`

```typescript
"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";

export default function RegisterPage() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { register } = useAuth();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Passwords don't match",
        description: "Please make sure your passwords match.",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      await register(email, password, displayName);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Registration failed",
        description: error.message || "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-xl bg-brand-purple flex items-center justify-center">
            <span className="text-white font-bold text-lg">CB</span>
          </div>
          <CardTitle className="text-2xl">Create your account</CardTitle>
          <CardDescription>Start managing your brand deals and invoices</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="displayName">Display name</Label>
              <Input
                id="displayName"
                type="text"
                placeholder="Your creator name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="creator@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Repeat your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button
              type="submit"
              className="w-full bg-brand-purple hover:bg-brand-purple-dark"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating account..." : "Create account"}
            </Button>
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/login" className="text-brand-purple hover:underline font-medium">
                Sign in
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
```

- [ ] **10.4 — Verify auth pages render**

```bash
cd creator-back-office/frontend && npm run dev
```

Open `http://localhost:3000/login` and `http://localhost:3000/register` in a browser. Both should render styled login/register forms.

- [ ] **10.5 — Commit auth pages**

```bash
git add -A
git commit -m "feat: frontend auth pages with login and registration forms"
```

---

## Task 11: Frontend — Dashboard Page

**Files to create:**
- `frontend/app/(authenticated)/dashboard/page.tsx`
- `frontend/components/dashboard/MetricCard.tsx`
- `frontend/components/dashboard/RecentActivity.tsx`
- `frontend/components/dashboard/QuickActions.tsx`
- `frontend/lib/api.ts`

### Steps

- [ ] **11.1 — Create the API helper**

Create file: `frontend/lib/api.ts`

```typescript
const API_URL = process.env.NEXT_PUBLIC_ENCORE_API_URL || "http://localhost:4000";

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed: ${res.status}`);
  }

  return res.json();
}

export function apiGet<T = any>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: "GET" });
}

export function apiPost<T = any>(path: string, body?: any): Promise<T> {
  return apiFetch<T>(path, {
    method: "POST",
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function apiPatch<T = any>(path: string, body?: any): Promise<T> {
  return apiFetch<T>(path, {
    method: "PATCH",
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function apiDelete<T = any>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: "DELETE" });
}
```

- [ ] **11.2 — Create the MetricCard component**

Create file: `frontend/components/dashboard/MetricCard.tsx`

```typescript
"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  className?: string;
}

export function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendValue,
  className,
}: MetricCardProps) {
  return (
    <Card className={cn("hover:shadow-md transition-shadow", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {subtitle && (
          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
        )}
        {trend && trendValue && (
          <p
            className={cn(
              "text-xs mt-1 font-medium",
              trend === "up" && "text-brand-green",
              trend === "down" && "text-brand-red",
              trend === "neutral" && "text-muted-foreground"
            )}
          >
            {trendValue}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **11.3 — Create the RecentActivity component**

Create file: `frontend/components/dashboard/RecentActivity.tsx`

```typescript
"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bell } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Notification {
  id: string;
  notificationType: string;
  title: string;
  body: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsResponse {
  data: Notification[];
  total: number;
}

export function RecentActivity() {
  const { data, isLoading } = useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: () => apiGet<NotificationsResponse>("/notifications?page=1&limit=5"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Recent Activity
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded bg-muted animate-pulse" />
            ))}
          </div>
        ) : data?.data && data.data.length > 0 ? (
          <div className="space-y-3">
            {data.data.map((notification) => (
              <div
                key={notification.id}
                className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{notification.title}</p>
                  {notification.body && (
                    <p className="text-xs text-muted-foreground truncate">
                      {notification.body}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatDistanceToNow(new Date(notification.createdAt), {
                      addSuffix: true,
                    })}
                  </p>
                </div>
                {!notification.isRead && (
                  <Badge variant="secondary" className="bg-brand-purple/10 text-brand-purple text-xs">
                    New
                  </Badge>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">
            No recent activity
          </p>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **11.4 — Create the QuickActions component**

Create file: `frontend/components/dashboard/QuickActions.tsx`

```typescript
"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Palette, Handshake } from "lucide-react";

export function QuickActions() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Quick Actions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Link href="/deals?new=true" className="block">
          <Button variant="outline" className="w-full justify-start gap-2">
            <Handshake className="h-4 w-4 text-brand-purple" />
            New Deal
          </Button>
        </Link>
        <Link href="/invoices?new=true" className="block">
          <Button variant="outline" className="w-full justify-start gap-2">
            <FileText className="h-4 w-4 text-brand-green" />
            Create Invoice
          </Button>
        </Link>
        <Link href="/mediakit" className="block">
          <Button variant="outline" className="w-full justify-start gap-2">
            <Palette className="h-4 w-4 text-brand-amber" />
            Send Media Kit
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
```

- [ ] **11.5 — Create the dashboard page**

Create file: `frontend/app/(authenticated)/dashboard/page.tsx`

```typescript
"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { apiGet } from "@/lib/api";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { RecentActivity } from "@/components/dashboard/RecentActivity";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { DollarSign, FileText, Handshake, Clock } from "lucide-react";

interface InvoiceSummary {
  totalOutstanding: number;
  totalOverdue: number;
  paidThisMonth: number;
  avgDaysToPayment: number;
  invoiceCount: number;
}

interface PipelineSummary {
  stages: { stage: string; count: number; totalValue: number }[];
  totalDeals: number;
  totalValue: number;
}

export default function DashboardPage() {
  const { user } = useAuth();

  const { data: invoiceSummary } = useQuery({
    queryKey: ["invoices", "summary"],
    queryFn: () => apiGet<InvoiceSummary>("/invoices/summary"),
  });

  const { data: pipelineSummary } = useQuery({
    queryKey: ["deals", "pipeline", "summary"],
    queryFn: () => apiGet<PipelineSummary>("/deals/pipeline/summary"),
  });

  const activeDeals =
    pipelineSummary?.stages
      .filter((s) => !["paid", "lost", "completed"].includes(s.stage))
      .reduce((sum, s) => sum + s.count, 0) ?? 0;

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">
          Welcome back, {user?.displayName ?? "Creator"}
        </h1>
        <p className="text-muted-foreground mt-1">
          Here&apos;s an overview of your business
        </p>
      </div>

      {/* Metric Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Revenue This Month"
          value={formatCurrency(invoiceSummary?.paidThisMonth ?? 0)}
          icon={DollarSign}
          trend="up"
          trendValue="From paid invoices"
        />
        <MetricCard
          title="Outstanding Invoices"
          value={formatCurrency(invoiceSummary?.totalOutstanding ?? 0)}
          subtitle={`${invoiceSummary?.totalOverdue ? formatCurrency(invoiceSummary.totalOverdue) + ' overdue' : 'None overdue'}`}
          icon={FileText}
        />
        <MetricCard
          title="Active Deals"
          value={activeDeals}
          subtitle={`${pipelineSummary?.totalDeals ?? 0} total deals`}
          icon={Handshake}
        />
        <MetricCard
          title="Avg. Days to Payment"
          value={`${invoiceSummary?.avgDaysToPayment ?? 0} days`}
          subtitle="Based on paid invoices"
          icon={Clock}
        />
      </div>

      {/* Activity & Quick Actions */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <RecentActivity />
        </div>
        <div>
          <QuickActions />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **11.6 — Commit dashboard**

```bash
git add -A
git commit -m "feat: dashboard page with metric cards, recent activity, and quick actions"
```

---

## Task 12: Frontend — Deal Pipeline (Kanban)

**Files to create:**
- `frontend/app/(authenticated)/deals/page.tsx`
- `frontend/app/(authenticated)/deals/[id]/page.tsx`
- `frontend/components/deals/PipelineColumn.tsx`
- `frontend/components/deals/DealCard.tsx`
- `frontend/components/deals/DealFilters.tsx`
- `frontend/components/deals/CreateDealDialog.tsx`

### Steps

- [ ] **12.1 — Create the DealCard component**

Create file: `frontend/components/deals/DealCard.tsx`

```typescript
"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar, DollarSign } from "lucide-react";
import { format } from "date-fns";

interface DealCardProps {
  deal: {
    id: string;
    brandName: string;
    dealValue: number | null;
    platform: string;
    endDate: string | null;
    currency: string;
  };
}

const platformColors: Record<string, string> = {
  youtube: "bg-red-100 text-red-700",
  instagram: "bg-pink-100 text-pink-700",
  tiktok: "bg-gray-100 text-gray-700",
  twitter: "bg-blue-100 text-blue-700",
  podcast: "bg-purple-100 text-purple-700",
  blog: "bg-green-100 text-green-700",
  newsletter: "bg-amber-100 text-amber-700",
  other: "bg-gray-100 text-gray-600",
};

export function DealCard({ deal }: DealCardProps) {
  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: deal.currency || "USD",
      minimumFractionDigits: 0,
    }).format(amount);

  return (
    <Link href={`/deals/${deal.id}`}>
      <Card className="cursor-pointer hover:shadow-md transition-shadow border-l-4 border-l-brand-purple">
        <CardContent className="p-3 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-medium text-sm truncate">{deal.brandName}</h4>
            <Badge
              variant="secondary"
              className={platformColors[deal.platform] ?? platformColors.other}
            >
              {deal.platform}
            </Badge>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            {deal.dealValue !== null && (
              <span className="flex items-center gap-1">
                <DollarSign className="h-3 w-3" />
                {formatCurrency(deal.dealValue)}
              </span>
            )}
            {deal.endDate && (
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {format(new Date(deal.endDate), "MMM d")}
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
```

- [ ] **12.2 — Create the PipelineColumn component**

Create file: `frontend/components/deals/PipelineColumn.tsx`

```typescript
"use client";

import { Droppable, Draggable } from "@hello-pangea/dnd";
import { DealCard } from "./DealCard";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Deal {
  id: string;
  brandName: string;
  dealValue: number | null;
  platform: string;
  endDate: string | null;
  currency: string;
  stage: string;
}

interface PipelineColumnProps {
  stage: string;
  label: string;
  deals: Deal[];
  totalValue: number;
}

export function PipelineColumn({ stage, label, deals, totalValue }: PipelineColumnProps) {
  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="flex flex-col w-72 min-w-[18rem] bg-muted/30 rounded-lg">
      {/* Column Header */}
      <div className="p-3 border-b">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">{label}</h3>
          <Badge variant="secondary" className="text-xs">
            {deals.length}
          </Badge>
        </div>
        {totalValue > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {formatCurrency(totalValue)}
          </p>
        )}
      </div>

      {/* Droppable Area */}
      <Droppable droppableId={stage}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={cn(
              "flex-1 p-2 space-y-2 min-h-[200px] overflow-y-auto",
              snapshot.isDraggingOver && "bg-brand-purple/5"
            )}
          >
            {deals.map((deal, index) => (
              <Draggable key={deal.id} draggableId={deal.id} index={index}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    className={cn(
                      snapshot.isDragging && "opacity-80 rotate-2"
                    )}
                  >
                    <DealCard deal={deal} />
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
            {deals.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-8">
                No deals in this stage
              </p>
            )}
          </div>
        )}
      </Droppable>
    </div>
  );
}
```

- [ ] **12.3 — Create the DealFilters component**

Create file: `frontend/components/deals/DealFilters.tsx`

```typescript
"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

interface DealFiltersProps {
  platform: string;
  onPlatformChange: (value: string) => void;
  onClear: () => void;
}

const platforms = [
  { value: "youtube", label: "YouTube" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "twitter", label: "Twitter/X" },
  { value: "podcast", label: "Podcast" },
  { value: "blog", label: "Blog" },
  { value: "newsletter", label: "Newsletter" },
  { value: "other", label: "Other" },
];

export function DealFilters({ platform, onPlatformChange, onClear }: DealFiltersProps) {
  return (
    <div className="flex items-center gap-3">
      <Select value={platform || "all"} onValueChange={(v) => onPlatformChange(v === "all" ? "" : v)}>
        <SelectTrigger className="w-40">
          <SelectValue placeholder="All platforms" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All platforms</SelectItem>
          {platforms.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {platform && (
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X className="h-4 w-4 mr-1" />
          Clear
        </Button>
      )}
    </div>
  );
}
```

- [ ] **12.4 — Create the CreateDealDialog component**

Create file: `frontend/components/deals/CreateDealDialog.tsx`

```typescript
"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiPost } from "@/lib/api";
import { useToast } from "@/components/ui/use-toast";

interface CreateDealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function CreateDealDialog({ open, onOpenChange, onCreated }: CreateDealDialogProps) {
  const [brandName, setBrandName] = useState("");
  const [platform, setPlatform] = useState("youtube");
  const [dealValue, setDealValue] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await apiPost("/deals", {
        brandName,
        platform,
        dealValue: dealValue ? parseFloat(dealValue) : undefined,
        brandContactName: contactName || undefined,
        brandContactEmail: contactEmail || undefined,
        description: description || undefined,
      });

      toast({ title: "Deal created", description: `New deal with ${brandName} added to pipeline.` });
      onCreated();
      onOpenChange(false);
      resetForm();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Failed to create deal",
        description: error.message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setBrandName("");
    setPlatform("youtube");
    setDealValue("");
    setContactName("");
    setContactEmail("");
    setDescription("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Deal</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="brandName">Brand name *</Label>
            <Input
              id="brandName"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g., Nike, Samsung"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Platform</Label>
              <Select value={platform} onValueChange={setPlatform}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="youtube">YouTube</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="tiktok">TikTok</SelectItem>
                  <SelectItem value="twitter">Twitter/X</SelectItem>
                  <SelectItem value="podcast">Podcast</SelectItem>
                  <SelectItem value="blog">Blog</SelectItem>
                  <SelectItem value="newsletter">Newsletter</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dealValue">Deal value ($)</Label>
              <Input
                id="dealValue"
                type="number"
                min="0"
                step="0.01"
                value={dealValue}
                onChange={(e) => setDealValue(e.target.value)}
                placeholder="5000"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="contactName">Contact name</Label>
              <Input
                id="contactName"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Jane Smith"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactEmail">Contact email</Label>
              <Input
                id="contactEmail"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="jane@brand.com"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the deal"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-brand-purple hover:bg-brand-purple-dark"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating..." : "Create Deal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **12.5 — Create the deals pipeline page (Kanban)**

Create file: `frontend/app/(authenticated)/deals/page.tsx`

```typescript
"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import { apiGet, apiPost } from "@/lib/api";
import { PipelineColumn } from "@/components/deals/PipelineColumn";
import { DealFilters } from "@/components/deals/DealFilters";
import { CreateDealDialog } from "@/components/deals/CreateDealDialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface Deal {
  id: string;
  brandName: string;
  dealValue: number | null;
  platform: string;
  endDate: string | null;
  currency: string;
  stage: string;
}

interface DealsResponse {
  data: Deal[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const STAGES = [
  { key: "lead", label: "Lead" },
  { key: "negotiation", label: "Negotiation" },
  { key: "contracted", label: "Contracted" },
  { key: "in_progress", label: "In Progress" },
  { key: "content_review", label: "Content Review" },
  { key: "completed", label: "Completed" },
  { key: "paid", label: "Paid" },
];

export default function DealsPage() {
  const [platformFilter, setPlatformFilter] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const queryParams = new URLSearchParams();
  queryParams.set("page", "1");
  queryParams.set("limit", "100");
  if (platformFilter) queryParams.set("platform", platformFilter);

  const { data: dealsData, isLoading } = useQuery({
    queryKey: ["deals", platformFilter],
    queryFn: () => apiGet<DealsResponse>(`/deals?${queryParams.toString()}`),
  });

  const transitionMutation = useMutation({
    mutationFn: ({ id, newStage }: { id: string; newStage: string }) =>
      apiPost(`/deals/${id}/transition`, { newStage }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Failed to move deal",
        description: error.message,
      });
      queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
  });

  const dealsByStage = useMemo(() => {
    const map: Record<string, Deal[]> = {};
    STAGES.forEach((s) => (map[s.key] = []));
    if (dealsData?.data) {
      dealsData.data.forEach((deal) => {
        if (map[deal.stage]) {
          map[deal.stage].push(deal);
        }
      });
    }
    return map;
  }, [dealsData]);

  const stageTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    STAGES.forEach((s) => {
      totals[s.key] = dealsByStage[s.key]?.reduce(
        (sum, d) => sum + (d.dealValue ?? 0),
        0
      ) ?? 0;
    });
    return totals;
  }, [dealsByStage]);

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const { draggableId, destination } = result;
    const newStage = destination.droppableId;

    transitionMutation.mutate({ id: draggableId, newStage });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Deal Pipeline</h1>
          <p className="text-muted-foreground mt-1">
            Drag and drop deals between stages
          </p>
        </div>
        <Button
          className="bg-brand-purple hover:bg-brand-purple-dark"
          onClick={() => setShowCreateDialog(true)}
        >
          <Plus className="h-4 w-4 mr-2" />
          New Deal
        </Button>
      </div>

      {/* Filters */}
      <DealFilters
        platform={platformFilter}
        onPlatformChange={setPlatformFilter}
        onClear={() => setPlatformFilter("")}
      />

      {/* Kanban Board */}
      {isLoading ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.map((s) => (
            <div
              key={s.key}
              className="w-72 min-w-[18rem] h-96 rounded-lg bg-muted/30 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {STAGES.map((stage) => (
              <PipelineColumn
                key={stage.key}
                stage={stage.key}
                label={stage.label}
                deals={dealsByStage[stage.key] ?? []}
                totalValue={stageTotals[stage.key] ?? 0}
              />
            ))}
          </div>
        </DragDropContext>
      )}

      {/* Create Deal Dialog */}
      <CreateDealDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["deals"] })}
      />
    </div>
  );
}
```

- [ ] **12.6 — Create the deal detail page**

Create file: `frontend/app/(authenticated)/deals/[id]/page.tsx`

```typescript
"use client";

import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Calendar, DollarSign, Mail, User, ExternalLink } from "lucide-react";
import { format } from "date-fns";

interface Deliverable {
  id: string;
  title: string;
  deliverableType: string;
  status: string;
  platform: string;
  dueDate: string | null;
}

interface Communication {
  id: string;
  commType: string;
  subject: string | null;
  body: string;
  contactName: string | null;
  occurredAt: string;
}

interface DealDetail {
  id: string;
  brandName: string;
  brandContactName: string | null;
  brandContactEmail: string | null;
  platform: string;
  stage: string;
  dealValue: number | null;
  currency: string;
  description: string | null;
  contractUrl: string | null;
  exclusivityCategory: string | null;
  exclusivityStartDate: string | null;
  exclusivityEndDate: string | null;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
  createdAt: string;
  deliverables: Deliverable[];
  communications: Communication[];
}

const statusColors: Record<string, string> = {
  pending: "bg-gray-100 text-gray-700",
  in_progress: "bg-blue-100 text-blue-700",
  submitted: "bg-amber-100 text-amber-700",
  revision_requested: "bg-red-100 text-red-700",
  approved: "bg-green-100 text-green-700",
  published: "bg-purple-100 text-purple-700",
};

const stageLabels: Record<string, string> = {
  lead: "Lead",
  negotiation: "Negotiation",
  contracted: "Contracted",
  in_progress: "In Progress",
  content_review: "Content Review",
  completed: "Completed",
  paid: "Paid",
  lost: "Lost",
};

export default function DealDetailPage() {
  const params = useParams();
  const router = useRouter();
  const dealId = params.id as string;

  const { data: deal, isLoading } = useQuery({
    queryKey: ["deals", dealId],
    queryFn: () => apiGet<DealDetail>(`/deals/${dealId}`),
    enabled: !!dealId,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-muted animate-pulse rounded" />
        <div className="h-64 bg-muted animate-pulse rounded-lg" />
      </div>
    );
  }

  if (!deal) {
    return <p>Deal not found</p>;
  }

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: deal.currency || "USD",
    }).format(amount);

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Back button and header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.push("/deals")}>
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{deal.brandName}</h1>
          <div className="flex items-center gap-2 mt-2">
            <Badge variant="secondary">{deal.platform}</Badge>
            <Badge className="bg-brand-purple text-white">
              {stageLabels[deal.stage] ?? deal.stage}
            </Badge>
          </div>
        </div>
        {deal.dealValue !== null && (
          <div className="text-right">
            <p className="text-3xl font-bold text-brand-purple">
              {formatCurrency(deal.dealValue)}
            </p>
          </div>
        )}
      </div>

      <Separator />

      {/* Deal Info Grid */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Contact Info</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {deal.brandContactName && (
              <div className="flex items-center gap-2 text-sm">
                <User className="h-4 w-4 text-muted-foreground" />
                {deal.brandContactName}
              </div>
            )}
            {deal.brandContactEmail && (
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                {deal.brandContactEmail}
              </div>
            )}
            {deal.contractUrl && (
              <div className="flex items-center gap-2 text-sm">
                <ExternalLink className="h-4 w-4 text-muted-foreground" />
                <a href={deal.contractUrl} target="_blank" rel="noopener noreferrer" className="text-brand-purple hover:underline">
                  View Contract
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {deal.startDate && (
              <div className="flex items-center gap-2 text-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                Start: {format(new Date(deal.startDate), "MMM d, yyyy")}
              </div>
            )}
            {deal.endDate && (
              <div className="flex items-center gap-2 text-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                End: {format(new Date(deal.endDate), "MMM d, yyyy")}
              </div>
            )}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              Created: {format(new Date(deal.createdAt), "MMM d, yyyy")}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Description */}
      {deal.description && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{deal.description}</p>
          </CardContent>
        </Card>
      )}

      {/* Deliverables */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Deliverables ({deal.deliverables.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {deal.deliverables.length > 0 ? (
            <div className="space-y-3">
              {deal.deliverables.map((del) => (
                <div
                  key={del.id}
                  className="flex items-center justify-between p-3 rounded-lg border"
                >
                  <div>
                    <p className="font-medium text-sm">{del.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className="text-xs">
                        {del.deliverableType}
                      </Badge>
                      {del.dueDate && (
                        <span className="text-xs text-muted-foreground">
                          Due: {format(new Date(del.dueDate), "MMM d")}
                        </span>
                      )}
                    </div>
                  </div>
                  <Badge className={statusColors[del.status] ?? "bg-gray-100"}>
                    {del.status.replace("_", " ")}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              No deliverables yet
            </p>
          )}
        </CardContent>
      </Card>

      {/* Communications */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Communications ({deal.communications.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {deal.communications.length > 0 ? (
            <div className="space-y-4">
              {deal.communications.map((comm) => (
                <div key={comm.id} className="border-l-2 border-brand-purple pl-4 py-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">
                      {comm.commType}
                    </Badge>
                    {comm.subject && (
                      <span className="font-medium text-sm">{comm.subject}</span>
                    )}
                  </div>
                  <p className="text-sm mt-1">{comm.body}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(new Date(comm.occurredAt), "MMM d, yyyy 'at' h:mm a")}
                    {comm.contactName && ` - ${comm.contactName}`}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              No communications logged yet
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **12.7 — Commit deal pipeline**

```bash
git add -A
git commit -m "feat: deal pipeline page with Kanban drag-and-drop, deal detail, and create dialog"
```

---

## Task 13: Frontend — Invoices

**Files to create:**
- `frontend/app/(authenticated)/invoices/page.tsx`
- `frontend/components/invoices/InvoiceSummaryCards.tsx`
- `frontend/components/invoices/InvoiceTable.tsx`
- `frontend/components/invoices/CreateInvoiceDialog.tsx`

### Steps

- [ ] **13.1 — Create the InvoiceSummaryCards component**

Create file: `frontend/components/invoices/InvoiceSummaryCards.tsx`

```typescript
"use client";

import { MetricCard } from "@/components/dashboard/MetricCard";
import { DollarSign, AlertTriangle, CheckCircle, Clock } from "lucide-react";

interface InvoiceSummaryCardsProps {
  totalOutstanding: number;
  totalOverdue: number;
  paidThisMonth: number;
  avgDaysToPayment: number;
}

export function InvoiceSummaryCards({
  totalOutstanding,
  totalOverdue,
  paidThisMonth,
  avgDaysToPayment,
}: InvoiceSummaryCardsProps) {
  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        title="Outstanding"
        value={formatCurrency(totalOutstanding)}
        icon={DollarSign}
      />
      <MetricCard
        title="Overdue"
        value={formatCurrency(totalOverdue)}
        icon={AlertTriangle}
        trend={totalOverdue > 0 ? "down" : "neutral"}
        trendValue={totalOverdue > 0 ? "Action needed" : "All on track"}
      />
      <MetricCard
        title="Paid This Month"
        value={formatCurrency(paidThisMonth)}
        icon={CheckCircle}
        trend="up"
      />
      <MetricCard
        title="Avg. Days to Payment"
        value={`${avgDaysToPayment} days`}
        icon={Clock}
      />
    </div>
  );
}
```

- [ ] **13.2 — Create the InvoiceTable component**

Create file: `frontend/components/invoices/InvoiceTable.tsx`

```typescript
"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Send, CheckCircle, Bell } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface Invoice {
  id: string;
  invoiceNumber: string;
  brandName: string;
  amount: number;
  currency: string;
  dueDate: string;
  status: string;
  reminderCount: number;
}

interface InvoiceTableProps {
  invoices: Invoice[];
  onSend: (id: string) => void;
  onMarkPaid: (id: string) => void;
  onSendReminder: (id: string) => void;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-gray-100 text-gray-700" },
  sent: { label: "Sent", className: "bg-blue-100 text-blue-700" },
  viewed: { label: "Viewed", className: "bg-purple-100 text-purple-700" },
  paid: { label: "Paid", className: "bg-green-100 text-green-700" },
  overdue: { label: "Overdue", className: "bg-red-100 text-red-700" },
  cancelled: { label: "Cancelled", className: "bg-gray-100 text-gray-500" },
};

export function InvoiceTable({ invoices, onSend, onMarkPaid, onSendReminder }: InvoiceTableProps) {
  const formatCurrency = (amount: number, currency: string) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
    }).format(amount);

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice #</TableHead>
            <TableHead>Brand</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Due Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                No invoices found
              </TableCell>
            </TableRow>
          ) : (
            invoices.map((invoice) => {
              const config = statusConfig[invoice.status] ?? statusConfig.draft;
              const isOverdue =
                invoice.status !== "paid" &&
                invoice.status !== "cancelled" &&
                new Date(invoice.dueDate) < new Date();

              return (
                <TableRow key={invoice.id}>
                  <TableCell className="font-mono text-sm">
                    {invoice.invoiceNumber}
                  </TableCell>
                  <TableCell className="font-medium">{invoice.brandName}</TableCell>
                  <TableCell className="text-right font-medium">
                    {formatCurrency(invoice.amount, invoice.currency)}
                  </TableCell>
                  <TableCell>
                    <span className={cn(isOverdue && "text-brand-red font-medium")}>
                      {format(new Date(invoice.dueDate), "MMM d, yyyy")}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge className={config.className}>{config.label}</Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {invoice.status === "draft" && (
                          <DropdownMenuItem onClick={() => onSend(invoice.id)}>
                            <Send className="h-4 w-4 mr-2" />
                            Send Invoice
                          </DropdownMenuItem>
                        )}
                        {invoice.status !== "paid" && invoice.status !== "cancelled" && (
                          <DropdownMenuItem onClick={() => onMarkPaid(invoice.id)}>
                            <CheckCircle className="h-4 w-4 mr-2" />
                            Mark as Paid
                          </DropdownMenuItem>
                        )}
                        {(invoice.status === "sent" || invoice.status === "viewed" || invoice.status === "overdue") && (
                          <DropdownMenuItem onClick={() => onSendReminder(invoice.id)}>
                            <Bell className="h-4 w-4 mr-2" />
                            Send Reminder
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
```

- [ ] **13.3 — Create the CreateInvoiceDialog component**

Create file: `frontend/components/invoices/CreateInvoiceDialog.tsx`

```typescript
"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPost, apiGet } from "@/lib/api";
import { useToast } from "@/components/ui/use-toast";

interface CreateInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function CreateInvoiceDialog({ open, onOpenChange, onCreated }: CreateInvoiceDialogProps) {
  const [brandName, setBrandName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [brandContactEmail, setBrandContactEmail] = useState("");
  const [description, setDescription] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      apiGet<{ invoiceNumber: string }>("/invoices/next-number")
        .then((res) => setInvoiceNumber(res.invoiceNumber))
        .catch(() => setInvoiceNumber(""));
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await apiPost("/invoices", {
        brandName,
        amount: parseFloat(amount),
        dueDate,
        brandContactEmail: brandContactEmail || undefined,
        description: description || undefined,
      });

      toast({ title: "Invoice created", description: `Invoice for ${brandName} has been created as draft.` });
      onCreated();
      onOpenChange(false);
      resetForm();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Failed to create invoice",
        description: error.message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setBrandName("");
    setAmount("");
    setDueDate("");
    setBrandContactEmail("");
    setDescription("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Invoice</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {invoiceNumber && (
            <div className="text-sm text-muted-foreground">
              Invoice number: <span className="font-mono font-medium">{invoiceNumber}</span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="inv-brand">Brand name *</Label>
            <Input
              id="inv-brand"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g., Nike"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="inv-amount">Amount ($) *</Label>
              <Input
                id="inv-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="5000"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inv-due">Due date *</Label>
              <Input
                id="inv-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="inv-email">Brand contact email</Label>
            <Input
              id="inv-email"
              type="email"
              value={brandContactEmail}
              onChange={(e) => setBrandContactEmail(e.target.value)}
              placeholder="billing@brand.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="inv-desc">Description</Label>
            <Input
              id="inv-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Sponsored video - March campaign"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-brand-purple hover:bg-brand-purple-dark"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating..." : "Create Invoice"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **13.4 — Create the invoices page**

Create file: `frontend/app/(authenticated)/invoices/page.tsx`

```typescript
"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { InvoiceSummaryCards } from "@/components/invoices/InvoiceSummaryCards";
import { InvoiceTable } from "@/components/invoices/InvoiceTable";
import { CreateInvoiceDialog } from "@/components/invoices/CreateInvoiceDialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface Invoice {
  id: string;
  invoiceNumber: string;
  brandName: string;
  amount: number;
  currency: string;
  dueDate: string;
  status: string;
  reminderCount: number;
}

interface InvoicesResponse {
  data: Invoice[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface InvoiceSummary {
  totalOutstanding: number;
  totalOverdue: number;
  paidThisMonth: number;
  avgDaysToPayment: number;
  invoiceCount: number;
}

export default function InvoicesPage() {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: invoicesData, isLoading } = useQuery({
    queryKey: ["invoices"],
    queryFn: () => apiGet<InvoicesResponse>("/invoices?page=1&limit=50"),
  });

  const { data: summary } = useQuery({
    queryKey: ["invoices", "summary"],
    queryFn: () => apiGet<InvoiceSummary>("/invoices/summary"),
  });

  const sendMutation = useMutation({
    mutationFn: (id: string) => apiPost(`/invoices/${id}/send`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast({ title: "Invoice sent" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Failed to send", description: error.message });
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: (id: string) => apiPost(`/invoices/${id}/mark-paid`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast({ title: "Invoice marked as paid" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Failed", description: error.message });
    },
  });

  const reminderMutation = useMutation({
    mutationFn: (id: string) => apiPost(`/invoices/${id}/send-reminder`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast({ title: "Reminder sent" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Failed", description: error.message });
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Invoices</h1>
          <p className="text-muted-foreground mt-1">Track payments and manage invoices</p>
        </div>
        <Button
          className="bg-brand-purple hover:bg-brand-purple-dark"
          onClick={() => setShowCreateDialog(true)}
        >
          <Plus className="h-4 w-4 mr-2" />
          Create Invoice
        </Button>
      </div>

      {/* Summary Cards */}
      {summary && (
        <InvoiceSummaryCards
          totalOutstanding={summary.totalOutstanding}
          totalOverdue={summary.totalOverdue}
          paidThisMonth={summary.paidThisMonth}
          avgDaysToPayment={summary.avgDaysToPayment}
        />
      )}

      {/* Invoice Table */}
      {isLoading ? (
        <div className="h-64 rounded-lg bg-muted animate-pulse" />
      ) : (
        <InvoiceTable
          invoices={invoicesData?.data ?? []}
          onSend={(id) => sendMutation.mutate(id)}
          onMarkPaid={(id) => markPaidMutation.mutate(id)}
          onSendReminder={(id) => reminderMutation.mutate(id)}
        />
      )}

      {/* Create Invoice Dialog */}
      <CreateInvoiceDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["invoices"] })}
      />
    </div>
  );
}
```

- [ ] **13.5 — Commit invoices frontend**

```bash
git add -A
git commit -m "feat: invoices frontend with summary cards, table, and create dialog"
```

---

## Task 14: Frontend — Media Kit

**Files to create:**
- `frontend/app/(authenticated)/mediakit/page.tsx`
- `frontend/app/mediakit/public/[token]/page.tsx`
- `frontend/components/mediakit/MediaKitEditor.tsx`
- `frontend/components/mediakit/MediaKitPreview.tsx`
- `frontend/components/mediakit/PlatformStatsForm.tsx`

### Steps

- [ ] **14.1 — Create the PlatformStatsForm component**

Create file: `frontend/components/mediakit/PlatformStatsForm.tsx`

```typescript
"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PlatformStats {
  youtubeSubscribers?: number;
  youtubeAvgViews?: number;
  instagramFollowers?: number;
  instagramAvgLikes?: number;
  tiktokFollowers?: number;
  tiktokAvgViews?: number;
  twitterFollowers?: number;
  podcastDownloads?: number;
  newsletterSubscribers?: number;
}

interface PlatformStatsFormProps {
  stats: PlatformStats;
  onChange: (stats: PlatformStats) => void;
}

export function PlatformStatsForm({ stats, onChange }: PlatformStatsFormProps) {
  const handleChange = (field: keyof PlatformStats, value: string) => {
    onChange({ ...stats, [field]: value ? parseInt(value, 10) : undefined });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Platform Stats</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* YouTube */}
        <div>
          <h4 className="font-medium text-sm mb-2 text-red-600">YouTube</h4>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Subscribers</Label>
              <Input
                type="number"
                min="0"
                value={stats.youtubeSubscribers ?? ""}
                onChange={(e) => handleChange("youtubeSubscribers", e.target.value)}
                placeholder="150000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Avg. Views</Label>
              <Input
                type="number"
                min="0"
                value={stats.youtubeAvgViews ?? ""}
                onChange={(e) => handleChange("youtubeAvgViews", e.target.value)}
                placeholder="50000"
              />
            </div>
          </div>
        </div>

        {/* Instagram */}
        <div>
          <h4 className="font-medium text-sm mb-2 text-pink-600">Instagram</h4>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Followers</Label>
              <Input
                type="number"
                min="0"
                value={stats.instagramFollowers ?? ""}
                onChange={(e) => handleChange("instagramFollowers", e.target.value)}
                placeholder="25000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Avg. Likes</Label>
              <Input
                type="number"
                min="0"
                value={stats.instagramAvgLikes ?? ""}
                onChange={(e) => handleChange("instagramAvgLikes", e.target.value)}
                placeholder="2000"
              />
            </div>
          </div>
        </div>

        {/* TikTok */}
        <div>
          <h4 className="font-medium text-sm mb-2 text-gray-800">TikTok</h4>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Followers</Label>
              <Input
                type="number"
                min="0"
                value={stats.tiktokFollowers ?? ""}
                onChange={(e) => handleChange("tiktokFollowers", e.target.value)}
                placeholder="100000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Avg. Views</Label>
              <Input
                type="number"
                min="0"
                value={stats.tiktokAvgViews ?? ""}
                onChange={(e) => handleChange("tiktokAvgViews", e.target.value)}
                placeholder="75000"
              />
            </div>
          </div>
        </div>

        {/* Other Platforms */}
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Twitter/X Followers</Label>
            <Input
              type="number"
              min="0"
              value={stats.twitterFollowers ?? ""}
              onChange={(e) => handleChange("twitterFollowers", e.target.value)}
              placeholder="10000"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Podcast Downloads</Label>
            <Input
              type="number"
              min="0"
              value={stats.podcastDownloads ?? ""}
              onChange={(e) => handleChange("podcastDownloads", e.target.value)}
              placeholder="5000"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Newsletter Subs</Label>
            <Input
              type="number"
              min="0"
              value={stats.newsletterSubscribers ?? ""}
              onChange={(e) => handleChange("newsletterSubscribers", e.target.value)}
              placeholder="2000"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **14.2 — Create the MediaKitPreview component**

Create file: `frontend/components/mediakit/MediaKitPreview.tsx`

```typescript
"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface MediaKit {
  displayName: string;
  tagline: string | null;
  bio: string | null;
  nicheTags: string[];
  youtubeSubscribers: number | null;
  youtubeAvgViews: number | null;
  instagramFollowers: number | null;
  instagramAvgLikes: number | null;
  tiktokFollowers: number | null;
  tiktokAvgViews: number | null;
  twitterFollowers: number | null;
  podcastDownloads: number | null;
  newsletterSubscribers: number | null;
  rateCollaboration: number | null;
  rateDedicatedVideo: number | null;
  rateShortForm: number | null;
  rateSocialPost: number | null;
  ratePodcastEpisode: number | null;
  rateNewsletter: number | null;
  rateCustomTiers: { name: string; price: number; description?: string }[];
  pastCollaborations: { brandName: string; platform?: string; description?: string }[];
}

interface MediaKitPreviewProps {
  mediaKit: MediaKit;
}

function formatNumber(num: number | null): string {
  if (num === null || num === undefined) return "-";
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toString();
}

function formatCurrency(amount: number | null): string {
  if (amount === null || amount === undefined) return "-";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(amount);
}

export function MediaKitPreview({ mediaKit }: MediaKitPreviewProps) {
  const platformStats = [
    { name: "YouTube", subs: mediaKit.youtubeSubscribers, secondary: mediaKit.youtubeAvgViews, secondaryLabel: "avg views", color: "bg-red-500" },
    { name: "Instagram", subs: mediaKit.instagramFollowers, secondary: mediaKit.instagramAvgLikes, secondaryLabel: "avg likes", color: "bg-pink-500" },
    { name: "TikTok", subs: mediaKit.tiktokFollowers, secondary: mediaKit.tiktokAvgViews, secondaryLabel: "avg views", color: "bg-gray-800" },
    { name: "Twitter/X", subs: mediaKit.twitterFollowers, secondary: null, secondaryLabel: "", color: "bg-blue-500" },
    { name: "Podcast", subs: mediaKit.podcastDownloads, secondary: null, secondaryLabel: "downloads", color: "bg-purple-500" },
    { name: "Newsletter", subs: mediaKit.newsletterSubscribers, secondary: null, secondaryLabel: "", color: "bg-amber-500" },
  ].filter((s) => s.subs !== null && s.subs !== undefined);

  const rates = [
    { name: "Brand Collaboration", price: mediaKit.rateCollaboration },
    { name: "Dedicated Video", price: mediaKit.rateDedicatedVideo },
    { name: "Short-Form Content", price: mediaKit.rateShortForm },
    { name: "Social Post", price: mediaKit.rateSocialPost },
    { name: "Podcast Episode", price: mediaKit.ratePodcastEpisode },
    { name: "Newsletter Feature", price: mediaKit.rateNewsletter },
  ].filter((r) => r.price !== null && r.price !== undefined);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="h-20 w-20 rounded-full bg-brand-purple mx-auto flex items-center justify-center">
          <span className="text-3xl font-bold text-white">
            {mediaKit.displayName.charAt(0).toUpperCase()}
          </span>
        </div>
        <h1 className="text-3xl font-bold">{mediaKit.displayName}</h1>
        {mediaKit.tagline && (
          <p className="text-lg text-muted-foreground">{mediaKit.tagline}</p>
        )}
        {mediaKit.nicheTags.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2 mt-2">
            {mediaKit.nicheTags.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Bio */}
      {mediaKit.bio && (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm leading-relaxed">{mediaKit.bio}</p>
          </CardContent>
        </Card>
      )}

      {/* Platform Stats */}
      {platformStats.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="font-semibold mb-4">Audience Reach</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {platformStats.map((stat) => (
                <div key={stat.name} className="text-center p-3 rounded-lg bg-muted/50">
                  <div className={`h-2 w-8 rounded-full ${stat.color} mx-auto mb-2`} />
                  <p className="text-xs text-muted-foreground">{stat.name}</p>
                  <p className="text-xl font-bold">{formatNumber(stat.subs)}</p>
                  {stat.secondary !== null && (
                    <p className="text-xs text-muted-foreground">
                      {formatNumber(stat.secondary)} {stat.secondaryLabel}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Rate Card */}
      {(rates.length > 0 || mediaKit.rateCustomTiers.length > 0) && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="font-semibold mb-4">Rate Card</h3>
            <div className="space-y-2">
              {rates.map((rate) => (
                <div
                  key={rate.name}
                  className="flex items-center justify-between py-2 border-b last:border-b-0"
                >
                  <span className="text-sm">{rate.name}</span>
                  <span className="font-semibold">{formatCurrency(rate.price)}</span>
                </div>
              ))}
              {mediaKit.rateCustomTiers.map((tier, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-2 border-b last:border-b-0"
                >
                  <div>
                    <span className="text-sm">{tier.name}</span>
                    {tier.description && (
                      <p className="text-xs text-muted-foreground">{tier.description}</p>
                    )}
                  </div>
                  <span className="font-semibold">{formatCurrency(tier.price)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Past Collaborations */}
      {mediaKit.pastCollaborations.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="font-semibold mb-4">Past Collaborations</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {mediaKit.pastCollaborations.map((collab, i) => (
                <div key={i} className="text-center p-3 rounded-lg border">
                  <p className="font-medium text-sm">{collab.brandName}</p>
                  {collab.platform && (
                    <p className="text-xs text-muted-foreground">{collab.platform}</p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
```

- [ ] **14.3 — Create the media kit editor page**

Create file: `frontend/app/(authenticated)/mediakit/page.tsx`

```typescript
"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiPatch } from "@/lib/api";
import { MediaKitPreview } from "@/components/mediakit/MediaKitPreview";
import { PlatformStatsForm } from "@/components/mediakit/PlatformStatsForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { Copy, Eye, Link as LinkIcon, Share2 } from "lucide-react";

interface MediaKit {
  id: string;
  displayName: string;
  tagline: string | null;
  bio: string | null;
  nicheTags: string[];
  youtubeSubscribers: number | null;
  youtubeAvgViews: number | null;
  instagramFollowers: number | null;
  instagramAvgLikes: number | null;
  tiktokFollowers: number | null;
  tiktokAvgViews: number | null;
  twitterFollowers: number | null;
  podcastDownloads: number | null;
  newsletterSubscribers: number | null;
  rateCollaboration: number | null;
  rateDedicatedVideo: number | null;
  rateShortForm: number | null;
  rateSocialPost: number | null;
  ratePodcastEpisode: number | null;
  rateNewsletter: number | null;
  rateCustomTiers: { name: string; price: number; description?: string }[];
  pastCollaborations: { brandName: string; platform?: string; description?: string }[];
  shareToken: string | null;
  isActive: boolean;
}

interface ViewsResponse {
  data: { id: string; viewerCompany: string | null; viewerEmail: string | null; viewedAt: string }[];
  total: number;
}

export default function MediaKitPage() {
  const [activeTab, setActiveTab] = useState("edit");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Form state
  const [displayName, setDisplayName] = useState("");
  const [tagline, setTagline] = useState("");
  const [bio, setBio] = useState("");
  const [nicheTagInput, setNicheTagInput] = useState("");
  const [nicheTags, setNicheTags] = useState<string[]>([]);
  const [platformStats, setPlatformStats] = useState<any>({});
  const [rateCollaboration, setRateCollaboration] = useState("");
  const [rateDedicatedVideo, setRateDedicatedVideo] = useState("");
  const [rateShortForm, setRateShortForm] = useState("");
  const [rateSocialPost, setRateSocialPost] = useState("");

  const { data: mediaKit, isLoading, error } = useQuery({
    queryKey: ["mediakit"],
    queryFn: () => apiGet<MediaKit>("/mediakit"),
    retry: false,
  });

  const { data: views } = useQuery({
    queryKey: ["mediakit", "views"],
    queryFn: () => apiGet<ViewsResponse>("/mediakit/views?page=1&limit=10"),
    enabled: !!mediaKit,
  });

  // Populate form when mediaKit loads
  useEffect(() => {
    if (mediaKit) {
      setDisplayName(mediaKit.displayName);
      setTagline(mediaKit.tagline ?? "");
      setBio(mediaKit.bio ?? "");
      setNicheTags(mediaKit.nicheTags ?? []);
      setPlatformStats({
        youtubeSubscribers: mediaKit.youtubeSubscribers,
        youtubeAvgViews: mediaKit.youtubeAvgViews,
        instagramFollowers: mediaKit.instagramFollowers,
        instagramAvgLikes: mediaKit.instagramAvgLikes,
        tiktokFollowers: mediaKit.tiktokFollowers,
        tiktokAvgViews: mediaKit.tiktokAvgViews,
        twitterFollowers: mediaKit.twitterFollowers,
        podcastDownloads: mediaKit.podcastDownloads,
        newsletterSubscribers: mediaKit.newsletterSubscribers,
      });
      setRateCollaboration(mediaKit.rateCollaboration?.toString() ?? "");
      setRateDedicatedVideo(mediaKit.rateDedicatedVideo?.toString() ?? "");
      setRateShortForm(mediaKit.rateShortForm?.toString() ?? "");
      setRateSocialPost(mediaKit.rateSocialPost?.toString() ?? "");
    }
  }, [mediaKit]);

  const createMutation = useMutation({
    mutationFn: (data: any) => apiPost("/mediakit", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mediakit"] });
      toast({ title: "Media kit created" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Failed", description: error.message });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => apiPatch("/mediakit", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mediakit"] });
      toast({ title: "Media kit updated" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Failed", description: error.message });
    },
  });

  const shareMutation = useMutation({
    mutationFn: () => apiPost<{ shareToken: string; shareUrl: string }>("/mediakit/share"),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["mediakit"] });
      const fullUrl = `${window.location.origin}/mediakit/public/${data.shareToken}`;
      navigator.clipboard.writeText(fullUrl);
      toast({ title: "Share link copied to clipboard", description: fullUrl });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Failed", description: error.message });
    },
  });

  const handleSave = () => {
    const data = {
      displayName,
      tagline: tagline || undefined,
      bio: bio || undefined,
      nicheTags,
      ...platformStats,
      rateCollaboration: rateCollaboration ? parseFloat(rateCollaboration) : undefined,
      rateDedicatedVideo: rateDedicatedVideo ? parseFloat(rateDedicatedVideo) : undefined,
      rateShortForm: rateShortForm ? parseFloat(rateShortForm) : undefined,
      rateSocialPost: rateSocialPost ? parseFloat(rateSocialPost) : undefined,
    };

    if (mediaKit) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const handleAddTag = () => {
    const tag = nicheTagInput.trim().toLowerCase();
    if (tag && !nicheTags.includes(tag)) {
      setNicheTags([...nicheTags, tag]);
      setNicheTagInput("");
    }
  };

  const handleRemoveTag = (tag: string) => {
    setNicheTags(nicheTags.filter((t) => t !== tag));
  };

  const noMediaKit = !isLoading && error;

  // Build preview data
  const previewData = {
    displayName: displayName || "Your Name",
    tagline,
    bio,
    nicheTags,
    rateCollaboration: rateCollaboration ? parseFloat(rateCollaboration) : null,
    rateDedicatedVideo: rateDedicatedVideo ? parseFloat(rateDedicatedVideo) : null,
    rateShortForm: rateShortForm ? parseFloat(rateShortForm) : null,
    rateSocialPost: rateSocialPost ? parseFloat(rateSocialPost) : null,
    ratePodcastEpisode: null,
    rateNewsletter: null,
    rateCustomTiers: mediaKit?.rateCustomTiers ?? [],
    pastCollaborations: mediaKit?.pastCollaborations ?? [],
    ...platformStats,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Media Kit</h1>
          <p className="text-muted-foreground mt-1">
            {noMediaKit ? "Create your media kit to share with brands" : "Edit and share your media kit"}
          </p>
        </div>
        <div className="flex gap-2">
          {mediaKit && (
            <Button
              variant="outline"
              onClick={() => shareMutation.mutate()}
              disabled={shareMutation.isPending}
            >
              <Share2 className="h-4 w-4 mr-2" />
              {shareMutation.isPending ? "Generating..." : "Share Link"}
            </Button>
          )}
          <Button
            className="bg-brand-purple hover:bg-brand-purple-dark"
            onClick={handleSave}
            disabled={createMutation.isPending || updateMutation.isPending}
          >
            {createMutation.isPending || updateMutation.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* Share token display */}
      {mediaKit?.shareToken && (
        <Card className="bg-brand-purple/5 border-brand-purple/20">
          <CardContent className="flex items-center gap-3 py-3">
            <LinkIcon className="h-4 w-4 text-brand-purple" />
            <code className="text-sm flex-1 truncate">
              {typeof window !== "undefined"
                ? `${window.location.origin}/mediakit/public/${mediaKit.shareToken}`
                : `/mediakit/public/${mediaKit.shareToken}`}
            </code>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const url = `${window.location.origin}/mediakit/public/${mediaKit.shareToken}`;
                navigator.clipboard.writeText(url);
                toast({ title: "Copied to clipboard" });
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
            {views && views.total > 0 && (
              <Badge variant="secondary" className="flex items-center gap-1">
                <Eye className="h-3 w-3" />
                {views.total} views
              </Badge>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tabs: Edit / Preview */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="edit">Edit</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
          {views && views.total > 0 && (
            <TabsTrigger value="views">Views ({views.total})</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="edit" className="space-y-4 mt-4">
          {/* Basic Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Basic Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Display Name *</Label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your creator name"
                />
              </div>
              <div className="space-y-2">
                <Label>Tagline</Label>
                <Input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="A short catchy tagline"
                />
              </div>
              <div className="space-y-2">
                <Label>Bio</Label>
                <textarea
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[100px] resize-y"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell brands about yourself..."
                />
              </div>
              <div className="space-y-2">
                <Label>Niche Tags</Label>
                <div className="flex gap-2">
                  <Input
                    value={nicheTagInput}
                    onChange={(e) => setNicheTagInput(e.target.value)}
                    placeholder="e.g., tech, gaming"
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddTag())}
                  />
                  <Button type="button" variant="outline" onClick={handleAddTag}>
                    Add
                  </Button>
                </div>
                {nicheTags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {nicheTags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="cursor-pointer" onClick={() => handleRemoveTag(tag)}>
                        {tag} x
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Platform Stats */}
          <PlatformStatsForm stats={platformStats} onChange={setPlatformStats} />

          {/* Rate Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Rate Card</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs">Brand Collaboration</Label>
                  <Input
                    type="number"
                    min="0"
                    value={rateCollaboration}
                    onChange={(e) => setRateCollaboration(e.target.value)}
                    placeholder="2000"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Dedicated Video</Label>
                  <Input
                    type="number"
                    min="0"
                    value={rateDedicatedVideo}
                    onChange={(e) => setRateDedicatedVideo(e.target.value)}
                    placeholder="5000"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Short-Form Content</Label>
                  <Input
                    type="number"
                    min="0"
                    value={rateShortForm}
                    onChange={(e) => setRateShortForm(e.target.value)}
                    placeholder="1500"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Social Post</Label>
                  <Input
                    type="number"
                    min="0"
                    value={rateSocialPost}
                    onChange={(e) => setRateSocialPost(e.target.value)}
                    placeholder="500"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preview" className="mt-4">
          <MediaKitPreview mediaKit={previewData as any} />
        </TabsContent>

        <TabsContent value="views" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">View History</CardTitle>
            </CardHeader>
            <CardContent>
              {views && views.data.length > 0 ? (
                <div className="space-y-3">
                  {views.data.map((view) => (
                    <div key={view.id} className="flex items-center justify-between p-3 rounded-lg border">
                      <div>
                        <p className="text-sm font-medium">
                          {view.viewerCompany || view.viewerEmail || "Anonymous"}
                        </p>
                        {view.viewerEmail && view.viewerCompany && (
                          <p className="text-xs text-muted-foreground">{view.viewerEmail}</p>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(view.viewedAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No views yet. Share your media kit to start tracking.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
```

- [ ] **14.4 — Create the public media kit page**

Create file: `frontend/app/mediakit/public/[token]/page.tsx`

```typescript
"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MediaKitPreview } from "@/components/mediakit/MediaKitPreview";

const API_URL = process.env.NEXT_PUBLIC_ENCORE_API_URL || "http://localhost:4000";

async function fetchPublicMediaKit(token: string) {
  const res = await fetch(`${API_URL}/mediakit/public/${token}`);
  if (!res.ok) throw new Error("Media kit not found");
  return res.json();
}

async function trackView(token: string) {
  try {
    await fetch(`${API_URL}/mediakit/public/${token}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        referrer: typeof document !== "undefined" ? document.referrer : undefined,
      }),
    });
  } catch {
    // Silently fail - tracking is best effort
  }
}

export default function PublicMediaKitPage() {
  const params = useParams();
  const token = params.token as string;

  const { data: mediaKit, isLoading, error } = useQuery({
    queryKey: ["public-mediakit", token],
    queryFn: () => fetchPublicMediaKit(token),
    enabled: !!token,
  });

  // Track view on mount
  useEffect(() => {
    if (token) {
      trackView(token);
    }
  }, [token]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-purple-500 border-t-transparent" />
      </div>
    );
  }

  if (error || !mediaKit) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Media Kit Not Found</h1>
          <p className="text-gray-500">This media kit link may be expired or invalid.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <MediaKitPreview mediaKit={mediaKit} />
      <div className="text-center mt-12 text-xs text-gray-400">
        Powered by Creator Back Office
      </div>
    </div>
  );
}
```

- [ ] **14.5 — Commit media kit frontend**

```bash
git add -A
git commit -m "feat: media kit editor, preview, public share page, and view tracking UI"
```

---

## Task 15: Integration Testing & Polish

**Files to create/modify:**
- `frontend/components/ui/LoadingSpinner.tsx`
- `frontend/components/ui/EmptyState.tsx`
- Various pages (add loading/error/empty states)

### Steps

- [ ] **15.1 — Create reusable LoadingSpinner component**

Create file: `frontend/components/ui/LoadingSpinner.tsx`

```typescript
import { cn } from "@/lib/utils";

interface LoadingSpinnerProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function LoadingSpinner({ className, size = "md" }: LoadingSpinnerProps) {
  const sizeClasses = {
    sm: "h-4 w-4 border-2",
    md: "h-8 w-8 border-4",
    lg: "h-12 w-12 border-4",
  };

  return (
    <div className={cn("flex items-center justify-center", className)}>
      <div
        className={cn(
          "animate-spin rounded-full border-brand-purple border-t-transparent",
          sizeClasses[size]
        )}
      />
    </div>
  );
}
```

- [ ] **15.2 — Create reusable EmptyState component**

Create file: `frontend/components/ui/EmptyState.tsx`

```typescript
import { type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-12 text-center", className)}>
      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
        <Icon className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <Button
          className="mt-4 bg-brand-purple hover:bg-brand-purple-dark"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
```

- [ ] **15.3 — End-to-end manual test flow**

Start both backend and frontend:

```bash
# Terminal 1 - Backend
cd creator-back-office && encore run

# Terminal 2 - Frontend
cd creator-back-office/frontend && npm run dev
```

Perform the following manual test flow in a browser at `http://localhost:3000`:

1. Navigate to `/register` -- create a new account
2. Verify redirect to `/dashboard` -- see welcome message and empty metrics
3. Navigate to `/deals` -- see empty Kanban board
4. Click "New Deal" -- fill in brand name "Nike", platform YouTube, value $5000 -- submit
5. Verify the deal appears in the "Lead" column
6. Drag the deal to "Negotiation" -- verify it moves
7. Click the deal card -- verify deal detail page loads
8. Navigate to `/invoices` -- see empty invoice list
9. Click "Create Invoice" -- fill in Nike, $5000, due date 30 days out -- submit
10. Verify invoice appears in table with "Draft" status
11. Click "Send Invoice" from the actions menu -- verify status changes to "Sent"
12. Click "Mark as Paid" -- verify status changes to "Paid"
13. Navigate to `/mediakit` -- create a media kit with display name and YouTube stats
14. Click "Save" -- verify media kit saves
15. Click "Share Link" -- verify a link is generated and copied
16. Open the share link in an incognito window -- verify public view loads
17. Go back to `/dashboard` -- verify Revenue This Month shows $5000

Expected: all 17 steps complete without errors.

- [ ] **15.4 — Run all backend tests**

```bash
cd creator-back-office && encore test ./...
```

Expected output: all test suites pass.

- [ ] **15.5 — Run frontend build to catch type errors**

```bash
cd creator-back-office/frontend && npm run build
```

Expected output: build completes without errors.

- [ ] **15.6 — Final commit**

```bash
git add -A
git commit -m "feat: integration testing, loading/empty states, and Phase 1 MVP polish"
```

---

## Summary

Phase 1 MVP delivers the following working features:

| Feature | Backend Endpoints | Frontend Pages |
|---------|------------------|----------------|
| Auth | register, login, refresh, me, updateProfile | /login, /register |
| Deals | CRUD, transition, pipeline summary, deliverables, communications, exclusivity | /deals (Kanban), /deals/[id] |
| Invoices | CRUD, send, mark paid, reminder, summary | /invoices |
| Media Kit | CRUD, share link, public view, track views | /mediakit, /mediakit/public/[token] |
| Notifications | list, mark read, unread count, pub/sub | Used in dashboard activity feed |
| Dashboard | (aggregates from other services) | /dashboard |

**Total files:** ~45 files across backend services, migrations, and frontend components.

**Estimated implementation time:** 8-12 hours for an experienced developer, or 4-6 hours with agentic workers executing tasks in parallel where possible (Tasks 4-8 backend services are semi-parallelizable; Tasks 9-14 frontend are sequential).
