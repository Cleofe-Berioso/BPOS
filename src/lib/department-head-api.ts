import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { DocumentValidationStatus } from "@prisma/client";
import {
  mapDocumentValidationStatusToUi,
  remarksRequiredForValidationStatus,
} from "@/lib/document-validation";
import { assertRequiredDocumentsReadyForApproval } from "@/lib/document-validation-server";
import { assertStatusTransition } from "@/lib/application-status";
import { mapDbStatusToUi } from "@/lib/application-mappers";
import { createAuditLog } from "@/lib/audit-log";
import { getJitInspectionChecklist } from "@/lib/jit-declared-inputs";
import { buildPaginatedResult, resolvePagination, type PaginatedResult } from "@/lib/pagination";
import { getJitInspectionCycleStartedAt } from "@/lib/jit-settings";

export function formatSeverityLabel(severity?: string | null): string {
  if (!severity) return "Not Specified";
  switch (severity.toUpperCase()) {
    case "MINOR":
      return "Minor";
    case "MAJOR":
      return "Major";
    case "SEVERE":
      return "Severe";
    default:
      return severity;
  }
}

function formatRevocationHistoryRemarks(
  eventType:
    | "REVOCATION_REVIEW_ENTERED"
    | "REVOCATION_APPROVED"
    | "REVOCATION_DENIED"
    | "SEVERITY_UPDATED",
  officerName: string,
  remarks?: string | null,
  severityLevel?: string | null
): string {
  let prefix = "";
  switch (eventType) {
    case "REVOCATION_REVIEW_ENTERED":
      prefix = "Revocation review initiated by";
      break;
    case "REVOCATION_APPROVED":
      prefix = "Revocation approved by";
      break;
    case "REVOCATION_DENIED":
      prefix = "Revocation denied by";
      break;
    case "SEVERITY_UPDATED":
      prefix = "Severity Level updated by";
      break;
  }
  const severityPart = severityLevel
    ? `Severity Level: ${formatSeverityLabel(severityLevel)}.`
    : "";
  const remarksPart = remarks?.trim() ? `Remarks: ${remarks.trim()}` : "";
  return [prefix ? `${prefix} ${officerName}.` : "", severityPart, remarksPart]
    .filter(Boolean)
    .join(" ");
}


type DepartmentHeadAction = "APPROVE" | "RETURN" | "REJECT";
type RevocationDecisionAction = "APPROVE" | "DENY";

type DbApplicationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "DEPARTMENT_HEAD_REVIEW"
  | "DEPARTMENT_HEAD_APPROVED"
  | "ASSESSED"
  | "APPROVED_FOR_PAYMENT"
  | "PAID"
  | "FOR_RELEASE"
  | "RELEASED"
  | "REVOCATION_REVIEW"
  | "REVOKED"
  | "RETURNED_FOR_CORRECTION"
  | "REJECTED";

export interface DepartmentHeadApprovalRow {
  id: string;
  applicationNumber: string;
  applicationType: "NEW" | "RENEWAL" | "CLOSURE";
  closureType: string | null;
  closureTypeOtherReason: string | null;
  ownerName: string;
  businessName: string;
  businessType: string;
  lineOfBusiness: string;
  businessAddress: string;
  submittedDate: string;
  updatedDate: string;
  currentStatus: string;
  bploRemarks: string | null;
  formData: Record<string, unknown>;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actorRole: string;
    remarks: string | null;
    createdAt: string;
  }>;
  documents: Array<{
    id: string;
    documentName: string;
    fileName: string;
    uploadedAt: string;
    validationStatus?: string;
    validationRemarks?: string | null;
  }>;
}

export interface DepartmentHeadPermitToRevokeRow {
  inspectionId: string;
  businessRecordId: string;
  applicationId: string;
  applicationNumber: string;
  permitOrCertificateNumber: string | null;
  businessName: string;
  tradeName: string | null;
  businessType: string;
  ownerName: string;
  applicantName: string;
  businessAddress: string;
  lineOfBusiness: string;
  inspectionDate: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  inspectorName: string;
  inspectorComment: string | null;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  hasEvidence: boolean;
  inspectionStatus: string;
  applicationStatus: string;
  violationSeverity: string | null;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actorRole: string;
    actorName?: string | null;
    remarks: string | null;
    createdAt: string;
  }>;
}

export interface DepartmentHeadInspectionVerificationRow {
  inspectionId: string;
  businessRecordId: string;
  applicationId: string;
  applicationNumber: string;
  permitOrCertificateNumber: string | null;
  businessName: string;
  tradeName: string | null;
  ownerName: string;
  applicantName: string;
  businessAddress: string;
  businessType: string;
  lineOfBusiness: string;
  inspectionDate: string;
  inspectorName: string;
  inspectionStatus: string;
  complianceStatus: string;
  inspectorComment: string | null;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  hasEvidence: boolean;
  applicationStatus: string;
}

export interface DepartmentHeadCompliantListRow {
  inspectionId: string;
  businessRecordId: string;
  applicationId: string;
  applicationNumber: string;
  permitOrCertificateNumber: string | null;
  businessName: string;
  tradeName: string | null;
  ownerName: string;
  applicantName: string;
  businessAddress: string;
  businessType: string;
  lineOfBusiness: string;
  jitComment: string | null;
  inspectionDate: string;
  verifiedAt: string;
  verifiedBy: string;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  hasEvidence: boolean;
  inspectionStatus: string;
}

export interface DepartmentHeadRevokedPermitRow {
  inspectionId: string;
  businessRecordId: string;
  applicationId: string;
  applicationNumber: string;
  permitOrCertificateNumber: string | null;
  businessName: string;
  ownerName: string;
  applicantName: string;
  businessAddress: string;
  lineOfBusiness: string;
  jitInspectionDate: string;
  jitInspectorName: string;
  jitComment: string | null;
  revocationRemarks: string | null;
  revocationDecisionDate: string;
  decidedByName: string;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  hasEvidence: boolean;
  inspectionStatus: string;
  applicationStatus: string;
  businessStatus: string;
  revocationSettledAt: string | null;
  revocationSettledBy: string | null;
  revocationSettlementRemarks: string | null;
  isSettled: boolean;
}

function toDateTime(date: Date | null): string {
  if (!date) return "-";
  return date.toISOString();
}

