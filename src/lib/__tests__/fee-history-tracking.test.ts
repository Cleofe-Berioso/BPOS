import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => {
  return {
    prisma: {
      auditLog: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      feeConfigurationCategory: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      feeConfigurationItem: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    },
  };
});

vi.mock("@/lib/audit-log", () => ({
  createAuditLog: vi.fn(),
}));

import {
  recordFeePriceHistoryEntry,
  listFeePriceHistory,
} from "../fee-settings";
import { createAuditLog } from "../audit-log";
import { prisma } from "../prisma";

describe("Fee Settings History Tracking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("identifies when the price was lower before (price increased)", async () => {
    await recordFeePriceHistoryEntry({
      category: "MANUFACTURERS",
      categoryLabel: "Manufacturers / Importers / Producers",
      classification: "Micro (< ₱3M)",
      previousAmount: 1000,
      newAmount: 1500,
      actorId: "admin-1",
      actorName: "Super Admin",
      actorRole: "SUPER_ADMIN",
      feeConfigurationItemId: "fee-item-1",
    });

    expect(createAuditLog).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(createAuditLog).mock.calls[0][0];

    expect(callArg.module).toBe("SETTINGS");
    expect(callArg.entityType).toBe("FEE_CONFIGURATION");
    expect(callArg.action).toBe("UPDATED");
    expect(callArg.beforeStatus).toBe("1000");
    expect(callArg.afterStatus).toBe("1500");
    expect(callArg.description).toContain("Price was lower before by PHP 500.00");

    const meta = callArg.metadata as Record<string, unknown>;
    expect(meta.priceMovement).toBe("LOWER_BEFORE");
    expect(meta.priceWasLowBefore).toBe(true);
    expect(meta.priceWasHighBefore).toBe(false);
    expect(meta.difference).toBe(500);
    expect(meta.percentChange).toBe(50);
  });

  it("identifies when the price was higher before (price decreased)", async () => {
    await recordFeePriceHistoryEntry({
      category: "MANUFACTURERS",
      categoryLabel: "Manufacturers / Importers / Producers",
      classification: "Small (₱3M - ₱15M)",
      previousAmount: 3000,
      newAmount: 2400,
      actorId: "admin-1",
      actorName: "Super Admin",
      actorRole: "SUPER_ADMIN",
      feeConfigurationItemId: "fee-item-2",
    });

    expect(createAuditLog).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(createAuditLog).mock.calls[0][0];

    expect(callArg.module).toBe("SETTINGS");
    expect(callArg.entityType).toBe("FEE_CONFIGURATION");
    expect(callArg.action).toBe("UPDATED");
    expect(callArg.beforeStatus).toBe("3000");
    expect(callArg.afterStatus).toBe("2400");
    expect(callArg.description).toContain("Price was higher before by PHP 600.00");

    const meta = callArg.metadata as Record<string, unknown>;
    expect(meta.priceMovement).toBe("HIGHER_BEFORE");
    expect(meta.priceWasHighBefore).toBe(true);
    expect(meta.priceWasLowBefore).toBe(false);
    expect(meta.difference).toBe(-600);
    expect(meta.percentChange).toBe(-20);
  });

  it("records initial setup when there was no previous price", async () => {
    await recordFeePriceHistoryEntry({
      category: "RESTAURANTS",
      categoryLabel: "Restaurants / Cafés / Catering Services",
      classification: "Micro (< ₱3M)",
      previousAmount: null,
      newAmount: 1200,
      actorId: "admin-1",
      actorName: "Super Admin",
      actorRole: "SUPER_ADMIN",
      feeConfigurationItemId: "fee-item-3",
    });

    expect(createAuditLog).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(createAuditLog).mock.calls[0][0];

    expect(callArg.action).toBe("CREATED");
    expect(callArg.beforeStatus).toBeNull();
    expect(callArg.afterStatus).toBe("1200");
    expect(callArg.description).toContain("Initial fee configured");

    const meta = callArg.metadata as Record<string, unknown>;
    expect(meta.priceMovement).toBe("INITIAL");
    expect(meta.priceWasHighBefore).toBe(false);
    expect(meta.priceWasLowBefore).toBe(false);
  });

  it("records deleted fee entry properly", async () => {
    await recordFeePriceHistoryEntry({
      category: "CONTRACTORS",
      categoryLabel: "Contractors and Service Providers",
      classification: "Medium (₱15M - ₱50M)",
      previousAmount: 5000,
      newAmount: 0,
      actorId: "admin-1",
      actorName: "Super Admin",
      actorRole: "SUPER_ADMIN",
      feeConfigurationItemId: "fee-item-4",
      isDeletion: true,
    });

    expect(createAuditLog).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(createAuditLog).mock.calls[0][0];

    expect(callArg.action).toBe("DELETED");
    expect(callArg.description).toContain("Fee entry deleted");
    const meta = callArg.metadata as Record<string, unknown>;
    expect(meta.priceMovement).toBe("DELETED");
    expect(meta.priceWasHighBefore).toBe(true);
  });

  it("skips recording when the price did not change", async () => {
    await recordFeePriceHistoryEntry({
      category: "BANKS",
      categoryLabel: "Commercial / Universal Banks",
      classification: "Principal Office",
      previousAmount: 20000,
      newAmount: 20000,
      actorId: "admin-1",
      actorName: "Super Admin",
      actorRole: "SUPER_ADMIN",
    });

    expect(createAuditLog).not.toHaveBeenCalled();
  });

  it("lists and filters fee price history correctly", async () => {
    vi.mocked(prisma.auditLog.findMany).mockResolvedValue([
      {
        auditLogId: "log-1",
        actorId: "admin-1",
        actorName: "Super Admin",
        actorRole: "SUPER_ADMIN",
        action: "UPDATED",
        module: "SETTINGS",
        entityType: "FEE_CONFIGURATION",
        entityId: "fee-1",
        beforeStatus: "1000",
        afterStatus: "1500",
        description: "Fee modified for Manufacturers - Micro: PHP 1,000.00 → PHP 1,500.00 (Price was lower before by PHP 500.00)",
        metadata: {
          category: "MANUFACTURERS",
          categoryLabel: "Manufacturers / Importers / Producers",
          classification: "Micro (< ₱3M)",
          previousAmount: 1000,
          newAmount: 1500,
          priceMovement: "LOWER_BEFORE",
          priceWasLowBefore: true,
          priceWasHighBefore: false,
          difference: 500,
          percentChange: 50,
        },
        createdAt: new Date("2026-11-19T01:00:00Z"),
      } as any,
      {
        auditLogId: "log-2",
        actorId: "admin-1",
        actorName: "Super Admin",
        actorRole: "SUPER_ADMIN",
        action: "UPDATED",
        module: "SETTINGS",
        entityType: "FEE_CONFIGURATION",
        entityId: "fee-2",
        beforeStatus: "3000",
        afterStatus: "2000",
        description: "Fee modified for Manufacturers - Small: PHP 3,000.00 → PHP 2,000.00 (Price was higher before by PHP 1,000.00)",
        metadata: {
          category: "MANUFACTURERS",
          categoryLabel: "Manufacturers / Importers / Producers",
          classification: "Small (₱3M - ₱15M)",
          previousAmount: 3000,
          newAmount: 2000,
          priceMovement: "HIGHER_BEFORE",
          priceWasLowBefore: false,
          priceWasHighBefore: true,
          difference: -1000,
          percentChange: -33.33,
        },
        createdAt: new Date("2026-11-19T02:00:00Z"),
      } as any,
      {
        auditLogId: "log-3",
        actorId: "admin-1",
        actorName: "Super Admin",
        actorRole: "SUPER_ADMIN",
        action: "UPDATED",
        module: "SETTINGS",
        entityType: "FEE_CONFIGURATION",
        entityId: "fee-3",
        beforeStatus: "800",
        afterStatus: "1200",
        description: "Fee modified for Restaurants - Micro: PHP 800.00 → PHP 1,200.00",
        metadata: {
          category: "RESTAURANTS",
          categoryLabel: "Restaurants / Cafés / Catering Services",
          classification: "Micro (< ₱3M)",
          previousAmount: 800,
          newAmount: 1200,
          priceMovement: "LOWER_BEFORE",
          priceWasLowBefore: true,
          priceWasHighBefore: false,
          difference: 400,
          percentChange: 50,
        },
        createdAt: new Date("2026-11-19T03:00:00Z"),
      } as any,
    ]);

    // All items
    const all = await listFeePriceHistory();
    expect(all).toHaveLength(3);

    // Filter by category
    const mfgOnly = await listFeePriceHistory({ category: "MANUFACTURERS" });
    expect(mfgOnly).toHaveLength(2);
    expect(mfgOnly.every((i) => i.category === "MANUFACTURERS")).toBe(true);

    // Filter by movement (higher before only)
    const higherBeforeOnly = await listFeePriceHistory({ priceMovement: "HIGHER_BEFORE" });
    expect(higherBeforeOnly).toHaveLength(1);
    expect(higherBeforeOnly[0].priceWasHighBefore).toBe(true);
    expect(higherBeforeOnly[0].classification).toBe("Small (₱3M - ₱15M)");

    // Filter by movement (lower before only)
    const lowerBeforeOnly = await listFeePriceHistory({ priceMovement: "LOWER_BEFORE" });
    expect(lowerBeforeOnly).toHaveLength(2);
    expect(lowerBeforeOnly.every((i) => i.priceWasLowBefore)).toBe(true);
  });
});
