"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { InfoBanner } from "@/components/ui/info-banner";
import { SectionCard } from "@/components/ui/section-card";
import { actionButtonStyles } from "@/components/ui/action-button";
import { LoadingState } from "@/components/ui/loading-state";
import {
  dhFormControlClass,
  dhPanelClass,
  dhSelectableCardActiveClass,
  dhSelectableCardClass,
  dhSelectableCardIdleClass,
  dhSummaryLabelClass,
  dhSummaryTileClass,
  dhSummaryValueClass,
} from "@/components/department-head/department-head-ui-styles";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { ProcessDocumentPrintTrigger } from "@/components/print/process-document-print-template";
import { DEFAULT_PAGE_SIZE, type PaginationPageSize } from "@/lib/pagination";

type CompliantListRow = {
  inspectionId: string;
  businessRecordId: string;
  applicationId: string;
  applicationNumber: string;
  permitOrCertificateNumber: string | null;
  businessName: string;
  tradeName: string | null;
  ownerName: string;
  applicantName: string;
  businessAddress: string;
  businessType: string;
  lineOfBusiness: string;
  jitComment: string | null;
  inspectionDate: string;
  verifiedAt: string;
  verifiedBy: string;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  hasEvidence: boolean;
  inspectionStatus: string;
};

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

