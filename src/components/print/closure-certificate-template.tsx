"use client";

import Image from "next/image";
import type { ClosureCertificatePrintData } from "@/lib/printable-documents";

interface ClosureCertificateTemplateProps {
  certificate: ClosureCertificatePrintData;
}

function formatEffectiveDate(value: string | null | undefined): string {
  if (!value) return "September 07, 2026";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "September 07, 2026";
  return date.toLocaleDateString("en-PH", {
    month: "long",
    day: "2-digit",
    year: "numeric",
  });
}

function formatDoneDay(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  if (isNaN(date.getTime())) return String(new Date().getDate());
  return String(date.getDate());
}

function formatDoneMonthYear(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  if (isNaN(date.getTime())) {
    return new Date().toLocaleDateString("en-PH", { month: "long", year: "numeric" });
  }
  return date.toLocaleDateString("en-PH", {
    month: "long",
    year: "numeric",
  });
}

function getCertificateYear(dateIssued: string | null | undefined): string {
  if (!dateIssued) return new Date().getFullYear().toString();
  const date = new Date(dateIssued);
  if (isNaN(date.getTime())) return new Date().getFullYear().toString();
  return date.getFullYear().toString();
}

function formatPrintDate(): string {
  return new Date().toLocaleDateString("en-PH", {
    month: "long",
    day: "2-digit",
    year: "numeric",
  });
}

