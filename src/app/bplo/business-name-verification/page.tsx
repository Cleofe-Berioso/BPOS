import { notFound } from "next/navigation";
import { requireBploSession } from "@/lib/bplo-api";
import { BploBusinessNameLookupClient } from "@/components/bplo/bplo-business-name-lookup-client";
import { PageHeader } from "@/components/ui/page-header";
import { RoleBadge } from "@/components/ui/role-badge";

export default async function BploBusinessNameVerificationPage() {
  const session = await requireBploSession();
  if (!session) notFound();

  return (
    <section className="ui-page-stack">
      <PageHeader
        eyebrow="BPLO"
        title="Business Name Verification"
        description="Verify a business name for an applicant who was asked to contact BPLO. Review matched, flagged, and unsettled records, then clear or confirm the duplicate."
        badge={<RoleBadge roleType="BPLO" />}
      />

      <BploBusinessNameLookupClient />
    </section>
  );
}
