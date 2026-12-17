import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireJitSession } from "@/lib/jit-api";
import { safeApiErrorMessage } from "@/lib/api-errors";
import { createStorageSignedUrlByPath } from "@/lib/document-storage";
import { parseBploProfileNameUpdate } from "@/lib/superadmin-user-policies";
import { createAuditLog } from "@/lib/audit-log";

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

export async function GET() {
  const session = await requireJitSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
      profileImageBucket: true,
      profileImageMimeType: true,
      profileImageSizeBytes: true,
      profileImageUploadedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user || user.role !== "JIT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [
    signedUrl,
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

  return NextResponse.json(
    {
      profile: {
        id: user.userId,
        email: user.email,
        role: user.role,
        name: user.name,
        firstName: user.firstName,
        middleName: user.middleName,
        lastName: user.lastName,
        suffix: user.suffix,
        hasProfilePicture: Boolean(user.profileImageStoragePath),
        profilePictureUrl: signedUrl,
        profileImage: {
          hasProfileImage: Boolean(user.profileImageStoragePath),
          storagePath: user.profileImageStoragePath,
          bucket: user.profileImageBucket,
          mimeType: user.profileImageMimeType,
          sizeBytes: user.profileImageSizeBytes,
          uploadedAt: user.profileImageUploadedAt?.toISOString() ?? null,
          signedUrl,
        },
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
      },
    },
    {
      headers: {
        "Cache-Control": "private, no-store, must-revalidate",
      },
    }
  );
}

export async function PATCH(req: Request) {
  const session = await requireJitSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = parseBploProfileNameUpdate(body as Record<string, unknown>);
  if (parsed.ok === false) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const { firstName, middleName, lastName, suffix, name: computedName } = parsed.value;

  try {
    const existingUser = await prisma.user.findUnique({
      where: { userId: session.user.id },
      select: { role: true },
    });
    if (!existingUser || existingUser.role !== "JIT") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const updated = await prisma.user.update({
      where: { userId: session.user.id },
      data: {
        name: computedName,
        firstName,
        middleName: middleName || null,
        lastName,
        suffix: suffix || null,
      },
      select: {
        userId: true,
        email: true,
        role: true,
        name: true,
        firstName: true,
        middleName: true,
        lastName: true,
        suffix: true,
      },
    });

    await createAuditLog({
      actorId: session.user.id,
      actorName: updated.name,
      actorRole: "JIT",
      action: "JIT_PROFILE_UPDATED",
      module: "JIT_PROFILE",
      entityType: "USER",
      entityId: updated.userId,
      description: "JIT inspector updated official profile name for document accountability",
    });

    return NextResponse.json({
      profile: {
        id: updated.userId,
        email: updated.email,
        role: updated.role,
        name: updated.name,
        firstName: updated.firstName,
        middleName: updated.middleName,
        lastName: updated.lastName,
        suffix: updated.suffix,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: safeApiErrorMessage(error, "Unable to update profile.") },
      { status: 400 }
    );
  }
}
