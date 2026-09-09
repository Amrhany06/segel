"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  addDoc,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { detectConflicts } from "@/lib/rules/conflictDetection";
import { useLang } from "@/lib/i18n/LangProvider";
import { AlertTriangle, Info, Check, Loader2, TestTube2, X, Bell } from "lucide-react";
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
}

const SEVERITY_CONFIG = {
  high: {
    border: "border-destructive/50 bg-destructive/5",
    icon: <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />,
    badge: "bg-destructive/10 text-destructive",
  },
  warning: {
    border: "border-amber-300 bg-amber-50",
    icon: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
    badge: "bg-amber-100 text-amber-700",
  },
  info: {
    border: "border-primary/30 bg-primary/5",
    icon: <Info className="w-4 h-4 text-primary shrink-0" />,
    badge: "bg-primary/10 text-primary",
  },
};

interface AlertsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AlertsPanel({ isOpen, onClose }: AlertsPanelProps) {
  const { isRTL, t } = useLang();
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
      const prescriptions = rxSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Prescription));
      const labResults = labSnap.docs.map((d) => ({ id: d.id, ...d.data() } as LabResult));
      const existingRuleIds = new Set(alertSnap.docs.map((d) => d.data().ruleId as string));
      const generated = detectConflicts(prescriptions, labResults, 1);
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
      unsubAlerts = onSnapshot(collection(db, "patients", uid, "alerts"), (snap) => {
        setAlerts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AlertItem)));
        setLoading(false);
      });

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

  const openAlerts = alerts
    .filter((a) => a.status === "open")
    .sort((a, b) => {
      const order = { high: 0, warning: 1, info: 2 };
      return order[a.severity] - order[b.severity];
    });
  const seenAlerts = alerts.filter((a) => a.status === "acknowledged");

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Pop-up Panel anchored under top header */}
      <div
        className="fixed top-[57px] right-0 left-0 max-w-md mx-auto z-50 bg-card border border-border shadow-2xl flex flex-col max-h-[75vh] rounded-b-3xl animate-in slide-in-from-top-2 duration-200"
        dir={isRTL ? "rtl" : "ltr"}
      >
        {/* Panel Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-primary" />
            <span className="font-bold text-sm text-foreground">{t("alerts_title")}</span>
            {openAlerts.length > 0 && (
              <span className="bg-destructive text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                {openAlerts.length}
              </span>
            )}
            {syncing && <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-muted text-muted-foreground transition-colors"
            title={isRTL ? "إغلاق" : "Close"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {loading ? (
            <div className="py-8 flex justify-center">
              <div className="w-6 h-6 rounded-full border-4 border-primary border-t-transparent animate-spin" />
            </div>
          ) : openAlerts.length === 0 && seenAlerts.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              <p className="text-3xl mb-2">✅</p>
              <p className="font-medium text-foreground text-sm">
                {isRTL ? "لا توجد تنبيهات طبية حرجة" : "No active clinical alerts"}
              </p>
              <p className="text-xs mt-1">
                {isRTL ? "سجل يفحص تلقائياً تعارضات الأدوية والتحاليل المتأخرة" : "Segel actively monitors drug-drug conflicts and overdue tests"}
              </p>
            </div>
          ) : (
            <>
              {openAlerts.map((alert) => {
                const cfg = SEVERITY_CONFIG[alert.severity];
                return (
                  <div key={alert.id} className={`border-2 rounded-2xl p-3.5 ${cfg.border}`}>
                    <div className="flex items-center gap-2 mb-2">
                      {cfg.icon}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${cfg.badge}`}>
                        {alert.type.replace(/_/g, " ")}
                      </span>
                    </div>

                    <p className="text-xs text-foreground leading-relaxed mb-3">
                      {isRTL ? alert.explanationAr : (alert.explanationEn || alert.explanationAr)}
                    </p>

                    {(alert.type === "overdue_recheck" || alert.ruleId.startsWith("overdue_")) && (
                      <button
                        onClick={() => {
                          const code = alert.ruleId.replace("overdue_", "");
                          setBookingTestCode(code || "hba1c");
                        }}
                        className="w-full mb-3 py-2 px-3 bg-primary text-primary-foreground font-semibold rounded-xl text-xs flex items-center justify-center gap-2 hover:opacity-95 shadow-sm transition-all"
                      >
                        <TestTube2 className="w-3.5 h-3.5" />
                        <span>{isRTL ? "احجز التحليل بخصم سجل (10%)" : "Book Test with Segel Discount (10%)"}</span>
                      </button>
                    )}

                    <div className="border-t border-current/10 pt-2.5 flex items-center justify-between">
                      <p className="text-[10px] text-muted-foreground">
                        {isRTL ? "استشر طبيبك المعالج" : "Confirm with your attending physician"}
                      </p>
                      <button
                        onClick={() => acknowledge(alert.id)}
                        className="flex items-center gap-1 text-[10px] bg-card/80 hover:bg-card border border-border px-2.5 py-1 rounded-lg font-medium text-foreground"
                      >
                        <Check className="w-3 h-3" />
                        {t("alerts_acknowledge")}
                      </button>
                    </div>
                  </div>
                );
              })}

              {seenAlerts.length > 0 && (
                <>
                  <p className="text-[10px] text-muted-foreground px-1 pt-1">{t("alerts_seen")}</p>
                  {seenAlerts.map((alert) => (
                    <div key={alert.id} className="border border-border bg-card rounded-2xl p-3 opacity-50">
                      <p className="text-xs text-muted-foreground">
                        {isRTL ? alert.explanationAr : (alert.explanationEn || alert.explanationAr)}
                      </p>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </div>

      <LabRouterModal
        isOpen={!!bookingTestCode}
        onClose={() => setBookingTestCode(null)}
        testCode={bookingTestCode || undefined}
      />
    </>
  );
}
