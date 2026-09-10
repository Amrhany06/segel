"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc, getDocFromCache } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

// Routes that don't need authentication
const PUBLIC_ROUTES = ["/login", "/onboarding", "/c/", "/r/", "/verify/"];

function isPublicPath(pathname: string) {
  return PUBLIC_ROUTES.some((p) => pathname === p || pathname.startsWith(p));
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [checked, setChecked] = useState(() => isPublicPath(pathname));
  const userProfileCache = useRef<{ uid: string; hasProfile: boolean } | null>(null);

  useEffect(() => {
    // Always invalidate cache when effect re-runs so we get fresh data
    userProfileCache.current = null;

    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      const isPublic = isPublicPath(pathname);

      if (!user) {
        userProfileCache.current = null;
        if (!isPublic) {
          router.replace("/login");
        }
        setChecked(true);
        return;
      }

      // Use cache within the same auth callback cycle
      let hasProfile = false;
      if (userProfileCache.current && userProfileCache.current.uid === user.uid) {
        hasProfile = userProfileCache.current.hasProfile;
      } else {
        try {
          // Try local cache FIRST — catches just-written docs (e.g. after onboarding)
          // that haven't synced to the server yet
          const cachedDoc = await getDocFromCache(doc(db, "patients", user.uid));
          hasProfile = cachedDoc.exists();
        } catch {
          // Cache miss — fetch from server
          try {
            const serverDoc = await getDoc(doc(db, "patients", user.uid));
            hasProfile = serverDoc.exists();
          } catch (err) {
            console.error("AuthGuard profile check error:", err);
            hasProfile = true; // fail open to avoid blocking
          }
        }
        userProfileCache.current = { uid: user.uid, hasProfile };
      }

      if (!hasProfile) {
        if (!isPublic && pathname !== "/onboarding") {
          router.replace("/onboarding");
        }
      } else {
        // User has finished onboarding
        if (pathname === "/login" || pathname === "/onboarding") {
          router.replace("/timeline");
        }
      }
      setChecked(true);
    });

    return () => unsubscribe();
  }, [pathname, router]);

  // Show nothing until auth check completes (prevents flash of protected content)
  if (!checked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}