function getTextField(formData: unknown, key: string, fallback = "-"): string {
  if (!formData || typeof formData !== "object" || Array.isArray(formData)) {
    return fallback;
  }
  const maybe = formData as Record<string, unknown>;
  const value = maybe[key];
  if (typeof value === "string" && value.trim().length > 0) return value;
  return fallback;
}

function getNextStatus(action: DepartmentHeadAction): DbApplicationStatus {
  if (action === "APPROVE") return "DEPARTMENT_HEAD_APPROVED";
  if (action === "RETURN") return "RETURNED_FOR_CORRECTION";
  return "REJECTED";
}

function remarksRequired(action: DepartmentHeadAction): boolean {
  return action === "RETURN" || action === "REJECT";
}

function toRevocationInspectionStatus(action: RevocationDecisionAction) {
  return action === "APPROVE" ? "REVOKED" : "VERIFIED_COMPLIANT";
}

export async function listDepartmentHeadApprovalQueue(): Promise<DepartmentHeadApprovalRow[]> {
  const result = await listDepartmentHeadApprovalQueuePaginated({ page: 1, pageSize: 50 });
  return result.records;
}

export async function listDepartmentHeadApprovalQueuePaginated(options?: {
  page?: number | string;
  pageSize?: number | string;
}): Promise<PaginatedResult<DepartmentHeadApprovalRow>> {
  const { page, pageSize, skip, take } = resolvePagination(options);
  const where = { status: "DEPARTMENT_HEAD_REVIEW" as const };

  const [rows, totalCount] = await Promise.all([
    prisma.businessApplication.findMany({
      where,
      include: {
        applicant: { select: { name: true } },
        businessRecord: { select: { businessName: true } },
        documents: { orderBy: { uploadedAt: "asc" } },
        history: {
          include: {
            actor: {
              select: {
                role: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
      skip,
      take,
    }),
    prisma.businessApplication.count({ where }),
  ]);

  const records = rows.map((row: any) => ({
    id: row.businessApplicationId ?? row.id,
    applicationNumber: row.applicationNumber,
    applicationType: row.applicationType,
    closureType: row.closureType ?? null,
    closureTypeOtherReason: row.closureTypeOtherReason ?? null,
    ownerName: getTextField(row.formData, "ownerName", row.applicant?.name ?? "-"),
    businessName: getTextField(row.formData, "businessName", row.businessRecord?.businessName ?? "-"),
    businessType: getTextField(row.formData, "businessType"),
    lineOfBusiness: getTextField(
      row.formData,
      "closureLineOfBusiness",
      getTextField(row.formData, "lineOfBusiness")
    ),
    businessAddress: getTextField(row.formData, "businessAddress"),
    submittedDate: toDateTime(row.submittedAt),
    updatedDate: toDateTime(row.updatedAt),
    currentStatus: mapDbStatusToUi(row.status),
    bploRemarks:
      row.history.find((item: any) => item.actorRole === "BPLO" && typeof item.remarks === "string" && item.remarks.trim().length > 0)?.remarks?.trim() || null,
    formData: (row.formData ?? {}) as Record<string, unknown>,
    history: row.history.map((item: any) => ({
      id: item.applicationHistoryId ?? item.id,
      fromStatus: item.fromStatus ? mapDbStatusToUi(item.fromStatus) : null,
      toStatus: mapDbStatusToUi(item.toStatus),
      actorRole: item.actorRole,
      remarks: item.remarks,
      createdAt: item.createdAt.toISOString(),
    })),
    documents: row.documents.map((doc: any) => ({
      id: doc.applicationDocumentId ?? doc.id,
      documentName: doc.documentName,
      fileName: doc.fileName,
      uploadedAt: doc.uploadedAt.toISOString(),
      validationStatus: mapDocumentValidationStatusToUi(doc.validationStatus),
      validationRemarks: doc.validationRemarks ?? null,
    })),
  }));

  return buildPaginatedResult(records, totalCount, page, pageSize);
}

export async function applyDepartmentHeadAction(
  applicationId: string,
  departmentHeadUserId: string,
  action: DepartmentHeadAction,
  remarks?: string
) {
  const normalizedRemarks = remarks?.trim();

  if (remarksRequired(action) && !normalizedRemarks) {
    throw new Error("Remarks are required for this action");
  }

  // Document readiness uses the global Prisma client — run it before opening an
  // interactive transaction so we do not hold a 5s txn open for extra queries.
  if (action === "APPROVE") {
    const precheck = await prisma.businessApplication.findUnique({
      where: { businessApplicationId: applicationId },
      select: { businessApplicationId: true, status: true },
    });
    if (!precheck) {
      throw new Error("Application not found");
    }
    if (precheck.status !== "DEPARTMENT_HEAD_REVIEW") {
      throw new Error("Application is not in Department Head review stage");
    }
    await assertRequiredDocumentsReadyForApproval(applicationId);
  }

  return prisma.$transaction(
    async (tx: any) => {
      const current = await tx.businessApplication.findUnique({
        where: { businessApplicationId: applicationId },
        select: { businessApplicationId: true, status: true, applicationNumber: true, applicationType: true },
      });

      if (!current) {
        throw new Error("Application not found");
      }

      if (current.status !== "DEPARTMENT_HEAD_REVIEW") {
        throw new Error("Application is not in Department Head review stage");
      }

      const nextStatus = getNextStatus(action);
      assertStatusTransition(current.status, nextStatus);

      const updated = await tx.businessApplication.update({
        where: { businessApplicationId: current.businessApplicationId },
        data: { status: nextStatus },
        select: { businessApplicationId: true, applicationNumber: true, status: true },
      });

      await tx.applicationHistory.create({
        data: {
          applicationId: current.businessApplicationId,
          actorId: departmentHeadUserId,
          actorRole: "DEPARTMENT_HEAD",
          fromStatus: current.status,
          toStatus: nextStatus,
          remarks: normalizedRemarks ?? null,
        },
      });

      return {
        id: updated.businessApplicationId,
        applicationNumber: updated.applicationNumber,
        applicationType: current.applicationType,
        status: mapDbStatusToUi(updated.status),
      };
    },
    { timeout: 60_000, maxWait: 10_000 }
  );
}

export async function updateDepartmentHeadDocumentValidation(
  applicationId: string,
  documentId: string,
  departmentHeadUserId: string,
  input: {
    status: DocumentValidationStatus;
    remarks?: string;
  }
) {
  const application = await prisma.businessApplication.findFirst({
    where: { businessApplicationId: applicationId },
    select: { businessApplicationId: true, status: true },
  });

  if (!application) {
    throw new Error("Application not found");
  }

  if (application.status !== "DEPARTMENT_HEAD_REVIEW") {
    throw new Error("Application is not available for Department Head review");
  }

  const document = await prisma.applicationDocument.findFirst({
    where: { applicationDocumentId: documentId, applicationId },
  });

  if (!document) {
    throw new Error("Document not found");
  }

  const normalizedRemarks = input.remarks?.trim() ?? "";
  if (remarksRequiredForValidationStatus(input.status) && !normalizedRemarks) {
    throw new Error("Remarks are required for this validation status");
  }

  const updated = await prisma.applicationDocument.update({
    where: { applicationDocumentId: document.applicationDocumentId },
    data: {
      validationStatus: input.status,
      validationRemarks: normalizedRemarks || null,
      validatedAt: new Date(),
      validatedById: departmentHeadUserId,
    },
  });

  return {
    id: updated.applicationDocumentId,
    documentName: updated.documentName,
    fileName: updated.fileName,
    mimeType: updated.mimeType,
    sizeBytes: updated.sizeBytes,
    uploadedAt: updated.uploadedAt.toISOString(),
    validationStatus: mapDocumentValidationStatusToUi(updated.validationStatus),
    validationRemarks: updated.validationRemarks,
    validatedAt: updated.validatedAt ? updated.validatedAt.toISOString() : null,
  };
}

export async function listDepartmentHeadRevocationQueue(): Promise<DepartmentHeadPermitToRevokeRow[]> {
  const result = await listDepartmentHeadRevocationQueuePaginated({ page: 1, pageSize: 50 });
  return result.records;
}

export async function listDepartmentHeadRevocationQueuePaginated(options?: {
  page?: number | string;
  pageSize?: number | string;
}): Promise<PaginatedResult<DepartmentHeadPermitToRevokeRow>> {
  const { page, pageSize, skip, take } = resolvePagination(options);
  const where = {
    status: "VERIFIED_NON_COMPLIANT" as const,
    complianceStatus: "NON_COMPLIANT" as const,
    revocationDecision: null,
    application: {
      status: "REVOCATION_REVIEW" as const,
    },
  };

  const [rows, totalCount] = await Promise.all([
    prisma.inspection.findMany({
      where,
      include: {
        inspector: { select: { name: true } },
        decidedBy: { select: { name: true } },
        revocationSettledBy: { select: { name: true } },
        application: {
          select: {
            businessApplicationId: true,
            applicationNumber: true,
            status: true,
            permitIssuance: { select: { documentNumber: true } },
            history: {
              select: {
                applicationHistoryId: true,
                fromStatus: true,
                toStatus: true,
                actorRole: true,
                remarks: true,
                createdAt: true,
                actor: { select: { name: true } },
              },
              orderBy: { createdAt: "desc" },
            },
          },
        },
        businessRecord: {
          select: {
            businessName: true,
            tradeName: true,
            businessType: true,
            ownerName: true,
            businessAddress: true,
            lineOfBusiness: true,
            applicant: { select: { name: true } },
          },
        },
      },
      orderBy: [{ createdAt: "asc" }],
      skip,
      take,
    }),
    prisma.inspection.count({ where }),
  ]);

  const records = rows
    .filter((row: any) => Boolean(row.application))
    .map((row: any) => ({
      inspectionId: row.inspectionId ?? row.id,
      businessRecordId: row.businessRecordId,
      applicationId: row.applicationId ?? row.application?.businessApplicationId,
      applicationNumber: row.application.applicationNumber,
      permitOrCertificateNumber: row.application.permitIssuance?.documentNumber ?? null,
      businessName: row.businessRecord.businessName,
      tradeName: row.businessRecord.tradeName ?? null,
      businessType: row.businessRecord.businessType ?? "-",
      ownerName: row.businessRecord.ownerName,
      applicantName: row.businessRecord.applicant?.name ?? "-",
      businessAddress: row.businessRecord.businessAddress,
      lineOfBusiness: row.businessRecord.lineOfBusiness ?? "-",
      inspectionDate: row.createdAt.toISOString(),
      verifiedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
      verifiedBy: row.decidedBy?.name ?? null,
      inspectorName: row.inspector.name,
      inspectorComment: row.comment?.trim() || null,
      evidenceFileName: row.evidenceFileName,
      evidenceMimeType: row.evidenceMimeType,
      hasEvidence: Boolean(row.evidenceStoragePath),
      inspectionStatus: row.status,
      applicationStatus: mapDbStatusToUi(row.application.status),
      violationSeverity: row.violationSeverity ?? null,
      history: (row.application?.history ?? []).map((h: any) => ({
        id: h.applicationHistoryId,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        actorRole: h.actorRole ?? "USER",
        actorName: h.actor?.name ?? null,
        remarks: h.remarks ?? null,
        createdAt: h.createdAt.toISOString(),
      })),
    }));

  return buildPaginatedResult(records, totalCount, page, pageSize);
}

export async function listDepartmentHeadInspectionVerificationQueue(): Promise<DepartmentHeadInspectionVerificationRow[]> {
  const result = await listDepartmentHeadInspectionVerificationQueuePaginated({
    page: 1,
    pageSize: 50,
  });
  return result.records;
}

export async function listDepartmentHeadInspectionVerificationQueuePaginated(options?: {
  page?: number | string;
  pageSize?: number | string;
}): Promise<PaginatedResult<DepartmentHeadInspectionVerificationRow>> {
  const { page, pageSize, skip, take } = resolvePagination(options);
  const where = {
    status: "DH_VERIFICATION_PENDING" as const,
    application: {
      status: "RELEASED" as const,
    },
    businessRecord: {
      businessStatus: "ACTIVE" as const,
    },
  };

  const [rows, totalCount] = await Promise.all([
    prisma.inspection.findMany({
      where,
      include: {
        inspector: { select: { name: true } },
        application: {
          select: {
            businessApplicationId: true,
            applicationNumber: true,
            status: true,
            applicationType: true,
            permitIssuance: { select: { documentNumber: true } },
          },
        },
        businessRecord: {
          select: {
            businessName: true,
            tradeName: true,
            businessType: true,
            ownerName: true,
            businessAddress: true,
            lineOfBusiness: true,
            applicant: { select: { name: true } },
          },
        },
      },
      orderBy: [{ createdAt: "asc" }],
      skip,
      take,
    }),
    prisma.inspection.count({ where }),
  ]);

  const records = rows
    .filter((row: any) => Boolean(row.application))
    .map((row: any) => ({
      inspectionId: row.inspectionId ?? row.id,
      businessRecordId: row.businessRecordId,
      applicationId: row.applicationId ?? row.application?.businessApplicationId,
      applicationNumber: row.application.applicationNumber,
      permitOrCertificateNumber: row.application.permitIssuance?.documentNumber ?? null,
      businessName: row.businessRecord.businessName,
      tradeName: row.businessRecord.tradeName ?? null,
      ownerName: row.businessRecord.ownerName,
      applicantName: row.businessRecord.applicant?.name ?? "-",
      businessAddress: row.businessRecord.businessAddress,
      businessType: row.businessRecord.businessType ?? "-",
      lineOfBusiness: row.businessRecord.lineOfBusiness ?? "-",
      inspectionDate: row.createdAt.toISOString(),
      inspectorName: row.inspector.name,
      inspectionStatus: row.status,
      complianceStatus: row.complianceStatus,
      inspectorComment: row.comment?.trim() || null,
      evidenceFileName: row.evidenceFileName,
      evidenceMimeType: row.evidenceMimeType,
      hasEvidence: Boolean(row.evidenceStoragePath),
      applicationStatus: mapDbStatusToUi(row.application.status),
    }));

  return buildPaginatedResult(records, totalCount, page, pageSize);
}

export async function getDepartmentHeadInspectionChecklistForVerification(inspectionId: string) {
  const inspection = await prisma.inspection.findFirst({
    where: {
      inspectionId,
      status: "DH_VERIFICATION_PENDING",
    },
    select: { inspectionId: true },
  });

  if (!inspection) {
    throw new Error("Inspection not found");
  }

  return getJitInspectionChecklist(inspectionId);
}

export interface DepartmentHeadSettlementRow {
  inspectionId: string;
  businessRecordId: string;
  applicationId: string | null;
  applicationNumber: string | null;
  permitOrCertificateNumber: string | null;
  businessName: string;
  tradeName: string | null;
  ownerName: string;
  applicantName: string;
  businessAddress: string;
  lineOfBusiness: string;
  nonComplianceType: string | null;
  violationSeverity: string | null;
  complianceCaseStatus: string;
  inspectionRemarks: string | null;
  verificationRemarks: string | null;
  verifiedAt: string | null;
  deadlineAt: string | null;
}

/**
 * List eligible settlement cases for Department Head
 */
export async function listDepartmentHeadSettlementCases(): Promise<DepartmentHeadSettlementRow[]> {
  const rows = await prisma.inspection.findMany({
    where: {
      nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
      violationSeverity: { in: ["MINOR", "MAJOR"] },
      complianceCaseStatus: "FLAGGED_UNSETTLED",
      isSettled: false,
      forcedClosure: false,
    },
    include: {
      decidedBy: { select: { name: true } },
      application: { select: { businessApplicationId: true, applicationNumber: true, permitIssuance: { select: { documentNumber: true } } } },
      businessRecord: { select: { businessRecordId: true, businessName: true, tradeName: true, ownerName: true, businessAddress: true, lineOfBusiness: true, applicant: { select: { name: true, userId: true } }, phone: true } },
    },
    orderBy: [{ createdAt: "asc" }],
  });

  return rows.map((row: any) => ({
    inspectionId: row.inspectionId ?? row.id,
    businessRecordId: row.businessRecordId,
    applicationId: row.applicationId ?? null,
    applicationNumber: row.application?.applicationNumber ?? null,
    permitOrCertificateNumber: row.application?.permitIssuance?.documentNumber ?? null,
    businessName: row.businessRecord.businessName,
    tradeName: row.businessRecord.tradeName ?? null,
    ownerName: row.businessRecord.ownerName,
    applicantName: row.businessRecord.applicant?.name ?? "-",
    businessAddress: row.businessRecord.businessAddress,
    lineOfBusiness: row.businessRecord.lineOfBusiness ?? "-",
    nonComplianceType: row.nonComplianceType ?? null,
    violationSeverity: row.violationSeverity ?? null,
    complianceCaseStatus: row.complianceCaseStatus,
    inspectionRemarks: row.comment?.trim() || null,
    verificationRemarks: row.decidedAt ? `Verified by Department Head` : null,
    verifiedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    deadlineAt: row.deadlineAt ? row.deadlineAt.toISOString() : null,
  }));
}

/**
 * Mark an eligible inspection compliance case as settled
 */
export async function applyDepartmentHeadSettlement(
  inspectionId: string,
  departmentHeadUserId: string,
  settlementRemarks?: string
) {
  const normalizedRemarks = settlementRemarks?.trim();
  if (!normalizedRemarks) throw new Error("Settlement remarks are required");

  return prisma.$transaction(
    async (tx: any) => {
      const inspection = await tx.inspection.findUnique({
        where: { inspectionId },
        include: {
          application: { select: { businessApplicationId: true, applicationNumber: true, status: true } },
          businessRecord: {
            select: {
              businessRecordId: true,
              businessName: true,
              ownerName: true,
              applicant: { select: { userId: true, name: true } },
              phone: true,
            },
          },
        },
      });

      if (!inspection) throw new Error("Inspection not found");

      if (inspection.nonComplianceType !== "GOVERNMENT_AGENCY_RELATED") {
        throw new Error("Only government-agency-related cases can be settled here");
      }

      if (!inspection.violationSeverity || !["MINOR", "MAJOR"].includes(inspection.violationSeverity)) {
        throw new Error("Only MINOR or MAJOR cases can be settled through this action");
      }

      if (inspection.complianceCaseStatus !== "FLAGGED_UNSETTLED") {
        throw new Error("Case is not in FLAGGED_UNSETTLED status");
      }

      if (inspection.isSettled) {
        throw new Error("Case is already settled");
      }

      if (inspection.forcedClosure) {
        throw new Error("Forced closure cases cannot be settled here");
      }

      const previousStatus = inspection.complianceCaseStatus;
      const previousApplicationStatus = inspection.application?.status ?? null;
      let restoredApplicationStatus: string | null = null;

      const updated = await tx.inspection.update({
        where: { inspectionId: inspection.inspectionId },
        data: {
          isSettled: true,
          settledAt: new Date(),
          settledById: departmentHeadUserId,
          complianceCaseStatus: "SETTLED",
          settlementRemarks: normalizedRemarks,
          complianceStatus: "COMPLIANT",
          status: "VERIFIED_COMPLIANT",
          decidedById: departmentHeadUserId,
          decidedAt: new Date(),
        },
      });

      if (inspection.businessRecordId) {
        await tx.businessRecord.update({
          where: { businessRecordId: inspection.businessRecordId },
          data: { businessStatus: "ACTIVE" },
        });
      }

      // Settled minor/major government cases leave the revocation track so renewal can proceed.
      if (inspection.application?.businessApplicationId && inspection.application.status === "REVOCATION_REVIEW") {
        assertStatusTransition(inspection.application.status, "RELEASED");
        await tx.businessApplication.update({
          where: { businessApplicationId: inspection.application.businessApplicationId },
          data: { status: "RELEASED" },
        });
        restoredApplicationStatus = "RELEASED";

        await tx.applicationHistory.create({
          data: {
            applicationId: inspection.application.businessApplicationId,
            actorId: departmentHeadUserId,
            actorRole: "DEPARTMENT_HEAD",
            fromStatus: previousApplicationStatus,
            toStatus: "RELEASED",
            remarks: `Department Head marked flagged case as SETTLED and restored the permit for renewal. Remarks: ${normalizedRemarks}`,
          },
        });
      } else if (inspection.application?.businessApplicationId) {
        await tx.applicationHistory.create({
          data: {
            applicationId: inspection.application.businessApplicationId,
            actorId: departmentHeadUserId,
            actorRole: "DEPARTMENT_HEAD",
            fromStatus: inspection.application.status,
            toStatus: inspection.application.status,
            remarks: `Department Head marked flagged case as SETTLED. Remarks: ${normalizedRemarks}`,
          },
        });
      }

      return {
        inspectionId: updated.inspectionId,
        applicationId: inspection.application?.businessApplicationId ?? null,
        businessRecordId: inspection.businessRecordId,
        complianceCaseStatus: updated.complianceCaseStatus,
        settledAt: updated.settledAt,
        restoredApplicationStatus,
      };
    },
    { timeout: 60_000, maxWait: 10_000 }
  );
}

export async function applyDepartmentHeadInspectionVerification(
  inspectionId: string,
  departmentHeadUserId: string,
  remarks?: string,
  nonComplianceType?: string,
  violationSeverity?: string,
  complianceDecision?: string
) {
  const normalizedRemarks = remarks?.trim();

  if (!normalizedRemarks) {
    throw new Error("Verification remarks are required");
  }

  return prisma.$transaction(async (tx: any) => {
    const inspection = await tx.inspection.findUnique({
      where: { inspectionId },
      include: {
        inspector: { select: { name: true } },
        application: {
          select: {
            businessApplicationId: true,
            status: true,
            applicationNumber: true,
            applicantId: true,
            applicant: { select: { email: true } },
            permitIssuance: { select: { documentNumber: true } },
          },
        },
        businessRecord: {
          select: {
            businessRecordId: true,
            businessStatus: true,
            businessName: true,
          },
        },
      },
    });

    if (!inspection) {
      throw new Error("Inspection not found");
    }

    if (inspection.status !== "DH_VERIFICATION_PENDING") {
      throw new Error("Inspection is not pending Department Head verification");
    }

    if (!inspection.application || inspection.application.status !== "RELEASED") {
      throw new Error("Inspection application is not released");
    }

    if (!inspection.businessRecord || inspection.businessRecord.businessStatus !== "ACTIVE") {
      throw new Error("Business is not active");
    }

    if (inspection.inspectorId === departmentHeadUserId) {
      throw new Error("JIT cannot verify its own submitted inspection");
    }

    if (inspection.complianceStatus === "COMPLIANT" || (inspection.complianceStatus === "PENDING_REVIEW" && complianceDecision === "COMPLIANT")) {
      await tx.inspection.update({
        where: { inspectionId: inspection.inspectionId },
        data: {
          status: "VERIFIED_COMPLIANT",
          complianceStatus: "COMPLIANT",
          decidedById: departmentHeadUserId,
          decidedAt: new Date(),
        },
      });

      await tx.applicationHistory.create({
        data: {
          applicationId: inspection.application.businessApplicationId,
          actorId: departmentHeadUserId,
          actorRole: "DEPARTMENT_HEAD",
          fromStatus: "RELEASED",
          toStatus: "RELEASED",
          remarks: `Department Head verified COMPLIANT inspection. Remarks: ${normalizedRemarks}`,
        },
      });

      return {
        inspectionId: inspection.inspectionId,
        applicationId: inspection.application.businessApplicationId,
        applicationNumber: inspection.application.applicationNumber,
        inspectionStatus: "VERIFIED_COMPLIANT",
        applicationStatus: mapDbStatusToUi(inspection.application.status),
        complianceStatus: inspection.complianceStatus,
      };
    }

    // NON_COMPLIANT path: require nonComplianceType and violationSeverity
    const validNonComplianceTypes = ["GOVERNMENT_AGENCY_RELATED", "RENEWAL_RELATED"];
    const validViolationSeverities = ["MINOR", "MAJOR", "SEVERE"];

    if (!nonComplianceType || !validNonComplianceTypes.includes(nonComplianceType)) {
      throw new Error("non-compliance type is required and must be GOVERNMENT_AGENCY_RELATED or RENEWAL_RELATED");
    }

    if (!violationSeverity || !validViolationSeverities.includes(violationSeverity)) {
      throw new Error("Severity Level is required and must be MINOR, MAJOR, or SEVERE");
    }

    // Determine complianceCaseStatus and forced closure flags based on severity and type
    let complianceCaseStatus = "FLAGGED_UNSETTLED";
    let forcedClosureFlag = false;
    let forcedClosureAtTime: Date | null = null;

    // GOVERNMENT_AGENCY_RELATED + SEVERE => FORCED_CLOSURE_PENDING + forcedClosure
    if (nonComplianceType === "GOVERNMENT_AGENCY_RELATED" && violationSeverity === "SEVERE") {
      complianceCaseStatus = "FORCED_CLOSURE_PENDING";
      forcedClosureFlag = true;
      forcedClosureAtTime = new Date();
    }

    // All other combinations are FLAGGED_UNSETTLED for settlement workflow

    assertStatusTransition(inspection.application.status, "REVOCATION_REVIEW");

    await tx.businessApplication.update({
      where: { businessApplicationId: inspection.application.businessApplicationId },
      data: { status: "REVOCATION_REVIEW" },
    });

    await tx.inspection.update({
      where: { inspectionId: inspection.inspectionId },
      data: {
        status: "VERIFIED_NON_COMPLIANT",
        complianceStatus: "NON_COMPLIANT",
        decidedById: departmentHeadUserId,
        decidedAt: new Date(),
        nonComplianceType: nonComplianceType,
        violationSeverity: violationSeverity,
        complianceCaseStatus: complianceCaseStatus,
        isSettled: false,
        forcedClosure: forcedClosureFlag,
        forcedClosureAt: forcedClosureAtTime,
        forcedClosureById: forcedClosureFlag ? departmentHeadUserId : null,
      },
    });

    const departmentHeadUser = await tx.user.findUnique({
      where: { userId: departmentHeadUserId },
      select: { name: true },
    });

    await tx.applicationHistory.create({
      data: {
        applicationId: inspection.application.businessApplicationId,
        actorId: departmentHeadUserId,
        actorRole: "DEPARTMENT_HEAD",
        fromStatus: "RELEASED",
        toStatus: "REVOCATION_REVIEW",
        remarks: formatRevocationHistoryRemarks(
          "REVOCATION_REVIEW_ENTERED",
          departmentHeadUser?.name ?? "Department Head",
          normalizedRemarks,
          violationSeverity
        ),
      },
    });

    return {
      inspectionId: inspection.inspectionId,
      applicationId: inspection.application.businessApplicationId,
      applicationNumber: inspection.application.applicationNumber,
      inspectionStatus: "VERIFIED_NON_COMPLIANT",
      applicationStatus: mapDbStatusToUi("REVOCATION_REVIEW"),
      complianceStatus: inspection.complianceStatus,
      nonComplianceType,
      violationSeverity,
      complianceCaseStatus,
    };
  });
}

export async function listDepartmentHeadCompliantListPaginated(options?: {
  page?: number | string;
  pageSize?: number | string;
}): Promise<PaginatedResult<DepartmentHeadCompliantListRow>> {
  const { page, pageSize, skip, take } = resolvePagination(options);
  const cycleStartedAt = await getJitInspectionCycleStartedAt();

  const inspections = await prisma.inspection.findMany({
    where: {
      ...(cycleStartedAt ? { createdAt: { gte: cycleStartedAt } } : {}),
      application: {
        status: "RELEASED",
      },
      businessRecord: {
        businessStatus: "ACTIVE",
      },
    },
    include: {
      inspector: { select: { name: true } },
      decidedBy: { select: { name: true } },
      settledBy: { select: { name: true } },
      application: {
        select: {
          businessApplicationId: true,
          applicationNumber: true,
          permitIssuance: { select: { documentNumber: true } },
        },
      },
      businessRecord: {
        select: {
          businessName: true,
          tradeName: true,
          businessType: true,
          ownerName: true,
          businessAddress: true,
          lineOfBusiness: true,
          applicant: { select: { name: true } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { decidedAt: "desc" }],
  });

  // Group by businessRecordId to keep only the CURRENT (most recent) inspection per business
  const latestByBusiness = new Map<string, (typeof inspections)[number]>();
  for (const row of inspections) {
    if (!latestByBusiness.has(row.businessRecordId)) {
      latestByBusiness.set(row.businessRecordId, row);
    }
  }

  const compliantRows: DepartmentHeadCompliantListRow[] = [];

  for (const row of latestByBusiness.values()) {
    const isCompliant =
      (row.status === "VERIFIED_COMPLIANT" && row.complianceStatus === "COMPLIANT") ||
      (row.isSettled === true && row.complianceCaseStatus === "SETTLED") ||
      row.revocationDecision === "DENIED" ||
      row.status === "REVOCATION_DENIED";

    const isRevokedOrRestricted =
      row.status === "REVOKED" ||
      row.revocationDecision === "APPROVED" ||
      row.complianceCaseStatus === "FORCED_CLOSURE_PENDING" ||
      row.complianceCaseStatus === "EXPIRED_UNSETTLED" ||
      Boolean(row.forcedClosure);

    if (!isCompliant || isRevokedOrRestricted) {
      continue;
    }

    if (!row.application) {
      continue;
    }

    compliantRows.push({
      inspectionId: row.inspectionId ?? (row as any).id,
      businessRecordId: row.businessRecordId,
      applicationId: row.applicationId ?? row.application.businessApplicationId,
      applicationNumber: row.application.applicationNumber,
      permitOrCertificateNumber: row.application.permitIssuance?.documentNumber ?? null,
      businessName: row.businessRecord.businessName,
      tradeName: row.businessRecord.tradeName ?? null,
      ownerName: row.businessRecord.ownerName,
      applicantName: row.businessRecord.applicant?.name ?? "-",
      businessAddress: row.businessRecord.businessAddress,
      businessType: row.businessRecord.businessType ?? "-",
      lineOfBusiness: row.businessRecord.lineOfBusiness ?? "-",
      jitComment: row.comment?.trim() || null,
      inspectionDate: row.createdAt.toISOString(),
      verifiedAt: (row.decidedAt ?? row.settledAt ?? row.createdAt).toISOString(),
      verifiedBy:
        row.decidedBy?.name ?? row.settledBy?.name ?? row.inspector?.name ?? "Department Head",
      evidenceFileName: row.evidenceFileName,
      evidenceMimeType: row.evidenceMimeType,
      hasEvidence: Boolean(row.evidenceStoragePath),
      inspectionStatus: "VERIFIED_COMPLIANT",
    });
  }

  compliantRows.sort(
    (a, b) => new Date(b.verifiedAt).getTime() - new Date(a.verifiedAt).getTime()
  );

  const totalCount = compliantRows.length;
  const paginatedRows = compliantRows.slice(skip, skip + take);

  return buildPaginatedResult(paginatedRows, totalCount, page, pageSize);
}

export async function listDepartmentHeadCompliantList(): Promise<DepartmentHeadCompliantListRow[]> {
  const result = await listDepartmentHeadCompliantListPaginated({ page: 1, pageSize: 1000 });
  return result.records;
}

export async function listDepartmentHeadRevokedPermitList(): Promise<DepartmentHeadRevokedPermitRow[]> {
  const result = await listDepartmentHeadRevokedPermitListPaginated({ page: 1, pageSize: 50 });
  return result.records;
}

export async function listDepartmentHeadRevokedPermitListPaginated(options?: {
  page?: number | string;
  pageSize?: number | string;
}): Promise<PaginatedResult<DepartmentHeadRevokedPermitRow>> {
  const { page, pageSize, skip, take } = resolvePagination(options);

  const where = {
    revocationDecision: "APPROVED" as const,
    status: "REVOKED" as const,
    decidedAt: { not: null },
    application: {
      status: "REVOKED" as const,
    },
    businessRecord: {
      businessStatus: "INACTIVE" as const,
    },
  };

  const [rows, totalCount] = await Promise.all([
    prisma.inspection.findMany({
      where,
      include: {
        inspector: { select: { name: true } },
        decidedBy: { select: { name: true } },
        revocationSettledBy: { select: { name: true } },
        application: {
          select: {
            businessApplicationId: true,
            applicationNumber: true,
            status: true,
            permitIssuance: { select: { documentNumber: true } },
          },
        },
        businessRecord: {
          select: {
            businessName: true,
            ownerName: true,
            businessAddress: true,
            lineOfBusiness: true,
            businessStatus: true,
            applicant: { select: { name: true } },
          },
        },
      },
      orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.inspection.count({ where }),
  ]);

  const records = rows
    .filter((row: any) => Boolean(row.application) && Boolean(row.decidedAt))
    .map((row: any) => ({
      inspectionId: row.inspectionId ?? row.id,
      businessRecordId: row.businessRecordId,
      applicationId: row.applicationId ?? row.application?.businessApplicationId,
      applicationNumber: row.application.applicationNumber,
      permitOrCertificateNumber: row.application.permitIssuance?.documentNumber ?? null,
      businessName: row.businessRecord.businessName,
      ownerName: row.businessRecord.ownerName,
      applicantName: row.businessRecord.applicant?.name ?? "-",
      businessAddress: row.businessRecord.businessAddress,
      lineOfBusiness: row.businessRecord.lineOfBusiness ?? "-",
      jitInspectionDate: row.createdAt.toISOString(),
      jitInspectorName: row.inspector.name,
      jitComment: row.comment?.trim() || null,
      revocationRemarks: row.revocationRemarks?.trim() || null,
      revocationDecisionDate: row.decidedAt.toISOString(),
      decidedByName: row.decidedBy?.name ?? "-",
      evidenceFileName: row.evidenceFileName,
      evidenceMimeType: row.evidenceMimeType,
      hasEvidence: Boolean(row.evidenceStoragePath),
      inspectionStatus: row.status,
      applicationStatus: mapDbStatusToUi(row.application.status),
      businessStatus: row.businessRecord.businessStatus,
      revocationSettledAt: row.revocationSettledAt ? row.revocationSettledAt.toISOString() : null,
      revocationSettledBy: row.revocationSettledBy?.name ?? null,
      revocationSettlementRemarks: row.revocationSettlementRemarks?.trim() || null,
      isSettled: Boolean(row.revocationSettledAt),
    }));

  return buildPaginatedResult(records, totalCount, page, pageSize);
}

export async function applyDepartmentHeadRevocationDecision(
  inspectionId: string,
  departmentHeadUserId: string,
  action: RevocationDecisionAction,
  remarks?: string,
  severityLevel?: string
) {
  const normalizedRemarks = remarks?.trim();

  if (!normalizedRemarks) {
    throw new Error("Department Head remarks are required.");
  }

  const validSeverities = ["MINOR", "MAJOR", "SEVERE"];
  const normalizedSeverity = severityLevel?.trim().toUpperCase();
  if (normalizedSeverity && !validSeverities.includes(normalizedSeverity)) {
    throw new Error("Severity Level must be Minor, Major, or Severe.");
  }

  return prisma.$transaction(async (tx: any) => {
    const inspection = await tx.inspection.findUnique({
      where: { inspectionId },
      include: {
        inspector: { select: { name: true } },
        application: {
          select: {
            businessApplicationId: true,
            status: true,
            applicationNumber: true,
            applicantId: true,
            applicant: { select: { email: true } },
            permitIssuance: { select: { documentNumber: true } },
          },
        },
        businessRecord: {
          select: {
            businessRecordId: true,
            businessName: true,
          },
        },
      },
    });

    if (!inspection) {
      throw new Error("Inspection record not found.");
    }

    if (inspection.status !== "VERIFIED_NON_COMPLIANT") {
      throw new Error(
        `Inspection status is '${inspection.status}', expected VERIFIED_NON_COMPLIANT. Cannot proceed with revocation decision.`
      );
    }

    if (inspection.complianceStatus !== "NON_COMPLIANT") {
      throw new Error(
        `Inspection compliance status is '${inspection.complianceStatus}', expected NON_COMPLIANT. Cannot proceed.`
      );
    }

    if (inspection.revocationDecision !== null) {
      throw new Error(
        `A revocation decision has already been recorded: ${inspection.revocationDecision}. Decision cannot be changed.`
      );
    }

    if (!inspection.application) {
      throw new Error("No linked application found for this inspection.");
    }

    if (inspection.application.status === "REVOKED") {
      throw new Error("The permit/application is already marked as REVOKED.");
    }

    if (inspection.application.status !== "REVOCATION_REVIEW") {
      throw new Error(
        `Application status is '${inspection.application.status}', expected REVOCATION_REVIEW. Revocation decision cannot be applied in this state.`
      );
    }

    const finalSeverity = (normalizedSeverity || inspection.violationSeverity || null) as any;

    const departmentHeadUser = await tx.user.findUnique({
      where: { userId: departmentHeadUserId },
      select: { name: true },
    });

    const decisionDate = new Date();

    if (action === "APPROVE") {
      assertStatusTransition(inspection.application.status, "REVOKED");

      await tx.businessApplication.update({
        where: { businessApplicationId: inspection.application.businessApplicationId },
        data: { status: "REVOKED" },
      });

      await tx.businessRecord.update({
        where: { businessRecordId: inspection.businessRecord.businessRecordId },
        data: { businessStatus: "INACTIVE" },
      });

      await tx.inspection.update({
        where: { inspectionId: inspection.inspectionId },
        data: {
          status: toRevocationInspectionStatus(action),
          revocationDecision: "APPROVED",
          revocationRemarks: normalizedRemarks,
          decidedById: departmentHeadUserId,
          decidedAt: decisionDate,
          ...(finalSeverity ? { violationSeverity: finalSeverity } : {}),
        },
      });

      await tx.applicationHistory.create({
        data: {
          applicationId: inspection.application.businessApplicationId,
          actorId: departmentHeadUserId,
          actorRole: "DEPARTMENT_HEAD",
          fromStatus: "REVOCATION_REVIEW",
          toStatus: "REVOKED",
          remarks: formatRevocationHistoryRemarks(
            "REVOCATION_APPROVED",
            departmentHeadUser?.name ?? "Department Head",
            normalizedRemarks,
            finalSeverity
          ),
        },
      });
    } else {
      assertStatusTransition(inspection.application.status, "RELEASED");

      await tx.businessApplication.update({
        where: { businessApplicationId: inspection.application.businessApplicationId },
        data: { status: "RELEASED" },
      });

      await tx.businessRecord.update({
        where: { businessRecordId: inspection.businessRecord.businessRecordId },
        data: { businessStatus: "ACTIVE" },
      });

      await tx.inspection.update({
        where: { inspectionId: inspection.inspectionId },
        data: {
          status: toRevocationInspectionStatus(action),
          complianceStatus: "COMPLIANT",
          revocationDecision: "DENIED",
          revocationRemarks: normalizedRemarks,
          decidedById: departmentHeadUserId,
          decidedAt: decisionDate,
          revocationSettledAt: decisionDate,
          revocationSettledById: departmentHeadUserId,
          revocationSettlementRemarks: normalizedRemarks,
          isSettled: true,
          settledAt: decisionDate,
          settledById: departmentHeadUserId,
          settlementRemarks: normalizedRemarks,
          complianceCaseStatus: "SETTLED",
          forcedClosure: false,
          forcedClosureAt: null,
          forcedClosureById: null,
          ...(finalSeverity ? { violationSeverity: finalSeverity } : {}),
        },
      });

      await tx.applicationHistory.create({
        data: {
          applicationId: inspection.application.businessApplicationId,
          actorId: departmentHeadUserId,
          actorRole: "DEPARTMENT_HEAD",
          fromStatus: "REVOCATION_REVIEW",
          toStatus: "RELEASED",
          remarks: formatRevocationHistoryRemarks(
            "REVOCATION_DENIED",
            departmentHeadUser?.name ?? "Department Head",
            normalizedRemarks,
            finalSeverity
          ),
        },
      });
    }

    return {
      inspectionId: inspection.inspectionId,
      applicationId: inspection.application.businessApplicationId,
      applicationNumber: inspection.application.applicationNumber,
      inspectionStatus: toRevocationInspectionStatus(action),
      applicationStatus: action === "APPROVE" ? mapDbStatusToUi("REVOKED") : mapDbStatusToUi("RELEASED"),
      businessStatus: action === "APPROVE" ? "INACTIVE" : "ACTIVE",
      violationSeverity: finalSeverity,
    };
  });
}

export async function updateDepartmentHeadFlaggedCaseSeverity(
  inspectionId: string,
  departmentHeadUserId: string,
  severityLevel: string,
  remarks?: string
) {
  const normalizedSeverity = severityLevel?.trim().toUpperCase();
  const validSeverities = ["MINOR", "MAJOR", "SEVERE"];
  if (!normalizedSeverity || !validSeverities.includes(normalizedSeverity)) {
    throw new Error("Severity Level is required and must be Minor, Major, or Severe.");
  }

  return prisma.$transaction(async (tx: any) => {
    const inspection = await tx.inspection.findUnique({
      where: { inspectionId },
      include: {
        application: {
          select: {
            businessApplicationId: true,
            applicationNumber: true,
            status: true,
          },
        },
      },
    });

    if (!inspection) {
      throw new Error("Inspection record not found.");
    }

    if (
      inspection.status !== "VERIFIED_NON_COMPLIANT" &&
      inspection.status !== "REVOCATION_REVIEW"
    ) {
      throw new Error("Only flagged cases can have their Severity Level updated.");
    }

    const departmentHeadUser = await tx.user.findUnique({
      where: { userId: departmentHeadUserId },
      select: { name: true },
    });

    await tx.inspection.update({
      where: { inspectionId },
      data: {
        violationSeverity: normalizedSeverity as any,
      },
    });

    if (inspection.application?.businessApplicationId) {
      await tx.applicationHistory.create({
        data: {
          applicationId: inspection.application.businessApplicationId,
          actorId: departmentHeadUserId,
          actorRole: "DEPARTMENT_HEAD",
          fromStatus: inspection.application.status,
          toStatus: inspection.application.status,
          remarks: formatRevocationHistoryRemarks(
            "SEVERITY_UPDATED",
            departmentHeadUser?.name ?? "Department Head",
            remarks,
            normalizedSeverity
          ),
        },
      });
    }

    return {
      inspectionId,
      businessRecordId: inspection.businessRecordId,
      applicationId: inspection.application?.businessApplicationId ?? null,
      violationSeverity: normalizedSeverity,
    };
  });
}

export async function requireDepartmentHeadSession() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "DEPARTMENT_HEAD") {
    return null;
  }

  // Re-verify against DB so disabled or role-changed accounts lose access
  // immediately — not after JWT expiry. Mirrors requireBploSession and
  // requireSuperAdminSession which were hardened in security pass 1.
  const dbUser = await prisma.user.findUnique({
    where: { userId: session.user.id },
    select: { userId: true, role: true, isActive: true },
  });

  if (!dbUser || dbUser.role !== "DEPARTMENT_HEAD" || !dbUser.isActive) {
    return null;
  }

  return session;
}

export async function getDepartmentHeadApprovalDocument(applicationId: string, documentId: string) {
  const application = await prisma.businessApplication.findUnique({
    where: { businessApplicationId: applicationId },
    select: { businessApplicationId: true, status: true },
  });

  if (!application) {
    throw new Error("Application not found");
  }

  if (application.status !== "DEPARTMENT_HEAD_REVIEW") {
    throw new Error("Application is not in Department Head review stage");
  }

  const document = await prisma.applicationDocument.findFirst({
    where: {
      applicationDocumentId: documentId,
      applicationId,
    },
  });

  if (!document) {
    throw new Error("Document not found");
  }

  return document;
}
