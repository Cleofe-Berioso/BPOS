import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

import { generateApplicationNumber } from "@/lib/applications";
import { generateAssessmentNumber } from "@/lib/bplo-assessment";

describe("Sequence Generation Collision Resilience", () => {
  const currentYear = new Date().getFullYear();

  describe("generateApplicationNumber", () => {
    it("generates 0001 when no applications exist", async () => {
      const mockDb = {
        businessApplication: {
          findMany: vi.fn().mockResolvedValue([]),
          findFirst: vi.fn().mockResolvedValue(null),
        },
      };

      const result = await generateApplicationNumber(mockDb);
      expect(result).toBe(`EBPLS-${currentYear}-0001`);
    });

    it("generates maxSeq + 1 even if count is lower due to deletions/gaps", async () => {
      // Suppose only 2 applications exist in DB (e.g. 0005 and 0060)
      const mockDb = {
        businessApplication: {
          findMany: vi.fn().mockResolvedValue([
            { applicationNumber: `EBPLS-${currentYear}-0005` },
            { applicationNumber: `EBPLS-${currentYear}-0060` },
          ]),
          findFirst: vi.fn().mockResolvedValue(null),
        },
      };

      const result = await generateApplicationNumber(mockDb);
      // Previously count + 1 would have yielded 0003! Now it yields 0061!
      expect(result).toBe(`EBPLS-${currentYear}-0061`);
    });

    it("increments past existing candidates if a duplicate is found in findFirst", async () => {
      const mockDb = {
        businessApplication: {
          findMany: vi.fn().mockResolvedValue([
            { applicationNumber: `EBPLS-${currentYear}-0010` },
          ]),
          // First attempt at 0011 finds a collision, second attempt at 0012 is free
          findFirst: vi
            .fn()
            .mockResolvedValueOnce({ businessApplicationId: "app-exists" })
            .mockResolvedValueOnce(null),
        },
      };

      const result = await generateApplicationNumber(mockDb);
      expect(result).toBe(`EBPLS-${currentYear}-0012`);
    });
  });

  describe("generateAssessmentNumber", () => {
    it("generates 00001 when no assessments exist", async () => {
      const mockDb = {
        feeAssessment: {
          findMany: vi.fn().mockResolvedValue([]),
          findFirst: vi.fn().mockResolvedValue(null),
        },
      };

      const result = await generateAssessmentNumber(mockDb);
      expect(result).toBe(`TOP-${currentYear}-00001`);
    });

    it("generates maxSeq + 1 even when earlier records were deleted", async () => {
      const mockDb = {
        feeAssessment: {
          findMany: vi.fn().mockResolvedValue([
            { assessmentNumber: `TOP-${currentYear}-00040` },
          ]),
          findFirst: vi.fn().mockResolvedValue(null),
        },
      };

      const result = await generateAssessmentNumber(mockDb);
      expect(result).toBe(`TOP-${currentYear}-00041`);
    });
  });
});
