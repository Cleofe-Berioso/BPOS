import { describe, expect, it } from "vitest";
import {
  SIMILAR_NAME_THRESHOLD,
  businessNameExactKey,
  businessNameSimilarity,
} from "@/lib/business-name-check-shared";

describe("businessNameExactKey", () => {
  it("ignores capitalization, extra spaces and punctuation", () => {
    expect(businessNameExactKey("  ABC   Store ")).toBe("abcstore");
    expect(businessNameExactKey("a.b.c. store")).toBe("abcstore");
    expect(businessNameExactKey("Juan & Sons")).toBe(businessNameExactKey("juan and sons"));
  });

  it("returns empty for blank or non-string input", () => {
    expect(businessNameExactKey("   ")).toBe("");
    expect(businessNameExactKey(undefined)).toBe("");
  });
});

describe("businessNameSimilarity", () => {
  it("treats normalized-equal names as exact", () => {
    expect(businessNameSimilarity("Joe's Bakery", "JOES  bakery")).toBe(1);
  });

  it("flags names that differ only by generic suffixes as similar", () => {
    const score = businessNameSimilarity("Magalona Hardware Inc.", "Magalona Hardware Corporation");
    expect(score).toBeGreaterThanOrEqual(SIMILAR_NAME_THRESHOLD);
    expect(score).toBeLessThan(1);
  });

  it("flags small spelling variations as similar", () => {
    expect(businessNameSimilarity("Sunrise Bakeshop", "Sunrize Bakeshop")).toBeGreaterThanOrEqual(
      SIMILAR_NAME_THRESHOLD
    );
  });

  it("does not match unrelated names", () => {
    expect(businessNameSimilarity("Sunrise Bakeshop", "Golden Hardware")).toBeLessThan(SIMILAR_NAME_THRESHOLD);
  });
});
