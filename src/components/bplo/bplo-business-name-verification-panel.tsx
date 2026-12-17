"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import type {
  BploBusinessNameReview,
  BusinessNameIssueFlags,
  BusinessNameMatchDetail,
} from "@/lib/business-name-check";
import type { BusinessNameCheckLevel } from "@/lib/business-name-check-shared";
import { BUSINESS_NAME_LEVEL_TITLES } from "@/lib/business-name-check-shared";
import { bploFormControlClass, bploPanelClass, bploSurfacePanelClass } from "@/components/bplo/bplo-ui-styles";
import { actionButtonStyles } from "@/components/ui/action-button";
import { FormField } from "@/components/ui/form-field";
import { InlineAlert } from "@/components/ui/inline-alert";
import { SectionCard } from "@/components/ui/section-card";

const LEVEL_VARIANT: Record<BusinessNameCheckLevel, "success" | "warning" | "error"> = {
  GREEN: "success",
  YELLOW: "warning",
  RED: "error",
};

const LEVEL_BADGE: Record<BusinessNameCheckLevel, string> = {
  GREEN: "ui-badge bg-[var(--success-soft)] text-[var(--success)]",
  YELLOW: "ui-badge bg-[var(--warning-soft)] text-[var(--warning)]",
  RED: "ui-badge bg-[var(--danger-soft)] text-[var(--danger)]",
};

const FLAG_LABELS: Record<keyof BusinessNameIssueFlags, string> = {
  flaggedCase: "Flagged case",
  unresolvedViolation: "Unresolved violation",
  pendingRevocation: "Pending revocation / forced closure",
  unsettledAssessment: "Unsettled assessment",
  pendingSettlement: "Pending payment settlement",
  unresolvedCompliance: "Returned requirements unresolved",
};

const ACTION_LABELS: Record<string, string> = {
  BUSINESS_NAME_MATCH_BLOCKED: "Submission blocked",
  BUSINESS_NAME_MATCH_DETECTED: "Match detected on submission",
  BUSINESS_NAME_CLEARED: "Cleared by BPLO",
  BUSINESS_NAME_DUPLICATE_CONFIRMED: "Duplicate confirmed by BPLO",
};

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(
    new Date(value)
  );

