import Link from "next/link";
import { countBploQueueByStatus, listBploApplicationsPaginated } from "@/lib/bplo-applications";
import { resolveApplicantProfileImageUrl } from "@/lib/profile-image-url";
import { StatusBadge } from "@/components/applicant/status-badge";
import type { ApplicationStatus } from "@/lib/applicant-types";
import {
  bploFormControlClass,
  bploMobileRecordCardClass,
  bploTableClass,
} from "@/components/bplo/bplo-ui-styles";
import { PageHeader } from "@/components/ui/page-header";
import { RoleBadge } from "@/components/ui/role-badge";
import { actionButtonStyles } from "@/components/ui/action-button";
import { SectionCard } from "@/components/ui/section-card";
import { EmptyState } from "@/components/ui/empty-state";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { UserAvatar } from "@/components/ui/user-avatar";

type QueueStatusTab = "ALL" | "SUBMITTED" | "UNDER_REVIEW" | "RETURNED_FOR_CORRECTION";

interface PageProps {
  searchParams: Promise<{
    search?: string;
    type?: "ALL" | "NEW" | "RENEWAL" | "CLOSURE";
    status?: QueueStatusTab;
    page?: string;
    pageSize?: string;
  }>;
}

const STATUS_TABS: { id: QueueStatusTab; label: string; hint: string }[] = [
  { id: "ALL", label: "All", hint: "Every application in review" },
  { id: "SUBMITTED", label: "Submitted", hint: "Awaiting initial review" },
  { id: "UNDER_REVIEW", label: "Under Review", hint: "Currently being reviewed" },
  { id: "RETURNED_FOR_CORRECTION", label: "Returned", hint: "Awaiting applicant correction" },
];

function buildQueueHref(params: Record<string, string | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const qs = query.toString();
  return qs ? `/bplo/applications?${qs}` : "/bplo/applications";
}

function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return dateString;
  }
}

