import { prisma } from "@/lib/prisma";
import type { BusinessInfo } from "@/lib/applicant-types";
import {
  optionalDecimalFromDb,
  optionalIntFromDb,
  tinFromDb,
} from "@/lib/business-rules";

export type RenewalBlockReasonCode =
  | "UNRESOLVED_GOVERNMENT_COMPLIANCE"
  | "EXPIRED_UNSETTLED_COMPLIANCE"
  | "FORCED_CLOSURE_PENDING"
  | "CLOSED_NON_COMPLIANT"
  | "BUSINESS_CLOSED"
  | "EXISTING_RENEWAL_RULE_FAILED"
  | "UNRESOLVED_RENEWAL_APPLICATION"
  | "UNRESOLVED_CLOSURE_APPLICATION"
  | "PERMIT_NOT_YET_DUE_FOR_RENEWAL";

export const RESOLVED_TERMINAL_APPLICATION_STATUSES = new Set([
  "RELEASED",
  "REJECTED",
  "REVOKED",
]);

export function isUnresolvedApplicationStatus(status: string): boolean {
  return !RESOLVED_TERMINAL_APPLICATION_STATUSES.has(status);
}

export type ApplicationSnapshotItem = {
  businessApplicationId?: string;
  applicationType?: string;
  status: string;
  formData?: unknown;
  createdAt?: Date;
  updatedAt?: Date | null;
  permitIssuance?: {
    issuedAt?: Date | null;
    releasedAt?: Date | null;
  } | null;
};

export interface RenewalEligibilityResult {
  eligible: boolean;
  reasonCode: RenewalBlockReasonCode | null;
  userFriendlyReason: string | null;
  blockingInspectionId: string | null;
  complianceCaseStatus: string | null;
  nonComplianceType: string | null;
  permitRenewalStatus?: "FOR_RENEWAL" | "ACTIVE_NOT_YET_DUE" | "BLOCKED" | "CLOSED";
  lastPermitIssuedAt?: string | null;
  renewalEligibleAt?: string | null;
  daysUntilRenewal?: number | null;
}

export interface RenewalBusinessRecordRow {
  id: string;
  registrationNumber: string;
  businessName: string;
  businessStatus: "ACTIVE" | "INACTIVE" | "CLOSED";
  hasRevokedPermit: boolean;
  closedAt: string | null;
  permitExpirationDate?: string | null;
  lastPermitIssuedAt?: string | null;
  renewalEligibleAt?: string | null;
  daysUntilRenewal?: number | null;
  permitRenewalStatus?: "FOR_RENEWAL" | "ACTIVE_NOT_YET_DUE" | "BLOCKED" | "CLOSED";
  businessInfo: BusinessInfo;
  renewalEligibility: RenewalEligibilityResult;
}

type BusinessSnapshot = {
  id: string;
  registrationNumber: string;
  businessName: string;
  businessStatus: "ACTIVE" | "INACTIVE" | "CLOSED";
  closedAt: Date | null;
  permitExpirationDate?: Date | null;
  hasRevokedPermit: boolean;
  location: { status: string | null } | null;
  applications: Array<ApplicationSnapshotItem>;
  inspections: Array<{
    inspectionId: string;
    status?: string | null;
    complianceStatus?: string | null;
    nonComplianceType: string | null;
    violationSeverity: string | null;
    revocationDecision?: string | null;
    revocationSettledAt?: Date | null;
    isSettled: boolean;
    forcedClosure: boolean;
    complianceCaseStatus: string;
    createdAt: Date;
  }>;
  businessInfo: BusinessInfo;
};

type EligibleExistingBusinessStatus = "PAID" | "FOR_RELEASE" | "RELEASED";

const ELIGIBLE_EXISTING_BUSINESS_STATUSES: EligibleExistingBusinessStatus[] = [
  "PAID",
  "FOR_RELEASE",
  "RELEASED",
];
const BLOCKED_COMPLIANCE_STATUSES = new Set([
  "FLAGGED_UNSETTLED",
  "EXPIRED_UNSETTLED",
  "FORCED_CLOSURE_PENDING",
  "CLOSED_NON_COMPLIANT",
]);

