"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ClipboardCheck,
  FileWarning,
  Fingerprint,
  Loader2,
  Mail,
  Shield,
  UserCircle2,
} from "lucide-react";
import { AccountDetailsPanel } from "@/components/ui/account-details-panel";
import { FormField } from "@/components/ui/form-field";
import { SectionCard } from "@/components/ui/section-card";
import { actionButtonStyles } from "@/components/ui/action-button";
import { jitFormControlClass, jitTableClass } from "@/components/jit/jit-ui-styles";
import { ProcessDocumentPrintTrigger } from "@/components/print/process-document-print-template";
import {
  PROFILE_IMAGE_FILE_INPUT_ACCEPT,
  validateProfileImageFile,
} from "@/lib/profile-image-upload-rules";

export type JitAttributedInspectionItem = {
  id: string;
  applicationNumber: string | null;
  businessName: string;
  tradeName: string | null;
  status: string;
  complianceStatus: string;
  comment: string | null;
  evidenceFileName: string | null;
  createdAt: string;
};

export type JitAttributedNoPermitItem = {
  id: string;
  ticketNumber: string;
  ticketStatus: string;
  businessName: string;
  personAttended: string;
  lineOfBusiness: string;
  createdAt: string;
};

export type JitProfileData = {
  id: string;
  email: string;
  role: string;
  name: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  suffix: string | null;
  hasProfilePicture: boolean;
  profilePictureUrl: string | null;
  accountability: {
    totalInspectionsCount: number;
    totalNoPermitRecordsCount: number;
    recentInspections: JitAttributedInspectionItem[];
    recentNoPermitRecords: JitAttributedNoPermitItem[];
  };
};

type FormState = {
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
};

