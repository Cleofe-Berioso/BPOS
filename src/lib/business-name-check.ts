import type { ApplicationStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/lib/audit-log";
import {
  BUSINESS_NAME_CHECK_MAX_LENGTH,
  BUSINESS_NAME_CONTACT_BPLO_MESSAGE,
  BUSINESS_NAME_LEVEL_TITLES,
  SIMILAR_NAME_THRESHOLD,
  businessNameExactKey,
  businessNameSimilarity,
  type ApplicantBusinessNameCheckResult,
  type BusinessNameCheckLevel,
  type BusinessNameMatchKind,
} from "@/lib/business-name-check-shared";

/**
 * Automatic business name detection and validation.
 *
 * Server-side source of truth for:
 *  - exact / similar business name matches (records + in-process applications)
 *  - flagged cases, unresolved violations, pending revocation
 *  - unsettled assessments, pending payment settlements, returned requirements
 *  - BPLO verification decisions (stored in the audit log)
 */

export const BUSINESS_NAME_AUDIT_MODULE = "BUSINESS_NAME_CHECK";
export const BUSINESS_NAME_VERIFICATION_ENTITY = "BUSINESS_NAME_VERIFICATION";
export const BUSINESS_NAME_CLEARED_ACTION = "BUSINESS_NAME_CLEARED";
export const BUSINESS_NAME_DUPLICATE_CONFIRMED_ACTION = "BUSINESS_NAME_DUPLICATE_CONFIRMED";

const MAX_MATCHES = 10;
const CANDIDATE_SCAN_LIMIT = 5000;

/** In-process NEW applications that already claim a business name. */
const IN_PROCESS_APPLICATION_STATUSES: ApplicationStatus[] = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "DEPARTMENT_HEAD_REVIEW",
  "DEPARTMENT_HEAD_APPROVED",
  "ASSESSED",
  "APPROVED_FOR_PAYMENT",
  "PAID",
  "FOR_RELEASE",
  "RETURNED_FOR_CORRECTION",
  "REVOCATION_REVIEW",
];

const UNPAID_ASSESSMENT_APP_STATUSES: ApplicationStatus[] = ["ASSESSED", "APPROVED_FOR_PAYMENT"];

export interface BusinessNameIssueFlags {
  flaggedCase: boolean;
  unresolvedViolation: boolean;
  pendingRevocation: boolean;
  unsettledAssessment: boolean;
  pendingSettlement: boolean;
  unresolvedCompliance: boolean;
}

export interface BploFlaggedInspection {
  inspectionId: string;
  status: string;
  complianceCaseStatus: string;
  violationSeverity: string | null;
  deadlineAt: string | null;
  createdAt: string;
}

export interface BploUnsettledAssessment {
  applicationId: string;
  applicationNumber: string;
  applicationStatus: string;
  assessmentNumber: string;
  paymentStatus: string;
  totalAmount: number;
}

export interface BusinessNameMatchDetail {
  source: "BUSINESS_RECORD" | "APPLICATION";
  matchKind: BusinessNameMatchKind;
  similarity: number;
  businessName: string;
  businessRecordId: string | null;
  applicationId: string | null;
  applicationNumber: string | null;
  applicantId: string;
  isOwnRecord: boolean;
  businessStatus: string | null;
  registrationStatus: string;
  flags: BusinessNameIssueFlags;
  hasUnresolvedIssues: boolean;
  flaggedInspections: BploFlaggedInspection[];
  unsettledAssessments: BploUnsettledAssessment[];
  level: BusinessNameCheckLevel;
  reason: string;
}

export interface BploVerificationDecision {
  decision: "CLEARED" | "DUPLICATE_CONFIRMED";
  decidedById: string | null;
  decidedByName: string | null;
  remarks: string | null;
  decidedAt: string;
}

