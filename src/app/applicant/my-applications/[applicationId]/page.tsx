import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveApplicantSessionContext } from "@/lib/applicant-api";
import { getApplicantApplicationDetail } from "@/lib/applications";
import { mapDocumentValidationStatusToUi, validationStatusBadgeClass } from "@/lib/document-validation";
import { StatusBadge } from "@/components/applicant/status-badge";
import { StatusTracker } from "@/components/applicant/status-tracker";
import {
  applicantListCardClass,
  applicantPanelClass,
  applicantSummaryLabelClass,
  applicantSummaryTileClass,
  applicantSummaryValueClass,
  applicantWarningPanelClass,
} from "@/components/applicant/applicant-ui-styles";
import { DetailHeader } from "@/components/ui/detail-header";
import { EmptyState } from "@/components/ui/empty-state";
import { InfoBanner } from "@/components/ui/info-banner";
import { SectionCard } from "@/components/ui/section-card";
import { Timeline } from "@/components/ui/timeline";
import { DocumentDownloadButton } from "@/components/ui/document-download-button";
import { actionButtonStyles } from "@/components/ui/action-button";
import { ProcessDocumentPrintTrigger } from "@/components/print/process-document-print-template";

interface PageProps {
  params: Promise<{ applicationId: string }>;
}

const formatUploadTimestamp = (date: string | Date | null | undefined) => {
  if (!date) return "Upload time unavailable";

  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(date));
};