const BLOCKED_REASON_MESSAGES: Record<RenewalBlockReasonCode, string> = {
  UNRESOLVED_GOVERNMENT_COMPLIANCE:
    "This business has an unresolved compliance case. Please wait for Department Head settlement before renewing.",
  EXPIRED_UNSETTLED_COMPLIANCE:
    "This business has an expired unresolved compliance case and cannot be renewed.",
  FORCED_CLOSURE_PENDING:
    "This business is marked for closure processing and cannot be renewed.",
  CLOSED_NON_COMPLIANT:
    "This business is closed due to unresolved compliance and cannot be renewed.",
  BUSINESS_CLOSED: "This business is already closed or inactive and cannot be renewed.",
  EXISTING_RENEWAL_RULE_FAILED:
    "Selected business record is not yet eligible for renewal. Complete business verification first.",
  UNRESOLVED_RENEWAL_APPLICATION:
    "This business already has an existing unresolved Renewal application. A new Renewal or Closure application may only be submitted after the existing application has reached a resolved terminal status.",
  UNRESOLVED_CLOSURE_APPLICATION:
    "This business already has an existing unresolved Closure application. A new Renewal or Closure application may only be submitted after the existing application has reached a resolved terminal status.",
  PERMIT_NOT_YET_DUE_FOR_RENEWAL:
    "A business permit can only be renewed after one (1) full year from its issuance date.",
};

