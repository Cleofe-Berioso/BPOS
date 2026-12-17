import { describe, expect, it } from "vitest";
import { getBusinessRenewalBlockReason } from "@/lib/renewal-eligibility";
import {
  getClosureBusinessReason,
  isComplianceForcedClosureBusiness,
  evaluateClosureEligibility,
} from "@/lib/closure-eligibility";
import { baseBusinessInfo } from "./fixtures";

function renewalSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    id: "br1",
    registrationNumber: "REG-1",
    businessName: "WB Biz",
    businessStatus: "ACTIVE" as const,
    closedAt: null,
    hasRevokedPermit: false,
    location: { status: "VERIFIED" },
    applications: [{ status: "RELEASED" }],
    inspections: [] as Array<{
      inspectionId: string;
      nonComplianceType: string | null;
      violationSeverity: string | null;
      revocationDecision?: string | null;
      isSettled: boolean;
      forcedClosure: boolean;
      complianceCaseStatus: string;
      createdAt: Date;
    }>,
    businessInfo: baseBusinessInfo(),
    ...overrides,
  };
}

describe("WB-ELIG — renewal & closure eligibility helpers", () => {
  it("WB-ELIG-01 ACTIVE + verified location + released history is renewal-eligible", () => {
    const result = getBusinessRenewalBlockReason(renewalSnapshot());
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBeNull();
  });

  it("WB-ELIG-02 CLOSED business cannot renew", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({ businessStatus: "CLOSED" })
    );
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("BUSINESS_CLOSED");
  });

  it("WB-ELIG-03 flagged unsettled compliance blocks renewal", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        inspections: [
          {
            inspectionId: "insp1",
            nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
            violationSeverity: "MAJOR",
            isSettled: false,
            forcedClosure: false,
            complianceCaseStatus: "FLAGGED_UNSETTLED",
            createdAt: new Date(),
          },
        ],
      })
    );
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("UNRESOLVED_GOVERNMENT_COMPLIANCE");
  });

  it("WB-ELIG-03a settled minor/major government case allows renewal", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        inspections: [
          {
            inspectionId: "insp1a",
            nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
            violationSeverity: "MINOR",
            isSettled: true,
            forcedClosure: false,
            complianceCaseStatus: "SETTLED",
            createdAt: new Date(),
          },
        ],
      })
    );
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBeNull();
  });

  it("WB-ELIG-03b expired unsettled compliance uses EXPIRED reason", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        inspections: [
          {
            inspectionId: "insp1b",
            nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
            violationSeverity: "MAJOR",
            isSettled: false,
            forcedClosure: false,
            complianceCaseStatus: "EXPIRED_UNSETTLED",
            createdAt: new Date(),
          },
        ],
      })
    );
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("EXPIRED_UNSETTLED_COMPLIANCE");
  });

  it("WB-ELIG-03c severe government case with denied revocation allows renewal", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        inspections: [
          {
            inspectionId: "insp1c",
            nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
            violationSeverity: "SEVERE",
            revocationDecision: "DENIED",
            isSettled: true,
            forcedClosure: false,
            complianceCaseStatus: "SETTLED",
            createdAt: new Date(),
          },
        ],
      })
    );
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBeNull();
  });

  it("WB-ELIG-03d denied revocation removes restriction and allows renewal even with legacy forcedClosure flag", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        inspections: [
          {
            inspectionId: "insp1d",
            nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
            violationSeverity: "SEVERE",
            revocationDecision: "DENIED",
            isSettled: false,
            forcedClosure: true,
            complianceCaseStatus: "FORCED_CLOSURE_PENDING",
            createdAt: new Date(),
          },
        ],
      })
    );
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBeNull();
  });

  it("WB-ELIG-04 missing verified location and eligible history fails renewal rule", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        location: { status: "PENDING" },
        applications: [],
      })
    );
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("EXISTING_RENEWAL_RULE_FAILED");
  });

  it("WB-ELIG-05 forced-closure pending is detected for closure path", () => {
    const snap = {
      businessStatus: "ACTIVE" as const,
      location: { status: "VERIFIED" },
      applications: [{ status: "RELEASED" }],
      inspections: [
        {
          inspectionId: "insp2",
          nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
          complianceCaseStatus: "FORCED_CLOSURE_PENDING",
          forcedClosure: true,
          createdAt: new Date(),
        },
      ],
    };
    expect(isComplianceForcedClosureBusiness(snap)).toBe(true);
    expect(getClosureBusinessReason(snap)).toBeTruthy();
  });

  it("WB-ELIG-06 severe revoked permit can still apply for business closure", () => {
    const result = evaluateClosureEligibility({
      businessStatus: "INACTIVE",
      location: { status: "VERIFIED" },
      applications: [{ status: "REVOKED" }],
      inspections: [
        {
          inspectionId: "insp3",
          nonComplianceType: "GOVERNMENT_AGENCY_RELATED",
          complianceCaseStatus: "FORCED_CLOSURE_PENDING",
          forcedClosure: true,
          createdAt: new Date(),
        },
      ],
    });
    expect(result.eligible).toBe(true);
    expect(result.isComplianceForcedClosure).toBe(true);
  });

  it("WB-ELIG-07 revoked permit without forced-closure flag remains closable", () => {
    const result = evaluateClosureEligibility({
      businessStatus: "INACTIVE",
      location: { status: "VERIFIED" },
      applications: [{ status: "REVOKED" }],
      inspections: [],
    });
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBe("REVOKED_PERMIT_CLOSURE");
  });

  it("WB-ELIG-08 unresolved Renewal application blocks another Renewal application for the same business", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        applications: [
          { status: "RELEASED", applicationType: "NEW" },
          { businessApplicationId: "app-renewal-1", status: "UNDER_REVIEW", applicationType: "RENEWAL" },
        ],
      })
    );
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("UNRESOLVED_RENEWAL_APPLICATION");
    expect(result.userFriendlyReason).toContain("existing unresolved Renewal application");
  });

  it("WB-ELIG-09 unresolved Renewal application blocks Closure application for the same business", () => {
    const result = evaluateClosureEligibility({
      businessStatus: "ACTIVE",
      location: { status: "VERIFIED" },
      applications: [
        { status: "RELEASED", applicationType: "NEW" },
        { businessApplicationId: "app-renewal-2", status: "SUBMITTED", applicationType: "RENEWAL" },
      ],
      inspections: [],
    });
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("UNRESOLVED_RENEWAL_APPLICATION");
    expect(result.userFriendlyReason).toContain("existing unresolved Renewal application");
  });

  it("WB-ELIG-10 unresolved Closure application blocks another Closure application for the same business", () => {
    const result = evaluateClosureEligibility({
      businessStatus: "ACTIVE",
      location: { status: "VERIFIED" },
      applications: [
        { status: "RELEASED", applicationType: "NEW" },
        { businessApplicationId: "app-closure-1", status: "UNDER_REVIEW", applicationType: "CLOSURE" },
      ],
      inspections: [],
    });
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("UNRESOLVED_CLOSURE_APPLICATION");
    expect(result.userFriendlyReason).toContain("existing unresolved Closure application");
  });

  it("WB-ELIG-11 unresolved Closure application blocks Renewal application for the same business", () => {
    const result = getBusinessRenewalBlockReason(
      renewalSnapshot({
        applications: [
          { status: "RELEASED", applicationType: "NEW" },
          { businessApplicationId: "app-closure-2", status: "SUBMITTED", applicationType: "CLOSURE" },
        ],
      })
    );
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("UNRESOLVED_CLOSURE_APPLICATION");
    expect(result.userFriendlyReason).toContain("existing unresolved Closure application");
  });

  it("WB-ELIG-12 resolved terminal statuses (RELEASED, REJECTED) do not block new application", () => {
    const renewalResult = getBusinessRenewalBlockReason(
      renewalSnapshot({
        applications: [
          { businessApplicationId: "prev-renewal-1", status: "RELEASED", applicationType: "RENEWAL" },
          { businessApplicationId: "prev-renewal-2", status: "REJECTED", applicationType: "RENEWAL" },
        ],
      })
    );
    expect(renewalResult.eligible).toBe(true);

    const closureResult = evaluateClosureEligibility({
      businessStatus: "ACTIVE",
      location: { status: "VERIFIED" },
      applications: [
        { businessApplicationId: "prev-app", status: "RELEASED", applicationType: "NEW" },
        { businessApplicationId: "prev-closure-rej", status: "REJECTED", applicationType: "CLOSURE" },
      ],
      inspections: [],
    });
    expect(closureResult.eligible).toBe(true);
  });

  it("WB-ELIG-13 returned for correction blocks new application but allows correcting the existing application", () => {
    // New submission without applicationId is blocked with returned-for-correction message
    const blockedRenewal = getBusinessRenewalBlockReason(
      renewalSnapshot({
        applications: [
          { businessApplicationId: "app-rfc-1", status: "RETURNED_FOR_CORRECTION", applicationType: "RENEWAL" },
        ],
      })
    );
    expect(blockedRenewal.eligible).toBe(false);
    expect(blockedRenewal.reasonCode).toBe("UNRESOLVED_RENEWAL_APPLICATION");
    expect(blockedRenewal.userFriendlyReason).toContain("returned for correction");

    // Correcting/completing the same existing application (passing matching applicationId) is allowed
    const allowedCorrection = getBusinessRenewalBlockReason(
      renewalSnapshot({
        applications: [
          { businessApplicationId: "app-rfc-1", status: "RETURNED_FOR_CORRECTION", applicationType: "RENEWAL" },
        ],
      }),
      "app-rfc-1"
    );
    expect(allowedCorrection.eligible).toBe(true);

    // Closure blocked if Renewal is returned for correction
    const blockedClosure = evaluateClosureEligibility({
      businessStatus: "ACTIVE",
      location: { status: "VERIFIED" },
      applications: [
        { businessApplicationId: "app-rfc-1", status: "RETURNED_FOR_CORRECTION", applicationType: "RENEWAL" },
      ],
      inspections: [],
    });
    expect(blockedClosure.eligible).toBe(false);
    expect(blockedClosure.reasonCode).toBe("UNRESOLVED_RENEWAL_APPLICATION");
    expect(blockedClosure.userFriendlyReason).toContain("returned for correction");
  });
});