const formatMoney = (value: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function MatchCard({ match }: { match: BusinessNameMatchDetail }) {
  const activeFlags = (Object.keys(FLAG_LABELS) as Array<keyof BusinessNameIssueFlags>).filter(
    (key) => match.flags[key]
  );

  return (
    <div className={bploSurfacePanelClass}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-[var(--foreground)]">{match.businessName}</span>
        <span className={LEVEL_BADGE[match.level]}>{match.level}</span>
        <span className="ui-badge bg-[var(--muted-surface)] text-[var(--ink-muted)]">
          {match.matchKind === "EXACT" ? "Exact" : `Similar (${Math.round(match.similarity * 100)}%)`}
        </span>
        <span className="ui-badge bg-[var(--muted-surface)] text-[var(--ink-muted)]">{match.registrationStatus}</span>
        {match.isOwnRecord ? (
          <span className="ui-badge bg-[var(--info-soft)] text-[var(--info)]">Same applicant</span>
        ) : null}
      </div>

      <p className="mt-1.5 text-sm text-[var(--ink-muted)]">{match.reason}</p>
      <p className="mt-1 ui-caption">
        {match.source === "BUSINESS_RECORD"
          ? `Business record ${match.businessRecordId}`
          : `Application ${match.applicationNumber ?? match.applicationId}`}
      </p>

      {activeFlags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {activeFlags.map((key) => (
            <span key={key} className="ui-badge bg-[var(--danger-soft)] text-[var(--danger)]">
              {FLAG_LABELS[key]}
            </span>
          ))}
        </div>
      ) : null}

      {match.flaggedInspections.length > 0 ? (
        <div className="mt-3">
          <p className="ui-caption font-semibold uppercase tracking-wide">Open inspection / compliance cases</p>
          <ul className="mt-1 space-y-1 text-sm text-[var(--ink-muted)]">
            {match.flaggedInspections.map((inspection) => (
              <li key={inspection.inspectionId}>
                <span className="font-medium text-[var(--foreground)]">{humanize(inspection.status)}</span>
                {" · "}Case: {humanize(inspection.complianceCaseStatus)}
                {inspection.violationSeverity ? ` · Severity: ${humanize(inspection.violationSeverity)}` : ""}
                {inspection.deadlineAt ? ` · Deadline: ${formatDateTime(inspection.deadlineAt)}` : ""}
                {` · Inspected ${formatDateTime(inspection.createdAt)}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {match.unsettledAssessments.length > 0 ? (
        <div className="mt-3">
          <p className="ui-caption font-semibold uppercase tracking-wide">Unsettled assessments</p>
          <ul className="mt-1 space-y-1 text-sm text-[var(--ink-muted)]">
            {match.unsettledAssessments.map((assessment) => (
              <li key={assessment.assessmentNumber}>
                <a
                  href={`/bplo/applications/${assessment.applicationId}`}
                  className="font-medium text-[var(--primary)] underline"
                >
                  {assessment.applicationNumber}
                </a>
                {` · ${assessment.assessmentNumber} · ${formatMoney(assessment.totalAmount)} · ${humanize(
                  assessment.paymentStatus
                )}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {match.source === "APPLICATION" && match.applicationId ? (
        <a
          href={`/bplo/applications/${match.applicationId}`}
          className="mt-3 inline-block text-sm font-medium text-[var(--primary)] underline"
        >
          Open matched application
        </a>
      ) : null}
    </div>
  );
}

/**
 * Business name verification for BPLO personnel. Pass `applicationId` to review an
 * application, or `lookup` to check a name an applicant asked about before submitting.
 */
export function BploBusinessNameVerificationPanel({
  applicationId,
  lookup,
}: {
  applicationId?: string;
  lookup?: { applicantEmail: string; businessName: string };
}) {
  const router = useRouter();
  const [review, setReview] = useState<BploBusinessNameReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [pending, setPending] = useState<"CLEARED" | "DUPLICATE_CONFIRMED" | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const lookupEmail = lookup?.applicantEmail ?? "";
  const lookupName = lookup?.businessName ?? "";

  const subjectParams = useCallback(() => {
    if (applicationId) return { applicationId };
    return { applicantEmail: lookupEmail, businessName: lookupName };
  }, [applicationId, lookupEmail, lookupName]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setNotice(null);

    const params = new URLSearchParams(subjectParams());
    fetch(`/api/bplo/business-name-check?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as { review?: BploBusinessNameReview; error?: string };
        if (!response.ok || !data.review) {
          setReview(null);
          setError(data.error ?? "Unable to load the business name check.");
          return;
        }
        setReview(data.review);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError("Unable to load the business name check.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [subjectParams]);

  async function submitDecision(decision: "CLEARED" | "DUPLICATE_CONFIRMED") {
    if (pending) return;
    if (!remarks.trim()) {
      setNotice({ kind: "error", text: "Remarks are required for a verification decision." });
      return;
    }

    setPending(decision);
    setNotice(null);
    try {
      const response = await fetch("/api/bplo/business-name-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ...subjectParams(), decision, remarks }),
      });
      const data = (await response.json().catch(() => ({}))) as { review?: BploBusinessNameReview; error?: string };
      if (!response.ok || !data.review) {
        setNotice({ kind: "error", text: data.error ?? "Unable to record the verification decision." });
        return;
      }
      setReview(data.review);
      setRemarks("");
      setNotice({
        kind: "success",
        text:
          decision === "CLEARED"
            ? "Business name cleared. The applicant may proceed and this application can move forward."
            : "Duplicate confirmed. The applicant remains blocked from submitting under this business name.",
      });
      router.refresh();
    } catch {
      setNotice({ kind: "error", text: "Unable to record the verification decision." });
    } finally {
      setPending(null);
    }
  }

  const description = "Existing, flagged, and unsettled records matching this business name. Visible to BPLO personnel only.";

  if (loading) {
    return (
      <SectionCard title="Business Name Verification" description={description}>
        <p className="text-sm text-[var(--ink-muted)]">Checking business name against existing records…</p>
      </SectionCard>
    );
  }

  if (error || !review) {
    return (
      <SectionCard title="Business Name Verification" description={description}>
        <InlineAlert variant="error" message={error ?? "Unable to load the business name check."} />
      </SectionCard>
    );
  }

  const { subject, assessment, requiresVerification, auditTrail } = review;
  const decision = assessment.bploDecision;

  return (
    <SectionCard title="Business Name Verification" description={description}>
      <div className="space-y-4">
        <div className={bploPanelClass}>
          <p>
            <span className="font-semibold text-[var(--foreground)]">Business name:</span> {subject.businessName}
          </p>
          <p className="mt-1">
            <span className="font-semibold text-[var(--foreground)]">Applicant:</span> {subject.applicantName} (
            {subject.applicantEmail})
          </p>
          {subject.applicationNumber ? (
            <p className="mt-1">
              <span className="font-semibold text-[var(--foreground)]">Application:</span> {subject.applicationNumber}
            </p>
          ) : null}
        </div>

        <InlineAlert variant={LEVEL_VARIANT[assessment.level]} title={BUSINESS_NAME_LEVEL_TITLES[assessment.level]}>
          <p>
            Detected level: <strong>{assessment.detectedLevel}</strong>
            {assessment.level !== assessment.detectedLevel ? (
              <>
                {" "}· Effective level after BPLO decision: <strong>{assessment.level}</strong>
              </>
            ) : null}
          </p>
          {decision ? (
            <p className="mt-1">
              Latest decision: <strong>{decision.decision === "CLEARED" ? "Cleared" : "Duplicate confirmed"}</strong>
              {decision.decidedByName ? ` by ${decision.decidedByName}` : ""} on {formatDateTime(decision.decidedAt)}
              {decision.remarks ? ` — "${decision.remarks}"` : ""}
            </p>
          ) : null}
          {requiresVerification ? (
            <p className="mt-1 font-medium">BPLO verification is required before this application can proceed.</p>
          ) : null}
        </InlineAlert>

        {assessment.matches.length > 0 ? (
          <div className="space-y-3">
            {assessment.matches.map((match) => (
              <MatchCard key={`${match.source}-${match.businessRecordId ?? match.applicationId}`} match={match} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-muted)]">No matching business records found.</p>
        )}

        {assessment.detectedLevel !== "GREEN" ? (
          <div className="space-y-3">
            <FormField label="Verification Remarks" required hint="Required. Saved to the audit log with your decision.">
              <textarea
                aria-label="Verification Remarks"
                className={bploFormControlClass}
                rows={3}
                maxLength={500}
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                placeholder="e.g. Verified DTI certificate; different owner and location from the matched business."
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={actionButtonStyles("primary", "sm")}
                disabled={pending !== null}
                aria-busy={pending === "CLEARED"}
                onClick={() => void submitDecision("CLEARED")}
              >
                {pending === "CLEARED" ? "Saving..." : "Clear — Legitimate Business"}
              </button>
              <button
                type="button"
                className={actionButtonStyles("danger", "sm")}
                disabled={pending !== null}
                aria-busy={pending === "DUPLICATE_CONFIRMED"}
                onClick={() => void submitDecision("DUPLICATE_CONFIRMED")}
              >
                {pending === "DUPLICATE_CONFIRMED" ? "Saving..." : "Confirm Duplicate / Keep Blocked"}
              </button>
            </div>
          </div>
        ) : null}

        {notice ? <InlineAlert variant={notice.kind === "success" ? "success" : "error"} message={notice.text} /> : null}

        {auditTrail.length > 0 ? (
          <div>
            <p className="ui-caption font-semibold uppercase tracking-wide">Verification audit trail</p>
            <ul className="mt-1 space-y-1 text-sm text-[var(--ink-muted)]">
              {auditTrail.map((entry) => (
                <li key={entry.auditLogId}>
                  <span className="font-medium text-[var(--foreground)]">
                    {ACTION_LABELS[entry.action] ?? entry.action}
                  </span>
                  {entry.afterStatus ? ` (${entry.afterStatus})` : ""}
                  {entry.actorName ? ` · ${entry.actorName}` : ""}
                  {entry.actorRole ? ` / ${entry.actorRole}` : ""}
                  {` · ${formatDateTime(entry.createdAt)}`}
                  {entry.actorRole === "BPLO" && entry.description ? ` — ${entry.description}` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
