"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import {
  mapDocumentValidationStatusToUi,
  validationStatusBadgeClass,
} from "@/lib/document-validation";
import type { JitDeclaredInputsPayload } from "@/lib/jit-declared-inputs";
import {
  jitSummaryLabelClass,
  jitSummaryTileClass,
  jitSummaryValueClass,
  jitTableClass,
} from "@/components/jit/jit-ui-styles";
import { LoadingState } from "@/components/ui/loading-state";
import { SectionCard } from "@/components/ui/section-card";
import { DocumentPreviewButton } from "@/components/ui/document-preview-button";
import { Modal } from "@/components/ui/modal";
import { actionButtonStyles } from "@/components/ui/action-button";

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

function isImageFile(fileName?: string | null) {
  if (!fileName) return false;
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext ? IMAGE_EXTENSIONS.has(ext) : false;
}

declare global {
  interface Window {
    pdfjsLib?: any;
  }
}

function isPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d    // -
  );
}

function loadPdfJsScript(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window is not defined"));
  }
  if (window.pdfjsLib) {
    if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
    }
    return Promise.resolve(window.pdfjsLib);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-pdfjs="true"]');
    if (existing) {
      if (window.pdfjsLib) {
        if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
        }
        resolve(window.pdfjsLib);
        return;
      }
      let attempts = 0;
      const interval = setInterval(() => {
        attempts++;
        if (window.pdfjsLib) {
          clearInterval(interval);
          if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
          }
          resolve(window.pdfjsLib);
        } else if (attempts > 30) {
          clearInterval(interval);
          reject(new Error("PDF viewer engine timed out loading"));
        }
      }, 100);
      return;
    }

    const script = document.createElement("script");
    script.src = "/vendor/pdfjs/pdf.min.js";
    script.setAttribute("data-pdfjs", "true");
    script.async = true;

    script.onload = () => {
      if (window.pdfjsLib) {
        if (window.pdfjsLib.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
        }
        resolve(window.pdfjsLib);
      } else {
        reject(new Error("PDF viewer engine could not be initialized"));
      }
    };

    script.onerror = () => {
      const fallbackScript = document.createElement("script");
      fallbackScript.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      fallbackScript.setAttribute("data-pdfjs-cdn", "true");
      fallbackScript.async = true;
      fallbackScript.onload = () => {
        if (window.pdfjsLib) {
          if (window.pdfjsLib.GlobalWorkerOptions) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc =
              "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
          }
          resolve(window.pdfjsLib);
        } else {
          reject(new Error("PDF viewer engine could not be initialized from CDN"));
        }
      };
      fallbackScript.onerror = () => reject(new Error("Failed to load PDF viewer engine"));
      document.head.appendChild(fallbackScript);
    };

    document.head.appendChild(script);
  });
}