export function CompliantListClient() {
  const [rows, setRows] = useState<CompliantListRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PaginationPageSize>(DEFAULT_PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        row.applicationNumber,
        row.businessName,
        row.tradeName,
        row.permitOrCertificateNumber,
        row.ownerName,
        row.applicantName,
        row.lineOfBusiness,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [rows, searchQuery]);

  const selected = useMemo(() => rows.find((row) => row.inspectionId === selectedId) ?? null, [rows, selectedId]);

  const loadRows = useCallback(async (nextPage = page, nextPageSize = pageSize) => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(nextPage),
      pageSize: String(nextPageSize),
    });
    const response = await fetch(`/api/department-head/compliant-list?${params.toString()}`, { cache: "no-store" });
    const data = (await response.json()) as {
      rows?: CompliantListRow[];
      totalCount?: number;
      page?: number;
      pageSize?: PaginationPageSize;
      totalPages?: number;
      error?: string;
    };

    if (!response.ok) {
      setMessage(data.error ?? "Unable to load compliant list.");
      setRows([]);
      setSelectedId(null);
      setTotalCount(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }

    const nextRows = data.rows ?? [];
    const nextTotalCount = data.totalCount ?? nextRows.length;
    const resolvedPage = data.page ?? nextPage;

    if (nextRows.length === 0 && resolvedPage > 1 && nextTotalCount > 0) {
      setLoading(false);
      setPage(resolvedPage - 1);
      return;
    }

    setRows(nextRows);
    setTotalCount(nextTotalCount);
    setPage(resolvedPage);
    setPageSize(data.pageSize ?? nextPageSize);
    setTotalPages(data.totalPages ?? 1);
    setSelectedId((current) => {
      if (current && nextRows.some((row) => row.inspectionId === current)) return current;
      return nextRows[0]?.inspectionId ?? null;
    });
    setLoading(false);
  }, [page, pageSize]);

  useEffect(() => {
    void loadRows(page, pageSize);
  }, [page, pageSize, loadRows]);

  return (
    <div className="ui-split-workspace">
      <SectionCard
        fill
        title="Compliant Inspections"
        description={
          searchQuery.trim()
            ? `${filteredRows.length} of ${rows.length} shown • VERIFIED_COMPLIANT only`
            : "VERIFIED_COMPLIANT only"
        }
        contentClassName="ui-split-pane-body px-3 py-2.5 sm:px-3.5 lg:px-4"
      >
          <div className="mb-2.5 flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search application #, permit #, business, owner…"
              aria-label="Search compliant inspections"
              className={`flex-1 ${dhFormControlClass}`}
            />
            {searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className={actionButtonStyles("secondary", "sm")}
              >
                Clear
              </button>
            ) : null}
          </div>
          {loading ? (
          <LoadingState message="Loading compliant list…" compact />
        ) : rows.length === 0 ? (
          <EmptyState title="No compliant inspections yet" description="Verified compliant inspections will appear here after Department Head verification." />
        ) : (
          <div className="space-y-2">
            {filteredRows.length === 0 ? (
              <div className={dhPanelClass}>No compliant inspections match your search.</div>
            ) : (
              filteredRows.map((row) => {
              const active = selectedId === row.inspectionId;
              return (
                <button
                  key={row.inspectionId}
                  type="button"
                  onClick={() => setSelectedId(row.inspectionId)}
                  className={`${dhSelectableCardClass} ${active ? dhSelectableCardActiveClass : dhSelectableCardIdleClass}`}
                >
                  <p className="font-mono ui-caption">{row.applicationNumber}</p>
                  <p className={dhSummaryValueClass}>{row.tradeName ? `${row.businessName} / ${row.tradeName}` : row.businessName}</p>
                  <p className="mt-1 ui-caption">Status: {row.inspectionStatus}</p>
                </button>
              );
            }))}
          </div>
        )}
        <div className="mt-3">
          <PaginationControls
            basePath="/department-head/compliant-list"
            queryParams={{}}
            mode="client"
            isLoading={loading}
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            totalPages={totalPages}
            recordLabel="compliant inspections"
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      </SectionCard>

      <SectionCard
        fill
        title="Compliant Details"
        description={selected ? `${selected.applicationNumber} • ${selected.businessName}` : "Select a compliant inspection."}
        action={
          selected ? (
            <ProcessDocumentPrintTrigger
              buttonLabel="Print Compliance Report"
              documentTitle="CERTIFICATE OF INSPECTION COMPLIANCE"
              officeName="Office of the Department Head — BPLO"
              subtitle={`${selected.businessName}${selected.tradeName ? ` / ${selected.tradeName}` : ""}`}
              referenceNumber={selected.applicationNumber}
              statusLabel={selected.inspectionStatus}
              sections={[
                {
                  title: "Business Profile",
                  fields: [
                    { label: "Application Number", value: selected.applicationNumber },
                    { label: "Permit Number", value: selected.permitOrCertificateNumber ?? "N/A" },
                    { label: "Business Name", value: selected.businessName },
                    { label: "Trade Name", value: selected.tradeName ?? "-" },
                    { label: "Owner / Applicant", value: `${selected.ownerName} / ${selected.applicantName}` },
                    { label: "Business Type", value: selected.businessType },
                    { label: "Line of Business", value: selected.lineOfBusiness },
                    { label: "Business Address", value: selected.businessAddress },
                  ],
                },
                {
                  title: "Inspection & Verification Summary",
                  fields: [
                    { label: "Compliance Status", value: selected.inspectionStatus },
                    { label: "Date Inspected", value: formatDateTime(selected.inspectionDate) },
                    { label: "Date Verified", value: formatDateTime(selected.verifiedAt) },
                    { label: "Verified By", value: selected.verifiedBy },
                  ],
                },
              ]}
              narrativeSections={[
                {
                  title: "JIT Inspection Comment / Remarks",
                  content: selected.jitComment ?? "No comment provided.",
                },
              ]}
              signatories={[
                { label: "Verified By", name: selected.verifiedBy, role: "Department Head — BPLO" },
                { label: "Acknowledged By", name: selected.ownerName, role: "Business Owner / Authorized Representative" },
              ]}
            />
          ) : undefined
        }
        contentClassName="ui-split-pane-body px-3 py-2.5 sm:px-3.5 lg:px-4"
      >
        {message ? (
          <InfoBanner title="Load issue" description={message} variant="danger" />
        ) : null}

        {!selected ? (
          <EmptyState title="No selected inspection" description="Choose one inspection from the list." />
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>Business Name / Trade Name</p>
                <p className={dhSummaryValueClass}>{selected.tradeName ? `${selected.businessName} / ${selected.tradeName}` : selected.businessName}</p>
              </div>
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>Permit No.</p>
                <p className={dhSummaryValueClass}>{selected.permitOrCertificateNumber ?? "N/A"}</p>
              </div>
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>Business Type</p>
                <p className={dhSummaryValueClass}>{selected.businessType}</p>
              </div>
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>Line of Business</p>
                <p className={dhSummaryValueClass}>{selected.lineOfBusiness}</p>
              </div>
              <div className={`${dhSummaryTileClass} md:col-span-2 xl:col-span-3`}>
                <p className={dhSummaryLabelClass}>Owner / Applicant Name</p>
                <p className={dhSummaryValueClass}>{selected.ownerName} / {selected.applicantName}</p>
              </div>
              <div className={`${dhSummaryTileClass} md:col-span-2 xl:col-span-3`}>
                <p className={dhSummaryLabelClass}>Business Address</p>
                <p className={dhSummaryValueClass}>{selected.businessAddress}</p>
              </div>
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>JIT Comment / Remarks</p>
                <p className="mt-1 text-sm text-[var(--foreground)]">{selected.jitComment ?? "No comment provided."}</p>
              </div>
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>Date Inspected</p>
                <p className={dhSummaryValueClass}>{formatDateTime(selected.inspectionDate)}</p>
              </div>
              <div className={dhSummaryTileClass}>
                <p className={dhSummaryLabelClass}>Date Verified</p>
                <p className={dhSummaryValueClass}>{formatDateTime(selected.verifiedAt)}</p>
              </div>
              <div className={`${dhSummaryTileClass} md:col-span-2 xl:col-span-3`}>
                <p className={dhSummaryLabelClass}>Verified By</p>
                <p className={dhSummaryValueClass}>{selected.verifiedBy}</p>
              </div>
            </div>

            <SectionCard title="Uploaded Evidence / Photo" description="Read-only evidence attached to the compliant inspection.">
              {!selected.hasEvidence ? (
                <div className="text-sm text-[var(--ink-muted)]">No evidence file attached.</div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-[var(--foreground)]">{selected.evidenceFileName ?? "Evidence file"}</p>
                  {selected.evidenceMimeType?.startsWith("image/") ? (
                    <img
                      src={`/api/department-head/inspection-verification/${selected.inspectionId}/evidence`}
                      alt="Compliant inspection evidence"
                      className="max-h-72 w-full rounded-[var(--radius-card)] border border-[var(--border-color)] object-contain"
                    />
                  ) : null}
                  <a
                    href={`/api/department-head/inspection-verification/${selected.inspectionId}/evidence`}
                    target="_blank"
                    rel="noreferrer"
                    className={actionButtonStyles("secondary", "sm")}
                  >
                    Open Evidence File
                    <ExternalLink className="ml-2 h-4 w-4" />
                  </a>
                </div>
              )}
            </SectionCard>

            <div className={`${dhPanelClass} border-dashed px-4 py-3`}>
              Status: <span className="font-semibold">VERIFIED_COMPLIANT</span>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}