import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import { requireSuperAdminSession } from "@/lib/superadmin-api";
import { parseCreateBploAccountInput, mapUserActiveStatus } from "@/lib/superadmin-user-policies";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await requireSuperAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawBody = (body ?? {}) as Record<string, unknown>;
  const requestedRole = typeof rawBody.role === "string" ? rawBody.role.trim().toUpperCase() : "BPLO";
  if (requestedRole !== "BPLO" && requestedRole !== "JIT") {
    return NextResponse.json({ error: "Invalid staff role. Must be BPLO or JIT." }, { status: 400 });
  }
  const targetRole = requestedRole as "BPLO" | "JIT";

  const parsed = parseCreateBploAccountInput(rawBody);
  if (parsed.ok === false) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const {
    firstName,
    middleName,
    lastName,
    suffix,
    name: computedName,
    email: normalizedEmail,
    password,
  } = parsed.value;

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { userId: true } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: {
      name: computedName,
      firstName,
      middleName: middleName || null,
      lastName,
      suffix: suffix || null,
      email: normalizedEmail,
      passwordHash,
      role: targetRole,
      isActive: true,
    },
    select: {
      userId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await createAuditLog({
    actorId: session.user.id,
    actorName: session.user.name ?? session.user.email ?? null,
    actorRole: "SUPER_ADMIN",
    action: "STAFF_ACCOUNT_CREATED",
    module: "USER_MANAGEMENT",
    entityType: "USER",
    entityId: user.userId,
    description: `IT Administrator created new ${targetRole} staff account`,
    metadata: {
      newUserId: user.userId,
      newUserEmail: user.email,
      newUserRole: targetRole,
    },
  });

  return NextResponse.json(
    {
      success: true,
      user: {
        id: user.userId,
        ...user,
        status: mapUserActiveStatus(user.isActive),
      },
    },
    { status: 201 }
  );
}
