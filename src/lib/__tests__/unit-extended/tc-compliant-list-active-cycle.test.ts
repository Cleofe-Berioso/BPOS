import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockGetJitInspectionCycleStartedAt = vi.fn();
vi.mock("@/lib/jit-settings", () => ({
  getJitInspectionCycleStartedAt: () => mockGetJitInspectionCycleStartedAt(),
}));

const mockPrismaInspectionFindMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    inspection: {
      findMany: (...args: any[]) => mockPrismaInspectionFindMany(...args),
    },
  },
}));

import { listDepartmentHeadCompliantListPaginated } from "@/lib/department-head-api";

describe("Department Head Compliant List - Active Cycle & Stale Record Removal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters inspections by cycleStartedAt when JIT restart/reset timestamp is present", async () => {
    const cycleTime = new Date("2026-10-03T09:08:42.000Z");
    mockGetJitInspectionCycleStartedAt.mockResolvedValue(cycleTime);
    mockPrismaInspectionFindMany.mockResolvedValue([]);

    await listDepartmentHeadCompliantListPaginated();

    expect(mockPrismaInspectionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: { gte: cycleTime },
        }),
      })
    );
  });

  it("removes stale/previous inspections for the same business and only evaluates latest status", async () => {
    mockGetJitInspectionCycleStartedAt.mockResolvedValue(null);

    // Business A has:
    // 1. Earlier inspection: VERIFIED_COMPLIANT
    // 2. Later inspection: VERIFIED_NON_COMPLIANT
    // Business B has:
    // 1. Earlier inspection: VERIFIED_COMPLIANT
    // 2. Later inspection: VERIFIED_COMPLIANT
    const mockRows = [
      {
        inspectionId: "insp-A-latest",
        businessRecordId: "rec-A",
        status: "VERIFIED_NON_COMPLIANT",
        complianceStatus: "NON_COMPLIANT",
        createdAt: new Date("2026-10-03T10:00:00Z"),
        decidedAt: new Date("2026-10-03T10:05:00Z"),
        application: {
          businessApplicationId: "app-A",
          applicationNumber: "EBPLS-2026-0001",
          permitIssuance: { documentNumber: "2026-000001" },
        },
        businessRecord: {
          businessName: "Business A",
          tradeName: null,
          businessType: "Sole",
          ownerName: "Owner A",
          businessAddress: "Address A",
          lineOfBusiness: "Retail",
          applicant: { name: "Applicant A" },
        },
        inspector: { name: "Inspector 1" },
        decidedBy: { name: "DH 1" },
        settledBy: null,
      },
      {
        inspectionId: "insp-A-older",
        businessRecordId: "rec-A",
        status: "VERIFIED_COMPLIANT",
        complianceStatus: "COMPLIANT",
        createdAt: new Date("2026-10-03T09:00:00Z"),
        decidedAt: new Date("2026-10-03T09:05:00Z"),
        application: {
          businessApplicationId: "app-A",
          applicationNumber: "EBPLS-2026-0001",
          permitIssuance: { documentNumber: "2026-000001" },
        },
        businessRecord: {
          businessName: "Business A",
          tradeName: null,
          businessType: "Sole",
          ownerName: "Owner A",
          businessAddress: "Address A",
          lineOfBusiness: "Retail",
          applicant: { name: "Applicant A" },
        },
        inspector: { name: "Inspector 1" },
        decidedBy: { name: "DH 1" },
        settledBy: null,
      },
      {
        inspectionId: "insp-B-latest",
        businessRecordId: "rec-B",
        status: "VERIFIED_COMPLIANT",
        complianceStatus: "COMPLIANT",
        createdAt: new Date("2026-10-03T10:10:00Z"),
        decidedAt: new Date("2026-10-03T10:15:00Z"),
        application: {
          businessApplicationId: "app-B",
          applicationNumber: "EBPLS-2026-0002",
          permitIssuance: { documentNumber: "2026-000002" },
        },
        businessRecord: {
          businessName: "Business B",
          tradeName: null,
          businessType: "Sole",
          ownerName: "Owner B",
          businessAddress: "Address B",
          lineOfBusiness: "Services",
          applicant: { name: "Applicant B" },
        },
        inspector: { name: "Inspector 1" },
        decidedBy: { name: "DH 1" },
        settledBy: null,
      },
      {
        inspectionId: "insp-B-older",
        businessRecordId: "rec-B",
        status: "VERIFIED_COMPLIANT",
        complianceStatus: "COMPLIANT",
        createdAt: new Date("2026-10-03T08:00:00Z"),
        decidedAt: new Date("2026-10-03T08:05:00Z"),
        application: {
          businessApplicationId: "app-B",
          applicationNumber: "EBPLS-2026-0002",
          permitIssuance: { documentNumber: "2026-000002" },
        },
        businessRecord: {
          businessName: "Business B",
          tradeName: null,
          businessType: "Sole",
          ownerName: "Owner B",
          businessAddress: "Address B",
          lineOfBusiness: "Services",
          applicant: { name: "Applicant B" },
        },
        inspector: { name: "Inspector 1" },
        decidedBy: { name: "DH 1" },
        settledBy: null,
      },
    ];

    mockPrismaInspectionFindMany.mockResolvedValue(mockRows);

    const result = await listDepartmentHeadCompliantListPaginated();

    // Business A should NOT be in the list because its latest status is NON_COMPLIANT (stale compliant record removed).
    // Business B should be in the list only ONCE with its latest inspection insp-B-latest (no duplicate rows).
    expect(result.totalCount).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].businessRecordId).toBe("rec-B");
    expect(result.records[0].inspectionId).toBe("insp-B-latest");
  });
});
