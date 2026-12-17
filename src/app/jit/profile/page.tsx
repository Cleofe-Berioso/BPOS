import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { RoleBadge } from "@/components/ui/role-badge";
import { requireJitSession } from "@/lib/jit-api";
import { prisma } from "@/lib/prisma";
import { createStorageSignedUrlByPath } from "@/lib/document-storage";
import { JitProfileSettingsClient } from "@/components/jit/jit-profile-settings-client";

const PROFILE_IMAGE_SIGNED_URL_TTL_SECONDS = 60 * 30;

async function resolveSignedProfileImageUrl(storagePath: string | null): Promise<string | null> {
  if (!storagePath) return null;

  try {
    const signed = await createStorageSignedUrlByPath({
      storagePath,
      expiresIn: PROFILE_IMAGE_SIGNED_URL_TTL_SECONDS,
    });
    return signed.signedUrl;
  } catch {
    return null;
  }
}

export default async function JitProfilePage() {
  const session = await requireJitSession();
  if (!session?.user?.id) notFound();

  const user = await prisma.user.findUnique({
    where: { userId: session.user.id },
    select: {
      userId: true,
      email: true,
      role: true,
      name: true,
      firstName: true,
      middleName: true,
      lastName: true,
      suffix: true,
      profileImageStoragePath: true,
    },
  });

  if (!user || user.role !== "JIT") {
    notFound();
  }

  const [
    profilePictureUrl,
    totalInspectionsCount,
    totalNoPermitRecordsCount,
    recentInspections,
    recentNoPermitRecords,
  ] = await Promise.all([
    resolveSignedProfileImageUrl(user.profileImageStoragePath ?? null),
    prisma.inspection.count({ where: { inspectorId: user.userId } }),
    prisma.jitNoPermitRecord.count({ where: { createdById: user.userId } }),
    prisma.inspection.findMany({
      where: { inspectorId: user.userId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        inspectionId: true,
        status: true,
        complianceStatus: true,
        comment: true,
        evidenceFileName: true,
        createdAt: true,
        businessRecord: {
          select: {
            businessName: true,
            tradeName: true,
          },
        },
        application: {
          select: {
            applicationNumber: true,
          },
        },
      },
    }),
    prisma.jitNoPermitRecord.findMany({
      where: { createdById: user.userId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        jitNoPermitRecordId: true,
        ticketNumber: true,
        ticketStatus: true,
        businessName: true,
        personAttended: true,
        lineOfBusiness: true,
        createdAt: true,
      },
    }),
  ]);

  return (
    <section className="space-y-4">
      <PageHeader
        eyebrow="JIT Inspector Portal"
        title="Inspector Profile & Accountability"
        description="Manage your official JIT inspector profile, signatory name, and traceable document history."
        badge={<RoleBadge roleType="JIT" />}
      />

      <JitProfileSettingsClient
        initialProfile={{
          id: user.userId,
          email: user.email,
          role: user.role,
          name: user.name,
          firstName: user.firstName,
          middleName: user.middleName,
          lastName: user.lastName,
          suffix: user.suffix,
          hasProfilePicture: Boolean(user.profileImageStoragePath),
          profilePictureUrl,
          accountability: {
            totalInspectionsCount,
            totalNoPermitRecordsCount,
            recentInspections: recentInspections.map((item) => ({
              id: item.inspectionId,
              applicationNumber: item.application?.applicationNumber ?? null,
              businessName: item.businessRecord.businessName,
              tradeName: item.businessRecord.tradeName ?? null,
              status: item.status,
              complianceStatus: item.complianceStatus,
              comment: item.comment ?? null,
              evidenceFileName: item.evidenceFileName ?? null,
              createdAt: item.createdAt.toISOString(),
            })),
            recentNoPermitRecords: recentNoPermitRecords.map((item) => ({
              id: item.jitNoPermitRecordId,
              ticketNumber: item.ticketNumber,
              ticketStatus: item.ticketStatus,
              businessName: item.businessName,
              personAttended: item.personAttended,
              lineOfBusiness: item.lineOfBusiness,
              createdAt: item.createdAt.toISOString(),
            })),
          },
        }}
      />
    </section>
  );
}