function readText(formData: Record<string, unknown>, keys: string[], fallback = "-") {
  for (const key of keys) {
    const value = formData[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return fallback;
}

function readFlag(formData: Record<string, unknown>, key: string) {
  const value = formData[key];
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  return "-";
}


function getStatusSummary(status: string, paymentStatus?: string | null): { meaning: string; nextStep: string } {
  if (status === "Draft") {
    return {
      meaning: "Your application is saved as a draft and has not been submitted to BPLO yet.",
      nextStep: "Complete missing details, then submit when ready.",
    };
  }

  if (status === "Submitted") {
    return {
      meaning: "Your application has been submitted and is waiting in the BPLO queue.",
      nextStep: "Wait for BPLO to begin review.",
    };
  }

  if (status === "Under Review") {
    return {
      meaning: "BPLO is currently reviewing your submitted application.",
      nextStep: "Monitor this page for remarks or status updates.",
    };
  }

  if (status === "Assessed") {
    return {
      meaning: "BPLO assessment is complete and your application is being prepared for payment stage.",
      nextStep: "Wait for your Tax Order of Payment to become available.",
    };
  }

  if (status === "Approved for Payment") {
    if (paymentStatus === "RETURNED" || paymentStatus === "REJECTED") {
      return {
        meaning: "Your submitted payment proof was returned for correction.",
        nextStep: "Review the remarks and resubmit your payment proof in Tax Order of Payment.",
      };
    }
    if (paymentStatus === "PENDING") {
      return {
        meaning: "Your payment proof has been submitted and is currently being verified by BPLO.",
        nextStep: "Wait for BPLO payment verification.",
      };
    }
    return {
      meaning: "Your application is approved to proceed to payment.",
      nextStep: "Open your TOP and submit your payment reference after payment.",
    };
  }

  if (status === "Paid") {
    return {
      meaning: "Your payment was recorded and the application is moving to issuance processing.",
      nextStep: "Wait for BPLO permit or certificate preparation updates.",
    };
  }

  if (status === "For Release") {
    return {
      meaning: "Your permit or certificate is now in release stage.",
      nextStep: "Prepare to claim or complete the release follow-up as instructed.",
    };
  }

  if ((status as string) === "For Renewal") {
    return {
      meaning: "One (1) full year has passed since your business permit was issued. Your permit status has automatically transitioned to For Renewal.",
      nextStep: "Proceed to Business Permit Renewal to renew your permit for the next validity term.",
    };
  }

  if (status === "Released") {
    return {
      meaning: "Your permit or certificate has been released and is active for 1 full year from issuance before automatically transitioning to For Renewal.",
      nextStep: "Submit or review Business Location details if required.",
    };
  }

  if (status === "Returned for Correction") {
    return {
      meaning: "BPLO returned your application for correction before it can continue.",
      nextStep: "Review remarks, update details or documents, and resubmit.",
    };
  }

  if (status === "Rejected") {
    return {
      meaning: "BPLO rejected this application record.",
      nextStep: "Review remarks for context and proceed based on guidance.",
    };
  }

  if (status === "Revocation Review") {
    return {
      meaning: "Your released permit is under revocation review following a non-compliant inspection.",
      nextStep: "Review the revocation notice below, contact BPLO immediately, and wait for the Department Head decision.",
    };
  }

  if (status === "Revoked") {
    return {
      meaning: "Your business permit has been revoked following the revocation review decision.",
      nextStep: "Review the revocation notice below and contact BPLO for compliance guidance and next steps.",
    };
  }

  return {
    meaning: "This application has an active workflow record.",
    nextStep: "Track updates in the history section.",
  };
}

export default async function ApplicationDetailPage({ params }: PageProps) {
  const authContext = await resolveApplicantSessionContext();
  if (!authContext.ok) notFound();

  const { applicationId } = await params;
  const application = await getApplicantApplicationDetail(authContext.applicantId, applicationId);
  if (!application) notFound();

  const formData = application.formData as Record<string, unknown>;
  const paymentReferencesRaw = Array.isArray((application.formData as Record<string, unknown>).paymentReferences)
    ? ((application.formData as Record<string, unknown>).paymentReferences as Array<Record<string, unknown>>)
    : [];
  const activePayment =
    application.latestPaymentReference ??
    (paymentReferencesRaw.length > 0 ? (paymentReferencesRaw[paymentReferencesRaw.length - 1] as any) : null);
  const latestPayment = activePayment;
  const latestPaymentStatus = (activePayment?.status as string | undefined) ?? null;
  const statusSummary = getStatusSummary(application.status, latestPaymentStatus);

  const latestRemarkEntry = application.history.find(
    (item: any) => typeof item.remarks === "string" && item.remarks.trim().length > 0
  );
  const latestRevocationEntry = application.history.find(
    (item: any) => typeof item.remarks === "string" && /revoc/i.test(item.remarks)
  );
  const latestRevocationNotice = latestRevocationEntry?.remarks?.trim() ?? null;
  const latestBploRemarks = latestRemarkEntry?.remarks?.trim() ?? null;

  const showNextActionSection = [
    "Returned for Correction",
    "Approved for Payment",
    "For Release",
    "Released",
    "For Renewal",
  ].includes(application.status);
  const ownerName = readText(formData, ["ownerName"]);
  const ownerFirstName = readText(formData, ["ownerFirstName"], "");
  const ownerMiddleName = readText(formData, ["ownerMiddleName"], "");
  const ownerSurname = readText(formData, ["ownerSurname"], "");

  const latitude = typeof formData.businessLatitude === "number" ? formData.businessLatitude : null;
  const longitude = typeof formData.businessLongitude === "number" ? formData.businessLongitude : null;
  const locationStatus = latitude != null && longitude != null ? "Location pinned" : "Location not pinned";

  return (
    <section className="ui-page-stack">
      <DetailHeader
        title="Application Detail"
        subtitle={application.applicationNumber}
        badge={<StatusBadge status={application.status} />}
        actions={
            <div className="flex flex-wrap items-center gap-2">
              <ProcessDocumentPrintTrigger
                buttonLabel="Print Application Form"
                documentTitle="APPLICATION VERIFICATION & STATUS SUMMARY"
                subtitle={`${application.applicationType} Application • ${readText(formData, ["businessName"])}`}
                referenceNumber={application.applicationNumber}
                statusLabel={application.status}
                sections={[
                  {
                    title: "Business & Owner Information",
                    fields: [
                      { label: "Application Number", value: application.applicationNumber },
                      { label: "Application Type", value: application.applicationType },
                      { label: "Business Name", value: readText(formData, ["businessName"]) },
                      { label: "Trade Name", value: readText(formData, ["tradeName"]) },
                      { label: "Owner / Responsible Person", value: ownerName },
                      { label: "Business Type", value: readText(formData, ["businessType"]) },
                      { label: "Registration Number", value: readText(formData, ["registrationNumber"]) },
                      { label: "TIN", value: readText(formData, ["tin"]) },
                      { label: "Line of Business", value: readText(formData, ["lineOfBusiness"]) },
                      { label: "Business Activity", value: readText(formData, ["businessActivity"]) },
                      { label: "Business Address", value: readText(formData, ["businessAddress"]) },
                      { label: "Contact Email / Phone", value: `${readText(formData, ["email"])} / ${readText(formData, ["phone"])}` },
                    ],
                  },
                  {
                    title: "Operations, Workforce & Submission Summary",
                    fields: [
                      { label: "Total Employees", value: readText(formData, ["totalEmployees"]) },
                      { label: "Male / Female Employees", value: `${readText(formData, ["maleEmployees"])} / ${readText(formData, ["femaleEmployees"])}` },
                      { label: "Employees Within E.B. Magalona", value: readText(formData, ["employeesWithinMunicipality"]) },
                      { label: "Residents Not Residing in E.B. Magalona", value: readText(formData, ["employeesOutsideMunicipality"], "0") },
                      { label: "Business Area / Floor Area", value: `${readText(formData, ["businessArea"])} / ${readText(formData, ["totalFloorArea"])}` },
                      { label: "Property Ownership", value: readText(formData, ["propertyOwnership"]) },
                      { label: "Date Submitted", value: application.submittedAt ? new Date(application.submittedAt).toLocaleString("en-PH") : "-" },
                      { label: "Payment OR Number", value: activePayment?.transactionNumber ?? "-" },
                    ],
                  },
                ]}
                tableSection={{
                  title: "Uploaded Documentary Requirements",
                  headers: ["Document Requirement", "Uploaded File", "Validation Status", "Uploaded At"],
                  rows: (application.documents ?? []).map((doc: any) => [
                    doc.documentName ?? "-",
                    doc.fileName ?? "-",
                    mapDocumentValidationStatusToUi(doc.validationStatus),
                    formatUploadTimestamp(doc.uploadedAt),
                  ]),
                }}
                narrativeSections={[
                  ...(latestBploRemarks
                    ? [{ title: "Latest BPLO Remarks", content: latestBploRemarks }]
                    : []),
                  ...(application.history.length > 0
                    ? [
                        {
                          title: "Workflow Timeline Summary",
                          content: application.history
                            .map(
                              (item: any) =>
                                `${new Date(item.createdAt).toLocaleString("en-PH")} — ${item.fromStatus ? `${item.fromStatus} -> ` : ""}${item.toStatus}${item.remarks ? ` (${item.remarks})` : ""}`
                            )
                            .join("\n"),
                        },
                      ]
                    : []),
                ]}
              />
              {["Assessed", "Approved for Payment", "Paid", "For Release", "Released", "For Renewal"].includes(application.status) ? (
                <Link href="/applicant/top" className={actionButtonStyles("secondary", "sm")}>
                  View / Print TOP
                </Link>
              ) : null}
              {application.status === "Released" || application.status === "For Release" || (application.status as string) === "For Renewal" ? (
                application.applicationType === "CLOSURE" ? (
                  <Link
                    href={`/applicant/closure-certificates/${application.id}`}
                    className={actionButtonStyles("primary", "sm")}
                  >
                    Print Closure Certificate
                  </Link>
                ) : (
                  <Link
                    href={`/applicant/permits/${application.id}`}
                    className={actionButtonStyles("primary", "sm")}
                  >
                    Print Business Permit
                  </Link>
                )
              ) : null}
              <Link href="/applicant/my-applications" className={actionButtonStyles("secondary", "sm")}>
                Back to My Applications
              </Link>
            </div>
        }
      />

      <SectionCard title="Status Summary" description={`Business: ${String(formData.businessName ?? "-")}`}>
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className={`space-y-3 ${applicantPanelClass}`}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-[var(--foreground)]">Current Status</p>
              <StatusBadge status={application.status} />
            </div>
            <p className="text-sm text-[var(--ink-muted)]">{statusSummary.meaning}</p>
            <p className="text-sm text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--foreground)]">Expected next step:</span> {statusSummary.nextStep}
            </p>
          </div>
          <div className={`space-y-3 ${applicantPanelClass}`}>
            <p>
              <span className="font-medium text-[var(--foreground)]">Submitted:</span>{" "}
              {application.submittedAt ? new Date(application.submittedAt).toLocaleString("en-PH") : "-"}
            </p>
            <p>
              <span className="font-medium text-[var(--foreground)]">Last updated:</span>{" "}
              {new Date(application.updatedAt).toLocaleString("en-PH")}
            </p>
            <p>
              <span className="font-medium text-[var(--foreground)]">Application type:</span> {application.applicationType}
            </p>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Status Workflow" description="Track current workflow progression for this application.">
        <StatusTracker status={application.status} applicationType={application.applicationType as any} />
      </SectionCard>

      {application.status === "Revocation Review" ? (
        <SectionCard title="Revocation Notice" description="Your permit is under revocation review.">
          <InfoBanner
            title="Permit revocation under review"
            description={
              latestRevocationNotice ??
              "Your released permit is under revocation review following a non-compliant inspection. Contact BPLO immediately and review the application history for details."
            }
            variant="warning"
          />
        </SectionCard>
      ) : null}

      {application.status === "Revoked" ? (
        <SectionCard title="Revocation Notice" description="Your business permit has been revoked.">
          <InfoBanner
            title="Business permit revoked"
            description={
              latestRevocationNotice ??
              "Your business permit has been revoked. Contact BPLO for guidance on compliance requirements and next steps."
            }
            variant="danger"
          />
        </SectionCard>
      ) : null}

      {showNextActionSection ? (
        <SectionCard title="Your Next Action" description="Guidance based on your current application status.">
          {application.status === "Returned for Correction" ? (
            <InfoBanner
              title="Correct and resubmit this application"
              description={
                latestBploRemarks
                  ? `BPLO remarks: ${latestBploRemarks}`
                  : "Review BPLO remarks, update your form and supporting documents, then resubmit."
              }
              variant="warning"
              action={
                <Link
                  href={`/applicant/application/${application.applicationType.toLowerCase()}?applicationId=${application.id}`}
                  className={actionButtonStyles("warning", "sm")}
                >
                  Correct and Resubmit
                </Link>
              }
            />
          ) : null}

          {application.status === "Approved for Payment" ? (
            latestPaymentStatus === "RETURNED" || latestPaymentStatus === "REJECTED" ? (
              <InfoBanner
                title="Payment proof returned for correction"
                description={
                  activePayment?.reviewerRemarks
                    ? `Payment proof was returned by BPLO. Remarks: ${activePayment.reviewerRemarks}. Please resubmit your official receipt and payment proof.`
                    : "Payment proof was returned by BPLO for correction. Please resubmit your official receipt and payment proof."
                }
                variant="warning"
                action={
                  <Link href="/applicant/top" className={actionButtonStyles("warning", "sm")}>
                    Resubmit Payment Proof
                  </Link>
                }
              />
            ) : latestPaymentStatus === "PENDING" ? (
              <InfoBanner
                title="Payment verification pending"
                description="Your submitted official receipt (OR) is currently awaiting BPLO verification."
                variant="warning"
                action={
                  <Link href="/applicant/top" className={actionButtonStyles("secondary", "sm")}>
                    View Tax Order of Payment
                  </Link>
                }
              />
            ) : (
              <InfoBanner
                title="Proceed to payment step"
                description="Your Tax Order of Payment is available. Pay first, then submit your OR number or payment reference."
                variant="info"
                action={
                  <Link href="/applicant/top" className={actionButtonStyles("primary", "sm")}>
                    View Tax Order of Payment
                  </Link>
                }
              />
            )
          ) : null}

          {application.status === "For Release" ? (
            <InfoBanner
              title="Permit issued and awaiting release completion"
              description="Your permit or closure certificate has been prepared and issued. You may view the preview while release is completed."
              variant="info"
              action={
                <div className="flex flex-wrap gap-2">
                  {application.applicationType !== "CLOSURE" &&
                  application.permitIssuance?.documentType === "BUSINESS_PERMIT" ? (
                    <Link
                      href={`/applicant/permits/${application.id}`}
                      className={actionButtonStyles("primary", "sm")}
                    >
                      View Permit Preview
                    </Link>
                  ) : null}
                  {application.applicationType === "CLOSURE" &&
                  application.permitIssuance?.documentType === "CLOSURE_CERTIFICATE" ? (
                    <Link
                      href={`/applicant/closure-certificates/${application.id}`}
                      className={actionButtonStyles("primary", "sm")}
                    >
                      View Certificate Preview
                    </Link>
                  ) : null}
                </div>
              }
            />
          ) : null}

          {(application.status as string) === "For Renewal" ? (
            <InfoBanner
              title="Permit is Now For Renewal (1-Year Validity Completed)"
              description={
                (application as any).renewalEligibleAt
                  ? `One (1) full year has passed since permit issuance (completed on ${new Date((application as any).renewalEligibleAt).toLocaleDateString("en-PH")}). Your permit status has automatically updated to For Renewal.`
                  : "One (1) full year has passed since permit issuance. Your permit status has automatically updated to For Renewal."
              }
              variant="warning"
              action={
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/applicant/application/renewal"
                    className={actionButtonStyles("primary", "sm")}
                  >
                    Renew Business Permit
                  </Link>
                  {application.applicationType !== "CLOSURE" &&
                  application.permitIssuance?.documentType === "BUSINESS_PERMIT" ? (
                    <Link
                      href={`/applicant/permits/${application.id}`}
                      className={actionButtonStyles("secondary", "sm")}
                    >
                      View Previous Permit
                    </Link>
                  ) : null}
                </div>
              }
            />
          ) : null}

          {application.status === "Released" ? (
            <InfoBanner
              title="Application completed"
              description={
                (application as any).renewalEligibleAt
                  ? `Your permit has been released and is active for 1 year. It will automatically transition to For Renewal on ${new Date((application as any).renewalEligibleAt).toLocaleDateString("en-PH")}${(application as any).daysUntilRenewal ? ` (${(application as any).daysUntilRenewal} day(s) remaining)` : ""} and cannot be renewed before 1 year has passed.`
                  : "Your permit or closure certificate has been released. Business permits remain active for 1 year before automatically transitioning to For Renewal."
              }
              variant="success"
              action={
                <div className="flex flex-wrap gap-2">
                  {application.applicationType !== "CLOSURE" &&
                  application.permitIssuance?.documentType === "BUSINESS_PERMIT" ? (
                    <Link
                      href={`/applicant/permits/${application.id}`}
                      className={actionButtonStyles("primary", "sm")}
                    >
                      View Business Permit Preview
                    </Link>
                  ) : null}
                  {application.applicationType === "CLOSURE" &&
                  application.permitIssuance?.documentType === "CLOSURE_CERTIFICATE" ? (
                    <Link
                      href={`/applicant/closure-certificates/${application.id}`}
                      className={actionButtonStyles("primary", "sm")}
                    >
                      Print Closure Certificate
                    </Link>
                  ) : null}
                </div>
              }
            />
          ) : null}
        </SectionCard>
      ) : null}

      {latestBploRemarks ? (
        <SectionCard title="BPLO Remarks" description="Latest remarks recorded for this application.">
          <div className={applicantWarningPanelClass}>
            <p className="text-sm leading-6 text-[var(--foreground)]">{latestBploRemarks}</p>
            {latestRemarkEntry?.createdAt ? (
              <p className="mt-2 ui-caption">
                Recorded on {new Date(latestRemarkEntry.createdAt).toLocaleString("en-PH")}
              </p>
            ) : null}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard title="Submitted Information Snapshot" description="Read-only view of all filed information grouped for quick review.">
        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard title="Applicant / Owner Information" description="Filed owner identity and contact information.">
            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              {ownerFirstName || ownerMiddleName || ownerSurname ? (
                <>
                  <p><strong>First Name:</strong> {ownerFirstName || "-"}</p>
                  <p><strong>Middle Name:</strong> {ownerMiddleName || "-"}</p>
                  <p><strong>Surname:</strong> {ownerSurname || "-"}</p>
                </>
              ) : (
                <p><strong>Owner / President:</strong> {ownerName}</p>
              )}
              <p><strong>Sex:</strong> {readText(formData, ["sex"])}</p>
              <p><strong>Nationality:</strong> {readText(formData, ["nationality"])}</p>
              <p><strong>Email:</strong> {readText(formData, ["email"])}</p>
              <p><strong>Phone:</strong> {readText(formData, ["phone"])}</p>
            </div>
          </SectionCard>

          <SectionCard title="Business Identity" description="Registration and core business identification fields.">
            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              <p><strong>Business Name:</strong> {readText(formData, ["businessName"])}</p>
              <p><strong>Trade Name:</strong> {readText(formData, ["tradeName"])}</p>
              <p><strong>Business Type:</strong> {readText(formData, ["businessType"])}</p>
              <p><strong>Registration Type:</strong> {readText(formData, ["businessType"])}</p>
              <p><strong>Registration Number:</strong> {readText(formData, ["registrationNumber"])}</p>
              <p><strong>TIN:</strong> {readText(formData, ["tin"])}</p>
              <p><strong>Business Activity:</strong> {readText(formData, ["businessActivity"])}</p>
              <p><strong>Main / Branch:</strong> {readText(formData, ["businessOperationType"])}</p>
              <p><strong>Line of Business:</strong> {readText(formData, ["lineOfBusiness"])}</p>
            </div>
          </SectionCard>

          <SectionCard title="Address and Location" description="Filed addresses and pinned map coordinates.">
            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              <p><strong>Main Office Address:</strong> {readText(formData, ["mainOfficeAddress"])}</p>
              <p><strong>Main Office Zip Code:</strong> {readText(formData, ["mainOfficeZipCode"])}</p>
              <p><strong>Business Address:</strong> {readText(formData, ["businessAddress"])}</p>
              <p><strong>Business Zip Code:</strong> {readText(formData, ["businessZipCode"], "6118")}</p>
              <p><strong>Barangay:</strong> {readText(formData, ["barangay"])}</p>
              <p><strong>Street:</strong> {readText(formData, ["streetAddress"])}</p>
              <p><strong>Coordinates:</strong> {latitude != null && longitude != null ? `${latitude}, ${longitude}` : "-"}</p>
              <p><strong>Location Verification:</strong> {locationStatus}</p>
            </div>
          </SectionCard>

          <SectionCard title="Business Operation Details" description="Operational and property-related declarations.">
            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              <p><strong>Business Area:</strong> {readText(formData, ["businessArea"])}</p>
              <p><strong>Total Floor Area:</strong> {readText(formData, ["totalFloorArea"])}</p>
              <p><strong>Asset Size:</strong> {readText(formData, ["assetSize"])}</p>
              <p><strong>Property Ownership:</strong> {readText(formData, ["propertyOwnership"])}</p>
              <p><strong>Tax Declaration Number:</strong> {readText(formData, ["taxDeclarationNumber"])}</p>
              <p><strong>Property Identification Number:</strong> {readText(formData, ["propertyIdentificationNumber"])}</p>
              <p>
                <strong>Payment Receipt:</strong>{" "}
                {(() => {
                  const receiptDoc = (application.documents ?? []).find((d: any) =>
                    d.documentName?.toLowerCase().includes("payment receipt")
                  );
                  if (receiptDoc) {
                    return (
                      <a
                        href={`/api/applicant/applications/${application.id}/documents/${receiptDoc.id}/download`}
                        className="text-[var(--primary)] underline hover:text-[var(--primary-strong)] break-all"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {receiptDoc.fileName || "View Uploaded Receipt"}
                      </a>
                    );
                  }
                  const receiptName = readText(formData, ["paymentReceiptFileName", "paymentReceipt"]);
                  return receiptName !== "-" ? receiptName : "None uploaded";
                })()}
              </p>
              {activePayment ? (
                <>
                  <p>
                    <strong>Payment OR Number:</strong> {activePayment.transactionNumber ?? "-"}
                  </p>
                  <p>
                    <strong>Payment Status:</strong>{" "}
                    <span
                      className={
                        activePayment.status === "VERIFIED"
                          ? "font-semibold text-[var(--success)]"
                          : activePayment.status === "RETURNED"
                          ? "font-semibold text-[var(--warning)]"
                          : activePayment.status === "REJECTED"
                          ? "font-semibold text-[var(--danger)]"
                          : "font-semibold text-[var(--ink-muted)]"
                      }
                    >
                      {activePayment.status === "RETURNED"
                        ? "Returned for Correction"
                        : activePayment.status === "REJECTED"
                        ? "Rejected"
                        : activePayment.status === "VERIFIED"
                        ? "Verified"
                        : "Pending Verification"}
                    </span>
                  </p>
                  {activePayment.reviewerRemarks ? (
                    <p>
                      <strong>Payment Remarks:</strong> {activePayment.reviewerRemarks}
                    </p>
                  ) : null}
                </>
              ) : null}
              <p><strong>Tax Incentives:</strong> {readText(formData, ["taxIncentives"])}</p>
              <p><strong>Market Business:</strong> {readFlag(formData, "isMarket")}</p>
              <p><strong>Agriculture-related:</strong> {readFlag(formData, "isAgriculture")}</p>
              <p><strong>Liquor/Tobacco:</strong> {readFlag(formData, "isLiquorOrTobacco")}</p>
            </div>
          </SectionCard>

          <SectionCard title="Employee Counts" description="Declared manpower and delivery headcount.">
            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              <p><strong>Total Employees:</strong> {readText(formData, ["totalEmployees"])}</p>
              <p><strong>Male Employees:</strong> {readText(formData, ["maleEmployees"])}</p>
              <p><strong>Female Employees:</strong> {readText(formData, ["femaleEmployees"])}</p>
              <p><strong>Employees within Municipality:</strong> {readText(formData, ["employeesWithinMunicipality"])}</p>
              <p><strong>Residents Not Residing in E.B. Magalona:</strong> {readText(formData, ["employeesOutsideMunicipality"])}</p>
              <p><strong>Delivery Vehicles:</strong> {readText(formData, ["deliveryVehicles"])}</p>
            </div>
          </SectionCard>

          <SectionCard title="Application-specific Notes" description="Closure/renewal specific submitted details.">
            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              <p><strong>Application Type:</strong> {application.applicationType}</p>

              {application.applicationType === "RENEWAL" ? (
                <p><strong>Renewal Payment Preference:</strong> {readText(formData, ["paymentFrequency"])}</p>
              ) : null}
              {application.applicationType === "NEW" ? (
                <p><strong>Capital Investment:</strong> {readText(formData, ["capitalInvestment"])}</p>
              ) : null}
              {application.applicationType === "RENEWAL" ? (
                <p><strong>Gross Profit / Gross Receipts:</strong> {readText(formData, ["grossProfit"])}</p>
              ) : null}
            </div>
          </SectionCard>
        </div>
      </SectionCard>

      <SectionCard title="Documents" description="Submitted requirements attached to this application.">
        <ul className="space-y-2 text-sm text-[var(--ink-muted)]">
          {application.documents.map((doc: any) => {
            const validationStatus = mapDocumentValidationStatusToUi(doc.validationStatus);
            return (
            <li
              key={doc.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${applicantListCardClass} p-3 sm:p-3.5`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-[var(--foreground)] break-words [overflow-wrap:anywhere]">
                  {doc.documentName}: <span className="font-normal text-[var(--ink-muted)]">{doc.fileName}</span>
                </p>
                <p className="mt-1 ui-caption">
                  Uploaded: {formatUploadTimestamp(doc.uploadedAt)}
                </p>
                <p className="mt-1">
                  <span
                    className={`ui-badge ${validationStatusBadgeClass(validationStatus)}`}
                  >
                    {validationStatus}
                  </span>
                </p>
                {doc.validationRemarks ? (
                  <p className="mt-2 ui-caption break-words">
                    <span className="font-semibold text-[var(--foreground)]">Reviewer remarks:</span> {doc.validationRemarks}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 w-full sm:w-auto">
                <DocumentDownloadButton
                  url={`/api/applicant/applications/${application.id}/documents/${doc.id}/download`}
                  fileName={doc.fileName || doc.documentName || "document"}
                  className={`${actionButtonStyles("secondary", "sm")} w-full sm:w-auto justify-center`}
                />
              </div>
            </li>
          );
          })}
          {application.documents.length === 0 ? (
            <li>
              <EmptyState
                title="No uploaded documents"
                description="No records available yet for this application."
              />
            </li>
          ) : null}
        </ul>
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard title="Tax Order of Payment" description="Current payment reference details in this application record.">
          <div className="mb-3 rounded-[var(--radius-card)] border border-[var(--warning)] bg-[var(--warning-soft)] p-2.5 text-xs sm:text-sm text-[var(--foreground)]">
            <span className="font-semibold text-[var(--warning)]">Notice: </span>
            <span>This is partial. Final Assessment will be at MTO.</span>
          </div>
          {latestPayment ? (
            <div className="grid gap-3 md:grid-cols-2">
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Reference Number</p>
                <p className={`${applicantSummaryValueClass} break-all font-mono text-xs sm:text-sm`}>
                  {String(latestPayment.transactionNumber ?? "-")}
                </p>
              </div>
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Payment Status</p>
                <p
                  className={`${applicantSummaryValueClass} ${
                    latestPayment.status === "RETURNED"
                      ? "font-semibold text-[var(--warning)]"
                      : latestPayment.status === "REJECTED"
                      ? "font-semibold text-[var(--danger)]"
                      : latestPayment.status === "VERIFIED"
                      ? "font-semibold text-[var(--success)]"
                      : ""
                  }`}
                >
                  {latestPayment.status === "RETURNED"
                    ? "Returned for Correction"
                    : latestPayment.status === "REJECTED"
                    ? "Rejected"
                    : latestPayment.status === "VERIFIED"
                    ? "Verified"
                    : latestPayment.status === "PENDING"
                    ? "Pending Verification"
                    : String(latestPayment.status ?? "-")}
                </p>
              </div>
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Amount Paid</p>
                <p className={applicantSummaryValueClass}>
                  {typeof latestPayment.amountPaid === "number"
                    ? `₱ ${latestPayment.amountPaid.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`
                    : "-"}
                </p>
              </div>
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Reviewed At</p>
                <p className={applicantSummaryValueClass}>
                  {latestPayment.reviewedAt ? new Date(String(latestPayment.reviewedAt)).toLocaleString("en-PH") : "-"}
                </p>
              </div>
              {latestPayment.reviewerRemarks ? (
                <div className={`${applicantSummaryTileClass} md:col-span-2 border-[var(--warning)] bg-[var(--warning-soft)]`}>
                  <p className={`${applicantSummaryLabelClass} text-[var(--warning)]`}>Reviewer Remarks</p>
                  <p className="mt-1 text-sm font-medium text-[var(--foreground)]">{latestPayment.reviewerRemarks}</p>
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="No payment reference yet"
              description="No action is required right now. TOP and payment reference details appear after BPLO assessment."
            />
          )}
        </SectionCard>

        <SectionCard title="Permit / Release" description="Permit and release information, if issuance has been completed.">
          {application.permitIssuance ? (
            <div className="grid gap-3 md:grid-cols-2">
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Document Type</p>
                <p className={applicantSummaryValueClass}>{application.permitIssuance.documentType}</p>
              </div>
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Document Number</p>
                <p className={applicantSummaryValueClass}>{application.permitIssuance.documentNumber}</p>
              </div>
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Issued At</p>
                <p className={applicantSummaryValueClass}>{new Date(application.permitIssuance.issuedAt).toLocaleString("en-PH")}</p>
              </div>
              <div className={applicantSummaryTileClass}>
                <p className={applicantSummaryLabelClass}>Released At</p>
                <p className={applicantSummaryValueClass}>{application.permitIssuance.releasedAt ? new Date(application.permitIssuance.releasedAt).toLocaleString("en-PH") : "-"}</p>
              </div>
            </div>
          ) : (
            <EmptyState
              title="No permit record yet"
              description="Permit or closure certificate metadata appears after BPLO preparation and release stages."
            />
          )}
        </SectionCard>
      </div>

      <SectionCard title="Timeline / History" description="Status and remarks recorded as the application moves through workflow.">
        <Timeline
          items={application.history.map((item: any) => ({
            id: item.id,
            title: `${item.fromStatus ? `${item.fromStatus} to ` : ""}${item.toStatus}`,
            description: item.remarks ?? "No remarks provided.",
            timestamp: new Date(item.createdAt).toLocaleString("en-PH"),
            status: <StatusBadge status={item.toStatus} />,
          }))}
          empty={<EmptyState title="No history yet" description="Status history will appear as this application is processed." />}
        />
      </SectionCard>
    </section>
  );
}
