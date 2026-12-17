"use client";

import { useEffect, useState, type ReactNode } from "react";
import { JitSidebar } from "@/components/jit/jit-sidebar";
import {
  PortalContentColumn,
  PortalHeaderActions,
  PortalHeaderBrand,
  PortalLayoutRoot,
  PortalMain,
  PortalMobileOverlay,
  PortalNavToggles,
  PortalTopHeader,
} from "@/components/ui/portal-layout-shell";

type JitProfileResponse = {
  profile?: {
    name?: string | null;
    hasProfilePicture?: boolean;
    profilePictureUrl?: string | null;
    profileImage?: {
      hasProfileImage?: boolean;
      signedUrl?: string | null;
    };
  };
};

type JitProfileUpdatedEventDetail = {
  name?: string;
  profilePictureUrl?: string | null;
};

export function JitLayoutClient({
  userName,
  signOutAction,
  children,
}: {
  userName: string;
  signOutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [displayName, setDisplayName] = useState(userName);
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [profileImageFailed, setProfileImageFailed] = useState(false);

  useEffect(() => {
    setDisplayName(userName);
  }, [userName]);

  useEffect(() => {
    let cancelled = false;

    async function loadJitProfile() {
      try {
        const response = await fetch("/api/jit/profile", { cache: "no-store" });
        if (!response.ok) return;

        const data = (await response.json()) as JitProfileResponse;
        if (cancelled) return;

        const resolvedName = data.profile?.name?.trim();
        if (resolvedName) {
          setDisplayName(resolvedName);
        }

        const hasProfileImage = Boolean(
          data.profile?.profileImage?.hasProfileImage ?? data.profile?.hasProfilePicture
        );
        const resolvedImageUrl = data.profile?.profileImage?.signedUrl ?? data.profile?.profilePictureUrl ?? null;
        setProfileImageUrl(hasProfileImage ? resolvedImageUrl : null);
        setProfileImageFailed(false);
      } catch {
        // Keep fallback session name/icon when profile fetch fails.
      }
    }

    function onProfileUpdated(event: Event) {
      const detail = (event as CustomEvent<JitProfileUpdatedEventDetail>).detail;
      if (!detail) return;

      if (typeof detail.name === "string" && detail.name.trim()) {
        setDisplayName(detail.name.trim());
      }

      if (Object.prototype.hasOwnProperty.call(detail, "profilePictureUrl")) {
        setProfileImageUrl(detail.profilePictureUrl ?? null);
        setProfileImageFailed(false);
      }
    }

    void loadJitProfile();
    window.addEventListener("jit-profile-updated", onProfileUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener("jit-profile-updated", onProfileUpdated);
    };
  }, []);

  return (
    <PortalLayoutRoot>
      <PortalMobileOverlay open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <JitSidebar
        mobileOpen={mobileOpen}
        collapsed={collapsed}
        onCloseMobile={() => setMobileOpen(false)}
        userName={displayName}
        onCollapseToggle={() => setCollapsed((value) => !value)}
      />

      <PortalContentColumn collapsed={collapsed}>
        <PortalTopHeader>
          <div className="flex w-full min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <PortalNavToggles
                mobileOpen={mobileOpen}
                onMobileToggle={() => setMobileOpen((value) => !value)}
                collapsed={collapsed}
                onCollapseToggle={() => setCollapsed((value) => !value)}
              />
              <div className="min-w-0 sm:hidden">
                <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                  JIT Inspector
                </p>
              </div>
              <div className="hidden min-w-0 sm:block">
                <PortalHeaderBrand
                  eyebrow="JIT Inspector Portal"
                  title={`Welcome, ${displayName}`}
                  subtitle="Inspection and compliance operations"
                />
              </div>
            </div>

            <PortalHeaderActions
              name={displayName}
              roleLabel="JIT Inspector Portal"
              profileHref="/jit/profile"
              signOutAction={signOutAction}
              profileImageUrl={profileImageUrl}
              profileImageFailed={profileImageFailed}
              onProfileImageError={() => setProfileImageFailed(true)}
            />
          </div>
        </PortalTopHeader>

        <PortalMain>{children}</PortalMain>
      </PortalContentColumn>
    </PortalLayoutRoot>
  );
}
