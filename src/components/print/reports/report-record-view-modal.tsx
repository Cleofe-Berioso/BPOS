"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, FileText, Info, Layers, ListChecks, Search, X } from "lucide-react";

export interface ReportViewField {
  label: string;
  value: string | number | null | undefined;
  mono?: boolean;
  fullWidth?: boolean;
}

export interface ReportViewKpi {
  label: string;
  value: string | number;
  hint?: string;
}

export interface ReportRecordViewPayload {
  title: string;
  subtitle?: string;
  badge?: string;
  /** Section 1: Summary */
  summary: {
    headline?: string;
    narrative: string;
    kpis?: ReportViewKpi[];
  };
  /** Section 2: General Information */
  generalInfo: ReportViewField[];
  /** Section 3: Details */
  details: {
    fields: ReportViewField[];
    breakdownRows?: Array<Record<string, unknown>>;
    breakdownColumns?: Array<{ key: string; label: string }>;
    notes?: string[];
  };
  /** Optional link to navigate to full record or filtered report */
  actionHref?: string;
  actionLabel?: string;
}

export interface ReportRecordViewTriggerProps {
  payload: ReportRecordViewPayload;
  buttonLabel?: string;
  buttonClassName?: string;
  size?: "xs" | "sm";
}

type SectionTab = "all" | "summary" | "general" | "details";

function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined) return "-";
  if (typeof value === "number") {
    return Number.isFinite(value) ? value.toLocaleString("en-PH") : "-";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : "-";
  }
  return "-";
}