function DocumentPreviewContent({
  url,
  fileName,
  documentName,
}: {
  url: string;
  fileName?: string | null;
  documentName: string;
}) {
  const [zoom, setZoom] = useState(1.0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const pdfDocRef = useRef<any>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const renderTasksRef = useRef<any[]>([]);

  useEffect(() => {
    setZoom(1.0);
    setIsLoading(true);
    setError(null);
    setNumPages(0);
    setImageUrl(null);
    pdfDocRef.current = null;
    canvasRefs.current = [];
  }, [url]);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  useEffect(() => {
    let isMounted = true;
    let localImageUrl: string | null = null;

    async function loadDocument() {
      try {
        setIsLoading(true);
        setError(null);

        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Failed to load document (${response.status})`);
        }

        const arrayBuffer = await response.arrayBuffer();
        if (!isMounted) return;

        const bytes = new Uint8Array(arrayBuffer);
        const contentType = response.headers.get("content-type") || "";
        const isPdf =
          isPdfBytes(bytes) ||
          contentType.includes("pdf") ||
          (fileName?.toLowerCase().endsWith(".pdf") ?? false);

        if (!isPdf) {
          const blob = new Blob([bytes], { type: contentType || "image/jpeg" });
          localImageUrl = URL.createObjectURL(blob);
          setImageUrl(localImageUrl);
          setIsLoading(false);
          return;
        }

        const pdfjsLib = await loadPdfJsScript();
        if (!isMounted) return;

        let pdf: any;
        try {
          const loadingTask = pdfjsLib.getDocument({
            data: bytes,
            cMapUrl: "https://unpkg.com/pdfjs-dist@3.11.174/cmaps/",
            cMapPacked: true,
          });
          pdf = await loadingTask.promise;
        } catch {
          if (window.pdfjsLib?.GlobalWorkerOptions) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc =
              "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
          }
          const retryTask = pdfjsLib.getDocument({
            data: bytes,
            cMapUrl: "https://unpkg.com/pdfjs-dist@3.11.174/cmaps/",
            cMapPacked: true,
          });
          pdf = await retryTask.promise;
        }

        if (!isMounted) return;
        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages);
        setIsLoading(false);
      } catch (err: any) {
        if (!isMounted) return;
        setIsLoading(false);
        setError(err instanceof Error && err.message ? err.message : "Unable to load document preview.");
      }
    }

    loadDocument();

    return () => {
      isMounted = false;
      if (localImageUrl) {
        URL.revokeObjectURL(localImageUrl);
      }
    };
  }, [url, fileName]);

  useEffect(() => {
    if (imageUrl || !pdfDocRef.current || numPages === 0) {
      return;
    }

    renderTasksRef.current.forEach((task) => {
      try {
        task.cancel();
      } catch {}
    });
    renderTasksRef.current = [];

    let isCurrentRender = true;

    async function renderPages() {
      const pdf = pdfDocRef.current;
      if (!pdf) return;

      for (let i = 1; i <= numPages; i++) {
        if (!isCurrentRender) break;
        const canvas = canvasRefs.current[i - 1];
        if (!canvas) continue;

        try {
          const page = await pdf.getPage(i);
          if (!isCurrentRender) break;

          const viewport = page.getViewport({ scale: zoom });
          const pixelRatio = Math.max(window.devicePixelRatio || 1, 1);

          canvas.width = Math.floor(viewport.width * pixelRatio);
          canvas.height = Math.floor(viewport.height * pixelRatio);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;

          const ctx = canvas.getContext("2d");
          if (!ctx) continue;

          ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

          const renderTask = page.render({
            canvasContext: ctx,
            viewport: viewport,
          });

          renderTasksRef.current.push(renderTask);
          await renderTask.promise;
        } catch (err: any) {
          if (err?.name === "RenderingCancelledException") {
            return;
          }
          console.error("Error rendering PDF page:", err);
        }
      }
    }

    renderPages();

    return () => {
      isCurrentRender = false;
      renderTasksRef.current.forEach((task) => {
        try {
          task.cancel();
        } catch {}
      });
      renderTasksRef.current = [];
    };
  }, [zoom, numPages, imageUrl]);

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(2.5, Math.round((prev + 0.25) * 100) / 100));
  };

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(0.5, Math.round((prev - 0.25) * 100) / 100));
  };

  return (
    <div className="space-y-3">
      {/* Zoom In & Zoom Out Controls */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
        <span className="text-xs font-semibold text-[var(--ink-muted)]">
          Zoom: {Math.round(zoom * 100)}%
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoom <= 0.5}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--muted-surface)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ZoomOut className="h-4 w-4" />
            <span>Zoom Out</span>
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoom >= 2.5}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--muted-surface)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ZoomIn className="h-4 w-4" />
            <span>Zoom In</span>
          </button>
        </div>
      </div>

      {/* Document container */}
      <div className="relative flex min-h-[300px] max-h-[68vh] justify-center overflow-auto rounded-lg border border-[var(--border-color)] bg-neutral-100 p-4 dark:bg-neutral-900">
        {isLoading && (
          <div className="flex h-64 items-center justify-center text-sm text-[var(--ink-muted)]">
            Loading document preview...
          </div>
        )}

        {error && (
          <div className="flex h-64 items-center justify-center">
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
              {error}
            </div>
          </div>
        )}

        {imageUrl ? (
          <div className="flex justify-center items-start w-full">
            <img
              src={imageUrl}
              alt={fileName ?? documentName}
              style={{
                width: `${Math.round(zoom * 100)}%`,
                maxWidth: `${Math.round(zoom * 800)}px`,
              }}
              className="h-auto rounded shadow-md bg-white object-contain transition-all duration-150"
            />
          </div>
        ) : (
          <div className={`flex flex-col items-center gap-4 ${isLoading ? "hidden" : "flex"}`}>
            {Array.from({ length: numPages }, (_, index) => (
              <canvas
                key={index + 1}
                ref={(el) => {
                  canvasRefs.current[index] = el;
                }}
                className="max-w-none rounded shadow-md border border-neutral-300 bg-white dark:border-neutral-700"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string | number | boolean | null | undefined }) {
  const display =
    value == null || value === ""
      ? "Not available"
      : typeof value === "boolean"
        ? value
          ? "Yes"
          : "No"
        : String(value);

  return (
    <div className={jitSummaryTileClass}>
      <p className={jitSummaryLabelClass}>{label}</p>
      <p className={`${jitSummaryValueClass} break-words`}>{display}</p>
    </div>
  );
}

function formatLabel(key: string): string {
  if (key === "employeesWithinMunicipality") return "Employees Residing in E.B. Magalona";
  if (key === "employeesOutsideMunicipality") return "Residents Not Residing in E.B. Magalona";
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (char) => char.toUpperCase())
    .trim();
}

function ValidationBadge({ status }: { status: string }) {
  const uiStatus = mapDocumentValidationStatusToUi(status);
  return (
    <span className={`ui-badge ${validationStatusBadgeClass(uiStatus)}`}>
      {uiStatus}
    </span>
  );
}

function CollapsibleSection({
  title,
  description,
  defaultOpen = false,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-[var(--border-color)] bg-[var(--surface)]">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--foreground)]">{title}</p>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{description}</p>
          )}
        </div>
        <span className="shrink-0 text-[var(--ink-muted)]">
          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </span>
      </button>
      {isOpen && <div className="border-t border-[var(--border-color)] px-4 py-3">{children}</div>}
    </div>
  );
}

export function JitDeclaredInputsPanels({
  declaredInputs,
  isLoading,
}: {
  declaredInputs: JitDeclaredInputsPayload | null;
  isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <SectionCard title="Declared Inputs" description="Loading declared application data for validation.">
        <LoadingState message="Loading declared business information…" compact />
      </SectionCard>
    );
  }

  if (!declaredInputs) {
    return null;
  }

  const [activePreview, setActivePreview] = useState<{
    url: string;
    documentName: string;
    fileName?: string | null;
    uploadedAt?: string | null;
  } | null>(null);

  const previewBase = `/api/jit/applications/${declaredInputs.applicationId}/documents`;

  function handleOpenPreview(preview: {
    url: string;
    documentName: string;
    fileName?: string | null;
    uploadedAt?: string | null;
  }) {
    setActivePreview(preview);
  }

  function handleClosePreview() {
    setActivePreview(null);
  }

  return (
    <SectionCard
      title="Declared Inputs (Expand to Review)"
      description="Read-only declared data from the latest released application. Expand each section to review."
    >
      <div className="space-y-2">
        <CollapsibleSection
          title="Business Information"
          description="Declared identity and registration details."
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(declaredInputs.businessInformation).map(([key, value]) => (
              <ReadOnlyField key={key} label={formatLabel(key)} value={value} />
            ))}
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="Business Operation Details"
          description="Declared operation, workforce, and financial operation fields."
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(declaredInputs.operationDetails).map(([key, value]) => (
              <ReadOnlyField key={key} label={formatLabel(key)} value={value} />
            ))}
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="Uploaded Documents"
          description="Documents submitted with the released application."
        >
          {declaredInputs.documents.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No uploaded documents found.</p>
          ) : (
            <>
              {/* Mobile card view */}
              <div className="space-y-2.5 sm:hidden">
                {declaredInputs.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--muted-surface)] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--foreground)] break-words">
                          {doc.documentName}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)] break-all font-mono">
                          {doc.fileName}
                        </p>
                      </div>
                      <div className="shrink-0">
                        <DocumentPreviewButton
                          url={`${previewBase}/${doc.id}/preview`}
                          onPreview={() =>
                            handleOpenPreview({
                              url: `${previewBase}/${doc.id}/preview`,
                              documentName: doc.documentName,
                              fileName: doc.fileName,
                              uploadedAt: doc.uploadedAt,
                            })
                          }
                        />
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
                      Uploaded: {new Date(doc.uploadedAt).toLocaleString("en-PH")}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop table view */}
              <div className="hidden sm:block overflow-x-auto">
                <table className={jitTableClass}>
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>File</th>
                      <th>Uploaded</th>
                      <th>Preview</th>
                    </tr>
                  </thead>
                  <tbody>
                    {declaredInputs.documents.map((doc) => (
                      <tr key={doc.id}>
                        <td className="font-medium text-[var(--foreground)]">{doc.documentName}</td>
                        <td className="text-[var(--ink-muted)] break-all">{doc.fileName}</td>
                        <td className="text-[var(--ink-muted)]">{new Date(doc.uploadedAt).toLocaleString("en-PH")}</td>
                        <td>
                          <DocumentPreviewButton
                            url={`${previewBase}/${doc.id}/preview`}
                            onPreview={() =>
                              handleOpenPreview({
                                url: `${previewBase}/${doc.id}/preview`,
                                documentName: doc.documentName,
                                fileName: doc.fileName,
                                uploadedAt: doc.uploadedAt,
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          title="Document Validation / Approved Clearances"
          description="Validation statuses for required clearance documents."
        >
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <ReadOnlyField label="Assessment Number" value={declaredInputs.treasurerSummary.assessmentNumber} />
            <ReadOnlyField
              label="Annual Assessed Amount"
              value={
                declaredInputs.treasurerSummary.annualAssessedAmount != null
                  ? `₱ ${declaredInputs.treasurerSummary.annualAssessedAmount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`
                  : null
              }
            />
          </div>

          {declaredInputs.clearances.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No mapped clearance documents for this application type.</p>
          ) : (
            <>
              {/* Mobile card view */}
              <div className="space-y-2.5 sm:hidden">
                {declaredInputs.clearances.map((row) => (
                  <div
                    key={`${row.departmentKey}-${row.clearanceLabel}`}
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--muted-surface)] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                          {row.departmentLabel}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-[var(--foreground)] break-words">
                          {row.clearanceLabel}
                        </p>
                      </div>
                      <div className="shrink-0">
                        <ValidationBadge status={row.validationStatus} />
                      </div>
                    </div>
                    {row.validationRemarks ? (
                      <p className="mt-1.5 text-xs text-[var(--ink-muted)] break-words">
                        <span className="font-medium text-[var(--foreground)]">Remarks:</span> {row.validationRemarks}
                      </p>
                    ) : null}
                    <div className="mt-2.5 flex justify-end border-t border-[var(--border-color)] pt-2">
                      {row.documentId ? (
                        <DocumentPreviewButton
                          url={`${previewBase}/${row.documentId}/preview`}
                          onPreview={() =>
                            handleOpenPreview({
                              url: `${previewBase}/${row.documentId}/preview`,
                              documentName: row.documentName ?? row.clearanceLabel,
                              fileName: row.fileName ?? row.documentName ?? row.clearanceLabel,
                            })
                          }
                        />
                      ) : (
                        <span className="text-xs text-[var(--ink-muted)]">Not uploaded</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table view */}
              <div className="hidden sm:block overflow-x-auto">
                <table className={jitTableClass}>
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th>Clearance</th>
                      <th>Status</th>
                      <th>Remarks</th>
                      <th>Preview</th>
                    </tr>
                  </thead>
                  <tbody>
                    {declaredInputs.clearances.map((row) => (
                      <tr key={`${row.departmentKey}-${row.clearanceLabel}`}>
                        <td className="text-[var(--ink-muted)]">{row.departmentLabel}</td>
                        <td className="font-medium text-[var(--foreground)]">{row.clearanceLabel}</td>
                        <td>
                          <ValidationBadge status={row.validationStatus} />
                        </td>
                        <td className="text-[var(--ink-muted)]">{row.validationRemarks ?? "-"}</td>
                        <td>
                          {row.documentId ? (
                            <DocumentPreviewButton
                              url={`${previewBase}/${row.documentId}/preview`}
                              onPreview={() =>
                                handleOpenPreview({
                                  url: `${previewBase}/${row.documentId}/preview`,
                                  documentName: row.documentName ?? row.clearanceLabel,
                                  fileName: row.fileName ?? row.documentName ?? row.clearanceLabel,
                                })
                              }
                            />
                          ) : (
                            <span className="text-[var(--ink-muted)]">Not uploaded</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CollapsibleSection>
      </div>

      <Modal
        open={Boolean(activePreview)}
        title={activePreview?.documentName ?? "Document Preview"}
        description="Preview uploaded requirement document."
        onClose={handleClosePreview}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={actionButtonStyles("secondary", "sm")}
              onClick={handleClosePreview}
            >
              Close
            </button>
          </div>
        }
      >
        {activePreview && (
          <DocumentPreviewContent
            url={activePreview.url}
            fileName={activePreview.fileName}
            documentName={activePreview.documentName}
          />
        )}
      </Modal>
    </SectionCard>
  );
}
