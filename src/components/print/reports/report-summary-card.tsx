import {
  ReportRecordViewTrigger,
  type ReportRecordViewPayload,
  type ReportViewField,
} from "./report-record-view-modal";

/**
 * Shared summary card for IT Administrator printable reports.
 * Renders a labeled grid of key statistics with per-KPI View modal inspection.
 */

export interface ReportSummaryItem {
  label: string;
  value: string | number;
  /** Short interpretation shown under the value. */
  hint?: string;
  /** legacy display tone (ignored in plain print) */
  tone?: string;
  summaryNarrative?: string;
  generalInfo?: ReportViewField[];
  detailFields?: ReportViewField[];
  matchingRows?: Array<Record<string, unknown>>;
  matchingColumns?: Array<{ key: string; label: string }>;
  actionHref?: string;
  actionLabel?: string;
}

interface ReportSummaryCardProps {
  title?: string;
  description?: string;
  items: ReportSummaryItem[];
  reportTitle?: string;
  reportPeriod?: string;
  reportScope?: string;
}

function parseNumericValue(value: string | number): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/[₱,\s%]/g, "");
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function buildKpiViewPayload(input: {
  item: ReportSummaryItem;
  itemIndex: number;
  allItems: ReportSummaryItem[];
  sectionTitle?: string;
  sectionDescription?: string;
  reportTitle?: string;
  reportPeriod?: string;
  reportScope?: string;
}): ReportRecordViewPayload {
  const {
    item,
    itemIndex,
    allItems,
    sectionTitle,
    sectionDescription,
    reportTitle,
    reportPeriod,
    reportScope,
  } = input;

  const formattedValue =
    typeof item.value === "number" ? item.value.toLocaleString("en-PH") : String(item.value);

  const firstItemNumeric = allItems.length > 0 ? parseNumericValue(allItems[0].value) : null;
  const currentNumeric = parseNumericValue(item.value);
  const relativeShare =
    itemIndex > 0 &&
    firstItemNumeric !== null &&
    firstItemNumeric > 0 &&
    currentNumeric !== null &&
    currentNumeric >= 0 &&
    currentNumeric <= firstItemNumeric
      ? `${((currentNumeric / firstItemNumeric) * 100).toFixed(1)}% of ${allItems[0].label}`
      : null;

  const effectiveReportTitle = reportTitle ?? sectionTitle ?? "Municipal System Report";
  const effectivePeriod = reportPeriod ?? reportScope ?? "Current Filtered Scope";

  const peerKpis = allItems
    .filter((_, idx) => idx !== itemIndex)
    .slice(0, 3)
    .map((peer) => ({
      label: peer.label,
      value: peer.value,
      hint: peer.hint ?? "Related report KPI",
    }));

  const defaultGeneralInfo: ReportViewField[] = [
    { label: "KPI Metric", value: item.label },
    { label: "Recorded Value", value: formattedValue, mono: true },
    {
      label: "Metric Interpretation",
      value: item.hint ?? "Headline performance indicator",
    },
    {
      label: "Relative Proportion",
      value: relativeShare ?? (itemIndex === 0 ? "Primary Baseline Metric (100%)" : "Standalone KPI"),
    },
    {
      label: "Report Section",
      value: sectionTitle ?? "Summary Statistics & KPIs",
    },
    {
      label: "Report Title",
      value: effectiveReportTitle,
    },
    {
      label: "Reporting Period / Scope",
      value: effectivePeriod,
      fullWidth: true,
    },
  ];

  const siblingComparisonFields: ReportViewField[] = allItems.map((entry, idx) => ({
    label: idx === itemIndex ? `${entry.label} (Selected KPI)` : entry.label,
    value: `${typeof entry.value === "number" ? entry.value.toLocaleString("en-PH") : entry.value}${
      entry.hint ? ` — ${entry.hint}` : ""
    }`,
  }));

  const detailFields: ReportViewField[] = [
    ...(item.detailFields ?? []),
    ...siblingComparisonFields,
  ];

  return {
    title: item.label,
    subtitle: `${effectiveReportTitle} • ${sectionTitle ?? "KPI Summary"}`,
    badge: formattedValue,
    summary: {
      headline: `${item.label}: ${formattedValue}`,
      narrative:
        item.summaryNarrative ??
        `KPI "${item.label}" recorded a value of ${formattedValue}${
          item.hint ? ` (${item.hint})` : ""
        }${relativeShare ? `, representing ${relativeShare}` : ""} in ${effectiveReportTitle}.`,
      kpis: [
        {
          label: item.label,
          value: item.value,
          hint: item.hint ?? "Selected KPI metric",
        },
        ...peerKpis,
      ],
    },
    generalInfo: item.generalInfo ?? defaultGeneralInfo,
    details: {
      fields: detailFields,
      breakdownRows: item.matchingRows,
      breakdownColumns: item.matchingColumns,
      notes: [
        sectionDescription ?? null,
        item.hint ? `Metric definition: ${item.hint}` : null,
        relativeShare ? `Proportion analysis: ${relativeShare}` : null,
      ].filter((note): note is string => Boolean(note)),
    },
    actionHref: item.actionHref,
    actionLabel: item.actionLabel,
  };
}

export function ReportSummaryCard({
  title,
  description,
  items = [],
  reportTitle,
  reportPeriod,
  reportScope,
}: ReportSummaryCardProps) {
  return (
    <div className="space-y-3 rounded-lg border border-black/10 px-3 py-3">
      {title ? <h3 className="text-sm font-bold uppercase tracking-wide text-black">{title}</h3> : null}
      {description ? <p className="text-sm leading-6 text-black/75">{description}</p> : null}

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4">
        {items.map((item, idx) => {
          const payload = buildKpiViewPayload({
            item,
            itemIndex: idx,
            allItems: items,
            sectionTitle: title,
            sectionDescription: description,
            reportTitle,
            reportPeriod,
            reportScope,
          });

          return (
            <div
              key={item.label}
              className="flex flex-col justify-between rounded-md border border-black/5 bg-black/[0.02] p-2.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-black/65">
                    {item.label}
                  </p>
                  <ReportRecordViewTrigger size="xs" payload={payload} />
                </div>
                <p className="mt-1 text-lg font-bold text-black tabular-nums">
                  {typeof item.value === "number" ? item.value.toLocaleString("en-PH") : item.value}
                </p>
              </div>
              {item.hint ? (
                <p className="mt-1 text-xs leading-5 text-black/60">{item.hint}</p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
