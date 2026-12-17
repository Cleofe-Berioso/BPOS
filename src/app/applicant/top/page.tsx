"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { InfoBanner } from "@/components/ui/info-banner";
import { LoadingState } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { SectionCard } from "@/components/ui/section-card";
import { TaxOrderOfPaymentPrintTemplate } from "@/components/print/tax-order-of-payment-template";
import { actionButtonStyles } from "@/components/ui/action-button";
import {
  applicantFormControlClass,
  applicantHighlightPanelClass,
  applicantListCardClass,
  applicantPanelClass,
  applicantSummaryLabelClass,
  applicantSummaryTileClass,
  applicantSummaryValueClass,
  applicantWarningPanelClass,
} from "@/components/applicant/applicant-ui-styles";
import type { PaginationPageSize } from "@/lib/pagination";

const PAYMENT_FREQ_LABELS: Record<string, string> = {
  ANNUAL: "Annual",
  BI_ANNUAL: "Bi-Annual",
  QUARTERLY: "Quarterly",
};

function cleanTopNumber(value: string | null | undefined): string {
  if (!value) return "Pending TOP Number";
  return value.replace(/\//g, "");
}

function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

interface TopSummary {
  applicationId: string;
  applicationNumber: string;
  businessName: string;
  applicationType: string;
  status: string;
  hasTaxIncentives?: boolean;
  topNumber: string | null;
  assessmentStatus: "DRAFT" | "GENERATED" | null;
  reassessmentRequestedAt?: string | null;
  rawStatus?: string;
  paymentFrequency: "ANNUAL" | "BI_ANNUAL" | "QUARTERLY" | null;
  mayorsPermitFee: number;
  regulatoryFees: number;
  additionalCharges: number;
  penalties: number;
  surcharge: number;
  interest: number;
  closurePaymentDues: number;
  closureCertificateFee: number;
  arrears: number;
  otherCharges: number;
  totalAmount: number;
  remarks: string | null;
  generatedAt: string | null;
  lineItems: Array<{
    id: string;
    description: string;
    amount: number;
    isSystemGenerated: boolean;
  }>;
  paymentReference: {
    id?: string;
    transactionNumber?: string;
    officialReceiptNumber?: string;
    amountPaid?: number;
    paymentDate?: string;
    submittedAt?: string;
    status?: "PENDING" | "VERIFIED" | "RETURNED" | "REJECTED";
    reviewerRemarks?: string | null;
    reviewedAt?: string | null;
    proofFileName?: string;
  } | null;
}

interface TopPageData {
  activeSummary: TopSummary | null;
  records: TopSummary[];
  totalCount: number;
  page: number;
  pageSize: PaginationPageSize;
  totalPages: number;
}

export default function TaxOrderOfPaymentPage() {
  const [topData, setTopData] = useState<TopPageData>({
    activeSummary: null,
    records: [],
    totalCount: 0,
    page: 1,
    pageSize: 25,
    totalPages: 1,
  });
  const [viewedSummary, setViewedSummary] = useState<TopSummary | null>(null);
  const [printingTop, setPrintingTop] = useState<TopSummary | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRecords, setHistoryRecords] = useState<TopSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [recordsSearch, setRecordsSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PaginationPageSize>(25);
  const [loading, setLoading] = useState(true);
  const [transactionNumber, setTransactionNumber] = useState("");
  const [paymentProof, setPaymentProof] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const summarySectionRef = useRef<HTMLDivElement>(null);

  const summary = viewedSummary ?? topData.activeSummary;
  const paymentRef = summary?.paymentReference ?? null;
  const paymentRefStatus = paymentRef?.status ?? null;
  const isReassessmentPending = Boolean(summary?.reassessmentRequestedAt);
  const isPaidStatus = summary?.status === "Paid";
  const isPaymentVerified = paymentRefStatus === "VERIFIED";
  const isPaymentPending = paymentRefStatus === "PENDING";
  // Allow re-submission when paymentRef is null, RETURNED, or REJECTED.
  // Block if: already paid, VERIFIED (already accepted), PENDING (awaiting review), or reassessment active.
  const canSubmitPaymentReference =
    !!summary &&
    !isPaidStatus &&
    !isPaymentVerified &&
    !isPaymentPending &&
    !isReassessmentPending &&
    summary.rawStatus === "APPROVED_FOR_PAYMENT";
  const canRequestReassessment =
    !!summary &&
    summary.assessmentStatus === "GENERATED" &&
    !summary.reassessmentRequestedAt &&
    !summary.paymentReference &&
    !["FOR_RELEASE", "RELEASED", "PAID"].includes(summary.rawStatus ?? "");

  const filteredTopRecords = useMemo(() => {
    const q = recordsSearch.trim().toLowerCase();
    if (!q) return topData.records;
    return topData.records.filter(
      (record) =>
        record.applicationNumber.toLowerCase().includes(q) ||
        record.businessName.toLowerCase().includes(q) ||
        cleanTopNumber(record.topNumber).toLowerCase().includes(q) ||
        record.status.toLowerCase().includes(q) ||
        record.applicationType.toLowerCase().includes(q) ||
        (record.paymentReference?.transactionNumber ?? "").toLowerCase().includes(q)
    );
  }, [topData.records, recordsSearch]);

  const filteredHistoryRecords = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return historyRecords;
    return historyRecords.filter(
      (record) =>
        record.applicationNumber.toLowerCase().includes(q) ||
        record.businessName.toLowerCase().includes(q) ||
        cleanTopNumber(record.topNumber).toLowerCase().includes(q) ||
        record.status.toLowerCase().includes(q) ||
        record.applicationType.toLowerCase().includes(q) ||
        (record.paymentReference?.transactionNumber ?? "").toLowerCase().includes(q)
    );
  }, [historyRecords, historySearch]);

  const loadTopData = useCallback(async (nextPage: number, nextPageSize: PaginationPageSize) => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(nextPage),
      pageSize: String(nextPageSize),
    });
    const response = await fetch(`/api/applicant/top?${params.toString()}`, { cache: "no-store" });
    const data = (await response.json()) as { summary?: TopPageData | null };

    if (response.ok && data.summary) {
      setTopData(data.summary);
      setPage(data.summary.page);
      setPageSize(data.summary.pageSize);
      setViewedSummary((current) => {
        if (current) {
          const refreshed = data.summary!.records.find((r) => r.applicationId === current.applicationId);
          if (refreshed) return refreshed;
          if (data.summary!.activeSummary?.applicationId === current.applicationId) {
            return data.summary!.activeSummary;
          }
        }
        return data.summary!.activeSummary;
      });
    } else {
      setTopData({
        activeSummary: null,
        records: [],
        totalCount: 0,
        page: nextPage,
        pageSize: nextPageSize,
        totalPages: 1,
      });
      setViewedSummary(null);
    }

    setLoading(false);
  }, []);

  async function openTopHistory(record: TopSummary) {
    setViewedSummary(record);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistorySearch("");

    const params = new URLSearchParams({ page: "1", pageSize: "50" });
    const response = await fetch(`/api/applicant/top?${params.toString()}`, { cache: "no-store" });
    const data = (await response.json()) as { summary?: TopPageData | null };

    if (response.ok && data.summary) {
      setHistoryRecords(data.summary.records);
    } else {
      setHistoryRecords([]);
    }

    setHistoryLoading(false);
    summarySectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function selectHistoryRecord(record: TopSummary) {
    setViewedSummary(record);
    setHistoryOpen(false);
    summarySectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    void loadTopData(page, pageSize);
  }, [loadTopData, page, pageSize]);

  async function submitReference() {
    if (!summary) return;

    if (!transactionNumber.trim()) {
      setMessage("OR number is required.");
      return;
    }

    if (!/^\d{1,7}$/.test(transactionNumber.trim())) {
      setMessage("OR number must be a number with at most 7 digits.");
      return;
    }

    if (!paymentProof) {
      setMessage("Payment proof is required.");
      return;
    }

    const payload = new FormData();
    payload.append("applicationId", summary.applicationId);
    payload.append("orNumber", transactionNumber.trim());
    payload.append("paymentProof", paymentProof);

    const response = await fetch("/api/applicant/top", {
      method: "POST",
      body: payload,
    });

    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage(data.error ?? "Unable to submit the payment reference right now. Please review the details and try again.");
      return;
    }

    setMessage("OR submission received. BPLO will verify your payment.");
    setTopData((current) => {
      if (!current.activeSummary) return current;

      const nextPaymentReference = {
        id: current.activeSummary.paymentReference?.id,
        transactionNumber: transactionNumber.trim(),
        amountPaid: current.activeSummary.totalAmount,
        paymentDate: new Date().toISOString().slice(0, 10),
        submittedAt: new Date().toISOString(),
        status: "PENDING" as const,
        reviewerRemarks: null,
        reviewedAt: null,
        proofFileName: paymentProof.name,
      };

      const updateRecord = (record: TopSummary) =>
        record.applicationId === summary.applicationId
          ? { ...record, paymentReference: nextPaymentReference }
          : record;

      const nextActiveSummary =
        current.activeSummary.applicationId === summary.applicationId
          ? { ...current.activeSummary, paymentReference: nextPaymentReference }
          : current.activeSummary;

      return {
        ...current,
        activeSummary: nextActiveSummary,
        records: current.records.map(updateRecord),
      };
    });
    setViewedSummary((current) =>
      current && current.applicationId === summary.applicationId
        ? {
            ...current,
            paymentReference: {
              id: current.paymentReference?.id,
              transactionNumber: transactionNumber.trim(),
              amountPaid: current.totalAmount,
              paymentDate: new Date().toISOString().slice(0, 10),
              submittedAt: new Date().toISOString(),
              status: "PENDING" as const,
              reviewerRemarks: null,
              reviewedAt: null,
              proofFileName: paymentProof.name,
            },
          }
        : current
    );
    setTransactionNumber("");
    setPaymentProof(null);
  }

  const paymentBanner = !summary
    ? null
    : paymentRefStatus === "RETURNED" || paymentRefStatus === "REJECTED"
      ? {
          title: "Payment returned for correction",
          description: paymentRef?.reviewerRemarks
            ? `BPLO remarks: ${paymentRef.reviewerRemarks}`
            : "Please submit a corrected payment reference (OR number and proof).",
          variant: "warning" as const,
        }
      : paymentRefStatus === "VERIFIED"
        ? {
            title: "Payment verified",
            description: "Your submitted payment reference is now read-only.",
            variant: "success" as const,
          }
        : paymentRefStatus === "PENDING"
          ? {
              title: "Payment verification pending",
              description: "Your submitted payment reference is waiting for BPLO review.",
              variant: "warning" as const,
            }
          : null;

  if (loading && topData.records.length === 0 && !topData.activeSummary) {
    return (
      <section className="ui-page-stack" aria-busy={loading}>
        <PageHeader
          eyebrow="Applicant"
          title="Tax Order of Payment"
          description="Tax Order of Payment for permit release payment."
        />
        <LoadingState message="Loading assessed payment details…" compact />
      </section>
    );
  }

  return (
    <section className="ui-page-stack">
      <PageHeader
        eyebrow="Applicant"
        title="Tax Order of Payment"
        description="Tax Order of Payment for permit release payment."
      />

      {!summary ? (
        <EmptyState
          title="Tax Order of Payment is not yet available"
          description="This page becomes available only after BPLO completes assessment and generates the Tax Order of Payment."
        />
      ) : (
        <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
          <SectionCard
            title="TOP Records"
            description="Review generated TOP records and the total amount to pay for permit release."
          >
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="search"
                value={recordsSearch}
                onChange={(e) => setRecordsSearch(e.target.value)}
                placeholder="Search TOP records by application no., business name, TOP no., OR no., or status..."
                aria-label="Search TOP records"
                className={`flex-1 rounded-[var(--radius-control)] border border-[var(--border-color)] bg-[var(--surface)] ${applicantFormControlClass}`}
              />
              {recordsSearch ? (
                <button
                  type="button"
                  onClick={() => setRecordsSearch("")}
                  className={actionButtonStyles("secondary", "sm")}
                >
                  Clear
                </button>
              ) : null}
            </div>

            <div className="space-y-3">
              {filteredTopRecords.map((record) => {
                const isViewing = summary.applicationId === record.applicationId;
                return (
                  <div
                    key={record.applicationId}
                    className={`${applicantListCardClass} ${isViewing ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : ""}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-[var(--ink-muted)]">{record.applicationNumber}</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{record.businessName}</p>
                        <p className="ui-caption">TOP: {cleanTopNumber(record.topNumber)}</p>
                        <p className="ui-caption">
                          {record.applicationType === "CLOSURE" ? "Closure Settlement Amount" : "Total Annual Amount"}: ₱ {record.totalAmount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{record.applicationType}</p>
                        <p className="ui-caption">Status: {record.status}</p>
                        {record.generatedAt ? (
                          <p className="ui-caption">
                            Generated: {formatDisplayDate(record.generatedAt)}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="ui-badge border-[var(--border-color)] bg-[var(--surface)] text-[var(--ink-muted)]">
                          {record.applicationType === "CLOSURE"
                            ? "Full Payment Required"
                            : record.paymentFrequency
                              ? PAYMENT_FREQ_LABELS[record.paymentFrequency] ?? record.paymentFrequency
                              : "No Frequency"}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className={actionButtonStyles("secondary", "sm")}
                            onClick={() => {
                              void openTopHistory(record);
                            }}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className={actionButtonStyles("primary", "sm")}
                            onClick={() => setPrintingTop(record)}
                          >
                            Print TOP
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredTopRecords.length === 0 && !loading ? (
                <EmptyState
                  title={recordsSearch ? "No matching TOP records" : "No TOP records on this page"}
                  description={recordsSearch ? `No TOP records matched "${recordsSearch}".` : "Try another page or adjust the page size."}
                />
              ) : null}
            </div>
          </SectionCard>

          <PaginationControls
            basePath="/applicant/top"
            queryParams={{}}
            mode="client"
            isLoading={loading}
            page={page}
            pageSize={pageSize}
            totalCount={topData.totalCount}
            totalPages={topData.totalPages}
            recordLabel="TOP records"
            sortHint="Most recently updated TOP records appear first."
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />

          <Modal
            open={historyOpen}
            title="TOP History"
            description="Browse your other Tax Order of Payment records. Select one to view its full details."
            onClose={() => setHistoryOpen(false)}
            size="md"
          >
            {historyLoading ? (
              <LoadingState message="Loading TOP history…" compact />
            ) : historyRecords.length === 0 ? (
              <EmptyState
                title="No other TOP records"
                description="Only the selected TOP is available right now."
              />
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search TOP history by application no., business name, TOP no., or status..."
                    aria-label="Search TOP history"
                    className={`flex-1 rounded-[var(--radius-control)] border border-[var(--border-color)] bg-[var(--surface)] ${applicantFormControlClass}`}
                  />
                  {historySearch ? (
                    <button
                      type="button"
                      onClick={() => setHistorySearch("")}
                      className={actionButtonStyles("secondary", "sm")}
                    >
                      Clear
                    </button>
                  ) : null}
                </div>

                {filteredHistoryRecords.length === 0 ? (
                  <EmptyState
                    title="No matching TOP records"
                    description={`No TOP history records matched "${historySearch}".`}
                  />
                ) : (
                  <div className="space-y-2">
                    {filteredHistoryRecords.map((record) => {
                      const isSelected = summary.applicationId === record.applicationId;
                      return (
                        <div
                          key={record.applicationId}
                          className={`w-full rounded-[var(--radius-card)] border p-3 text-left transition-colors ${
                            isSelected
                              ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                              : "border-[var(--border-color)] bg-[var(--surface)]"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-xs text-[var(--ink-muted)]">{record.applicationNumber}</p>
                              <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{record.businessName}</p>
                              <p className="ui-caption">{cleanTopNumber(record.topNumber)}</p>
                            </div>
                            <span className="ui-badge border-[var(--border-color)] bg-white text-[var(--ink-muted)]">
                              {record.applicationType}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 ui-caption">
                            <span>Status: {record.status}</span>
                            <span>
                              Amount: ₱ {record.totalAmount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                            </span>
                            {record.generatedAt ? (
                              <span>Generated: {formatDisplayDate(record.generatedAt)}</span>
                            ) : null}
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => selectHistoryRecord(record)}
                              className={actionButtonStyles("secondary", "sm")}
                            >
                              Select
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintingTop(record)}
                              className={actionButtonStyles("primary", "sm")}
                            >
                              Print TOP
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </Modal>

          <div ref={summarySectionRef} className="space-y-4">
          {paymentBanner ? (
            <InfoBanner
              title={paymentBanner.title}
              description={paymentBanner.description}
              variant={paymentBanner.variant}
            />
          ) : null}

          {summary.hasTaxIncentives ? (
            <InfoBanner
              title="This applicant has a tax incentive"
              description="A government-granted tax incentive was declared for this application. Refer to your submitted Tax Incentive Certificate or Proof if you have questions about how it applies to your assessment."
              variant="info"
            />
          ) : null}

          <InfoBanner
            title="Notice"
            description="This is partial. Final Assessment will be at MTO."
            variant="warning"
          />

          <SectionCard
            title="TOP Summary"
            description={`${summary.applicationNumber} • ${summary.applicationType} • ${summary.businessName}`}
          >
            <div className="mb-4 rounded-[var(--radius-card)] border border-[var(--warning)] bg-[var(--warning-soft)] p-3 text-sm text-[var(--foreground)]">
              <span className="font-semibold text-[var(--warning)]">Notice: </span>
              <span>This is partial. Final Assessment will be at MTO.</span>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                className={`${actionButtonStyles("primary", "sm")} w-full sm:w-auto justify-center`}
                onClick={() => setPrintingTop(summary)}
              >
                Print TOP Document
              </button>
              {summary.reassessmentRequestedAt ? (
                <span className="ui-badge bg-[var(--warning-soft)] text-[var(--warning)]">Re-assessment Requested</span>
              ) : canRequestReassessment ? (
                <button
                  type="button"
                  className={`${actionButtonStyles("secondary", "sm")} w-full sm:w-auto justify-center`}
                  onClick={async () => {
                    const ok = confirm("Request re-assessment? BPLO will review your TOP before payment.");
                    if (!ok) return;
                    const res = await fetch(`/api/applicant/applications/${summary.applicationId}/request-reassessment`, { method: "POST" });
                    const data = await res.json();
                    if (!res.ok) {
                      setMessage(data.error ?? "Unable to request reassessment");
                      return;
                    }
                    setMessage(
                      data.message ??
                        "Re-assessment request submitted. Your application has been returned to BPLO Assessment & Fees for review."
                    );
                    setTopData((curr) => ({
                      ...curr,
                      activeSummary: curr.activeSummary ? { ...curr.activeSummary, reassessmentRequestedAt: new Date().toISOString() } : curr.activeSummary,
                      records: curr.records.map((r) => (r.applicationId === summary.applicationId ? { ...r, reassessmentRequestedAt: new Date().toISOString() } : r)),
                    }));
                    setViewedSummary((current) =>
                      current && current.applicationId === summary.applicationId
                        ? { ...current, reassessmentRequestedAt: new Date().toISOString() }
                        : current
                    );
                  }}
                >
                  Request Re-assessment
                </button>
              ) : null}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={`${applicantHighlightPanelClass} border-[var(--success)] bg-[var(--success-soft)]`}>
                <p className={`${applicantSummaryLabelClass} text-[var(--success)]`}>TOP Number</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--foreground)]">
                  {cleanTopNumber(summary.topNumber)}
                </p>
                {summary.generatedAt ? (
                  <p className="mt-1 ui-caption">
                    Generated: {formatDisplayDate(summary.generatedAt)}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                  <div className={applicantSummaryTileClass}>
                    <p className={applicantSummaryLabelClass}>
                      {summary.applicationType === "CLOSURE" ? "Closure Settlement Amount" : "Total Annual Amount"}
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[var(--foreground)]">
                      ₱ {summary.totalAmount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                <div className={applicantSummaryTileClass}>
                  <p className={applicantSummaryLabelClass}>
                    {summary.applicationType === "CLOSURE" ? "Settlement Payment" : "Mode of Payment"}
                  </p>
                  <p className="mt-1 font-medium text-[var(--foreground)]">
                    {summary.applicationType === "CLOSURE"
                      ? "Full Payment Required"
                      : summary.paymentFrequency
                        ? PAYMENT_FREQ_LABELS[summary.paymentFrequency] ?? summary.paymentFrequency
                        : "-"}
                  </p>
                </div>
                <div className={applicantSummaryTileClass}>
                  <p className={applicantSummaryLabelClass}>TOP Purpose</p>
                  <p className={applicantSummaryValueClass}>
                    {summary.applicationType === "CLOSURE" ? "Certificate release Payment" : "Permit release payment"}
                  </p>
                </div>
                  <div className={`${applicantSummaryTileClass} sm:col-span-2`}>
                  <p className={applicantSummaryLabelClass}>Application Status</p>
                  <p className="mt-1 font-medium text-[var(--foreground)]">{summary.status}</p>
                </div>
              </div>
            </div>
            <p className="mt-3 ui-caption">
              Final verification is performed by BPLO after OR submission.
            </p>
            {summary.applicationType === "CLOSURE" ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className={applicantSummaryTileClass}>
                  <p className={applicantSummaryLabelClass}>Closure Certificate Fee</p>
                  <p className="mt-1 font-medium text-[var(--foreground)]">
                    ₱ {summary.closureCertificateFee.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className={applicantSummaryTileClass}>
                  <p className={applicantSummaryLabelClass}>Payment Dues (Pending Fee)</p>
                  <p className="mt-1 font-medium text-[var(--foreground)]">
                    ₱ {summary.closurePaymentDues.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className={applicantSummaryTileClass}>
                  <p className={applicantSummaryLabelClass}>Total Amount</p>
                  <p className="mt-1 font-semibold text-[var(--foreground)]">
                    ₱ {summary.totalAmount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
            ) : null}
          </SectionCard>

          <SectionCard title="Itemized Fees" description="These are the fee items approved in your current Tax Order of Payment.">
            <div className="space-y-3">
              {summary.lineItems.map((item) => (
                <div key={item.id} className={`flex items-start sm:items-center justify-between gap-3 ${applicantListCardClass} px-4 py-3 text-sm`}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[var(--foreground)] break-words">{item.description}</p>
                    <p className="ui-caption break-words">
                      {item.isSystemGenerated ? "Automatically computed by BPLO rules" : "Included in the approved TOP"}
                    </p>
                  </div>
                  <p className="font-semibold text-[var(--foreground)] shrink-0 text-right">
                    ₱ {item.amount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </p>
                </div>
              ))}
              {summary.closurePaymentDues > 0 ? (
                <div className={`flex items-center justify-between gap-3 ${applicantListCardClass} px-4 py-3 text-sm`}>
                  <p className="font-medium text-[var(--foreground)] min-w-0 flex-1 break-words">Closure Payment Dues</p>
                  <p className="font-semibold text-[var(--foreground)] shrink-0 text-right">
                    ₱ {summary.closurePaymentDues.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </p>
                </div>
              ) : null}
            </div>
          </SectionCard>

          <SectionCard title="Submit Payment" description="Submit OR number and proof of payment after paying at the cashier.">
              {isReassessmentPending ? (
                <div className={`mb-4 ${applicantWarningPanelClass} text-sm text-[var(--foreground)]`}>
                  Payment is blocked while BPLO reviews the re-assessment request. Please wait for the updated TOP.
                </div>
              ) : null}

              {/* Existing OR submission status */}
              {paymentRef?.transactionNumber ? (
                <div className={`mb-4 rounded-[var(--radius-card)] border p-4 text-sm ${
                  paymentRefStatus === "VERIFIED"
                    ? "border-[var(--success)] bg-[var(--success-soft)] text-[var(--foreground)]"
                    : paymentRefStatus === "RETURNED" || paymentRefStatus === "REJECTED"
                    ? "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--foreground)]"
                    : "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--foreground)]"
                }`}>
                  <p className="font-semibold">
                    {paymentRefStatus === "VERIFIED"
                      ? "✅ Payment Verified"
                      : paymentRefStatus === "RETURNED" || paymentRefStatus === "REJECTED"
                      ? "↩ Payment returned for correction — please resubmit with a corrected OR"
                      : "⏳ OR Submitted — Awaiting BPLO Verification"}
                  </p>
                  <p className="mt-1">
                    OR Number: <strong>{paymentRef.transactionNumber}</strong>
                  </p>
                  {paymentRef.reviewerRemarks ? (
                    <p className="mt-1">BPLO Remarks: <strong>{paymentRef.reviewerRemarks}</strong></p>
                  ) : null}
                </div>
              ) : null}

              {/* Show submit form only when submission is allowed */}
              {canSubmitPaymentReference ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[var(--foreground)]" htmlFor="top-or-number">
                      Input 7 Digit Number
                      <span className="text-[var(--danger)]">*</span>
                    </label>
                    <input
                      id="top-or-number"
                      className={applicantFormControlClass}
                      value={transactionNumber}
                      inputMode="numeric"
                      maxLength={7}
                      onChange={(event) =>
                        setTransactionNumber(event.target.value.replace(/\D/g, "").slice(0, 7))
                      }
                      placeholder="e.g. 1234567 (up to 7 digits)"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[var(--foreground)]" htmlFor="top-payment-proof">
                      Official Receipt (Payment Proof)
                      <span className="text-[var(--danger)]">*</span>
                    </label>
                    <input
                      id="top-payment-proof"
                      type="file"
                      accept="image/*,application/pdf"
                      className={applicantFormControlClass}
                      onChange={(event) => setPaymentProof(event.target.files?.[0] ?? null)}
                    />
                    <p className="mt-1 ui-caption">Accepted: JPG, PNG, PDF (max 10 MB)</p>
                  </div>
                  <button
                    id="top-submit-payment"
                    type="button"
                    onClick={() => {
                      void submitReference();
                    }}
                    disabled={!transactionNumber.trim() || !paymentProof}
                    className={actionButtonStyles("primary", "md", "w-full")}
                  >
                    Submit Payment
                  </button>
                </div>
              ) : (
                /* Blocked state — show clear reason */
                !isReassessmentPending && !paymentRef ? (
                  <div className={`${applicantPanelClass} text-[var(--ink-muted)]`}>
                    <p className="font-medium text-[var(--foreground)]">Payment submission unavailable</p>
                    <p className="mt-1">
                      {isPaidStatus
                        ? "This application has already been paid and verified."
                        : isPaymentVerified
                        ? "Payment has been verified. No further submission is needed."
                        : `Application must be in 'Approved for Payment' status to submit. Current status: ${summary.status}`}
                    </p>
                  </div>
                ) : null
              )}
          </SectionCard>

          {message ? (
            <InfoBanner title="Submission update" description={message} variant="success" />
          ) : null}
          </div>
        </div>
      )}

      {printingTop ? (
        <TaxOrderOfPaymentPrintTemplate
          topNumber={cleanTopNumber(printingTop.topNumber)}
          applicationNumber={printingTop.applicationNumber}
          businessName={printingTop.businessName}
          applicationType={printingTop.applicationType}
          paymentMode={
            printingTop.applicationType === "CLOSURE"
              ? "Full Payment Required"
              : printingTop.paymentFrequency
                ? PAYMENT_FREQ_LABELS[printingTop.paymentFrequency] ?? printingTop.paymentFrequency
                : "-"
          }
          status={printingTop.status}
          issuedAt={formatDisplayDate(printingTop.generatedAt)}
          items={printingTop.lineItems.map((item) => ({
            id: item.id,
            description: item.description,
            category: item.isSystemGenerated ? "System-Generated Fee" : "Assessed Fee",
            amount: item.amount,
          }))}
          unpaidTaxAmount={printingTop.closurePaymentDues}
          totalAmount={printingTop.totalAmount}
          remarks={printingTop.remarks}
          paymentDetails={
            printingTop.paymentReference?.transactionNumber
              ? {
                  method: "Cashier / Official Receipt",
                  referenceNumber: printingTop.paymentReference.transactionNumber,
                  orNumber:
                    printingTop.paymentReference.officialReceiptNumber ??
                    printingTop.paymentReference.transactionNumber,
                  amountPaid: printingTop.paymentReference.amountPaid ?? printingTop.totalAmount,
                  paidAt: formatDisplayDate(
                    printingTop.paymentReference.paymentDate ?? printingTop.paymentReference.submittedAt
                  ),
                  verifiedBy: printingTop.paymentReference.status,
                  remarks: printingTop.paymentReference.reviewerRemarks,
                }
              : null
          }
          onClose={() => setPrintingTop(null)}
        />
      ) : null}
    </section>
  );
}