export interface BusinessNameAssessment {
  businessName: string;
  exactKey: string;
  /** Level from matches alone, before applying any BPLO decision. */
  detectedLevel: BusinessNameCheckLevel;
  /** Effective level after applying the latest BPLO decision. */
  level: BusinessNameCheckLevel;
  matches: BusinessNameMatchDetail[];
  bploDecision: BploVerificationDecision | null;
}

export class BusinessNameVerificationRequiredError extends Error {
  field = "businessName" as const;
  assessment: BusinessNameAssessment;

  constructor(assessment: BusinessNameAssessment) {
    super(BUSINESS_NAME_CONTACT_BPLO_MESSAGE);
    this.name = "BusinessNameVerificationRequiredError";
    this.assessment = assessment;
  }
}

function emptyFlags(): BusinessNameIssueFlags {
  return {
    flaggedCase: false,
    unresolvedViolation: false,
    pendingRevocation: false,
    unsettledAssessment: false,
    pendingSettlement: false,
    unresolvedCompliance: false,
  };
}

function hasAnyFlag(flags: BusinessNameIssueFlags): boolean {
  return Object.values(flags).some(Boolean);
}

function maxLevel(a: BusinessNameCheckLevel, b: BusinessNameCheckLevel): BusinessNameCheckLevel {
  const rank: Record<BusinessNameCheckLevel, number> = { GREEN: 0, YELLOW: 1, RED: 2 };
  return rank[a] >= rank[b] ? a : b;
}

export function verificationEntityId(applicantId: string, exactKey: string): string {
  return `${applicantId}:${exactKey}`.slice(0, 190);
}

function recordRegistrationStatus(record: {
  businessStatus: string;
  permitExpirationDate: Date | null;
}): string {
  if (record.businessStatus === "CLOSED") return "Closed";
  if (record.businessStatus === "INACTIVE") return "Registered - Inactive";
  if (record.permitExpirationDate && record.permitExpirationDate.getTime() < Date.now()) {
    return "Registered - Permit Expired";
  }
  if (record.permitExpirationDate) return "Registered - Active Permit";
  return "Registered";
}

/** Inspection filter for unresolved flagged / violation / revocation cases. */
const UNRESOLVED_INSPECTION_WHERE: Prisma.InspectionWhereInput = {
  isSettled: false,
  revocationSettledAt: null,
  NOT: {
    OR: [
      { complianceCaseStatus: "SETTLED" },
      { revocationDecision: "DENIED" },
      { status: { in: ["COMPLIANT", "VERIFIED_COMPLIANT", "REVOCATION_DENIED"] } },
    ],
  },
  OR: [
    { status: { in: ["NON_COMPLIANT", "VERIFIED_NON_COMPLIANT", "REVOCATION_REVIEW", "REVOKED"] } },
    { complianceStatus: "NON_COMPLIANT" },
    {
      complianceCaseStatus: {
        in: ["FLAGGED_UNSETTLED", "EXPIRED_UNSETTLED", "FORCED_CLOSURE_PENDING", "CLOSED_NON_COMPLIANT"],
      },
    },
    { application: { status: { in: ["REVOCATION_REVIEW", "REVOKED"] } } },
  ],
};

type ApplicationIssueRow = {
  businessApplicationId: string;
  applicationNumber: string;
  status: ApplicationStatus;
  feeAssessment: {
    assessmentNumber: string;
    status: string;
    paymentStatus: string;
    totalAmount: Prisma.Decimal;
  } | null;
  paymentReferences: Array<{ paymentReferenceId: string }>;
};

