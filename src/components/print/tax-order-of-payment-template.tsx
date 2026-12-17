"use client";

import Image from "next/image";

export interface TaxOrderOfPaymentPrintData {
  documentTitle?: string;
  topNumber: string;
  applicationNumber: string;
  businessName: string;
  ownerName?: string | null;
  businessAddress?: string | null;
  applicationType?: string | null;
  paymentMode?: string | null;
  status?: string | null;
  issuedAt?: string | null;
  dueDate?: string | null;
  items: Array<{ id?: string; description: string; category?: string | null; amount: number }>;
  closureFee?: number;
  unpaidTaxAmount?: number;
  surchargeAmount?: number;
  penaltiesAmount?: number;
  deficientTaxAmount?: number;
  totalAmount: number;
  paymentDetails?: {
    method?: string | null;
    referenceNumber?: string | null;
    orNumber?: string | null;
    amountPaid?: number | null;
    paidAt?: string | null;
    verifiedBy?: string | null;
    remarks?: string | null;
  } | null;
  remarks?: string | null;
  onClose: () => void;
}

function formatPhp(amount: number | null | undefined): string {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "₱ 0.00";
  return `₱ ${amount.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function FieldItem({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="border-b border-slate-200 py-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-black">{value?.trim() ? value : "-"}</p>
    </div>
  );
}

export function TaxOrderOfPaymentPrintTemplate({
  documentTitle = "TAX ORDER OF PAYMENT (TOP)",
  topNumber,
  applicationNumber,
  businessName,
  ownerName,
  businessAddress,
  applicationType,
  paymentMode,
  status,
  issuedAt,
  dueDate,
  items,
  closureFee = 0,
  unpaidTaxAmount = 0,
  surchargeAmount = 0,
  penaltiesAmount = 0,
  deficientTaxAmount = 0,
  totalAmount,
  paymentDetails,
  remarks,
  onClose,
}: TaxOrderOfPaymentPrintData) {
  const extraCharges: Array<{ description: string; category: string; amount: number }> = [];
  if (closureFee > 0) {
    extraCharges.push({
      description: "Closure Processing Fee",
      category: "Closure Fee",
      amount: closureFee,
    });
  }
  if (unpaidTaxAmount > 0) {
    extraCharges.push({
      description: "Unpaid Delinquent Taxes / Settlement Dues",
      category: "Delinquent / Settlement",
      amount: unpaidTaxAmount,
    });
  }
  if (surchargeAmount > 0) {
    extraCharges.push({
      description: "Surcharges",
      category: "Statutory Charge",
      amount: surchargeAmount,
    });
  }
  if (penaltiesAmount > 0) {
    extraCharges.push({
      description: "Penalties & Interest",
      category: "Statutory Charge",
      amount: penaltiesAmount,
    });
  }
  if (deficientTaxAmount > 0) {
    extraCharges.push({
      description: "Deficient Taxes",
      category: "Adjustment",
      amount: deficientTaxAmount,
    });
  }

  return (
    <div className="verification-print-modal fixed inset-0 z-[999] overflow-y-auto bg-black/50 p-3 sm:p-6">
      <div className="mx-auto w-full max-w-[820px] rounded-2xl bg-white text-black shadow-2xl print:rounded-none print:shadow-none">
        <div className="no-print flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back
          </button>
          <p className="text-sm font-semibold text-slate-700">{documentTitle}</p>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded border border-black bg-black px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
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
              Republic of the Philippines
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600">
              Province of Negros Occidental
            </p>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-800">
              Municipality of Enrique B. Magalona
            </p>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
              Business Permits and Licensing Office
            </p>
            <h1 className="mt-2 text-lg font-bold uppercase tracking-wide text-black">
              {documentTitle}
            </h1>
          </header>

          {/* Section 1: Taxpayer & Application Details */}
          <section className="mt-5">
            <h2 className="border-b-2 border-black pb-1 text-sm font-bold uppercase tracking-wide text-black">
              Taxpayer &amp; Application Details
            </h2>
            <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
              <FieldItem label="TOP Number" value={topNumber} />
              <FieldItem label="Application No." value={applicationNumber} />
              <FieldItem label="Business Name" value={businessName} />
              <FieldItem label="Owner / Taxpayer" value={ownerName} />
              {businessAddress ? (
                <FieldItem label="Business Address" value={businessAddress} />
              ) : null}
              <FieldItem label="Application Type" value={applicationType} />
              <FieldItem label="Mode of Payment" value={paymentMode} />
              <FieldItem label="Assessment / TOP Status" value={status} />
              <FieldItem label="Date Issued" value={issuedAt} />
              {dueDate ? <FieldItem label="Due Date" value={dueDate} /> : null}
            </div>
          </section>

          {/* Section 2: Itemized Assessment of Fees & Taxes */}
          <section className="mt-5">
            <h2 className="border-b-2 border-black pb-1 text-sm font-bold uppercase tracking-wide text-black">
              Itemized Assessment of Fees &amp; Taxes
            </h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse border border-slate-400 text-sm">
                <thead>
                  <tr className="bg-slate-100 text-left text-xs font-bold uppercase tracking-wide text-black">
                    <th className="border border-slate-400 px-3 py-2">Fee / Charge Description</th>
                    <th className="border border-slate-400 px-3 py-2">Category</th>
                    <th className="border border-slate-400 px-3 py-2 text-right">Amount (PHP)</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={item.id ?? `${item.description}-${idx}`}>
                      <td className="border border-slate-300 px-3 py-1.5 font-medium text-black">
                        {item.description || "Assessed Fee Item"}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-xs text-slate-600">
                        {item.category ?? "Regulatory / Permit Fee"}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-right font-mono font-medium text-black">
                        {formatPhp(item.amount)}
                      </td>
                    </tr>
                  ))}
                  {extraCharges.map((charge) => (
                    <tr key={charge.description}>
                      <td className="border border-slate-300 px-3 py-1.5 font-medium text-black">
                        {charge.description}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-xs text-slate-600">
                        {charge.category}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-right font-mono font-medium text-black">
                        {formatPhp(charge.amount)}
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && extraCharges.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="border border-slate-300 px-3 py-3 text-center text-slate-500">
                        No itemized fee breakdown listed.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold text-black">
                    <td colSpan={2} className="border border-slate-400 px-3 py-2 text-right uppercase">
                      TOTAL AMOUNT DUE
                    </td>
                    <td className="border border-slate-400 px-3 py-2 text-right font-mono text-base">
                      {formatPhp(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {remarks ? (
              <p className="mt-2 text-xs text-slate-700">
                <span className="font-semibold text-black">Assessment Remarks: </span>
                {remarks}
              </p>
            ) : null}
          </section>

          {/* Section 3: Payment & Official Receipt Verification */}
          {paymentDetails ? (
            <section className="mt-5">
              <h2 className="border-b-2 border-black pb-1 text-sm font-bold uppercase tracking-wide text-black">
                Payment &amp; Official Receipt Verification
              </h2>
              <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
                <FieldItem label="Payment Method" value={paymentDetails.method ?? "Cashier / Official Receipt"} />
                <FieldItem label="Reference / Transaction No." value={paymentDetails.referenceNumber} />
                <FieldItem label="Official Receipt (OR) No." value={paymentDetails.orNumber ?? paymentDetails.referenceNumber} />
                <FieldItem
                  label="Amount Paid"
                  value={
                    typeof paymentDetails.amountPaid === "number"
                      ? formatPhp(paymentDetails.amountPaid)
                      : undefined
                  }
                />
                <FieldItem label="Date Submitted / Paid" value={paymentDetails.paidAt} />
                {paymentDetails.verifiedBy ? (
                  <FieldItem label="Verification Status / By" value={paymentDetails.verifiedBy} />
                ) : null}
                {paymentDetails.remarks ? (
                  <div className="border-b border-slate-200 py-1.5 sm:col-span-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Verification Remarks
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-black">{paymentDetails.remarks}</p>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Signatory Footer */}
          <section className="mt-8 grid gap-8 pt-4 sm:grid-cols-2">
            <div className="text-center">
              <div className="mx-auto mt-6 border-b border-black pt-2 text-xs font-bold uppercase text-black">
                Assessed / Prepared By
              </div>
              <p className="mt-1 text-[11px] text-slate-600">BPLO Assessment Officer</p>
            </div>
            <div className="text-center">
              <div className="mx-auto mt-6 border-b border-black pt-2 text-xs font-bold uppercase text-black">
                Noted / Verified By
              </div>
              <p className="mt-1 text-[11px] text-slate-600">Municipal Treasurer / BPLO Head</p>
            </div>
          </section>

          <footer className="mt-6 border-t border-slate-300 pt-3 text-xs text-slate-600">
            <p>
              Official system-generated document from the Municipality of Enrique B. Magalona Business Permit Online
              System. Present this Tax Order of Payment when settling fees or verifying Official Receipt payment.
            </p>
            <p className="mt-1">Printed on: {new Date().toLocaleString("en-PH")}</p>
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
            className="rounded border border-black bg-black px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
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
