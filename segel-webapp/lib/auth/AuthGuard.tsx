"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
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
  const lastPathname = useRef(pathname);

  useEffect(() => {
    // Invalidate cache when route changes so we always re-check Firestore
    // after onboarding completes and navigates to /timeline
    if (lastPathname.current !== pathname) {
      userProfileCache.current = null;
      lastPathname.current = pathname;
    }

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

      // Check cache (only valid within the same page)
      let hasProfile = false;
      if (userProfileCache.current && userProfileCache.current.uid === user.uid) {
        hasProfile = userProfileCache.current.hasProfile;
      } else {
        try {
          const patientDoc = await getDoc(doc(db, "patients", user.uid));
          hasProfile = patientDoc.exists();
          userProfileCache.current = { uid: user.uid, hasProfile };
        } catch (err) {
          console.error("AuthGuard profile check error:", err);
          hasProfile = true;
        }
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