function applyApplicationIssues(
  flags: BusinessNameIssueFlags,
  unsettled: BploUnsettledAssessment[],
  app: ApplicationIssueRow
) {
  if (app.status === "REVOCATION_REVIEW") flags.pendingRevocation = true;
  if (app.status === "RETURNED_FOR_CORRECTION") flags.unresolvedCompliance = true;
  if (app.paymentReferences.length > 0) flags.pendingSettlement = true;

  const fee = app.feeAssessment;
  if (
    fee &&
    fee.status === "GENERATED" &&
    fee.paymentStatus !== "PAID" &&
    UNPAID_ASSESSMENT_APP_STATUSES.includes(app.status)
  ) {
    flags.unsettledAssessment = true;
    unsettled.push({
      applicationId: app.businessApplicationId,
      applicationNumber: app.applicationNumber,
      applicationStatus: app.status,
      assessmentNumber: fee.assessmentNumber,
      paymentStatus: fee.paymentStatus,
      totalAmount: Number(fee.totalAmount),
    });
  }
}

function applyInspectionIssues(
  flags: BusinessNameIssueFlags,
  inspection: {
    status: string;
    complianceStatus: string;
    complianceCaseStatus: string;
    application: { status: ApplicationStatus } | null;
  }
) {
  if (
    inspection.status === "REVOCATION_REVIEW" ||
    inspection.complianceCaseStatus === "FORCED_CLOSURE_PENDING" ||
    inspection.application?.status === "REVOCATION_REVIEW"
  ) {
    flags.pendingRevocation = true;
  }
  if (
    ["FLAGGED_UNSETTLED", "EXPIRED_UNSETTLED", "CLOSED_NON_COMPLIANT"].includes(inspection.complianceCaseStatus) ||
    inspection.status === "REVOKED" ||
    inspection.application?.status === "REVOKED"
  ) {
    flags.flaggedCase = true;
  }
  if (
    ["NON_COMPLIANT", "VERIFIED_NON_COMPLIANT"].includes(inspection.status) ||
    inspection.complianceStatus === "NON_COMPLIANT"
  ) {
    flags.unresolvedViolation = true;
  }
}

function classifyMatch(match: {
  matchKind: BusinessNameMatchKind;
  source: "BUSINESS_RECORD" | "APPLICATION";
  isOwnRecord: boolean;
  businessStatus: string | null;
  hasUnresolvedIssues: boolean;
}): { level: BusinessNameCheckLevel; reason: string } {
  if (match.hasUnresolvedIssues) {
    return {
      level: "RED",
      reason:
        match.matchKind === "EXACT"
          ? "Exact match with an unresolved flagged, unsettled, or pending record."
          : "Similar name to a business with an unresolved flagged, unsettled, or pending record.",
    };
  }

  if (match.matchKind === "EXACT") {
    if (match.source === "APPLICATION") {
      return { level: "RED", reason: "Exact match with an application already being processed." };
    }
    if (match.businessStatus !== "CLOSED") {
      return {
        level: "RED",
        reason: match.isOwnRecord
          ? "Exact match with a business already registered under this applicant."
          : "Exact match with an existing registered business.",
      };
    }
    return { level: "YELLOW", reason: "Exact match with a closed business record." };
  }

  return { level: "YELLOW", reason: "Similar name to an existing business." };
}