function dispatchProfileUpdated(detail: { name?: string; profilePictureUrl?: string | null }) {
  window.dispatchEvent(new CustomEvent("jit-profile-updated", { detail }));
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function JitProfileSettingsClient({ initialProfile }: { initialProfile: JitProfileData }) {
  const [profile, setProfile] = useState(initialProfile);
  const [form, setForm] = useState<FormState>({
    firstName: initialProfile.firstName ?? "",
    middleName: initialProfile.middleName ?? "",
    lastName: initialProfile.lastName ?? "",
    suffix: initialProfile.suffix ?? "",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [activeLogTab, setActiveLogTab] = useState<"INSPECTIONS" | "NOTICES">("INSPECTIONS");
  const [logSearch, setLogSearch] = useState("");

  const imagePreviewUrl = useMemo(() => {
    if (!imageFile) return null;
    return URL.createObjectURL(imageFile);
  }, [imageFile]);

  const filteredInspections = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return profile.accountability.recentInspections;
    return profile.accountability.recentInspections.filter(
      (item) =>
        (item.applicationNumber ?? "").toLowerCase().includes(q) ||
        item.businessName.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        item.complianceStatus.toLowerCase().includes(q) ||
        (item.evidenceFileName ?? "").toLowerCase().includes(q)
    );
  }, [profile.accountability.recentInspections, logSearch]);

  const filteredNoPermitRecords = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return profile.accountability.recentNoPermitRecords;
    return profile.accountability.recentNoPermitRecords.filter(
      (item) =>
        item.ticketNumber.toLowerCase().includes(q) ||
        item.businessName.toLowerCase().includes(q) ||
        item.personAttended.toLowerCase().includes(q) ||
        item.lineOfBusiness.toLowerCase().includes(q) ||
        item.ticketStatus.toLowerCase().includes(q)
    );
  }, [profile.accountability.recentNoPermitRecords, logSearch]);

  async function saveProfileName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingName) return;

    setSavingName(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/jit/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = (await response.json()) as {
        error?: string;
        profile?: {
          name: string;
          firstName: string | null;
          middleName: string | null;
          lastName: string | null;
          suffix: string | null;
        };
      };

      if (!response.ok || !data.profile) {
        setError(data.error ?? "Unable to update profile.");
        return;
      }

      setProfile((current) => ({
        ...current,
        name: data.profile?.name ?? current.name,
        firstName: data.profile?.firstName ?? current.firstName,
        middleName: data.profile?.middleName ?? current.middleName,
        lastName: data.profile?.lastName ?? current.lastName,
        suffix: data.profile?.suffix ?? current.suffix,
      }));
      setForm({
        firstName: data.profile.firstName ?? "",
        middleName: data.profile.middleName ?? "",
        lastName: data.profile.lastName ?? "",
        suffix: data.profile.suffix ?? "",
      });
      setMessage("Official JIT inspector name updated for document accountability.");
      dispatchProfileUpdated({ name: data.profile.name });
    } catch {
      setError("Unable to update profile.");
    } finally {
      setSavingName(false);
    }
  }

  function onSelectImage(file: File | null) {
    if (!file) {
      setImageFile(null);
      setImageError(null);
      return;
    }

    const validationError = validateProfileImageFile(file);
    if (validationError) {
      setImageFile(null);
      setImageError(validationError);
      return;
    }

    setImageFile(file);
    setImageError(null);
    setError(null);
  }

  async function uploadProfilePicture() {
    if (!imageFile || uploadingImage) return;

    setUploadingImage(true);
    setImageError(null);
    setError(null);
    setMessage(null);

    try {
      const payload = new FormData();
      payload.append("image", imageFile);

      const response = await fetch("/api/jit/profile-picture", {
        method: "POST",
        body: payload,
      });

      const data = (await response.json()) as {
        error?: string;
        profilePictureUrl?: string | null;
        hasProfilePicture?: boolean;
        profileImage?: {
          signedUrl?: string | null;
          hasProfileImage?: boolean;
        };
      };

      if (!response.ok) {
        setImageError(data.error ?? "Unable to upload profile picture.");
        return;
      }

      const signedUrl = data.profileImage?.signedUrl ?? data.profilePictureUrl ?? null;
      const hasProfilePicture = Boolean(data.profileImage?.hasProfileImage ?? data.hasProfilePicture);

      setProfile((current) => ({
        ...current,
        hasProfilePicture,
        profilePictureUrl: signedUrl,
      }));
      setImageFile(null);
      setMessage("Inspector profile picture updated.");
      dispatchProfileUpdated({ profilePictureUrl: signedUrl });
    } catch {
      setImageError("Unable to upload profile picture.");
    } finally {
      setUploadingImage(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="Profile Picture"
        description="Upload your official JIT inspector photo for top-bar identity and accountability profile."
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <div className="inline-flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--muted-surface)] text-[var(--ink-muted)]">
            {imagePreviewUrl ? (
              <img src={imagePreviewUrl} alt="Selected profile" className="h-full w-full object-cover" />
            ) : profile.profilePictureUrl ? (
              <img src={profile.profilePictureUrl} alt="Current profile" className="h-full w-full object-cover" />
            ) : (
              <UserCircle2 className="h-9 w-9" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <input
              type="file"
              accept={PROFILE_IMAGE_FILE_INPUT_ACCEPT}
              aria-label="Upload profile picture"
              onChange={(event) => onSelectImage(event.currentTarget.files?.[0] ?? null)}
              className={`block w-full max-w-md rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3.5 py-2.5 text-sm ${jitFormControlClass}`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={uploadProfilePicture}
                disabled={!imageFile || uploadingImage}
                className={actionButtonStyles("primary", "sm")}
              >
                {uploadingImage ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading...
                  </span>
                ) : (
                  "Save Profile Picture"
                )}
              </button>
            </div>
            {imageError ? <p className="text-sm text-[var(--danger)]">{imageError}</p> : null}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Inspector Account & Accountability Identity"
        description="Signed-in Joint Inspection Team (JIT) officer credentials and cumulative document traceability metrics."
      >
        <AccountDetailsPanel
          items={[
            {
              label: "Official Signatory / Display Name",
              value: profile.name || "Not set",
              icon: <UserCircle2 className="h-4 w-4" />,
              emphasize: true,
            },
            {
              label: "Inspector Account ID (Traceability Ref)",
              value: profile.id,
              icon: <Fingerprint className="h-4 w-4" />,
              hint: "Linked to all inspections & notices",
            },
            {
              label: "Official Email",
              value: profile.email,
              icon: <Mail className="h-4 w-4" />,
              hint: "Login & audit trail email",
            },
            {
              label: "Role & Unit",
              value: "Joint Inspection Team (JIT) Inspector",
              icon: <Shield className="h-4 w-4" />,
            },
            {
              label: "Attributed Field Inspections",
              value: String(profile.accountability.totalInspectionsCount),
              icon: <ClipboardCheck className="h-4 w-4" />,
              hint: "Post-audit & compliance reports submitted",
            },
            {
              label: "Attributed No-Permit Notices",
              value: String(profile.accountability.totalNoPermitRecordsCount),
              icon: <FileWarning className="h-4 w-4" />,
              hint: "Official tickets & notices issued",
            },
          ]}
        />
      </SectionCard>

      <SectionCard
        title="Official Name & Signatory Setup"
        description="This name is stamped as the official Inspecting Officer on all JIT Field Inspection Sheets, Post-Audit Checklists, and No-Permit Notices issued under your account."
      >
        <form className="space-y-4" onSubmit={saveProfileName}>
          <div className="grid items-start gap-4 md:grid-cols-2">
            <FormField label="First Name" htmlFor="jit-first-name" required>
              <input
                id="jit-first-name"
                value={form.firstName}
                maxLength={50}
                onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))}
                required
                placeholder="First name"
                className={`rounded-xl border border-[var(--border-color)] bg-[var(--surface)] ${jitFormControlClass}`}
              />
            </FormField>

            <FormField label="Middle Name" htmlFor="jit-middle-name">
              <input
                id="jit-middle-name"
                value={form.middleName}
                maxLength={50}
                onChange={(event) => setForm((current) => ({ ...current, middleName: event.target.value }))}
                placeholder="Optional"
                className={`rounded-xl border border-[var(--border-color)] bg-[var(--surface)] ${jitFormControlClass}`}
              />
            </FormField>

            <FormField label="Last Name" htmlFor="jit-last-name" required>
              <input
                id="jit-last-name"
                value={form.lastName}
                maxLength={50}
                onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))}
                required
                placeholder="Last name"
                className={`rounded-xl border border-[var(--border-color)] bg-[var(--surface)] ${jitFormControlClass}`}
              />
            </FormField>

            <FormField label="Suffix" htmlFor="jit-suffix">
              <input
                id="jit-suffix"
                value={form.suffix}
                maxLength={10}
                onChange={(event) => setForm((current) => ({ ...current, suffix: event.target.value }))}
                placeholder="Jr. / Sr. / III"
                className={`rounded-xl border border-[var(--border-color)] bg-[var(--surface)] ${jitFormControlClass}`}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={savingName} className={actionButtonStyles("primary", "sm")}>
              {savingName ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </span>
              ) : (
                "Save Official Signatory Name"
              )}
            </button>
            {message ? <p className="text-sm text-[var(--success)]">{message}</p> : null}
            {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Document Accountability & Traceability Log"
        description="Audit log of field inspections and no-permit notices permanently attributed to your JIT inspector account."
        action={
          <ProcessDocumentPrintTrigger
            buttonLabel="Print Accountability Report"
            documentTitle="JIT INSPECTOR DOCUMENT ACCOUNTABILITY & TRACEABILITY LOG"
            officeName="Joint Inspection Team — Municipality of E.B. Magalona"
            referenceNumber={profile.id}
            statusLabel="ACTIVE INSPECTOR"
            sections={[
              {
                title: "Inspector Identity & Traceability Summary",
                fields: [
                  { label: "Official Signatory Name", value: profile.name },
                  { label: "Inspector Account ID", value: profile.id },
                  { label: "Official Email", value: profile.email },
                  { label: "Assigned Unit", value: "Joint Inspection Team (JIT)" },
                  {
                    label: "Total Attributed Field Inspections",
                    value: profile.accountability.totalInspectionsCount,
                  },
                  {
                    label: "Total Attributed No-Permit Notices",
                    value: profile.accountability.totalNoPermitRecordsCount,
                  },
                ],
              },
            ]}
            tableSection={{
              title: "Recent Attributed Field Inspections & No-Permit Notices",
              headers: ["Document Type", "Reference / Ticket No.", "Business / Establishment", "Status", "Date Recorded"],
              rows: [
                ...profile.accountability.recentInspections.map((item) => [
                  "Field Inspection",
                  item.applicationNumber ?? item.id,
                  item.businessName,
                  item.status,
                  formatDateTime(item.createdAt),
                ]),
                ...profile.accountability.recentNoPermitRecords.map((item) => [
                  "No-Permit Notice",
                  item.ticketNumber,
                  item.businessName,
                  item.ticketStatus,
                  formatDateTime(item.createdAt),
                ]),
              ],
            }}
            signatories={[
              {
                label: "Certified True & Accountable By",
                name: profile.name,
                role: "Inspecting Officer — Joint Inspection Team (JIT)",
              },
              {
                label: "Noted / Verified By",
                role: "Department Head — BPLO / JIT Supervisor",
              },
            ]}
          />
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveLogTab("INSPECTIONS")}
                className={
                  activeLogTab === "INSPECTIONS"
                    ? actionButtonStyles("primary", "sm")
                    : actionButtonStyles("secondary", "sm")
                }
              >
                Attributed Field Inspections ({profile.accountability.totalInspectionsCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveLogTab("NOTICES")}
                className={
                  activeLogTab === "NOTICES"
                    ? actionButtonStyles("primary", "sm")
                    : actionButtonStyles("secondary", "sm")
                }
              >
                Attributed No-Permit Notices ({profile.accountability.totalNoPermitRecordsCount})
              </button>
            </div>

            <div className="flex items-center gap-2 sm:w-80">
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search attributed records..."
                aria-label="Search attributed records"
                className={`flex-1 rounded-[var(--radius-control)] border border-[var(--border-color)] bg-[var(--surface)] ${jitFormControlClass}`}
              />
              {logSearch ? (
                <button
                  type="button"
                  onClick={() => setLogSearch("")}
                  className={actionButtonStyles("secondary", "sm")}
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {activeLogTab === "INSPECTIONS" ? (
            filteredInspections.length === 0 ? (
              <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-color)] p-6 text-center text-sm text-[var(--ink-muted)]">
                {logSearch
                  ? `No attributed field inspections matched "${logSearch}".`
                  : "No field inspections have been submitted under your inspector profile yet."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className={jitTableClass}>
                  <thead>
                    <tr>
                      <th>Application No.</th>
                      <th>Business Name</th>
                      <th>Status</th>
                      <th>Evidence File</th>
                      <th>Date Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInspections.map((item) => (
                      <tr key={item.id}>
                        <td className="font-mono text-xs text-[var(--ink-muted)]">
                          {item.applicationNumber ?? item.id.slice(0, 10)}
                        </td>
                        <td className="font-medium text-[var(--foreground)]">{item.businessName}</td>
                        <td>
                          <span className="ui-badge border-[var(--border-color)] bg-[var(--muted-surface)] text-[var(--foreground)]">
                            {item.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="text-xs text-[var(--ink-muted)]">{item.evidenceFileName ?? "None attached"}</td>
                        <td className="text-xs text-[var(--ink-muted)]">{formatDateTime(item.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredNoPermitRecords.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-color)] p-6 text-center text-sm text-[var(--ink-muted)]">
              {logSearch
                ? `No attributed no-permit notices matched "${logSearch}".`
                : "No no-permit notices have been issued under your inspector profile yet."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className={jitTableClass}>
                <thead>
                  <tr>
                    <th>Ticket No.</th>
                    <th>Establishment Name</th>
                    <th>Witness</th>
                    <th>Status</th>
                    <th>Date Issued</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNoPermitRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="font-mono text-xs text-[var(--ink-muted)]">{rec.ticketNumber}</td>
                      <td className="font-medium text-[var(--foreground)]">{rec.businessName}</td>
                      <td className="text-sm text-[var(--ink-muted)]">{rec.personAttended}</td>
                      <td>
                        <span className="ui-badge border-[var(--border-color)] bg-[var(--muted-surface)] text-[var(--foreground)]">
                          {rec.ticketStatus}
                        </span>
                      </td>
                      <td className="text-xs text-[var(--ink-muted)]">{formatDateTime(rec.createdAt)}</td>
                      <td>
                        <Link
                          href={`/jit/no-permit-record/${rec.id}/print`}
                          className={actionButtonStyles("secondary", "sm")}
                        >
                          Print Notice
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
