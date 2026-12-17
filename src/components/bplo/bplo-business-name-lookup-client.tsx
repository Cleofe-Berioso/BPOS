"use client";

import { useState, type FormEvent } from "react";

import { BploBusinessNameVerificationPanel } from "@/components/bplo/bplo-business-name-verification-panel";
import { bploFormControlClass } from "@/components/bplo/bplo-ui-styles";
import { actionButtonStyles } from "@/components/ui/action-button";
import { FormField } from "@/components/ui/form-field";
import { SectionCard } from "@/components/ui/section-card";
import { BUSINESS_NAME_CHECK_MAX_LENGTH } from "@/lib/business-name-check-shared";

export function BploBusinessNameLookupClient() {
  const [applicantEmail, setApplicantEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [lookup, setLookup] = useState<{ applicantEmail: string; businessName: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = applicantEmail.trim();
    const name = businessName.trim();
    if (!email || !name) {
      setFormError("Enter the applicant's account email and the business name they entered.");
      return;
    }
    setFormError(null);
    setLookup({ applicantEmail: email, businessName: name });
  }

  return (
    <div className="ui-page-stack">
      <SectionCard
        title="Look Up Business Name"
        description="Use the applicant's account email and the exact business name shown on their application form."
      >
        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <FormField label="Applicant Account Email" required>
            <input
              type="email"
              aria-label="Applicant Account Email"
              className={bploFormControlClass}
              value={applicantEmail}
              maxLength={255}
              onChange={(event) => setApplicantEmail(event.target.value)}
            />
          </FormField>
          <FormField label="Business Name" required>
            <input
              aria-label="Business Name"
              className={bploFormControlClass}
              value={businessName}
              maxLength={BUSINESS_NAME_CHECK_MAX_LENGTH}
              onChange={(event) => setBusinessName(event.target.value)}
            />
          </FormField>
          <button type="submit" className={actionButtonStyles("primary", "md")}>
            Check Name
          </button>
        </form>
        {formError ? <p className="mt-3 text-sm text-[var(--danger)]">{formError}</p> : null}
      </SectionCard>

      {lookup ? (
        <BploBusinessNameVerificationPanel
          key={`${lookup.applicantEmail}|${lookup.businessName}`}
          lookup={lookup}
        />
      ) : null}
    </div>
  );
}