async function findLatestBploDecision(
  applicantId: string,
  exactKey: string
): Promise<BploVerificationDecision | null> {
  try {
    const row = await prisma.auditLog.findFirst({
      where: {
        module: BUSINESS_NAME_AUDIT_MODULE,
        entityType: BUSINESS_NAME_VERIFICATION_ENTITY,
        entityId: verificationEntityId(applicantId, exactKey),
        action: { in: [BUSINESS_NAME_CLEARED_ACTION, BUSINESS_NAME_DUPLICATE_CONFIRMED_ACTION] },
        actorRole: "BPLO",
      },
      orderBy: { createdAt: "desc" },
      select: { action: true, actorId: true, actorName: true, description: true, createdAt: true },
    });
    if (!row) return null;
    return {
      decision: row.action === BUSINESS_NAME_CLEARED_ACTION ? "CLEARED" : "DUPLICATE_CONFIRMED",
      decidedById: row.actorId,
      decidedByName: row.actorName,
      remarks: row.description,
      decidedAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error(
      "[BusinessNameCheck] Failed to read BPLO decision:",
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
}

/**
 * Full (BPLO-level) assessment of a business name.
 *
 * @param applicantId            Applicant the name is being checked for.
 * @param excludeApplicationId   The applicant's own application being edited/reviewed.
 */
export async function assessBusinessName(params: {
  businessName: string;
  applicantId: string;
  excludeApplicationId?: string | null;
  excludeBusinessRecordId?: string | null;
}): Promise<BusinessNameAssessment> {
  const businessName = (params.businessName ?? "").trim().slice(0, BUSINESS_NAME_CHECK_MAX_LENGTH);
  const exactKey = businessNameExactKey(businessName);

  const empty: BusinessNameAssessment = {
    businessName,
    exactKey,
    detectedLevel: "GREEN",
    level: "GREEN",
    matches: [],
    bploDecision: null,
  };
  if (!exactKey) return empty;

  const [records, applications] = await Promise.all([
    prisma.businessRecord.findMany({
      where: params.excludeBusinessRecordId
        ? { businessRecordId: { not: params.excludeBusinessRecordId } }
        : undefined,
      select: {
        businessRecordId: true,
        applicantId: true,
        businessName: true,
        businessStatus: true,
        permitExpirationDate: true,
      },
      take: CANDIDATE_SCAN_LIMIT,
      orderBy: { createdAt: "desc" },
    }),
    prisma.businessApplication.findMany({
      where: {
        applicationType: "NEW",
        businessRecordId: null,
        status: { in: IN_PROCESS_APPLICATION_STATUSES },
        ...(params.excludeApplicationId
          ? { businessApplicationId: { not: params.excludeApplicationId } }
          : {}),
      },
      select: {
        businessApplicationId: true,
        applicationNumber: true,
        applicantId: true,
        formData: true,
      },
      take: CANDIDATE_SCAN_LIMIT,
      orderBy: { createdAt: "desc" },
    }),
  ]);

  type Candidate = {
    source: "BUSINESS_RECORD" | "APPLICATION";
    similarity: number;
    businessName: string;
    businessRecordId: string | null;
    applicationId: string | null;
    applicationNumber: string | null;
    applicantId: string;
    businessStatus: string | null;
    registrationStatus: string;
  };

  const candidates: Candidate[] = [];

  for (const record of records) {
    const similarity = businessNameSimilarity(businessName, record.businessName);
    if (similarity >= SIMILAR_NAME_THRESHOLD) {
      candidates.push({
        source: "BUSINESS_RECORD",
        similarity,
        businessName: record.businessName,
        businessRecordId: record.businessRecordId,
        applicationId: null,
        applicationNumber: null,
        applicantId: record.applicantId,
        businessStatus: record.businessStatus,
        registrationStatus: recordRegistrationStatus(record),
      });
    }
  }

  for (const app of applications) {
    const formName = (app.formData as Record<string, unknown> | null)?.businessName;
    if (typeof formName !== "string") continue;
    const similarity = businessNameSimilarity(businessName, formName);
    if (similarity >= SIMILAR_NAME_THRESHOLD) {
      candidates.push({
        source: "APPLICATION",
        similarity,
        businessName: formName.trim(),
        businessRecordId: null,
        applicationId: app.businessApplicationId,
        applicationNumber: app.applicationNumber,
        applicantId: app.applicantId,
        businessStatus: null,
        registrationStatus: "Application In Process",
      });
    }
  }

  if (candidates.length === 0) {
    const bploDecision = await findLatestBploDecision(params.applicantId, exactKey);
    return { ...empty, bploDecision };
  }

  candidates.sort((a, b) => b.similarity - a.similarity);
  const top = candidates.slice(0, MAX_MATCHES);

  const recordIds = top.flatMap((c) => (c.businessRecordId ? [c.businessRecordId] : []));
  const applicationIds = top.flatMap((c) => (c.applicationId ? [c.applicationId] : []));

  const issueAppSelect = {
    businessApplicationId: true,
    applicationNumber: true,
    businessRecordId: true,
    status: true,
    feeAssessment: {
      select: { assessmentNumber: true, status: true, paymentStatus: true, totalAmount: true },
    },
    paymentReferences: {
      where: { status: "PENDING" as const },
      select: { paymentReferenceId: true },
    },
  } satisfies Prisma.BusinessApplicationSelect;

  const [inspections, recordApps, matchedApps] = await Promise.all([
    recordIds.length > 0 || applicationIds.length > 0
      ? prisma.inspection.findMany({
          where: {
            AND: [
              UNRESOLVED_INSPECTION_WHERE,
              {
                OR: [
                  ...(recordIds.length > 0 ? [{ businessRecordId: { in: recordIds } }] : []),
                  ...(applicationIds.length > 0 ? [{ applicationId: { in: applicationIds } }] : []),
                ],
              },
            ],
          },
          select: {
            inspectionId: true,
            businessRecordId: true,
            applicationId: true,
            status: true,
            complianceStatus: true,
            complianceCaseStatus: true,
            violationSeverity: true,
            deadlineAt: true,
            createdAt: true,
            application: { select: { status: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    recordIds.length > 0
      ? prisma.businessApplication.findMany({
          where: {
            businessRecordId: { in: recordIds },
            ...(params.excludeApplicationId
              ? { businessApplicationId: { not: params.excludeApplicationId } }
              : {}),
          },
          select: issueAppSelect,
        })
      : Promise.resolve([]),
    applicationIds.length > 0
      ? prisma.businessApplication.findMany({
          where: { businessApplicationId: { in: applicationIds } },
          select: issueAppSelect,
        })
      : Promise.resolve([]),
  ]);

  const matches: BusinessNameMatchDetail[] = top.map((candidate) => {
    const flags = emptyFlags();
    const flaggedInspections: BploFlaggedInspection[] = [];
    const unsettledAssessments: BploUnsettledAssessment[] = [];

    for (const inspection of inspections) {
      const belongs = candidate.businessRecordId
        ? inspection.businessRecordId === candidate.businessRecordId
        : inspection.applicationId === candidate.applicationId;
      if (!belongs) continue;
      applyInspectionIssues(flags, inspection);
      flaggedInspections.push({
        inspectionId: inspection.inspectionId,
        status: inspection.status,
        complianceCaseStatus: inspection.complianceCaseStatus,
        violationSeverity: inspection.violationSeverity,
        deadlineAt: inspection.deadlineAt ? inspection.deadlineAt.toISOString() : null,
        createdAt: inspection.createdAt.toISOString(),
      });
    }

    const relatedApps = candidate.businessRecordId
      ? recordApps.filter((app) => app.businessRecordId === candidate.businessRecordId)
      : matchedApps.filter((app) => app.businessApplicationId === candidate.applicationId);
    for (const app of relatedApps) {
      applyApplicationIssues(flags, unsettledAssessments, app);
    }

    const matchKind: BusinessNameMatchKind = candidate.similarity >= 1 ? "EXACT" : "SIMILAR";
    const isOwnRecord = candidate.applicantId === params.applicantId;
    const hasUnresolvedIssues = hasAnyFlag(flags);
    const { level, reason } = classifyMatch({
      matchKind,
      source: candidate.source,
      isOwnRecord,
      businessStatus: candidate.businessStatus,
      hasUnresolvedIssues,
    });

    return {
      ...candidate,
      similarity: Math.round(candidate.similarity * 100) / 100,
      matchKind,
      isOwnRecord,
      flags,
      hasUnresolvedIssues,
      flaggedInspections,
      unsettledAssessments,
      level,
      reason,
    };
  });

  const detectedLevel = matches.reduce<BusinessNameCheckLevel>((acc, m) => maxLevel(acc, m.level), "GREEN");
  const bploDecision = await findLatestBploDecision(params.applicantId, exactKey);

  // A BPLO clearance lets a legitimate business proceed; it never hides the match.
  let level = detectedLevel;
  if (bploDecision?.decision === "CLEARED" && level === "RED") level = "YELLOW";
  if (bploDecision?.decision === "DUPLICATE_CONFIRMED" && level !== "GREEN") level = "RED";

  return { businessName, exactKey, detectedLevel, level, matches, bploDecision };
}

/** Strips sensitive business, financial and case details for applicant display. */
export function toApplicantBusinessNameResult(
  assessment: BusinessNameAssessment
): ApplicantBusinessNameCheckResult {
  const { level } = assessment;
  const clearedByBplo = assessment.bploDecision?.decision === "CLEARED";
  const ownActiveExact = assessment.matches.some(
    (m) => m.isOwnRecord && m.matchKind === "EXACT" && m.source === "BUSINESS_RECORD" && m.businessStatus !== "CLOSED"
  );

  let hint: string | null = null;
  if (clearedByBplo) {
    hint = "BPLO has verified this business name for your account. You may proceed with your application.";
  } else if (ownActiveExact) {
    hint = "This name matches a business already registered under your account. Use a Renewal application instead of a new one.";
  }

  return {
    level,
    title: BUSINESS_NAME_LEVEL_TITLES[level],
    message: level === "GREEN" ? null : BUSINESS_NAME_CONTACT_BPLO_MESSAGE,
    contactBplo: level !== "GREEN" && !clearedByBplo,
    blocksSubmission: level === "RED",
    clearedByBplo,
    hint,
    matches: assessment.matches.map((m) => ({
      businessName: m.businessName,
      matchKind: m.matchKind,
      registrationStatus: m.registrationStatus,
      isOwnRecord: m.isOwnRecord,
    })),
  };
}

// ---------------------------------------------------------------------------
// BPLO verification (authorized BPLO personnel only — callers must enforce).
// ---------------------------------------------------------------------------

export interface BploBusinessNameSubject {
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  businessName: string;
  applicationId: string | null;
  applicationNumber: string | null;
  applicationType: string | null;
  applicationStatus: string | null;
}

export interface BusinessNameAuditTrailEntry {
  auditLogId: string;
  action: string;
  actorName: string | null;
  actorRole: string | null;
  description: string | null;
  afterStatus: string | null;
  applicationId: string | null;
  createdAt: string;
}

export interface BploBusinessNameReview {
  subject: BploBusinessNameSubject;
  assessment: BusinessNameAssessment;
  /** True when the application cannot move forward until BPLO clears the name. */
  requiresVerification: boolean;
  auditTrail: BusinessNameAuditTrailEntry[];
}

export class BusinessNameReviewError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "BusinessNameReviewError";
    this.status = status;
  }
}

export function businessNameRequiresVerification(assessment: BusinessNameAssessment): boolean {
  if (assessment.detectedLevel === "GREEN") return false;
  return assessment.bploDecision?.decision !== "CLEARED";
}

/** Resolves the applicant + business name being reviewed, from an application or a lookup. */
export async function resolveBusinessNameSubject(input: {
  applicationId?: string | null;
  applicantEmail?: string | null;
  businessName?: string | null;
}): Promise<{ subject: BploBusinessNameSubject; excludeBusinessRecordId: string | null }> {
  const applicationId = input.applicationId?.trim() ?? "";

  if (applicationId) {
    const app = await prisma.businessApplication.findUnique({
      where: { businessApplicationId: applicationId },
      select: {
        businessApplicationId: true,
        applicationNumber: true,
        applicationType: true,
        status: true,
        formData: true,
        businessRecordId: true,
        businessRecord: { select: { businessName: true } },
        applicant: { select: { userId: true, name: true, email: true } },
      },
    });
    if (!app) throw new BusinessNameReviewError("Application not found", 404);

    const formName = (app.formData as Record<string, unknown> | null)?.businessName;
    const businessName =
      (typeof formName === "string" && formName.trim()) || app.businessRecord?.businessName || "";
    if (!businessName.trim()) throw new BusinessNameReviewError("This application has no business name.");

    return {
      subject: {
        applicantId: app.applicant.userId,
        applicantName: app.applicant.name,
        applicantEmail: app.applicant.email,
        businessName: businessName.trim(),
        applicationId: app.businessApplicationId,
        applicationNumber: app.applicationNumber,
        applicationType: app.applicationType,
        applicationStatus: app.status,
      },
      excludeBusinessRecordId: app.businessRecordId,
    };
  }

  const email = input.applicantEmail?.trim().toLowerCase() ?? "";
  const businessName = input.businessName?.trim() ?? "";
  if (!email || !businessName) {
    throw new BusinessNameReviewError("Applicant email and business name are required.");
  }
  if (businessName.length > BUSINESS_NAME_CHECK_MAX_LENGTH) {
    throw new BusinessNameReviewError("Business name is too long.");
  }

  const applicant = await prisma.user.findUnique({
    where: { email },
    select: { userId: true, name: true, email: true, role: true },
  });
  if (!applicant || applicant.role !== "APPLICANT") {
    throw new BusinessNameReviewError("No applicant account found for that email.", 404);
  }

  return {
    subject: {
      applicantId: applicant.userId,
      applicantName: applicant.name,
      applicantEmail: applicant.email,
      businessName,
      applicationId: null,
      applicationNumber: null,
      applicationType: null,
      applicationStatus: null,
    },
    excludeBusinessRecordId: null,
  };
}

export async function listBusinessNameAuditTrail(
  applicantId: string,
  exactKey: string,
  take = 20
): Promise<BusinessNameAuditTrailEntry[]> {
  if (!exactKey) return [];
  const rows = await prisma.auditLog.findMany({
    where: {
      module: BUSINESS_NAME_AUDIT_MODULE,
      entityType: BUSINESS_NAME_VERIFICATION_ENTITY,
      entityId: verificationEntityId(applicantId, exactKey),
    },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      auditLogId: true,
      action: true,
      actorName: true,
      actorRole: true,
      description: true,
      afterStatus: true,
      applicationId: true,
      createdAt: true,
    },
  });
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

export async function getBploBusinessNameReview(input: {
  applicationId?: string | null;
  applicantEmail?: string | null;
  businessName?: string | null;
}): Promise<BploBusinessNameReview> {
  const { subject, excludeBusinessRecordId } = await resolveBusinessNameSubject(input);
  const assessment = await assessBusinessName({
    businessName: subject.businessName,
    applicantId: subject.applicantId,
    excludeApplicationId: subject.applicationId,
    excludeBusinessRecordId,
  });
  const auditTrail = await listBusinessNameAuditTrail(subject.applicantId, assessment.exactKey);
  return {
    subject,
    assessment,
    requiresVerification: businessNameRequiresVerification(assessment),
    auditTrail,
  };
}

/**
 * Records a BPLO verification decision. Unlike regular audit logging this must
 * succeed — the decision itself is stored in the audit log.
 */
export async function recordBploBusinessNameDecision(input: {
  applicationId?: string | null;
  applicantEmail?: string | null;
  businessName?: string | null;
  decision: "CLEARED" | "DUPLICATE_CONFIRMED";
  remarks: string;
  actorId: string;
  actorName: string | null;
}): Promise<BploBusinessNameReview> {
  const remarks = input.remarks.trim();
  if (!remarks) throw new BusinessNameReviewError("Remarks are required for a verification decision.");
  if (remarks.length > 500) throw new BusinessNameReviewError("Remarks must be 500 characters or fewer.");
  if (input.decision !== "CLEARED" && input.decision !== "DUPLICATE_CONFIRMED") {
    throw new BusinessNameReviewError("Invalid verification decision.");
  }

  const before = await getBploBusinessNameReview(input);
  const { subject, assessment } = before;
  if (!assessment.exactKey) throw new BusinessNameReviewError("Business name is required.");

  const action =
    input.decision === "CLEARED" ? BUSINESS_NAME_CLEARED_ACTION : BUSINESS_NAME_DUPLICATE_CONFIRMED_ACTION;

  await prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      actorName: input.actorName,
      actorRole: "BPLO",
      action,
      module: BUSINESS_NAME_AUDIT_MODULE,
      entityType: BUSINESS_NAME_VERIFICATION_ENTITY,
      entityId: verificationEntityId(subject.applicantId, assessment.exactKey),
      applicationId: subject.applicationId,
      beforeStatus: assessment.level,
      afterStatus: input.decision === "CLEARED" ? (assessment.detectedLevel === "GREEN" ? "GREEN" : "YELLOW") : "RED",
      description: remarks,
      metadata: {
        businessName: subject.businessName,
        applicantId: subject.applicantId,
        applicationNumber: subject.applicationNumber,
        detectedLevel: assessment.detectedLevel,
        matches: assessment.matches.map((m) => ({
          source: m.source,
          matchKind: m.matchKind,
          businessName: m.businessName,
          businessRecordId: m.businessRecordId,
          applicationId: m.applicationId,
          level: m.level,
        })),
      },
    },
  });

  return getBploBusinessNameReview(input);
}

/** 409 response body for a submission blocked pending BPLO verification. */
export function buildBusinessNameVerificationErrorBody(error: BusinessNameVerificationRequiredError) {
  const businessNameCheck = toApplicantBusinessNameResult(error.assessment);
  return {
    error: BUSINESS_NAME_CONTACT_BPLO_MESSAGE,
    message: BUSINESS_NAME_CONTACT_BPLO_MESSAGE,
    duplicateField: "businessName",
    fieldErrors: { businessName: "Please contact BPLO for verification before submitting." },
    businessNameCheck,
  };
}

/** Records a detection event in the audit log (non-blocking). */
export async function logBusinessNameDetection(params: {
  assessment: BusinessNameAssessment;
  actorId: string;
  actorName?: string | null;
  action: "BUSINESS_NAME_MATCH_BLOCKED" | "BUSINESS_NAME_MATCH_DETECTED";
  applicationId?: string | null;
  applicationNumber?: string | null;
}): Promise<void> {
  const { assessment } = params;
  await createAuditLog({
    actorId: params.actorId,
    actorName: params.actorName ?? null,
    actorRole: "APPLICANT",
    action: params.action,
    module: BUSINESS_NAME_AUDIT_MODULE,
    entityType: BUSINESS_NAME_VERIFICATION_ENTITY,
    entityId: verificationEntityId(params.actorId, assessment.exactKey),
    applicationId: params.applicationId ?? null,
    afterStatus: assessment.level,
    description:
      params.action === "BUSINESS_NAME_MATCH_BLOCKED"
        ? `Submission blocked: business name "${assessment.businessName}" requires BPLO verification (${assessment.level}).`
        : `Business name "${assessment.businessName}" matched existing records (${assessment.level}); BPLO verification required.`,
    metadata: {
      businessName: assessment.businessName,
      detectedLevel: assessment.detectedLevel,
      effectiveLevel: assessment.level,
      applicationNumber: params.applicationNumber ?? null,
      bploDecision: assessment.bploDecision?.decision ?? null,
      matches: assessment.matches.map((m) => ({
        source: m.source,
        matchKind: m.matchKind,
        similarity: m.similarity,
        businessName: m.businessName,
        businessRecordId: m.businessRecordId,
        applicationId: m.applicationId,
        level: m.level,
        flags: m.flags,
      })),
    },
  });
}