export function ClosureCertificateTemplate({ certificate }: ClosureCertificateTemplateProps) {
  const certYear = getCertificateYear(certificate.dateIssued);
  const municipalityName = certificate.heading.municipality || "ENRIQUE B. MAGALONA";
  const effectiveDate = formatEffectiveDate(certificate.effectiveClosureDate || certificate.dateIssued);
  const doneDay = formatDoneDay(certificate.dateIssued || certificate.effectiveClosureDate);
  const doneMonthYear = formatDoneMonthYear(certificate.dateIssued || certificate.effectiveClosureDate);
  const departmentHeadName =
    certificate.signatories?.departmentHeadOfBplo?.trim() || "Gracee A. Platino";

  return (
    <section className="closure-certificate-wrapper mx-auto w-full max-w-[1060px] bg-slate-100 p-2 sm:p-5 print:max-w-none print:bg-white print:p-0">
      {/* No-Print Action Banner */}
      <div className="no-print mb-4 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
        <p className="text-sm text-slate-700">
          Business Closure Certificate preview. Use the button to print or save as PDF in landscape.
        </p>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-800"
        >
          Print / Save as PDF
        </button>
      </div>

      {/* Main Certificate Sheet */}
      <article className="closure-certificate-sheet relative mx-auto w-full max-w-[1024px] overflow-hidden bg-white text-black shadow-lg print:m-0 print:max-w-none print:shadow-none">
        {/* Top Wave Graphic */}
        <div className="closure-top-wave pointer-events-none absolute left-0 right-0 top-0 h-16 sm:h-20 w-full overflow-hidden">
          <svg
            viewBox="0 0 1200 90"
            className="h-full w-full"
            preserveAspectRatio="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="topWaveGradMain" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#991b1b" />
                <stop offset="35%" stopColor="#b91c1c" />
                <stop offset="70%" stopColor="#dc2626" />
                <stop offset="100%" stopColor="#b91c1c" />
              </linearGradient>
              <linearGradient id="topWaveGradAccent" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#f87171" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#dc2626" stopOpacity="0.5" />
              </linearGradient>
            </defs>
            <path
              d="M 0,0 L 1200,0 L 1200,55 Q 920,85 640,35 Q 360,-10 0,45 Z"
              fill="url(#topWaveGradAccent)"
            />
            <path
              d="M 0,0 L 1200,0 L 1200,42 Q 950,70 700,28 Q 420,-12 0,35 Z"
              fill="url(#topWaveGradMain)"
            />
          </svg>
        </div>

        {/* Bottom Wave Graphic */}
        <div className="closure-bottom-wave pointer-events-none absolute bottom-0 left-0 right-0 h-16 sm:h-20 w-full overflow-hidden">
          <svg
            viewBox="0 0 1200 90"
            className="h-full w-full"
            preserveAspectRatio="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="botWaveGradMain" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#991b1b" />
                <stop offset="45%" stopColor="#b91c1c" />
                <stop offset="75%" stopColor="#dc2626" />
                <stop offset="100%" stopColor="#b91c1c" />
              </linearGradient>
              <linearGradient id="botWaveGradAccent" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.45" />
                <stop offset="60%" stopColor="#f87171" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#dc2626" stopOpacity="0.5" />
              </linearGradient>
            </defs>
            <path
              d="M 0,90 L 1200,90 L 1200,45 Q 900,10 600,55 Q 300,98 0,40 Z"
              fill="url(#botWaveGradAccent)"
            />
            <path
              d="M 0,90 L 1200,90 L 1200,55 Q 850,22 550,65 Q 260,105 0,52 Z"
              fill="url(#botWaveGradMain)"
            />
          </svg>
        </div>

        {/* Large Faint Municipal Seal Watermark */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
          <div className="relative flex h-[350px] w-[350px] items-center justify-center opacity-[0.11] print:opacity-[0.12]">
            <Image
              src="/images/logo.png"
              alt="Municipal seal watermark"
              width={340}
              height={340}
              className="h-[340px] w-[340px] object-contain"
            />
          </div>
        </div>

        {/* Certificate Content */}
        <div className="closure-certificate-content relative z-10 px-8 pb-10 pt-10 sm:px-14 sm:pb-12 sm:pt-12 print:px-14 print:pb-8 print:pt-10">
          {/* Header */}
          <header className="mb-4">
            <div className="grid grid-cols-[80px_1fr_80px] sm:grid-cols-[96px_1fr_96px] items-center gap-3">
              {/* Municipality Seal */}
              <div className="flex justify-start">
                <div className="relative h-[78px] w-[78px] sm:h-[90px] sm:w-[90px]">
                  <Image
                    src="/images/logo.png"
                    alt="Municipality seal"
                    width={90}
                    height={90}
                    className="h-full w-full object-contain"
                    priority
                  />
                </div>
              </div>

              {/* Center Headings */}
              <div className="text-center">
                <p className="text-[12px] sm:text-[13px] font-normal leading-tight text-slate-800">
                  {certificate.heading.republic}
                </p>
                <p className="mt-0.5 text-[12px] sm:text-[13px] font-normal leading-tight text-slate-800">
                  {certificate.heading.province}
                </p>
                <h2 className="mt-1 text-[20px] sm:text-[24px] font-black uppercase tracking-[0.02em] text-black">
                  {municipalityName}
                </h2>
                <p className="mt-0.5 text-[11px] sm:text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#b91c1c]">
                  BUSINESS PERMITS AND LICENSING OFFICE
                </p>
              </div>

              {/* Symmetrical Right Spacer */}
              <div aria-hidden="true" className="w-[80px] sm:w-[96px]" />
            </div>

            {/* Certificate Title */}
            <div className="mt-3 text-center sm:mt-4">
              <h1 className="text-[25px] sm:text-[32px] font-black uppercase tracking-wide text-[#b91c1c]">
                BUSINESS CLOSURE CERTIFICATE
              </h1>

              {/* Ornamental Divider */}
              <div className="my-1 flex items-center justify-center gap-2">
                <div className="h-[1.5px] w-28 sm:w-36 bg-[#b91c1c]" />
                <span className="text-xs text-[#b91c1c] select-none">❖</span>
                <div className="h-[1.5px] w-28 sm:w-36 bg-[#b91c1c]" />
              </div>

              {/* Series */}
              <p className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-[0.18em] text-[#b91c1c]">
                SERIES OF YEAR {certYear}
              </p>
            </div>
          </header>

          {/* Certificate Body Paragraphs */}
          <section className="mt-4 space-y-3 sm:space-y-3.5 text-justify [text-justify:inter-word] text-[12.5px] sm:text-[13.5px] leading-relaxed text-black">
            <p>
              This is to certify that the business/trade name{" "}
              <strong className="font-bold">{certificate.businessName || "[Business Name]"}</strong>, owned by{" "}
              <strong className="font-bold">{certificate.ownerOrPresident || "[Owner Name]"}</strong>, with business address at{" "}
              <strong className="font-bold">{certificate.businessAddress || "[Business Address]"}</strong>, has filed and completed a Business Closure Application through the Business Permit Online System.
            </p>

            <p>
              Based on the submitted closure request and verification of records, the above-mentioned business has ceased operation effective{" "}
              <strong className="font-bold">{effectiveDate}</strong>.
            </p>

            <p>
              This certification is issued upon the request of the party concerned for legal, record, and municipal business permit purposes.
            </p>

            <p>
              In view of the foregoing, approval of the business closure is hereby rendered.
            </p>

            <p className="pt-2 text-center text-[12.5px] sm:text-[13.5px] font-bold text-black">
              Done this {doneDay} day of {doneMonthYear} at {municipalityName}, {certificate.heading.province}, Philippines.
            </p>
          </section>

          {/* Department Head Signature Block */}
          <section className="mt-6 flex justify-end sm:mt-8">
            <div className="w-[280px] sm:w-[320px] text-center">
              <div className="mx-auto mb-1.5 w-full border-b border-black" />
              <p className="text-[14px] sm:text-[16px] font-bold tracking-wide text-black">
                {departmentHeadName}
              </p>
              <p className="text-[10.5px] sm:text-[11.5px] font-semibold uppercase tracking-wider text-slate-800">
                DEPARTMENT HEAD OF BPLO
              </p>
            </div>
          </section>

          {/* Footer Metadata */}
          <footer className="mt-5 space-y-0.5 text-center text-[10px] sm:text-[11px] leading-snug text-black sm:mt-6">
            <p className="font-bold text-black">Generated by Business Permit Online System</p>
            <p className="text-slate-800">Date Printed: {formatPrintDate()}</p>
            <p className="text-slate-700">Certificate Number: {certificate.certificateNumber || "-"}</p>
            <p className="text-slate-700">Application Number: {certificate.applicationNumber || "-"}</p>
          </footer>
        </div>
      </article>

      {/* Print Styles */}
      <style jsx global>{`
        @page {
          size: A4 landscape;
          margin: 0;
        }

        @media print {
          html,
          body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .no-print,
          nav,
          aside,
          header:not(.closure-certificate-content header),
          [data-app-chrome],
          [data-navigation],
          [data-sidebar] {
            display: none !important;
          }

          .closure-certificate-wrapper {
            width: 100vw !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }

          .closure-certificate-sheet {
            width: 297mm !important;
            height: 210mm !important;
            max-width: none !important;
            max-height: 210mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .closure-certificate-sheet * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </section>
  );
}
