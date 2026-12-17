import { describe, expect, it } from "vitest";
import { formatPhMobileForSemaphore, extractSemaphoreErrorDetails } from "@/lib/sms";

describe("Semaphore SMS formatting and error extraction", () => {
  describe("formatPhMobileForSemaphore", () => {
    it("converts +639XXXXXXXXX into 09XXXXXXXXX", () => {
      expect(formatPhMobileForSemaphore("+639673292187")).toBe("09673292187");
    });

    it("converts 639XXXXXXXXX into 09XXXXXXXXX", () => {
      expect(formatPhMobileForSemaphore("639673292187")).toBe("09673292187");
    });

    it("keeps 09XXXXXXXXX unchanged", () => {
      expect(formatPhMobileForSemaphore("09673292187")).toBe("09673292187");
    });

    it("prepends 0 to 10-digit 9XXXXXXXXX", () => {
      expect(formatPhMobileForSemaphore("9673292187")).toBe("09673292187");
    });

    it("handles spaced or formatted inputs", () => {
      expect(formatPhMobileForSemaphore("+63 967 329 2187")).toBe("09673292187");
    });
  });

  describe("extractSemaphoreErrorDetails", () => {
    it("extracts senderName error from array format", () => {
      const payload = [{ senderName: "The senderName supplied is not valid" }];
      const result = extractSemaphoreErrorDetails(500, JSON.stringify(payload), payload);
      expect(result).toBe("senderName: The senderName supplied is not valid");
    });

    it("extracts no active sender name error from array format", () => {
      const payload = [
        { senderName: "No active sender name found. Please apply for a sender name before sending messages." },
      ];
      const result = extractSemaphoreErrorDetails(500, JSON.stringify(payload), payload);
      expect(result).toBe(
        "senderName: No active sender name found. Please apply for a sender name before sending messages."
      );
    });

    it("extracts validation errors from 200/object format", () => {
      const payload = { number: ["The number format is invalid."] };
      const result = extractSemaphoreErrorDetails(200, JSON.stringify(payload), payload);
      expect(result).toBe("number: The number format is invalid.");
    });

    it("extracts plain text error string when response is not JSON", () => {
      const result = extractSemaphoreErrorDetails(429, "Too Many Attempts.", null);
      expect(result).toBe("Too Many Attempts.");
    });

    it("falls back to HTTP status when body is empty", () => {
      const result = extractSemaphoreErrorDetails(500, "", null);
      expect(result).toBe("HTTP 500");
    });
  });
});