function humanizeFieldKey(key: string): string {
  return key
    .replace(/^_+/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .replace(/\bId\b/g, "ID")
    .replace(/\bTop\b/g, "TOP")
    .replace(/\bOr\b/g, "OR")
    .replace(/\bSms\b/g, "SMS")
    .replace(/\bKpi\b/g, "KPI")
    .trim();
}

function firstNonEmptyString(
  row: Record<string, unknown>,
  keys: string[]
): string | null {
  for (const key of keys) {
    const raw = row[key];
    if (typeof raw === "string" && raw.trim().length > 0 && raw.trim() !== "-") {
      return raw.trim();
    }
    if (typeof raw === "number" && Number.isFinite(raw)) {
      return String(raw);
    }
  }
  return null;
}

export function buildTransactionRowViewPayload(input: {
  row: Record<string, unknown>;
  rowIndex: number;
  columns: Array<{ key: string; label: string }>;
  reportTitle?: string;
  reportPeriod?: string;
}): ReportRecordViewPayload {
  const { row, rowIndex, columns, reportTitle, reportPeriod } = input;

  const primaryId =
    firstNonEmptyString(row, [
      "applicationNumber",
      "permitNumber",
      "closureCertNumber",
      "topNumber",
      "recordReference",
      "locationId",
      "id",
    ]) ?? `Row #${rowIndex + 1}`;

  const firstColKey = columns[0]?.key;
  const firstColVal =
    firstColKey && (typeof row[firstColKey] === "string" || typeof row[firstColKey] === "number")
      ? String(row[firstColKey])
      : null;

  const primaryName =
    firstNonEmptyString(row, [
      "businessName",
      "tradeName",
      "actorName",
      "category",
      "action",
      "module",
      "status",
    ]) ??
    firstColVal ??
    `Transaction Record #${rowIndex + 1}`;

  const ownerOrActor =
    firstNonEmptyString(row, [
      "ownerName",
      "owner",
      "actorName",
      "inspector",
      "decidedBy",
      "maskedPhone",
    ]) ?? "-";

  const statusValue =
    firstNonEmptyString(row, [
      "status",
      "businessStatus",
      "closureStatus",
      "complianceStatus",
      "inspectionStatus",
      "afterStatus",
    ]) ?? "Recorded";

  const typeValue =
    firstNonEmptyString(row, [
      "applicationType",
      "businessType",
      "actorRole",
      "module",
      "provider",
      "category",
      "closureType",
      "lineOfBusiness",
    ]) ?? "Standard Record";

  const dateValue =
    firstNonEmptyString(row, [
      "submittedDate",
      "date",
      "lastUpdated",
      "releasedDate",
      "decidedAt",
      "permitValidity",
      "closedDate",
    ]) ?? "Current Period";

  const locationValue =
    firstNonEmptyString(row, ["barangay", "address", "businessAddress", "coordinates"]) ?? null;

  const metricHighlight =
    firstNonEmptyString(row, ["assessedAmount", "totalAmount", "count", "share"]) ?? null;

  const kpis: ReportViewKpi[] = [
    {
      label: "Current Status",
      value: statusValue,
      hint: "Recorded workflow / record state",
    },
    {
      label: "Reference / ID",
      value: primaryId,
      hint: "Primary transaction identifier",
    },
    {
      label: "Category / Type",
      value: typeValue,
      hint: "Classification in report",
    },
    metricHighlight
      ? {
          label:
            row.assessedAmount !== undefined || row.totalAmount !== undefined
              ? "Assessed / Total Amount"
              : row.share !== undefined
                ? "Distribution Share"
                : "Recorded Count",
          value: metricHighlight,
          hint: `As of ${dateValue}`,
        }
      : {
          label: "Recorded Date",
          value: dateValue,
          hint: "Transaction / activity timestamp",
        },
  ];

  const effectiveReportTitle = reportTitle ?? "Official Municipal System Report";
  const effectivePeriod = reportPeriod ?? "Current Filter Scope";

  const narrativeParts = [
    `Record "${primaryName}" (${primaryId}) is listed under ${effectiveReportTitle}.`,
    `Current status is "${statusValue}" under classification "${typeValue}"`,
    ownerOrActor !== "-" ? `associated with ${ownerOrActor}` : null,
    dateValue !== "Current Period" ? `recorded on ${dateValue}.` : "within the active reporting scope.",
  ].filter(Boolean);

  const generalInfo: ReportViewField[] = [
    { label: "Report Name", value: effectiveReportTitle },
    { label: "Reporting Period / Scope", value: effectivePeriod },
    { label: "Reference / Record No.", value: primaryId, mono: true },
    { label: "Business / Entity Name", value: primaryName },
    { label: "Owner / Responsible Actor", value: ownerOrActor },
    { label: "Category / Classification", value: typeValue },
    { label: "Current Status", value: statusValue },
    { label: "Recorded Timestamp / Date", value: dateValue },
  ];

  if (locationValue) {
    generalInfo.push({
      label: "Barangay / Location",
      value: locationValue,
      fullWidth: true,
    });
  }

  const columnKeySet = new Set(columns.map((col) => col.key));
  const detailFields: ReportViewField[] = [];

  for (const col of columns) {
    const raw = row[col.key];
    if (
      typeof raw === "string" ||
      typeof raw === "number" ||
      typeof raw === "boolean" ||
      raw === null ||
      raw === undefined
    ) {
      detailFields.push({
        label: col.label,
        value: formatFieldValue(raw),
        mono: /number|id|code|coordinates|phone/i.test(col.key),
        fullWidth: /remarks|message|address|description|findings|summary/i.test(col.key),
      });
    }
  }

  const ignoredExtraKeys = new Set([
    "_viewPayload",
    "detailHref",
  ]);

  for (const [key, raw] of Object.entries(row)) {
    if (columnKeySet.has(key) || ignoredExtraKeys.has(key) || key.startsWith("_")) {
      continue;
    }
    if (
      typeof raw === "string" ||
      typeof raw === "number" ||
      typeof raw === "boolean"
    ) {
      const formatted = formatFieldValue(raw);
      if (formatted === "-") continue;
      detailFields.push({
        label: humanizeFieldKey(key),
        value: formatted,
        mono: /number|id|code|coordinates|phone/i.test(key),
        fullWidth: /remarks|message|address|description|findings|body|summary/i.test(key),
      });
    }
  }

  const actionHref =
    typeof row.detailHref === "string" && row.detailHref.trim().length > 0
      ? row.detailHref.trim()
      : typeof row.applicationId === "string" && row.applicationId.trim().length > 0
        ? `/superadmin/applications/${row.applicationId.trim()}`
        : typeof row.applicationNumber === "string" &&
            row.applicationNumber.trim().length > 0 &&
            row.applicationNumber.trim() !== "-"
          ? `/superadmin/applications?search=${encodeURIComponent(row.applicationNumber.trim())}`
          : undefined;

  return {
    title: primaryName,
    subtitle: `${effectiveReportTitle} • ${primaryId}`,
    badge: statusValue,
    summary: {
      headline: `${primaryName} (${primaryId})`,
      narrative: narrativeParts.join(" "),
      kpis,
    },
    generalInfo,
    details: {
      fields: detailFields,
      notes: [
        `Row #${rowIndex + 1} in ${effectiveReportTitle}.`,
        typeof row.remarks === "string" && row.remarks.trim().length > 0 && row.remarks.trim() !== "-"
          ? `Recorded Remarks: ${row.remarks.trim()}`
          : null,
        typeof row.fullMessageBody === "string" && row.fullMessageBody.trim().length > 0
          ? `Full Message Content: ${row.fullMessageBody.trim()}`
          : null,
      ].filter((note): note is string => Boolean(note)),
    },
    actionHref,
    actionLabel: actionHref ? "Open in Applications Registry →" : undefined,
  };
}

export function ReportRecordViewTrigger({
  payload,
  buttonLabel = "View",
  buttonClassName,
  size = "xs",
}: ReportRecordViewTriggerProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SectionTab>("all");
  const [breakdownSearch, setBreakdownSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const breakdownRows = payload?.details?.breakdownRows ?? [];
  const breakdownColumns = payload?.details?.breakdownColumns ?? [];

  const filteredBreakdownRows = useMemo(() => {
    const query = breakdownSearch.trim().toLowerCase();
    const source = query
      ? breakdownRows.filter((row) =>
          row && typeof row === "object"
            ? Object.values(row).some((val) =>
                typeof val === "string" || typeof val === "number"
                  ? String(val).toLowerCase().includes(query)
                  : false
              )
            : false
        )
      : breakdownRows;
    return source.slice(0, 50);
  }, [breakdownRows, breakdownSearch]);

  const defaultBtnClass =
    size === "xs"
      ? "no-print print:hidden inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-blue-600 hover:bg-blue-50 hover:text-blue-900"
      : "no-print print:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-600 hover:bg-blue-50 hover:text-blue-900";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setActiveTab("all");
          setBreakdownSearch("");
          setOpen(true);
        }}
        className={buttonClassName ?? defaultBtnClass}
        title={`View Summary, General Information, and Details for ${payload?.title ?? "Record"}`}
      >
        <Eye className={size === "xs" ? "h-3 w-3 text-blue-700" : "h-3.5 w-3.5 text-blue-700"} />
        <span>{buttonLabel}</span>
      </button>

      {open && payload ? (
        <div
          className="no-print print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={payload.title ?? "Record Details"}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800">
                    Report Transaction &amp; KPI Inspector
                  </span>
                  {payload.badge ? (
                    <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-900">
                      {payload.badge}
                    </span>
                  ) : null}
                </div>
                <h2 className="mt-1 truncate text-lg font-bold text-slate-900">{payload.title}</h2>
                {payload.subtitle ? (
                  <p className="mt-0.5 text-xs text-slate-600">{payload.subtitle}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Section Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-6 py-2.5">
              {(
                [
                  { id: "all", label: "All Sections", icon: Layers },
                  { id: "summary", label: "1. Summary", icon: FileText },
                  { id: "general", label: "2. General Information", icon: Info },
                  { id: "details", label: "3. Details", icon: ListChecks },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-blue-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* SECTION 1: SUMMARY */}
              {(activeTab === "all" || activeTab === "summary") && payload.summary && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-950">
                      1. Summary
                    </h3>
                    <p className="text-xs text-slate-500">
                      Executive overview and key performance indicators for this record.
                    </p>
                  </div>

                  <div className="mt-3 space-y-3">
                    <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3.5">
                      {payload.summary.headline ? (
                        <p className="text-sm font-bold text-slate-900">{payload.summary.headline}</p>
                      ) : null}
                      {payload.summary.narrative ? (
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {payload.summary.narrative}
                        </p>
                      ) : null}
                    </div>

                    {payload.summary.kpis && payload.summary.kpis.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {payload.summary.kpis.map((kpi, idx) => (
                          <div
                            key={`${kpi.label}-${idx}`}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                          >
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              {kpi.label}
                            </p>
                            <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                              {typeof kpi.value === "number"
                                ? kpi.value.toLocaleString("en-PH")
                                : (kpi.value ?? "-")}
                            </p>
                            {kpi.hint ? (
                              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                {kpi.hint}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </section>
              )}

              {/* SECTION 2: GENERAL INFORMATION */}
              {(activeTab === "all" || activeTab === "general") && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-950">
                      2. General Information
                    </h3>
                    <p className="text-xs text-slate-500">
                      Core identification, classification, and scope metadata.
                    </p>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(payload.generalInfo ?? []).map((field, idx) => (
                      <div
                        key={`${field.label}-${idx}`}
                        className={`rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 ${
                          field.fullWidth ? "sm:col-span-2" : ""
                        }`}
                      >
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {field.label}
                        </dt>
                        <dd
                          className={`mt-0.5 text-xs font-medium text-slate-900 break-words ${
                            field.mono ? "font-mono" : ""
                          }`}
                        >
                          {formatFieldValue(field.value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              {/* SECTION 3: DETAILS */}
              {(activeTab === "all" || activeTab === "details") && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-950">
                      3. Details
                    </h3>
                    <p className="text-xs text-slate-500">
                      Complete transaction attributes, line-level breakdown, and operational parameters.
                    </p>
                  </div>

                  {(payload.details?.fields ?? []).length > 0 ? (
                    <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {(payload.details?.fields ?? []).map((field, idx) => (
                        <div
                          key={`${field.label}-${idx}`}
                          className={`rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 ${
                            field.fullWidth ? "sm:col-span-2" : ""
                          }`}
                        >
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            {field.label}
                          </dt>
                          <dd
                            className={`mt-0.5 text-xs font-medium text-slate-900 break-words ${
                              field.mono ? "font-mono" : ""
                            }`}
                          >
                            {formatFieldValue(field.value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}

                  {breakdownRows.length > 0 && breakdownColumns.length > 0 ? (
                    <div className="mt-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          Matching Records / Breakdown ({breakdownRows.length.toLocaleString("en-PH")})
                        </p>
                        {breakdownRows.length > 5 ? (
                          <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              type="search"
                              value={breakdownSearch}
                              onChange={(e) => setBreakdownSearch(e.target.value)}
                              placeholder="Search breakdown rows..."
                              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        ) : null}
                      </div>

                      <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                            <tr>
                              {breakdownColumns.map((col) => (
                                <th key={col.key} className="border-b border-slate-200 px-2.5 py-2">
                                  {col.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 bg-white">
                            {filteredBreakdownRows.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={breakdownColumns.length}
                                  className="px-3 py-4 text-center text-xs text-slate-500"
                                >
                                  No matching breakdown records found.
                                </td>
                              </tr>
                            ) : (
                              filteredBreakdownRows.map((bRow, bIdx) => (
                                <tr key={bIdx} className="hover:bg-slate-50">
                                  {breakdownColumns.map((col) => (
                                    <td key={col.key} className="px-2.5 py-1.5 text-slate-800">
                                      {formatFieldValue(bRow ? (bRow as Record<string, unknown>)[col.key] : "-")}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      {breakdownRows.length > 50 ? (
                        <p className="text-[11px] text-slate-500">
                          Showing first 50 of {breakdownRows.length.toLocaleString("en-PH")} matching records.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {payload.details?.notes && payload.details.notes.length > 0 ? (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        Additional Notes &amp; Context
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {payload.details.notes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <div className="text-xs text-slate-500">
                Includes Summary, General Information, and Detailed Breakdown
              </div>
              <div className="flex items-center gap-2">
                {payload.actionHref ? (
                  <Link
                    href={payload.actionHref}
                    className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-900 transition hover:bg-blue-100"
                  >
                    {payload.actionLabel ?? "Open Full Record →"}
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
