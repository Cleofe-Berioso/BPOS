import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockGetJitInspectionCycleStartedAt = vi.fn();
vi.mock("@/lib/jit-settings", () => ({
  getJitInspectionCycleStartedAt: () => mockGetJitInspectionCycleStartedAt(),
}));

const mockListActivePermittedBusinessLocations = vi.fn();
vi.mock("@/lib/business-location", () => ({
  listActivePermittedBusinessLocations: () => mockListActivePermittedBusinessLocations(),
}));

const mockPrismaInspectionFindMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    inspection: {
      findMany: (...args: any[]) => mockPrismaInspectionFindMany(...args),
    },
  },
}));

import { getJitDashboardSummary } from "@/lib/jit-dashboard";

describe("JIT Dashboard Flagged Businesses Count", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters inspections strictly by cycleStartedAt to exclude outdated records", async () => {
    const cycleTime = new Date("2026-10-03T09:08:42.000Z");
    mockGetJitInspectionCycleStartedAt.mockResolvedValue(cycleTime);
    mockListActivePermittedBusinessLocations.mockResolvedValue([
      { businessRecordId: "rec-1", businessName: "Biz 1" },
    ]);
    mockPrismaInspectionFindMany.mockResolvedValue([]);

    await getJitDashboardSummary();

    expect(mockPrismaInspectionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: { gte: cycleTime },
        }),
      })
    );
    // Should NOT contain the old OR filter pulling historical revoked/closure records
    const callArgs = mockPrismaInspectionFindMany.mock.calls[0][0];
    expect(callArgs.where.OR).toBeUndefined();
  });

  it("matches actual current flagged businesses in queue: excludes resolved, settled, revoked, and duplicate records", async () => {
    mockGetJitInspectionCycleStartedAt.mockResolvedValue(new Date("2026-10-03T00:00:00Z"));

    const businesses = [
      { businessRecordId: "rec-flagged-1", businessName: "Flagged Store" },
      { businessRecordId: "rec-settled-2", businessName: "Settled Store" },
      { businessRecordId: "rec-compliant-3", businessName: "Compliant Store" },
      { businessRecordId: "rec-revoked-4", businessName: "Revoked Store" },
      { businessRecordId: "rec-uninspected-5", businessName: "Uninspected Store" },
    ];
    mockListActivePermittedBusinessLocations.mockResolvedValue(businesses);

    // Mock inspections in active cycle:
    const inspections = [
      // rec-flagged-1: latest is VERIFIED_NON_COMPLIANT
      {
        inspectionId: "insp-1",
        businessRecordId: "rec-flagged-1",
        status: "VERIFIED_NON_COMPLIANT",
        complianceStatus: "NON_COMPLIANT",
        createdAt: new Date("2026-10-03T04:00:00Z"),
        updatedAt: new Date("2026-10-03T04:00:00Z"),
        isSettled: false,
        complianceCaseStatus: "FLAGGED_UNSETTLED",
        revocationSettledAt: null,
        revocationDecision: null,
        forcedClosure: false,
      },
      // rec-settled-2: was non-compliant earlier, but settled in latest inspection
      {
        inspectionId: "insp-2-latest",
        businessRecordId: "rec-settled-2",
        status: "VERIFIED_COMPLIANT",
        complianceStatus: "COMPLIANT",
        createdAt: new Date("2026-10-03T05:00:00Z"),
        updatedAt: new Date("2026-10-03T05:00:00Z"),
        isSettled: true,
        complianceCaseStatus: "SETTLED",
        revocationSettledAt: new Date("2026-10-03T05:00:00Z"),
        revocationDecision: null,
        forcedClosure: false,
      },
      {
        // rec-settled-2 duplicate/earlier inspection in cycle: was non-compliant
        inspectionId: "insp-2-earlier",
        businessRecordId: "rec-settled-2",
        status: "NON_COMPLIANT",
        complianceStatus: "NON_COMPLIANT",
        createdAt: new Date("2026-10-03T01:00:00Z"),
        updatedAt: new Date("2026-10-03T01:00:00Z"),
        isSettled: false,
        complianceCaseStatus: "FLAGGED_UNSETTLED",
        revocationSettledAt: null,
        revocationDecision: null,
        forcedClosure: false,
      },
      // rec-compliant-3: compliant
      {
        inspectionId: "insp-3",
        businessRecordId: "rec-compliant-3",
        status: "VERIFIED_COMPLIANT",
        complianceStatus: "COMPLIANT",
        createdAt: new Date("2026-10-03T03:00:00Z"),
        updatedAt: new Date("2026-10-03T03:00:00Z"),
        isSettled: false,
        complianceCaseStatus: null,
        revocationSettledAt: null,
        revocationDecision: null,
        forcedClosure: false,
      },
      // rec-revoked-4: revoked (not in JIT queue)
      {
        inspectionId: "insp-4",
        businessRecordId: "rec-revoked-4",
        status: "REVOKED",
        complianceStatus: "NON_COMPLIANT",
        createdAt: new Date("2026-10-03T02:00:00Z"),
        updatedAt: new Date("2026-10-03T02:00:00Z"),
        isSettled: false,
        complianceCaseStatus: null,
        revocationSettledAt: null,
        revocationDecision: "APPROVED",
        forcedClosure: false,
      },
    ];

    mockPrismaInspectionFindMany.mockResolvedValue(inspections);

    const summary = await getJitDashboardSummary();

    // Only rec-flagged-1 is flagged
    expect(summary.flaggedBusinessesCount).toBe(1);
    // rec-settled-2 and rec-compliant-3 are compliant
    expect(summary.compliantCount).toBe(2);
    // rec-revoked-4 is excluded from queue; visible queue businesses are 4 (flagged, settled, compliant, uninspected)
    expect(summary.visibleBusinessCount).toBe(4);
    expect(summary.nonCompliantCount).toBe(1);
  });
});
