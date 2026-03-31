// ===== Pagination =====
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ===== Auth =====
export interface UserResponse {
  id: string;
  clerkUserId: string;
  agencyId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}

export interface CurrentUserResponse {
  user: UserResponse;
  agency: {
    id: string;
    name: string;
    subscriptionTier: string;
    subscriptionStatus: string;
  };
}

// ===== Agency =====
export interface Agency {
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

export interface UpdateAgencyRequest {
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

export interface AgencyStatsResponse {
  totalClients: number;
  totalPolicies: number;
  totalCertificates: number;
  totalHolders: number;
  certsThisMonth: number;
  monthlyCertLimit: number;
  pendingRequests: number;
  expiringPolicies30Days: number;
}

// ===== Client =====
export interface Client {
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

export interface CreateClientRequest {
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

// ===== Carrier =====
export interface Carrier {
  id: string;
  name: string;
  naicNumber: string | null;
  amBestRating: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
}

// ===== Policy =====
export interface Endorsement {
  type: string;
  description: string;
}

export interface PolicyLimits {
  glEachOccurrence?: number;
  glGeneralAggregate?: number;
  glProductsCompOpAgg?: number;
  glPersonalAdvInjury?: number;
  glDamageRentedPremises?: number;
  glMedicalExpense?: number;
  glClaimsMade?: boolean;
  autoCombinedSingleLimit?: number;
  autoBodilyInjuryPerPerson?: number;
  autoBodilyInjuryPerAccident?: number;
  autoPropertyDamage?: number;
  autoAnyAuto?: boolean;
  autoAllOwned?: boolean;
  autoHired?: boolean;
  autoNonOwned?: boolean;
  wcStatutory?: boolean;
  wcElEachAccident?: number;
  wcElDiseaseEach?: number;
  wcElDiseasePolicy?: number;
  umbrellaEachOccurrence?: number;
  umbrellaAggregate?: number;
  umbrellaRetention?: number;
  umbrellaIsExcess?: boolean;
}

export interface Policy {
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

// ===== AI =====
export interface ClassificationResult {
  type: "coi_request" | "renewal_notice" | "policy_change" | "claim" | "general_inquiry" | "spam" | "other";
  confidence: number;
  reasoning: string;
}

export interface COIRequirements {
  additionalInsured: boolean;
  waiverOfSubrogation: boolean;
  primaryNoncontributory: boolean;
  glPerOccurrence: number | null;
  glAggregate: number | null;
  autoCsl: number | null;
  wcRequired: boolean;
  umbrellaRequired: boolean;
  umbrellaMin: number | null;
  projectDescription: string | null;
  specialInstructions: string | null;
}

export interface COIExtractionResult {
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
  requirements: COIRequirements;
  deadline: string | null;
  confidence: number;
}

// ===== Coverage Gap =====
export interface CoverageGap {
  type: "limit_shortfall" | "missing_endorsement" | "expired_policy" | "missing_coverage";
  policyType: string;
  field: string;
  required: number | boolean | string;
  actual: number | boolean | string | null;
  message: string;
  severity: "critical" | "warning";
}

// ===== Certificate =====
export interface CertificateHolder {
  id: string;
  name: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  email: string | null;
  phone: string | null;
  contactName: string | null;
  defaultRequirements: Record<string, unknown>;
}

export interface PolicySnapshot {
  producer: {
    name: string;
    address: string;
    phone: string | null;
    fax: string | null;
    email: string | null;
  };
  insured: {
    name: string;
    address: string;
  };
  insurers: Array<{
    letter: string;
    name: string;
    naic: string;
  }>;
  coverages: {
    gl?: CoverageSection;
    auto?: CoverageSection;
    wc?: CoverageSection;
    umbrella?: CoverageSection;
  };
  descriptionOfOperations: string;
  certificateHolder: {
    name: string;
    address: string;
  };
  certificateNumber: string;
  issueDate: string;
}

export interface CoverageSection {
  insurerLetter: string;
  policyNumber: string;
  effectiveDate: string;
  expirationDate: string;
  [key: string]: unknown;
}

// ===== Email =====
export interface IncomingEmailEvent {
  emailConnectionId: string;
  agencyId: string;
  messageId: string;
  from: string;
  subject: string;
  body: string;
  htmlBody: string | null;
  receivedAt: string;
  provider: "gmail" | "outlook";
}

export interface CertificateApprovedEvent {
  certificateId: string;
  agencyId: string;
  holderEmail: string;
  clientName: string;
  sendImmediately: boolean;
}

export interface PolicyRenewedEvent {
  policyId: string;
  clientId: string;
  agencyId: string;
  oldExpirationDate: string;
  newExpirationDate: string;
}
