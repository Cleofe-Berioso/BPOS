import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck, ClipboardList } from "lucide-react";
import { DashboardSummaryCard } from "@/components/applicant/dashboard-summary-card";
import { PageHeader } from "@/components/ui/page-header";
import { RoleBadge } from "@/components/ui/role-badge";
import { SectionCard } from "@/components/ui/section-card";
import { actionButtonStyles } from "@/components/ui/action-button";
import { requireJitSession } from "@/lib/jit-api";
import { getJitDashboardSummary } from "@/lib/jit-dashboard";
import { JitDashboardAutoRefresh } from "@/components/jit/jit-dashboard-auto-refresh";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function JitDashboardPage() {
  const session = await requireJitSession();
  if (!session) notFound();

  const summary = await getJitDashboardSummary();

  return (
    <section className="space-y-4">
      <JitDashboardAutoRefresh />
      <PageHeader
        eyebrow="JIT Inspector Portal"
        title="JIT Dashboard"
        description="Inspection summary and compliance indicators for active released businesses."
        badge={<RoleBadge roleType="VIEW_ONLY" label="JIT Inspector Portal" />}
        showHeroWatermark
        actions={
          <>
            <Link href="/jit/inspect-a-business" className={actionButtonStyles("primary", "sm")}>
              Go to Inspection Queue
            </Link>
            <Link href="/jit/business-map" className={actionButtonStyles("secondary", "sm")}>
              View Business Map
            </Link>
          </>
        }
      />

      <SectionCard title="Key Metrics" description="Live counts from released-business and inspection data.">
        <div className="grid gap-3 sm:grid-cols-2">
          <DashboardSummaryCard
            title="Total Number of Available for Inspections"
            value={summary.visibleBusinessCount.toLocaleString("en-PH")}
            subtitle="Released businesses available for inspection"
            icon={<ClipboardList className="h-4 w-4" />}
            tone="blue"
          />

          <DashboardSummaryCard
            title="Total Number of Inspected Business"
            value={summary.inspectedBusinessesCount.toLocaleString("en-PH")}
            subtitle="Total businesses inspected"
            icon={<ClipboardCheck className="h-4 w-4" />}
            tone="green"
          />
        </div>
      </SectionCard>
    </section>
  );
}