"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      const isPublic = isPublicPath(pathname);

      if (!user) {
        if (!isPublic) {
          router.replace("/login");
        }
        setChecked(true);
        return;
      }

      // Check if user JUST completed onboarding (flag set by onboarding page)
      // This bypasses the Firestore race condition entirely
      const justOnboarded =
        typeof window !== "undefined" &&
        sessionStorage.getItem("segel_onboarded") === user.uid;

      let hasProfile = false;

      if (justOnboarded) {
        // Trust the flag — the patient doc was just written
        hasProfile = true;
      } else {
        try {
          const patientDoc = await getDoc(doc(db, "patients", user.uid));
          hasProfile = patientDoc.exists();
        } catch (err) {
          console.error("AuthGuard profile check error:", err);
          hasProfile = true; // fail open
        }
      }

      if (!hasProfile) {
        if (!isPublic && pathname !== "/onboarding") {
          router.replace("/onboarding");
        }
      } else {
        // User has finished onboarding — clear the flag once confirmed
        if (justOnboarded) {
          // Keep the flag for this session so subsequent navigations don't re-check
        }
        if (pathname === "/login" || pathname === "/onboarding") {
          router.replace("/timeline");
        }
      }
      setChecked(true);
    });

    return () => unsubscribe();
  }, [pathname, router]);

  if (!checked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}
