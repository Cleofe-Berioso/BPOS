import { NextResponse } from "next/server";
import { requireSuperAdminSession } from "@/lib/superadmin-api";
import { getAllFeeCategoryOptions, listFeePriceHistory } from "@/lib/fee-settings";

export async function GET(req: Request) {
  const session = await requireSuperAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || undefined;
  const classification = searchParams.get("classification") || undefined;
  const priceMovement = searchParams.get("priceMovement") || undefined;
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? parseInt(limitParam, 10) : 100;

  try {
    const [history, categories] = await Promise.all([
      listFeePriceHistory({
        category,
        classification,
        priceMovement,
        limit: Number.isNaN(limit) ? 100 : limit,
      }),
      getAllFeeCategoryOptions(),
    ]);

    let higherBeforeCount = 0;
    let lowerBeforeCount = 0;
    let initialCount = 0;
    const categoriesWithChanges = new Set<string>();

    for (const item of history) {
      categoriesWithChanges.add(item.category);
      if (item.priceWasHighBefore) {
        higherBeforeCount++;
      } else if (item.priceWasLowBefore) {
        lowerBeforeCount++;
      } else if (item.priceMovement === "INITIAL") {
        initialCount++;
      }
    }

    return NextResponse.json({
      success: true,
      history,
      categories,
      summary: {
        totalCount: history.length,
        higherBeforeCount, // Price was higher before (fee decreased)
        lowerBeforeCount,  // Price was lower before (fee increased)
        initialCount,      // Initial base fees
        distinctCategoriesCount: categoriesWithChanges.size,
      },
    });
  } catch (err) {
    console.error("[FeeHistory] Failed to retrieve fee price history:", err);
    return NextResponse.json({ error: "Failed to load fee price history." }, { status: 500 });
  }
}
