"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, doc, updateDoc, onSnapshot } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { OTCCheckerDrawer } from "@/components/record/OTCCheckerDrawer";
import { RefillModal } from "@/components/record/RefillModal";

interface MedItem {
  id: string;
  drugName: string;
  genericName: string;
  drugClass: string;
  dose: string;
  frequency: string;
  prescribedBy: string | null;
  startDate: string | null;
  status: "Active" | "Completed" | "Discontinued";
  confidence: number;
}

type StatusGroup = "Active" | "Completed" | "Discontinued";

export default function MedicationsPage() {
  const { t, isRTL } = useLang();
  const [meds, setMeds] = useState<MedItem[]>([]);
  const [conditions, setConditions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [openGroup, setOpenGroup] = useState<StatusGroup>("Active");
  const [isOTCOpen, setIsOTCOpen] = useState(false);
  const [refillMed, setRefillMed] = useState<{ name: string; dose: string } | null>(null);

  useEffect(() => {
    let unsubMeds: (() => void) | null = null;
    let unsubDiag: (() => void) | null = null;

    const unsubAuth = auth.onAuthStateChanged((user) => {
      if (unsubMeds) {
        unsubMeds();
        unsubMeds = null;
      }
      if (unsubDiag) {
        unsubDiag();
        unsubDiag = null;
      }

      if (!user) {
        setMeds([]);
        setConditions([]);
        setLoading(false);
        return;
      }

      const uid = user.uid;
      unsubMeds = onSnapshot(collection(db, "patients", uid, "prescriptions"), snap => {
        setMeds(snap.docs.map(d => ({ id: d.id, ...d.data() } as MedItem)));
        setLoading(false);
      });

      unsubDiag = onSnapshot(collection(db, "patients", uid, "diagnoses"), snap => {
        setConditions(snap.docs.map(d => (d.data().condition as string) || "").filter(Boolean));
      });
    });

    return () => {
      unsubAuth();
      if (unsubMeds) unsubMeds();
      if (unsubDiag) unsubDiag();
    };
  }, []);

  const groups: Record<StatusGroup, MedItem[]> = {
    Active: meds.filter(m => m.status === "Active"),
    Completed: meds.filter(m => m.status === "Completed"),
    Discontinued: meds.filter(m => m.status === "Discontinued"),
  };

  const updateStatus = async (id: string, status: StatusGroup) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await updateDoc(doc(db, "patients", uid, "prescriptions", id), { status, statusSetBy: "patient" });
  };

  const GROUP_CONFIG: Record<StatusGroup, { dot: string; label: string }> = {
    Active: { dot: "bg-emerald-500", label: t("meds_active") },
    Completed: { dot: "bg-muted-foreground", label: t("meds_completed") },
    Discontinued: { dot: "bg-destructive/60", label: t("meds_discontinued") },
  };

  if (loading) return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      <div className="px-4 py-3 bg-card border-b border-border">
        <h1 className="text-xl font-bold text-foreground">{t("meds_title")}</h1>
        <p className="text-xs text-muted-foreground mt-0.5">{meds.length} medication{meds.length !== 1 ? "s" : ""} total</p>
      </div>

      {/* OTC Interaction Checker Banner */}
      <div className="px-4 pt-3 pb-1">
        <button
          onClick={() => setIsOTCOpen(true)}
          className={`w-full p-3.5 bg-primary/10 hover:bg-primary/15 border border-primary/30 rounded-2xl flex items-center justify-between transition-all shadow-sm ${
            isRTL ? "text-right" : "text-left"
          }`}
          dir={isRTL ? "rtl" : "ltr"}
        >
          <div className="flex items-center gap-3">
            <span className="p-2 bg-primary text-primary-foreground rounded-xl text-base shadow-sm">🔔</span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-foreground text-sm">
                  {isRTL ? "اسأل قبل ما تشتري (OTC)" : "Ask Before You Buy (OTC)"}
                </span>
                <span className="text-[10px] bg-primary text-primary-foreground font-bold px-2 py-0.5 rounded-full">
                  {isRTL ? "خصم 10%" : "10% OFF"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isRTL ? "افحص أي مسكن أو دواء برد مع أدويتك الحالية" : "Check cold meds & pain relievers against your prescriptions"}
              </p>
            </div>
          </div>
          <span className="text-xs text-primary font-bold px-2.5 py-1 bg-card rounded-xl border border-primary/20 shadow-xs">
            {isRTL ? "افحص" : "Check"}
          </span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 pb-20">
        {(["Active", "Completed", "Discontinued"] as StatusGroup[]).map(group => {
          const groupMeds = groups[group];
          const cfg = GROUP_CONFIG[group];
          const isOpen = openGroup === group;

          return (
            <div key={group} className="bg-card rounded-2xl overflow-hidden border border-border">
              <button onClick={() => setOpenGroup(isOpen ? "Active" : group)}
                className="w-full flex items-center justify-between px-4 py-4">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${cfg.dot}`} />
                  <span className="font-semibold text-foreground">{cfg.label}</span>
                  <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{groupMeds.length}</span>
                </div>
                {isOpen ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
              </button>

              {isOpen && groupMeds.length > 0 && (
                <div className="border-t border-border divide-y divide-border/50">
                  {groupMeds.map(med => (
                    <div key={med.id} className="px-4 py-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-foreground">{med.drugName}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{med.genericName || "—"}</p>
                          <p className="text-xs text-muted-foreground mt-1">{med.dose} · {med.frequency}</p>
                          {med.prescribedBy && <p className="text-xs text-muted-foreground">{med.prescribedBy}{med.startDate ? ` · ${med.startDate}` : ""}</p>}
                        </div>
                        <div className="flex flex-col gap-1 ms-2">
                          {med.confidence < 0.6 && (
                            <span className="text-[10px] bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded text-right">
                              {t("meds_unverified")}
                            </span>
                          )}
                          {/* Quick status actions */}
                          {group === "Active" && (
                            <div className="flex flex-col gap-1.5">
                              <button
                                onClick={() => setRefillMed({ name: med.drugName, dose: med.dose })}
                                className="text-[10px] font-bold bg-primary text-primary-foreground px-2.5 py-1 rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1 shadow-xs"
                              >
                                <RefreshCw className="w-2.5 h-2.5" />
                                <span>{isRTL ? "صرف بخصم 10%" : "Refill 10% OFF"}</span>
                              </button>
                              <button onClick={() => updateStatus(med.id, "Completed")}
                                className="text-[10px] bg-secondary text-foreground/70 px-2 py-1 rounded-lg hover:bg-primary/10 hover:text-primary">
                                Mark done
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isOpen && groupMeds.length === 0 && (
                <p className="px-4 pb-4 text-sm text-muted-foreground text-center">None</p>
              )}
            </div>
          );
        })}

        {meds.length === 0 && (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-4xl mb-3">💊</p>
            <p className="font-medium text-foreground">No medications yet</p>
            <p className="text-sm mt-1">Add a prescription to get started</p>
          </div>
        )}
      </div>

      <OTCCheckerDrawer
        isOpen={isOTCOpen}
        onClose={() => setIsOTCOpen(false)}
        activePrescriptions={groups.Active}
        chronicConditions={conditions}
      />

      <RefillModal
        isOpen={!!refillMed}
        onClose={() => setRefillMed(null)}
        medicationName={refillMed?.name}
        dose={refillMed?.dose}
      />
    </div>
  );
}
