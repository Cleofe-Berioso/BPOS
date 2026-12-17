"use client";

import { useState } from "react";
import Image from "next/image";
import { Printer } from "lucide-react";
import { actionButtonStyles } from "@/components/ui/action-button";

export interface ProcessDocumentSectionField {
  label: string;
  value?: string | number | null;
}

export interface ProcessDocumentSection {
  title: string;
  fields: ProcessDocumentSectionField[];
}

export interface ProcessDocumentTableSection {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export interface ProcessDocumentNarrativeSection {
  title: string;
  content: string;
}

export interface ProcessDocumentSignatory {
  label: string;
  name?: string;
  role: string;
}

export interface ProcessDocumentPrintModalProps {
  documentTitle: string;
  subtitle?: string;
  officeName?: string;
  referenceNumber?: string;
  statusLabel?: string;
  sections: ProcessDocumentSection[];
  tableSection?: ProcessDocumentTableSection;
  narrativeSections?: ProcessDocumentNarrativeSection[];
  signatories?: ProcessDocumentSignatory[];
  footerNote?: string;
  onClose: () => void;
}

export type ProcessDocumentPrintTriggerProps = Omit<
  ProcessDocumentPrintModalProps,
  "onClose"
> & {
  buttonLabel?: string;
  buttonClassName?: string;
};

function formatFieldValue(value?: string | number | null): string {
  if (value === null || value === undefined) return "-";
  const text = String(value).trim();
  return text.length > 0 ? text : "-";
}

export function ProcessDocumentPrintModal({
  documentTitle,
  subtitle,
  officeName = "Business Permits and Licensing Office",
  referenceNumber,
  statusLabel,
  sections,
  tableSection,
  narrativeSections,
  signatories,
  footerNote,
  onClose,
}: ProcessDocumentPrintModalProps) {
  const defaultSignatories: ProcessDocumentSignatory[] =
    signatories && signatories.length > 0
      ? signatories
      : [
          {
            label: "Prepared / Reviewed By",
            role: "Authorized BPLO / Inspection Officer",
          },
          {
            label: "Approved / Noted By",
            role: "Department Head — BPLO",
          },
        ];

  const printedTimestamp = new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date());

