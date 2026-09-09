"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, onSnapshot, doc, updateDoc, addDoc, getDocs, serverTimestamp } from "firebase/firestore";
import { detectConflicts } from "@/lib/rules/conflictDetection";
import { useLang } from "@/lib/i18n/LangProvider";
import { AlertTriangle, Info, Check, Loader2, TestTube2 } from "lucide-react";
import { LabRouterModal } from "@/components/record/LabRouterModal";
import type { Prescription, LabResult } from "@/lib/types";

interface AlertItem {
  id: string;
  type: string;
  severity: "high" | "warning" | "info";
  explanationAr: string;
  explanationEn?: string;
  relatedPrescriptionIds: string[];
  relatedLabResultIds: string[];
  status: "open" | "acknowledged";
  ruleId: string;
  createdAt?: { seconds: number };
}

const SEVERITY_CONFIG = {
  high: { border: "border-destructive/50 bg-destructive/5", icon: <AlertTriangle className="w-5 h-5 text-destructive" />, badge: "bg-destructive/10 text-destructive" },
  warning: { border: "border-amber-300 bg-amber-50", icon: <AlertTriangle className="w-5 h-5 text-amber-500" />, badge: "bg-amber-100 text-amber-700" },
  info: { border: "border-primary/30 bg-primary/5", icon: <Info className="w-5 h-5 text-primary" />, badge: "bg-primary/10 text-primary" },
};

export default function AlertsPage() {
  const { t, isRTL } = useLang();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [bookingTestCode, setBookingTestCode] = useState<string | null>(null);

  const runDetection = async (uid: string) => {
    setSyncing(true);
    try {
      const [rxSnap, labSnap, alertSnap] = await Promise.all([
        getDocs(collection(db, "patients", uid, "prescriptions")),
        getDocs(collection(db, "patients", uid, "labResults")),
        getDocs(collection(db, "patients", uid, "alerts")),
      ]);

      const prescriptions = rxSnap.docs.map(d => ({ id: d.id, ...d.data() } as Prescription));
      const labResults = labSnap.docs.map(d => ({ id: d.id, ...d.data() } as LabResult));
      const existingRuleIds = new Set(alertSnap.docs.map(d => d.data().ruleId as string));

      const generated = detectConflicts(prescriptions, labResults, 1);

      // Only add new alerts that don't already exist
      for (const alert of generated) {
        if (!existingRuleIds.has(alert.ruleId)) {
          await addDoc(collection(db, "patients", uid, "alerts"), {
            ...alert,
            createdAt: serverTimestamp(),
            recordVersionAtCreation: 1,
          });
        }
      }
    } catch (err) {
      console.error("Conflict detection failed:", err);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    let unsubAlerts: (() => void) | null = null;

    const unsubAuth = auth.onAuthStateChanged((user) => {
      if (unsubAlerts) {
        unsubAlerts();
        unsubAlerts = null;
      }

      if (!user) {
        setAlerts([]);
        setLoading(false);
        return;
      }

      const uid = user.uid;

      unsubAlerts = onSnapshot(collection(db, "patients", uid, "alerts"), snap => {
        setAlerts(snap.docs.map(d => ({ id: d.id, ...d.data() } as AlertItem)));
        setLoading(false);
      });

      // Run conflict detection on load
      runDetection(uid);
    });

    return () => {
      unsubAuth();
      if (unsubAlerts) unsubAlerts();
    };
  }, []);

  const acknowledge = async (id: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await updateDoc(doc(db, "patients", uid, "alerts", id), { status: "acknowledged" });
  };

  const open = alerts.filter(a => a.status === "open").sort((a, b) => {
    const order = { high: 0, warning: 1, info: 2 };
    return order[a.severity] - order[b.severity];
  });
  const seen = alerts.filter(a => a.status === "acknowledged");

  if (loading) return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      <header className="px-4 py-3 bg-card border-b border-border flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">{t("alerts_title")}</h1>
          {open.length > 0 && <p className="text-sm text-muted-foreground mt-0.5">{open.length} alert{open.length > 1 ? "s" : ""} need review</p>}
        </div>
        {syncing && <Loader2 className="w-5 h-5 text-primary animate-spin" />}
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 pb-20">
        {open.map(alert => {
          const cfg = SEVERITY_CONFIG[alert.severity];
          return (
            <div key={alert.id} className={`border-2 rounded-2xl p-4 ${cfg.border}`}>
              <div className="flex items-start gap-3 mb-3">
                {cfg.icon}
                <div className="flex-1">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${cfg.badge}`}>
                    {alert.type.replace("_", " ").toUpperCase()}
                  </span>
                </div>
              </div>

              <p className="text-sm text-foreground leading-relaxed mb-3">
                {isRTL ? alert.explanationAr : (alert.explanationEn || alert.explanationAr)}
              </p>

              {/* Lab Booking CTA for Overdue Tests */}
              {(alert.type === "overdue_recheck" || alert.ruleId.startsWith("overdue_")) && (
                <button
                  onClick={() => {
                    const code = alert.ruleId.replace("overdue_", "");
                    setBookingTestCode(code || "hba1c");
                  }}
                  className="w-full mb-3 py-2.5 px-3 bg-primary text-primary-foreground font-semibold rounded-xl text-xs flex items-center justify-center gap-2 hover:opacity-95 shadow-sm transition-all"
                  dir={isRTL ? "rtl" : "ltr"}
                >
                  <TestTube2 className="w-4 h-4" />
                  <span>{isRTL ? "احجز التحليل بخصم سجل (10%)" : "Book Test with Segel Discount (10%)"}</span>
                </button>
              )}

              <div className="border-t border-current/10 pt-3">
                <p className="text-xs font-semibold text-muted-foreground mb-2">
                  {isRTL ? "تأكيد واستشارة الطبيب المعالج" : "Confirm with your attending physician."}
                </p>
                <button onClick={() => acknowledge(alert.id)}
                  className="flex items-center gap-1.5 text-xs bg-card/80 hover:bg-card border border-border px-3 py-1.5 rounded-lg font-medium text-foreground">
                  <Check className="w-3.5 h-3.5" />
                  {t("alerts_acknowledge")}
                </button>
              </div>
            </div>
          );
        })}

        {seen.length > 0 && (
          <>
            <p className="text-xs text-muted-foreground px-1 pt-2">{t("alerts_seen")}</p>
            {seen.map(alert => (
              <div key={alert.id} className="border border-border bg-card rounded-2xl p-4 opacity-50">
                <p className="text-sm text-muted-foreground">
                  {isRTL ? alert.explanationAr : (alert.explanationEn || alert.explanationAr)}
                </p>
              </div>
            ))}
          </>
        )}

        {alerts.length === 0 && !syncing && (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-4xl mb-3">✅</p>
            <p className="font-medium text-foreground">No alerts</p>
            <p className="text-sm mt-1">We&apos;ll notify you if we detect anything</p>
          </div>
        )}
      </div>

      <LabRouterModal
        isOpen={!!bookingTestCode}
        onClose={() => setBookingTestCode(null)}
        testCode={bookingTestCode || undefined}
      />
    </div>
  );
}