export function evaluateOneYearRenewalWindow(
  snapshot: Pick<BusinessSnapshot, "applications" | "permitExpirationDate">,
  now: Date = new Date()
): {
  isOneYearPassed: boolean;
  lastIssuedDate: Date | null;
  renewalEligibleDate: Date | null;
  daysUntilRenewal: number;
} {
  const releasedPermitApps = snapshot.applications.filter(
    (app) =>
      app.status === "RELEASED" &&
      (!app.applicationType || app.applicationType === "NEW" || app.applicationType === "RENEWAL")
  );
  const latestReleasedApp = releasedPermitApps[0] ?? null;

  const rawIssuedDate =
    latestReleasedApp?.permitIssuance?.releasedAt ??
    latestReleasedApp?.permitIssuance?.issuedAt ??
    latestReleasedApp?.updatedAt ??
    latestReleasedApp?.createdAt ??
    null;

  const lastIssuedDate =
    rawIssuedDate && !Number.isNaN(new Date(rawIssuedDate).getTime())
      ? new Date(rawIssuedDate)
      : null;

  const oneYearFromIssued = lastIssuedDate
    ? (() => {
        const d = new Date(lastIssuedDate.getTime());
        d.setFullYear(d.getFullYear() + 1);
        return d;
      })()
    : null;

  const expDate =
    snapshot.permitExpirationDate && !Number.isNaN(new Date(snapshot.permitExpirationDate).getTime())
      ? new Date(snapshot.permitExpirationDate)
      : null;

  let isOneYearPassed = true;
  let renewalEligibleDate: Date | null = null;

  if (expDate && expDate.getTime() <= now.getTime()) {
    isOneYearPassed = true;
    renewalEligibleDate = expDate;
  } else if (oneYearFromIssued) {
    renewalEligibleDate = oneYearFromIssued;
    isOneYearPassed = now.getTime() >= oneYearFromIssued.getTime();
  } else if (expDate) {
    renewalEligibleDate = expDate;
    isOneYearPassed = now.getTime() >= expDate.getTime();
  } else {
    isOneYearPassed = true;
    renewalEligibleDate = null;
  }

  const daysUntilRenewal =
    !isOneYearPassed && renewalEligibleDate
      ? Math.max(1, Math.ceil((renewalEligibleDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
      : 0;

  return {
    isOneYearPassed,
    lastIssuedDate,
    renewalEligibleDate,
    daysUntilRenewal,
  };
}

export function findUnresolvedLifecycleApplication(
  applications: Array<ApplicationSnapshotItem>,
  currentApplicationId?: string | null
): ApplicationSnapshotItem | null {
  for (const app of applications) {
    if (currentApplicationId && app.businessApplicationId === currentApplicationId) {
      continue;
    }
    const type = app.applicationType ?? "RENEWAL";
    if (type === "RENEWAL" || type === "CLOSURE") {
      if (isUnresolvedApplicationStatus(app.status)) {
        return app;
      }
    }
  }
  return null;
}

function isEligibleHistoryStatus(status: string): boolean {
  return ELIGIBLE_EXISTING_BUSINESS_STATUSES.includes(status as EligibleExistingBusinessStatus);
}

function getComplianceBlockReason(snapshot: BusinessSnapshot): RenewalEligibilityResult | null {
  const candidates = snapshot.inspections
    .filter((inspection) => inspection.nonComplianceType === "GOVERNMENT_AGENCY_RELATED")
    .filter((inspection) => {
      // Settled cases or denied revocations must not block renewal.
      if (
        inspection.isSettled ||
        inspection.complianceCaseStatus === "SETTLED" ||
        inspection.revocationDecision === "DENIED" ||
        inspection.status === "REVOCATION_DENIED" ||
        Boolean(inspection.revocationSettledAt) ||
        inspection.complianceStatus === "COMPLIANT"
      ) {
        return false;
      }
      if (inspection.forcedClosure) return true;
      return BLOCKED_COMPLIANCE_STATUSES.has(inspection.complianceCaseStatus);
    })
    .sort((left, right) => {
      const rank = (inspection: BusinessSnapshot["inspections"][number]) => {
        if (inspection.forcedClosure || inspection.complianceCaseStatus === "FORCED_CLOSURE_PENDING") return 4;
        if (inspection.complianceCaseStatus === "CLOSED_NON_COMPLIANT") return 3;
        if (inspection.complianceCaseStatus === "EXPIRED_UNSETTLED") return 2;
        return 1;
      };

      const diff = rank(right) - rank(left);
      if (diff !== 0) return diff;
      return right.createdAt.getTime() - left.createdAt.getTime();
    });

  const blockingInspection = candidates[0];
  if (!blockingInspection) return null;

  const reasonCode: RenewalBlockReasonCode =
    blockingInspection.complianceCaseStatus === "EXPIRED_UNSETTLED"
      ? "EXPIRED_UNSETTLED_COMPLIANCE"
      : blockingInspection.complianceCaseStatus === "CLOSED_NON_COMPLIANT"
        ? "CLOSED_NON_COMPLIANT"
        : blockingInspection.forcedClosure ||
            blockingInspection.complianceCaseStatus === "FORCED_CLOSURE_PENDING"
          ? "FORCED_CLOSURE_PENDING"
          : "UNRESOLVED_GOVERNMENT_COMPLIANCE";

  return {
    eligible: false,
    reasonCode,
    userFriendlyReason: BLOCKED_REASON_MESSAGES[reasonCode],
    blockingInspectionId: blockingInspection.inspectionId,
    complianceCaseStatus: blockingInspection.complianceCaseStatus,
    nonComplianceType: blockingInspection.nonComplianceType,
    permitRenewalStatus: "BLOCKED",
  };
}

export function getBusinessRenewalBlockReason(
  snapshot: BusinessSnapshot,
  currentApplicationId?: string | null
): RenewalEligibilityResult {
  const renewalWindow = evaluateOneYearRenewalWindow(snapshot);

  if (snapshot.businessStatus !== "ACTIVE") {
    return {
      eligible: false,
      reasonCode: "BUSINESS_CLOSED",
      userFriendlyReason: BLOCKED_REASON_MESSAGES.BUSINESS_CLOSED,
      blockingInspectionId: null,
      complianceCaseStatus: null,
      nonComplianceType: null,
      permitRenewalStatus: "CLOSED",
      lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
      renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
      daysUntilRenewal: renewalWindow.daysUntilRenewal,
    };
  }

  const unresolvedApp = findUnresolvedLifecycleApplication(snapshot.applications, currentApplicationId);
  if (unresolvedApp) {
    const isReturned = unresolvedApp.status === "RETURNED_FOR_CORRECTION";
    const appType = unresolvedApp.applicationType === "CLOSURE" ? "CLOSURE" : "RENEWAL";
    if (appType === "CLOSURE") {
      return {
        eligible: false,
        reasonCode: "UNRESOLVED_CLOSURE_APPLICATION",
        userFriendlyReason: isReturned
          ? "This business has an existing Closure application returned for correction. It must be corrected or completed rather than replaced by another application."
          : BLOCKED_REASON_MESSAGES.UNRESOLVED_CLOSURE_APPLICATION,
        blockingInspectionId: null,
        complianceCaseStatus: null,
        nonComplianceType: null,
        permitRenewalStatus: "BLOCKED",
        lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
        renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
        daysUntilRenewal: renewalWindow.daysUntilRenewal,
      };
    }

    return {
      eligible: false,
      reasonCode: "UNRESOLVED_RENEWAL_APPLICATION",
      userFriendlyReason: isReturned
        ? "This business has an existing Renewal application returned for correction. It must be corrected or completed rather than replaced by another application."
        : BLOCKED_REASON_MESSAGES.UNRESOLVED_RENEWAL_APPLICATION,
      blockingInspectionId: null,
      complianceCaseStatus: null,
      nonComplianceType: null,
      permitRenewalStatus: "BLOCKED",
      lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
      renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
      daysUntilRenewal: renewalWindow.daysUntilRenewal,
    };
  }

  const complianceBlock = getComplianceBlockReason(snapshot);
  if (complianceBlock) {
    return {
      ...complianceBlock,
      lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
      renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
      daysUntilRenewal: renewalWindow.daysUntilRenewal,
    };
  }

  const hasVerifiedLocation = snapshot.location?.status === "VERIFIED";
  const hasEligibleHistory = snapshot.applications.some((application) => isEligibleHistoryStatus(application.status));

  if (!hasVerifiedLocation && !hasEligibleHistory) {
    return {
      eligible: false,
      reasonCode: "EXISTING_RENEWAL_RULE_FAILED",
      userFriendlyReason: BLOCKED_REASON_MESSAGES.EXISTING_RENEWAL_RULE_FAILED,
      blockingInspectionId: null,
      complianceCaseStatus: null,
      nonComplianceType: null,
      permitRenewalStatus: "BLOCKED",
      lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
      renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
      daysUntilRenewal: renewalWindow.daysUntilRenewal,
    };
  }

  if (!renewalWindow.isOneYearPassed) {
    const dateFmt = new Intl.DateTimeFormat("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const formattedEligibleDate = renewalWindow.renewalEligibleDate
      ? dateFmt.format(renewalWindow.renewalEligibleDate)
      : "1 year after issuance";
    const formattedIssuedDate = renewalWindow.lastIssuedDate
      ? dateFmt.format(renewalWindow.lastIssuedDate)
      : null;

    return {
      eligible: false,
      reasonCode: "PERMIT_NOT_YET_DUE_FOR_RENEWAL",
      userFriendlyReason: `A business permit can only be renewed after one (1) full year from its issuance date${formattedIssuedDate ? ` (${formattedIssuedDate})` : ""}. Your permit status will automatically update to "For Renewal" on ${formattedEligibleDate} (${renewalWindow.daysUntilRenewal} day${renewalWindow.daysUntilRenewal === 1 ? "" : "s"} remaining).`,
      blockingInspectionId: null,
      complianceCaseStatus: null,
      nonComplianceType: null,
      permitRenewalStatus: "ACTIVE_NOT_YET_DUE",
      lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
      renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
      daysUntilRenewal: renewalWindow.daysUntilRenewal,
    };
  }

  return {
    eligible: true,
    reasonCode: null,
    userFriendlyReason: null,
    blockingInspectionId: null,
    complianceCaseStatus: null,
    nonComplianceType: null,
    permitRenewalStatus: "FOR_RENEWAL",
    lastPermitIssuedAt: renewalWindow.lastIssuedDate ? renewalWindow.lastIssuedDate.toISOString() : null,
    renewalEligibleAt: renewalWindow.renewalEligibleDate ? renewalWindow.renewalEligibleDate.toISOString() : null,
    daysUntilRenewal: 0,
  };
}

function extractRenewalBusinessInfo(row: any): BusinessInfo {
  const latestAppFormData = (row.applications?.[0]?.formData ?? {}) as Record<string, any>;
  const corporationNationality = (
    row.corporationNationality ??
    latestAppFormData.corporationNationality ??
    undefined
  ) as BusinessInfo["corporationNationality"];

  const rawBusinessStreetAddress = (
    latestAppFormData.businessStreetAddress ||
    latestAppFormData.streetAddress ||
    ""
  ).trim();
  const rawBusinessBarangay = (
    row.location?.barangay ||
    latestAppFormData.businessBarangay ||
    latestAppFormData.barangay ||
    ""
  ).trim();

  const legacyParts = (row.businessAddress ?? "")
    .split(",")
    .map((part: string) => part.trim())
    .filter(Boolean);
  const inferredStreet = rawBusinessStreetAddress || (legacyParts.length > 0 ? legacyParts[0] ?? "" : "");
  const inferredBarangay = rawBusinessBarangay || (legacyParts.length >= 5 ? (legacyParts[1] ?? "").replace(/^barangay\s+/i, "") : "");

  return {
    businessType: row.businessType as BusinessInfo["businessType"],
    registrationNumber: row.registrationNumber,
    paymentFrequency: "ANNUAL",
    tin: tinFromDb(row.tin),
    businessName: row.businessName,
    tradeName: row.tradeName,
    ownerName: row.ownerName,
    ownerFirstName: row.ownerFirstName ?? latestAppFormData.ownerFirstName ?? "",
    ownerMiddleName: row.ownerMiddleName ?? latestAppFormData.ownerMiddleName ?? "",
    ownerSurname: row.ownerLastName ?? latestAppFormData.ownerSurname ?? "",
    ownerSuffix: row.ownerSuffix ?? latestAppFormData.ownerSuffix ?? "",
    sex: row.sex ?? latestAppFormData.sex ?? "",
    nationality: row.nationality,
    corporationNationality,
    email: row.email,
    phone: row.phone,
    mainOfficeAddress: row.mainOfficeAddress,
    businessAddress: row.businessAddress,
    businessStreetAddress: inferredStreet,
    businessBarangay: inferredBarangay,
    streetAddress: inferredStreet,
    barangay: inferredBarangay,
    businessLatitude:
      row.location?.latitude ??
      (typeof latestAppFormData.businessLatitude === "number" ? latestAppFormData.businessLatitude : null),
    businessLongitude:
      row.location?.longitude ??
      (typeof latestAppFormData.businessLongitude === "number" ? latestAppFormData.businessLongitude : null),
    sameAsMainOffice: row.sameAsMainOffice,
    businessArea: optionalDecimalFromDb(row.businessArea),
    totalFloorArea: optionalDecimalFromDb(row.totalFloorArea),
    totalEmployees: optionalIntFromDb(row.totalEmployees),
    maleEmployees: optionalIntFromDb(row.maleEmployees),
    femaleEmployees: optionalIntFromDb(row.femaleEmployees),
    employeesWithinMunicipality: optionalIntFromDb(row.employeesWithinMunicipality),
    deliveryVehicles: optionalIntFromDb(row.deliveryVehicles),
    propertyOwnership: (row.propertyOwnership as BusinessInfo["propertyOwnership"]) ?? "Owned",
    taxDeclarationNumber: row.taxDeclarationNumber ?? "",
    propertyIdentificationNumber: row.propertyIdentificationNumber ?? "",
    paymentReceiptFileName: (row as any).paymentReceiptFileName ?? "",
    taxIncentives: row.taxIncentives ?? "",
    businessActivity: row.businessActivity ?? "",
    lineOfBusiness: row.lineOfBusiness ?? "",
    assetSize: optionalDecimalFromDb(row.assetSize),
    isMarket: Boolean(row.isMarket),
    isAgriculture: Boolean(row.isAgriculture),
    isLiquorOrTobacco: Boolean((row as any).isLiquorOrTobacco),
  };
}

async function loadRenewalBusinessSnapshot(applicantId: string, businessRecordId: string): Promise<BusinessSnapshot | null> {
  const row: any = await prisma.businessRecord.findFirst({
    where: {
      businessRecordId,
      applicantId,
    },
    include: {
      location: {
        select: {
          status: true,
          latitude: true,
          longitude: true,
          barangay: true,
          address: true,
        },
      },
      applications: {
        select: {
          businessApplicationId: true,
          applicationType: true,
          status: true,
          formData: true,
          createdAt: true,
          updatedAt: true,
          permitIssuance: {
            select: {
              issuedAt: true,
              releasedAt: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
      inspections: {
        select: {
          inspectionId: true,
          status: true,
          complianceStatus: true,
          nonComplianceType: true,
          violationSeverity: true,
          revocationDecision: true,
          revocationSettledAt: true,
          isSettled: true,
          forcedClosure: true,
          complianceCaseStatus: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!row) return null;

  return {
    id: row.businessRecordId,
    registrationNumber: row.registrationNumber,
    businessName: row.businessName,
    businessStatus: row.businessStatus as BusinessSnapshot["businessStatus"],
    closedAt: row.closedAt,
    permitExpirationDate: row.permitExpirationDate ?? null,
    hasRevokedPermit: row.businessStatus === "INACTIVE",
    location: row.location,
    applications: row.applications,
    inspections: row.inspections,
    businessInfo: extractRenewalBusinessInfo(row),
  };
}

export async function resolveRenewalEligibilityForBusiness(
  applicantId: string,
  businessRecordId: string,
  currentApplicationId?: string | null
): Promise<RenewalEligibilityResult> {
  const snapshot = await loadRenewalBusinessSnapshot(applicantId, businessRecordId);
  if (!snapshot) {
    return {
      eligible: false,
      reasonCode: "EXISTING_RENEWAL_RULE_FAILED",
      userFriendlyReason: "Selected business record was not found for this applicant.",
      blockingInspectionId: null,
      complianceCaseStatus: null,
      nonComplianceType: null,
    };
  }

  return getBusinessRenewalBlockReason(snapshot, currentApplicationId);
}

export async function listRenewalEligibleBusinesses(applicantId: string): Promise<{
  records: RenewalBusinessRecordRow[];
  blockedRecords: RenewalBusinessRecordRow[];
}> {
  const rows: any[] = await prisma.businessRecord.findMany({
    where: { applicantId },
    include: {
      location: {
        select: {
          status: true,
          latitude: true,
          longitude: true,
          barangay: true,
          address: true,
        },
      },
      applications: {
        select: {
          businessApplicationId: true,
          applicationType: true,
          status: true,
          formData: true,
          createdAt: true,
          updatedAt: true,
          permitIssuance: {
            select: {
              issuedAt: true,
              releasedAt: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
      inspections: {
        select: {
          inspectionId: true,
          status: true,
          complianceStatus: true,
          nonComplianceType: true,
          violationSeverity: true,
          revocationDecision: true,
          revocationSettledAt: true,
          isSettled: true,
          forcedClosure: true,
          complianceCaseStatus: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const records = rows.map((row: any) => {
    const snapshot: BusinessSnapshot = {
      id: row.businessRecordId,
      registrationNumber: row.registrationNumber,
      businessName: row.businessName,
      businessStatus: row.businessStatus,
      closedAt: row.closedAt,
      permitExpirationDate: row.permitExpirationDate ?? null,
      hasRevokedPermit: row.businessStatus === "INACTIVE",
      location: row.location,
      applications: row.applications,
      inspections: row.inspections,
      businessInfo: extractRenewalBusinessInfo(row),
    };

    const renewalEligibility = getBusinessRenewalBlockReason(snapshot);

    return {
      id: row.businessRecordId,
      registrationNumber: row.registrationNumber,
      businessName: row.businessName,
      businessStatus: row.businessStatus as "ACTIVE" | "INACTIVE" | "CLOSED",
      hasRevokedPermit: row.businessStatus === "INACTIVE",
      closedAt: row.closedAt ? row.closedAt.toISOString() : null,
      permitExpirationDate: row.permitExpirationDate ? new Date(row.permitExpirationDate).toISOString() : null,
      lastPermitIssuedAt: renewalEligibility.lastPermitIssuedAt ?? null,
      renewalEligibleAt: renewalEligibility.renewalEligibleAt ?? null,
      daysUntilRenewal: renewalEligibility.daysUntilRenewal ?? null,
      permitRenewalStatus: renewalEligibility.permitRenewalStatus,
      businessInfo: snapshot.businessInfo,
      renewalEligibility,
    };
  });

  return {
    records: records.filter((record) => record.renewalEligibility.eligible),
    blockedRecords: records.filter((record) => !record.renewalEligibility.eligible),
  };
}
