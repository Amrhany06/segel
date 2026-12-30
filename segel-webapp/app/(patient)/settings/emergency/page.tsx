"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, setDoc, collection, getDocs } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { nanoid } from "nanoid";
import type { Allergy, EmergencyContact } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/i18n/LangProvider";
import { ChevronRight, Shield, Save, Loader2 } from "lucide-react";

interface EmergencySettings {
  enabled: boolean;
  showBloodType: boolean;
  showAllergies: boolean;
  showConditions: boolean;
  showCriticalMeds: boolean;
  showContacts: boolean;
}

interface PatientInfo {
  cardId?: string;
  displayName?: string;
  bloodType?: string | null;
  allergies?: Allergy[];
  conditions?: string[];
  emergencyContacts?: EmergencyContact[];
  emergency?: Partial<EmergencySettings>;
}

const DEFAULT_SETTINGS: EmergencySettings = {
  enabled: false,
  showBloodType: true,
  showAllergies: true,
  showConditions: true,
  showCriticalMeds: true,
  showContacts: true,
};

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-center justify-between py-3.5 gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        dir="ltr"
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
          checked ? "bg-primary" : "bg-neutral-300 dark:bg-neutral-700"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md transform ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export default function EmergencySettingsPage() {
  const { t } = useLang();
  const router = useRouter();
  const [settings, setSettings] = useState<EmergencySettings>(DEFAULT_SETTINGS);
  const [patient, setPatient] = useState<PatientInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    // Wait for Firebase to restore the session; auth.currentUser is null right after a refresh.
    return onAuthStateChanged(auth, (user) => {
      if (!user) {
        setLoading(false);
        return;
      }
      getDoc(doc(db, "patients", user.uid))
        .then((snap) => {
          const data = (snap.data() as PatientInfo | undefined) ?? null;
          setPatient(data);
          if (data?.emergency) setSettings({ ...DEFAULT_SETTINGS, ...data.emergency });
        })
        .catch((err) => console.error("Failed to load emergency settings:", err))
        .finally(() => setLoading(false));
    });
  }, []);

  const handleSave = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid || !patient) return;
    setSaving(true);

    try {
      // Older accounts may not have a card id yet: create one, as the Share page does.
      const cardId = patient.cardId || nanoid(16);
      if (!patient.cardId) setPatient({ ...patient, cardId });

      // Update patient emergency settings
      await setDoc(doc(db, "patients", uid), { emergency: settings, cardId }, { merge: true });

      if (settings.enabled) {
        // Gather data to publish to emergencyPublic
        const [rxSnap, diagSnap] = await Promise.all([
          getDocs(collection(db, "patients", uid, "prescriptions")),
          getDocs(collection(db, "patients", uid, "diagnoses")),
        ]);

        const activeMeds = rxSnap.docs
          .filter(d => d.data().status === "Active")
          .map(d => `${d.data().drugName} ${d.data().dose}`);

        const diagConditions = diagSnap.docs
          .filter(d => d.data().status !== "resolved")
          .map(d => d.data().condition as string);

        const customConditions = ((patient.conditions as string[]) ?? []);
        const combinedConditions = Array.from(new Set([...customConditions, ...diagConditions])).filter(Boolean);

        await setDoc(doc(db, "emergencyPublic", cardId), {
          cardId,
          patientUid: uid,
          displayName: patient.displayName || "Patient",
          bloodType: settings.showBloodType ? (patient.bloodType ?? null) : null,
          allergies: settings.showAllergies ? (patient.allergies ?? []) : [],
          conditions: settings.showConditions ? combinedConditions : [],
          criticalMeds: settings.showCriticalMeds ? activeMeds : [],
          contacts: settings.showContacts ? (patient.emergencyContacts ?? []) : [],
          updatedAt: new Date().toLocaleDateString("en-GB"),
        });
      } else {
        // Disable — wipe the published data, keep only the ownership stamp
        await setDoc(doc(db, "emergencyPublic", cardId), {
          cardId,
          patientUid: uid,
          disabled: true,
        });
      }

      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error("Failed to save emergency settings:", err);
    } finally {
      setSaving(false);
    }
  };

  const set = (key: keyof EmergencySettings) => (value: boolean) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  if (loading) return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      <header className="flex items-center gap-3 px-4 pt-12 pb-4 bg-card border-b border-border">
        <button onClick={() => router.back()} className="text-muted-foreground">
          <ChevronRight className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-bold text-foreground">{t("emergency_title")}</h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-4">
        {/* Master enable */}
        <div className="bg-card rounded-2xl px-4 border border-border">
          <Toggle
            checked={settings.enabled}
            onChange={set("enabled")}
            label={t("emergency_enable")}
            description="When enabled, anyone who taps your NFC card can see the selected information — no login required."
          />
        </div>

        {settings.enabled && (
          <>
            <p className="text-xs text-muted-foreground px-1">Choose what to display on your emergency card:</p>

            <div className="bg-card rounded-2xl px-4 border border-border divide-y divide-border/50">
              <Toggle checked={settings.showBloodType} onChange={set("showBloodType")} label={t("emergency_blood_type")} />
              <Toggle checked={settings.showAllergies} onChange={set("showAllergies")} label={t("emergency_allergies")} />
              <Toggle checked={settings.showConditions} onChange={set("showConditions")} label={t("emergency_conditions")} />
              <Toggle checked={settings.showCriticalMeds} onChange={set("showCriticalMeds")} label={t("emergency_critical_meds")} />
              <Toggle checked={settings.showContacts} onChange={set("showContacts")} label={t("emergency_contacts")} />
            </div>

            {/* Manage profile data in settings */}
            <div className="bg-card rounded-2xl p-4 border border-border space-y-2">
              <p className="text-xs font-semibold text-foreground">Need to update your medical information?</p>
              <p className="text-xs text-muted-foreground">
                You can add or remove emergency contacts, allergies, and chronic conditions directly from your Settings.
              </p>
              <button
                onClick={() => router.push("/settings")}
                className="w-full py-2.5 px-3 rounded-xl bg-secondary text-foreground text-xs font-semibold hover:bg-muted transition-colors text-center"
              >
                ✏ Manage Contacts, Allergies &amp; Conditions
              </button>
            </div>

            {/* Preview link */}
            {patient?.cardId && (
              <div className="bg-secondary rounded-2xl p-4 text-center">
                <p className="text-xs text-muted-foreground mb-2">Preview your emergency card:</p>
                <a href={`/c/${patient.cardId}`} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-semibold text-primary underline">
                  /c/{patient.cardId}
                </a>
              </div>
            )}
          </>
        )}

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800">
          <p className="font-semibold mb-1">⚠ Privacy notice</p>
          <p>This information will be publicly visible without requiring any login. Only enable what you are comfortable sharing in an emergency.</p>
        </div>

        {/* Save button (in scroll flow so it is never blocked by bottom nav) */}
        <div className="pt-2 pb-10">
          <button
            onClick={handleSave}
            disabled={saving}
            className={`w-full py-4 rounded-xl font-semibold text-base flex items-center justify-center gap-2 transition-colors shadow-sm ${
              saved
                ? "bg-emerald-600 text-white"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            } disabled:opacity-50`}
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            {saved ? "Saved ✓" : t("emergency_save")}
          </button>
        </div>
      </div>
    </div>
  );
}
