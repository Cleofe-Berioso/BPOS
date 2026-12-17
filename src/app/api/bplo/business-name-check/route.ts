import { NextResponse } from "next/server";
import { requireBploSession } from "@/lib/bplo-api";
import {
  BusinessNameReviewError,
  getBploBusinessNameReview,
  recordBploBusinessNameDecision,
} from "@/lib/business-name-check";

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof BusinessNameReviewError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[BploBusinessNameCheckAPI]", error instanceof Error ? error.message : String(error));
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/**
 * GET ?applicationId=...                         review an application's business name
 * GET ?applicantEmail=...&businessName=...       look up a name an applicant asked about
 */
export async function GET(req: Request) {
  const session = await requireBploSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  try {
    const review = await getBploBusinessNameReview({
      applicationId: url.searchParams.get("applicationId"),
      applicantEmail: url.searchParams.get("applicantEmail"),
      businessName: url.searchParams.get("businessName"),
    });
    return NextResponse.json({ review });
  } catch (error) {
    return errorResponse(error, "Unable to check the business name.");
  }
}

/** Records a BPLO verification decision (CLEARED or DUPLICATE_CONFIRMED). */
export async function POST(req: Request) {
  const session = await requireBploSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: {
    applicationId?: unknown;
    applicantEmail?: unknown;
    businessName?: unknown;
    decision?: unknown;
    remarks?: unknown;
  };
  try {
    payload = (await req.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const asText = (value: unknown) => (typeof value === "string" ? value : null);
  const decision = payload.decision;
  if (decision !== "CLEARED" && decision !== "DUPLICATE_CONFIRMED") {
    return NextResponse.json({ error: "Invalid verification decision." }, { status: 400 });
  }

  try {
    const review = await recordBploBusinessNameDecision({
      applicationId: asText(payload.applicationId),
      applicantEmail: asText(payload.applicantEmail),
      businessName: asText(payload.businessName),
      decision,
      remarks: asText(payload.remarks) ?? "",
      actorId: session.user.id,
      actorName: session.user.name ?? session.user.email ?? null,
    });
    return NextResponse.json({ review });
  } catch (error) {
    return errorResponse(error, "Unable to record the verification decision.");
  }
}