  return (
    <div className="verification-print-modal fixed inset-0 z-[999] overflow-y-auto bg-black/50 p-3 sm:p-6">
      <div className="mx-auto w-full max-w-[840px] rounded-2xl bg-white text-black shadow-2xl print:rounded-none print:shadow-none">
        <div className="no-print flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back
          </button>
          <p className="truncate text-sm font-semibold text-slate-700">
            {documentTitle}
          </p>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded border border-black bg-black px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Print Document
          </button>
        </div>

        <article className="px-5 py-5 sm:px-8 sm:py-6">
          <header className="border-b-2 border-black pb-4 text-center">
            <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center">
              <Image
                src="/images/logo.png"
                alt="Municipality seal"
                width={56}
                height={56}
                className="h-14 w-14 object-contain"
              />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600">
              Republic of the Philippines • Province of Negros Occidental
            </p>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-800">
              Municipality of Enrique B. Magalona
            </p>
            <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
              {officeName}
            </p>
            <h1 className="mt-2 text-lg font-bold uppercase tracking-wide text-black">
              {documentTitle}
            </h1>
            {subtitle ? (
              <p className="mt-0.5 text-sm font-semibold text-slate-700">
                {subtitle}
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-2.5 text-left text-xs text-slate-700">
              <div>
                <span className="font-semibold uppercase text-slate-500">
                  Reference No.:{" "}
                </span>
                <span className="font-mono font-bold text-black">
                  {referenceNumber || "N/A"}
                </span>
              </div>
              {statusLabel ? (
                <div>
                  <span className="font-semibold uppercase text-slate-500">
                    Process Status:{" "}
                  </span>
                  <span className="font-bold uppercase text-black">
                    {statusLabel}
                  </span>
                </div>
              ) : null}
              <div>
                <span className="font-semibold uppercase text-slate-500">
                  Date Printed:{" "}
                </span>
                <span className="font-medium text-black">{printedTimestamp}</span>
              </div>
            </div>
          </header>

          {sections.map((section) => (
            <section key={section.title} className="mt-5">
              <h2 className="border-b-2 border-black pb-1 text-xs font-bold uppercase tracking-wider text-black">
                {section.title}
              </h2>
              <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
                {section.fields.map((field) => (
                  <div
                    key={`${section.title}-${field.label}`}
                    className="border-b border-slate-200 py-2"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {field.label}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-black break-words">
                      {formatFieldValue(field.value)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {tableSection ? (
            <section className="mt-5">
              <h2 className="border-b-2 border-black pb-1 text-xs font-bold uppercase tracking-wider text-black">
                {tableSection.title}
              </h2>
              {tableSection.rows.length === 0 ? (
                <p className="mt-2 text-xs italic text-slate-500">
                  No records listed for this section.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-300 text-left text-xs text-black">
                    <thead>
                      <tr className="bg-slate-100">
                        {tableSection.headers.map((header) => (
                          <th
                            key={header}
                            className="border border-slate-300 px-2.5 py-1.5 font-bold uppercase tracking-wide text-slate-700"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tableSection.rows.map((row, rowIndex) => (
                        <tr key={rowIndex} className="align-top">
                          {row.map((cell, cellIndex) => (
                            <td
                              key={cellIndex}
                              className="border border-slate-300 px-2.5 py-1.5 text-black"
                            >
                              {formatFieldValue(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}

          {narrativeSections && narrativeSections.length > 0
            ? narrativeSections.map((narrative) => (
                <section key={narrative.title} className="mt-5">
                  <h2 className="border-b-2 border-black pb-1 text-xs font-bold uppercase tracking-wider text-black">
                    {narrative.title}
                  </h2>
                  <div className="mt-2 rounded border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-black whitespace-pre-wrap">
                    {formatFieldValue(narrative.content)}
                  </div>
                </section>
              ))
            : null}

          <section className="mt-8 grid gap-6 pt-4 sm:grid-cols-2">
            {defaultSignatories.map((sig, idx) => (
              <div key={`${sig.label}-${idx}`} className="pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {sig.label}:
                </p>
                <div className="mt-8 border-b border-black pb-1 text-center">
                  <p className="text-sm font-bold uppercase text-black">
                    {sig.name?.trim() ? sig.name : "\u00A0"}
                  </p>
                </div>
                <p className="mt-1 text-center text-xs font-medium text-slate-600">
                  {sig.role}
                </p>
              </div>
            ))}
          </section>

          <footer className="mt-6 border-t border-slate-300 pt-3 text-xs text-slate-600">
            <p>
              {footerNote ??
                "Generated by the Business Permit Online System (BPOS) — Municipality of Enrique B. Magalona. Official process record copy."}
            </p>
          </footer>
        </article>

        <div className="no-print flex items-center justify-between border-t border-slate-200 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close Preview
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded border border-black bg-black px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Print Document
          </button>
        </div>
      </div>

      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 12mm;
        }

        @media print {
          html,
          body {
            background: #ffffff !important;
          }

          body * {
            visibility: hidden;
          }

          .verification-print-modal,
          .verification-print-modal * {
            visibility: visible;
          }

          .verification-print-modal {
            position: absolute;
            inset: 0;
            background: #ffffff !important;
            padding: 0 !important;
            overflow: visible !important;
          }

          .verification-print-modal .no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}

export function ProcessDocumentPrintTrigger({
  buttonLabel = "Print Document",
  buttonClassName,
  ...modalProps
}: ProcessDocumentPrintTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClassName ?? actionButtonStyles("secondary", "sm")}
      >
        <Printer className="h-4 w-4" />
        {buttonLabel}
      </button>
      {open ? (
        <ProcessDocumentPrintModal
          {...modalProps}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
