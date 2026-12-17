import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { signOut } from "@/lib/auth";
import { requireJitSession } from "@/lib/jit-api";
import { JitLayoutClient } from "@/components/jit/jit-layout-client";

export default async function JitLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-ebpls-pathname") ?? "/jit";

  const session = await requireJitSession(pathname);
  if (!session) redirect("/login?error=account-disabled");

  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return <JitLayoutClient userName={session.user?.name ?? "JIT Inspector Portal"} signOutAction={handleSignOut}>{children}</JitLayoutClient>;
}