export default async function BploApplicationsQueuePage({ searchParams }: PageProps) {
  const filters = await searchParams;
  const activeType = filters.type ?? "ALL";
  const activeStatus: QueueStatusTab = STATUS_TABS.some((tab) => tab.id === filters.status)
    ? (filters.status as QueueStatusTab)
    : "ALL";
  const [queueResult, statusCounts] = await Promise.all([
    listBploApplicationsPaginated(
      {
        search: filters.search,
        type: activeType,
        status: activeStatus,
      },
      { page: filters.page, pageSize: filters.pageSize }
    ),
    countBploQueueByStatus({ search: filters.search, type: activeType }),
  ]);
  const activeTabLabel = STATUS_TABS.find((tab) => tab.id === activeStatus)?.label ?? "All";

  const rowsWithPics = await Promise.all(
    queueResult.records.map(async (row) => {
      const profilePictureUrl = await resolveApplicantProfileImageUrl(row.applicantProfilePicturePath, {
        expiresInSeconds: 300,
      });
      return { ...row, profilePictureUrl };
    })
  );

  const hasActiveFilters = Boolean(filters.search) || activeType !== "ALL" || activeStatus !== "ALL";
  const queryParams = {
    search: filters.search,
    type: activeType !== "ALL" ? activeType : undefined,
    status: activeStatus !== "ALL" ? activeStatus : undefined,
    page: filters.page,
    pageSize: filters.pageSize,
  };

  return (
    <section className="ui-page-stack">
      <PageHeader
        eyebrow="BPLO"
        title="Applications Queue"
        badge={<RoleBadge roleType="BPLO" />}
      />

      <SectionCard
        title="Queue Filters"
        description="Search by application number, applicant, business name, or application type."
      >
        <form method="GET" className="space-y-4">
          {activeStatus !== "ALL" ? <input type="hidden" name="status" value={activeStatus} /> : null}
          <div>
            <input
              id="bplo-applications-search"
              type="search"
              name="search"
              defaultValue={filters.search ?? ""}
              placeholder="Search business, applicant, or application no."
              aria-label="Search applications"
              className={bploFormControlClass}
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-3">
            <div className="min-w-0 flex-1 sm:w-auto sm:flex-none">
              <label className="ui-caption mb-1.5 block font-medium" htmlFor="bplo-applications-type">
                Application Type
              </label>
              <select
                id="bplo-applications-type"
                name="type"
                defaultValue={activeType}
                className={`${bploFormControlClass} sm:w-48`}
              >
                <option value="ALL">All Types</option>
                <option value="NEW">New</option>
                <option value="RENEWAL">Renewal</option>
                <option value="CLOSURE">Closure</option>
              </select>
            </div>


            <div className="flex gap-2 sm:gap-2">
              <button type="submit" className={actionButtonStyles("primary", "md", "flex-1 sm:flex-none")}>
                Search
              </button>
              {hasActiveFilters && (
                <Link href="/bplo/applications" className={actionButtonStyles("secondary", "md", "flex-1 sm:flex-none")}>
                  Reset Filters
                </Link>
              )}
            </div>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Review Queue"
        description={`${queueResult.totalCount} application${queueResult.totalCount === 1 ? "" : "s"} in ${activeTabLabel === "All" ? "the queue" : `“${activeTabLabel}”`} match your filters.`}
      >
        <nav
          aria-label="Filter queue by workflow status"
          className="-mx-1 mb-4 overflow-x-auto border-b border-[var(--border-color)] px-1"
        >
          <ul className="flex min-w-max gap-1">
            {STATUS_TABS.map((tab) => {
              const isActive = tab.id === activeStatus;
              return (
                <li key={tab.id}>
                  <Link
                    href={buildQueueHref({
                      search: filters.search,
                      type: activeType !== "ALL" ? activeType : undefined,
                      status: tab.id !== "ALL" ? tab.id : undefined,
                      pageSize: filters.pageSize,
                    })}
                    aria-current={isActive ? "page" : undefined}
                    title={tab.hint}
                    className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 ${
                      isActive
                        ? "border-[var(--primary)] text-[var(--primary)]"
                        : "border-transparent text-[var(--ink-muted)] hover:border-[var(--border-color)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`inline-flex min-w-[1.5rem] justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                        isActive
                          ? "bg-[var(--primary)] text-white"
                          : "bg-[var(--muted-surface)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {statusCounts[tab.id]}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {rowsWithPics.length === 0 ? (
          <EmptyState
            title="No applications found."
            description={
              activeStatus === "ALL"
                ? "Try adjusting the search keyword or application type."
                : `No “${activeTabLabel}” applications match. Try another status tab or adjust the search.`
            }
            action={
              hasActiveFilters ? (
                <Link href="/bplo/applications" className={actionButtonStyles("secondary", "sm")}>
                  Reset Filters
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto xl:block">
              <table className={bploTableClass}>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Application Number</th>
                    <th>Business Name</th>
                    <th>Applicant</th>
                    <th>Type</th>
                    <th>Date Submitted</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rowsWithPics.map((row) => (
                    <tr key={row.id}>
                      <td className="align-middle">
                        <StatusBadge status={row.status as ApplicationStatus} />
                      </td>
                      <td className="font-mono text-xs text-[var(--foreground)]">{row.applicationNumber}</td>
                      <td className="font-medium text-[var(--foreground)]">{row.businessName}</td>
                      <td className="text-[var(--ink-muted)]">
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            src={row.profilePictureUrl}
                            name={row.applicantName || row.applicantEmail}
                            size="sm"
                          />
                          <span>{row.applicantName || row.applicantEmail}</span>
                        </div>
                      </td>
                      <td className="text-[var(--ink-muted)]">{row.applicationType}</td>
                      <td className="text-[var(--ink-muted)]">{formatDate(row.dateSubmitted)}</td>
                      <td>
                        <Link href={`/bplo/applications/${row.id}`} className={actionButtonStyles("secondary", "sm")}>
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 xl:hidden">
              {rowsWithPics.map((row) => (
                <article key={row.id} className={`${bploMobileRecordCardClass} space-y-3`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-grow">
                      <p className="truncate font-mono text-xs text-[var(--ink-muted)]">{row.applicationNumber}</p>
                      <p className="mt-0.5 text-sm font-semibold text-[var(--foreground)]">{row.businessName}</p>
                    </div>
                    <div className="flex-shrink-0">
                      <StatusBadge status={row.status as ApplicationStatus} />
                    </div>
                  </div>
                  <div className="space-y-1 text-xs text-[var(--ink-muted)]">
                    <div className="flex items-center gap-1.5">
                      <UserAvatar
                        src={row.profilePictureUrl}
                        name={row.applicantName || row.applicantEmail}
                        size="sm"
                        className="h-6 w-6 text-[10px]"
                      />
                      <span><span className="font-medium">Applicant:</span> {row.applicantName || row.applicantEmail}</span>
                    </div>
                    <p><span className="font-medium">Type:</span> {row.applicationType}</p>
                    <p><span className="font-medium">Submitted:</span> {formatDate(row.dateSubmitted)}</p>
                  </div>
                  <div className="pt-2">
                    <Link href={`/bplo/applications/${row.id}`} className={actionButtonStyles("secondary", "sm", "w-full")}>
                      Review
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </SectionCard>

      <PaginationControls
        basePath="/bplo/applications"
        queryParams={queryParams}
        page={queueResult.page}
        pageSize={queueResult.pageSize}
        totalCount={queueResult.totalCount}
        totalPages={queueResult.totalPages}
        recordLabel="applications"
        sortHint="Newest submissions appear first."
      />
    </section>
  );
}
