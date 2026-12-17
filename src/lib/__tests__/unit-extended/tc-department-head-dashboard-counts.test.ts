import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockBusinessApplicationCount = vi.fn();
const mockInspectionCount = vi.fn();
const mockApplicationHistoryFindMany = vi.fn();
const mockBusinessApplicationFindMany = vi.fn();
const mockInspectionFindMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    businessApplication: {
      count: (...args: any[]) => mockBusinessApplicationCount(...args),
      findMany: (...args: any[]) => mockBusinessApplicationFindMany(...args),
    },
    inspection: {
      count: (...args: any[]) => mockInspectionCount(...args),
      findMany: (...args: any[]) => mockInspectionFindMany(...args),
    },
    applicationHistory: {
      findMany: (...args: any[]) => mockApplicationHistoryFindMany(...args),
    },
  },
}));

import {
  getPendingApplicationApprovalsCount,
  getPendingFlaggedCasesCount,
  getBusinessesUnderRestrictionCount,
  getRevocationRecommendationsCount,
  getDepartmentHeadDashboardSummary,
} from "@/lib/department-head-dashboard";

describe("Department Head Dashboard Key Metrics Counts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Pending Application Approvals matches Application Approval queue (status DEPARTMENT_HEAD_REVIEW)", async () => {
    mockBusinessApplicationCount.mockResolvedValue(5);

    const count = await getPendingApplicationApprovalsCount();

    expect(count).toBe(5);
    expect(mockBusinessApplicationCount).toHaveBeenCalledWith({
      where: {
        status: "DEPARTMENT_HEAD_REVIEW",
      },
    });
  });

  it("Pending Flagged Cases matches actual Flagged Cases queue", async () => {
    mockInspectionCount.mockResolvedValue(3);

    const count = await getPendingFlaggedCasesCount();

    expect(count).toBe(3);
    expect(mockInspectionCount).toHaveBeenCalledWith({
      where: {
        status: "VERIFIED_NON_COMPLIANT",
        complianceStatus: "NON_COMPLIANT",
        revocationDecision: null,
        application: {
          status: "REVOCATION_REVIEW",
        },
      },
    });
  });

  it("Businesses Under Restriction matches Restrictions List", async () => {
    mockInspectionCount.mockResolvedValue(2);

    const count = await getBusinessesUnderRestrictionCount();

    expect(count).toBe(2);
    expect(mockInspectionCount).toHaveBeenCalledWith({
      where: {
        revocationDecision: "APPROVED",
        status: "REVOKED",
        decidedAt: { not: null },
        application: {
          status: "REVOKED",
        },
        businessRecord: {
          businessStatus: "INACTIVE",
        },
      },
    });
  });

  it("Revocation Recommendations counts Flagged Cases with Severe category only", async () => {
    mockInspectionCount.mockResolvedValue(1);

    const count = await getRevocationRecommendationsCount();

    expect(count).toBe(1);
    expect(mockInspectionCount).toHaveBeenCalledWith({
      where: {
        status: "VERIFIED_NON_COMPLIANT",
        complianceStatus: "NON_COMPLIANT",
        revocationDecision: null,
        violationSeverity: "SEVERE",
        application: {
          status: "REVOCATION_REVIEW",
        },
      },
    });
  });

  it("getDepartmentHeadDashboardSummary aggregates all current counts correctly", async () => {
    mockBusinessApplicationCount.mockResolvedValue(4);
    mockInspectionCount
      .mockResolvedValueOnce(3) // getPendingFlaggedCasesCount
      .mockResolvedValueOnce(2) // getBusinessesUnderRestrictionCount
      .mockResolvedValueOnce(1); // getRevocationRecommendationsCount

    const summary = await getDepartmentHeadDashboardSummary();

    expect(summary).toEqual({
      pendingApplicationApprovals: 4,
      pendingFlaggedCases: 3,
      businessesUnderRestriction: 2,
      revocationRecommendations: 1,
    });
  });
});
