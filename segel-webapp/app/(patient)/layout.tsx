"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n/LangProvider";
import { Clock, Pill, FlaskConical, Share2, Bell, Globe } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot, collection, query, where } from "firebase/firestore";
import { AlertsPanel } from "@/components/record/AlertsPanel";

const NAV = [
  { href: "/timeline", icon: Clock, labelKey: "nav_timeline" as const },
  { href: "/medications", icon: Pill, labelKey: "nav_meds" as const },
  { href: "/labs", icon: FlaskConical, labelKey: "nav_labs" as const },
  { href: "/share", icon: Share2, labelKey: "nav_share" as const },
];

function PatientLayoutContent({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang } = useLang();
  const pathname = usePathname();
  const [userInitial, setUserInitial] = useState("U");
  const [alertCount, setAlertCount] = useState(0);
  const [showAlertsPanel, setShowAlertsPanel] = useState(false);

  useEffect(() => {
    let unsubAlerts: (() => void) | null = null;
    let unsubPatient: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubAlerts) unsubAlerts();
      if (unsubPatient) unsubPatient();

      if (!user) {
        setUserInitial("U");
        setAlertCount(0);
        return;
      }

      // Initial from email as immediate fallback
      const emailInitial = user.email?.[0] || "U";
      setUserInitial(emailInitial.toUpperCase());

      // Listen to patient profile for real displayName
      unsubPatient = onSnapshot(doc(db, "patients", user.uid), (snap) => {
        const name = snap.data()?.displayName;
        if (name && typeof name === "string" && name.trim().length > 0) {
          setUserInitial(name.trim()[0].toUpperCase());
        }
      });

      // Listen to open alerts count
      const q = query(collection(db, "patients", user.uid, "alerts"), where("status", "==", "open"));
      unsubAlerts = onSnapshot(q, (snap) => {
        setAlertCount(snap.size);
      });
    });

    return () => {
      unsubAuth();
      if (unsubAlerts) unsubAlerts();
      if (unsubPatient) unsubPatient();
    };
  }, []);

  return (
    <div className="relative flex flex-col min-h-screen max-w-md mx-auto bg-card shadow-lg">
      {/* Global Persistent Header */}
      <header className="px-4 py-3 bg-card border-b border-border flex items-center justify-between sticky top-0 z-40">
        <Link href="/timeline" className="flex items-center gap-2">
          <Image
            src="/segel-logo.jpg"
            alt="Segel"
            width={32}
            height={32}
            priority
            className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-border shadow-xs"
          />
          <div>
            <span className="font-bold text-sm text-foreground leading-tight block">Segel</span>
            <span className="text-[10px] text-muted-foreground block -mt-1 font-medium">سجل</span>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          {/* Quick Language Switcher */}
          <button
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
            className="px-2 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted text-[11px] font-bold text-foreground transition-colors flex items-center gap-1"
            title="Switch Language / تغيير اللغة"
          >
            <Globe className="w-3 h-3 text-muted-foreground" />
            <span>{lang === "en" ? "عربي" : "EN"}</span>
          </button>

          {/* Notification Bell with Badge — Toggles Pop-up Drawer */}
          <button
            type="button"
            onClick={() => setShowAlertsPanel((prev) => !prev)}
            className={`relative p-2 rounded-full transition-colors ${
              showAlertsPanel ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
            title="Clinical Alerts / التنبيهات"
          >
            <Bell className="w-5 h-5" />
            {alertCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-white rounded-full text-[9px] flex items-center justify-center font-bold shadow-xs animate-pulse">
                {alertCount}
              </span>
            )}
          </button>

          {/* Profile Avatar with Dynamic Initial */}
          <Link
            href="/settings"
            className="w-8 h-8 bg-primary/10 border border-primary/25 rounded-full flex items-center justify-center text-primary font-bold text-xs hover:bg-primary/20 transition-colors shadow-2xs"
            title="Settings & Profile"
          >
            {userInitial}
          </Link>
        </div>
      </header>

      {/* Slide-Down Alerts Pop-Up Panel */}
      <AlertsPanel
        isOpen={showAlertsPanel}
        onClose={() => setShowAlertsPanel(false)}
      />

      {/* Main Page Content */}
      <main className="flex-1 pb-16">{children}</main>

      {/* Persistent Bottom Nav: 4 Core Tabs */}
      <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50">
        <div className="flex justify-around items-center max-w-md mx-auto h-16 px-2">
          {NAV.map(({ href, icon: Icon, labelKey }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-0.5 w-16 transition-colors ${
                  active ? "text-primary font-bold" : "text-muted-foreground hover:text-foreground/70"
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : ""}`} />
                <span className="text-[10px] font-medium">{t(labelKey)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return <PatientLayoutContent>{children}</PatientLayoutContent>;
}
