"use client";

import { useEffect, useState } from "react";

import { InlineAlert } from "@/components/ui/inline-alert";
import {
  BUSINESS_NAME_CHECK_MAX_LENGTH,
  BUSINESS_NAME_CHECK_MIN_LENGTH,
  type ApplicantBusinessNameCheckResult,
  type BusinessNameCheckLevel,
} from "@/lib/business-name-check-shared";

const DEBOUNCE_MS = 500;

const LEVEL_VARIANT: Record<BusinessNameCheckLevel, "success" | "warning" | "error"> = {
  GREEN: "success",
  YELLOW: "warning",
  RED: "error",
};

const LEVEL_DOT: Record<BusinessNameCheckLevel, string> = {
  GREEN: "bg-[var(--success)]",
  YELLOW: "bg-[var(--warning)]",
  RED: "bg-[var(--danger)]",
};

type CheckState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "result"; result: ApplicantBusinessNameCheckResult }
  | { kind: "unavailable"; message: string };

/**
 * Live business name check shown under the Business Name field.
 * Informational only — the server re-validates on submission.
 */
export function BusinessNameCheckIndicator({
  businessName,
  applicationId,
  onResult,
}: {
  businessName: string;
  applicationId?: string;
  onResult?: (result: ApplicantBusinessNameCheckResult | null) => void;
}) {
  const [state, setState] = useState<CheckState>({ kind: "idle" });
  const trimmed = businessName.trim();

  useEffect(() => {
    if (trimmed.length < BUSINESS_NAME_CHECK_MIN_LENGTH || trimmed.length > BUSINESS_NAME_CHECK_MAX_LENGTH) {
      setState({ kind: "idle" });
      onResult?.(null);
      return;
    }

    const controller = new AbortController();
    setState({ kind: "checking" });

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ checkBusinessName: trimmed });
        if (applicationId) params.set("applicationId", applicationId);
        const response = await fetch(`/api/applicant/applications?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const data = (await response.json().catch(() => ({}))) as {
          businessNameCheck?: ApplicantBusinessNameCheckResult | null;
          error?: string | null;
        };

        if (!response.ok || !data.businessNameCheck) {
          setState({
            kind: "unavailable",
            message: data.error ?? "Business name check is unavailable. It will be validated on submission.",
          });
          onResult?.(null);
          return;
        }

        setState({ kind: "result", result: data.businessNameCheck });
        onResult?.(data.businessNameCheck);
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        setState({
          kind: "unavailable",
          message: "Business name check is unavailable. It will be validated on submission.",
        });
        onResult?.(null);
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // onResult is intentionally excluded so parent re-renders don't refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, applicationId]);

  if (state.kind === "idle") return null;

  if (state.kind === "checking") {
    return (
      <p className="mt-1.5 ui-caption text-[var(--ink-muted)]" aria-live="polite">
        Checking business name against existing records…
      </p>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <p className="mt-1.5 ui-caption text-[var(--ink-muted)]" aria-live="polite">
        {state.message}
      </p>
    );
  }

  const { result } = state;

  return (
    <div className="mt-2 space-y-2" aria-live="polite" data-business-name-check={result.level}>
      <InlineAlert
        variant={LEVEL_VARIANT[result.level]}
        title={result.title}
      >
        {result.message ? <p>{result.message}</p> : null}

        {result.matches.length > 0 ? (
          <ul className="mt-2 space-y-1">
            {result.matches.map((match, index) => (
              <li
                key={`${match.businessName}-${index}`}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--foreground)]"
              >
                <span className="font-medium">{match.businessName}</span>
                <span className="ui-badge bg-[var(--surface)] text-[var(--ink-muted)]">
                  {match.matchKind === "EXACT" ? "Exact match" : "Similar name"}
                </span>
                <span className="ui-badge bg-[var(--surface)] text-[var(--ink-muted)]">
                  {match.registrationStatus}
                </span>
                {match.isOwnRecord ? (
                  <span className="ui-badge bg-[var(--surface)] text-[var(--ink-muted)]">Your record</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {result.hint ? <p className="mt-2 font-medium">{result.hint}</p> : null}
      </InlineAlert>

      {result.contactBplo ? (
        <div
          role="note"
          className="flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-color)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold text-[var(--foreground)]"
        >
          <span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-full ${LEVEL_DOT[result.level]}`} />
          Please Contact BPLO
          <span className="font-normal text-[var(--ink-muted)]">
            {result.blocksSubmission
              ? "— submission is on hold until BPLO verifies this business name."
              : "— BPLO will verify this business name during review."}
          </span>
        </div>
      ) : null}
    </div>
  );
}
