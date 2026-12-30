"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/i18n/LangProvider";
import {
  LogOut,
  Shield,
  Globe,
  ChevronRight,
  Trash2,
  Phone,
  Heart,
  AlertCircle,
  Activity,
  Plus,
  X,
  Droplet,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import type { EmergencyContact, Allergy } from "@/lib/types";

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

export default function SettingsPage() {
  const { t, lang, setLang } = useLang();
  const router = useRouter();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [patient, setPatient] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Editable Medical & Emergency Profile State
  const [bloodType, setBloodType] = useState<string>("");
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [allergies, setAllergies] = useState<Allergy[]>([]);
  const [conditions, setConditions] = useState<string[]>([]);

  // Inline form states
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactRelation, setContactRelation] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  const [showAddAllergy, setShowAddAllergy] = useState(false);
  const [allergySubstance, setAllergySubstance] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");
  const [allergySeverity, setAllergySeverity] = useState<"mild" | "severe">("severe");

  const [showAddCondition, setShowAddCondition] = useState(false);
  const [conditionName, setConditionName] = useState("");

  const [savingField, setSavingField] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    getDoc(doc(db, "patients", uid)).then((snap) => {
      const data = snap.data();
      if (data) {
        setPatient(data);
        setBloodType(data.bloodType || "");
        setContacts(data.emergencyContacts || []);
        setAllergies(data.allergies || []);
        setConditions(data.conditions || []);
      }
      setLoading(false);
    });
  }, []);

  const showFeedback = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  // Sync updates to both patient record and public emergency card
  const persistChanges = async (
    updates: {
      bloodType?: string | null;
      emergencyContacts?: EmergencyContact[];
      allergies?: Allergy[];
      conditions?: string[];
    },
    fieldTag: string,
    successMsg: string
  ) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setSavingField(fieldTag);

    try {
      const patientRef = doc(db, "patients", uid);
      await setDoc(patientRef, updates, { merge: true });

      // Mirror the change onto the public card, but only fields the patient chose to show.
      // Read those choices again: they may have changed in another tab or device since this page loaded.
      const current = (await getDoc(patientRef)).data();
      const cardId = current?.cardId as string | undefined;
      const shown = current?.emergency;
      if (cardId && shown?.enabled !== false) {
        const publicUpdates: Record<string, unknown> = {
          updatedAt: new Date().toLocaleDateString("en-GB"),
        };
        if (updates.bloodType !== undefined && shown?.showBloodType !== false) publicUpdates.bloodType = updates.bloodType;
        if (updates.emergencyContacts !== undefined && shown?.showContacts !== false) publicUpdates.contacts = updates.emergencyContacts;
        if (updates.allergies !== undefined && shown?.showAllergies !== false) publicUpdates.allergies = updates.allergies;
        if (updates.conditions !== undefined && shown?.showConditions !== false) publicUpdates.conditions = updates.conditions;

        await setDoc(doc(db, "emergencyPublic", cardId), publicUpdates, { merge: true });
      }

      showFeedback(successMsg);
    } catch (err) {
      console.error("Failed to save patient update:", err);
      alert("Failed to save changes. Please try again.");
    } finally {
      setSavingField(null);
    }
  };

  // 1. Blood Type
  const handleSelectBloodType = (bt: string) => {
    setBloodType(bt);
    persistChanges({ bloodType: bt }, "bloodType", "Blood type updated ✓");
  };

  // 2. Emergency Contacts
  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim()) return;

    const newContact: EmergencyContact = {
      name: contactName.trim(),
      relation: contactRelation.trim() || "Relative",
      phone: contactPhone.trim(),
    };

    const updated = [...contacts, newContact];
    setContacts(updated);
    setContactName("");
    setContactRelation("");
    setContactPhone("");
    setShowAddContact(false);

    await persistChanges({ emergencyContacts: updated }, "contacts", "Emergency contact added ✓");
  };

  const handleDeleteContact = async (index: number) => {
    const updated = contacts.filter((_, i) => i !== index);
    setContacts(updated);
    await persistChanges({ emergencyContacts: updated }, "contacts", "Contact removed");
  };

  // 3. Allergies
  const handleAddAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allergySubstance.trim()) return;

    const newAllergy: Allergy = {
      substance: allergySubstance.trim(),
      reaction: allergyReaction.trim() || "Allergic reaction",
      severity: allergySeverity,
      source: "patient",
    };

    const updated = [...allergies, newAllergy];
    setAllergies(updated);
    setAllergySubstance("");
    setAllergyReaction("");
    setAllergySeverity("severe");
    setShowAddAllergy(false);

    await persistChanges({ allergies: updated }, "allergies", "Allergy added ✓");
  };

  const handleDeleteAllergy = async (index: number) => {
    const updated = allergies.filter((_, i) => i !== index);
    setAllergies(updated);
    await persistChanges({ allergies: updated }, "allergies", "Allergy removed");
  };

  // 4. Conditions
  const handleAddCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conditionName.trim()) return;

    const name = conditionName.trim();
    const updated = [...conditions, name];
    setConditions(updated);
    setConditionName("");
    setShowAddCondition(false);

    await persistChanges({ conditions: updated }, "conditions", "Condition added ✓");
  };

  const handleDeleteCondition = async (index: number) => {
    const updated = conditions.filter((_, i) => i !== index);
    setConditions(updated);
    await persistChanges({ conditions: updated }, "conditions", "Condition removed");
  };

  const handleSignOut = async () => {
    await signOut(auth);
    router.replace("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      {/* Top Header */}
      <header className="px-4 py-3 bg-card border-b border-border sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-foreground">{t("settings_title")}</h1>
          {savedNotice && (
            <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-3 py-1 rounded-full border border-emerald-300 animate-fade-in">
              {savedNotice}
            </span>
          )}
        </div>
      </header>

      {/* Main Scrollable Content with ample bottom padding to clear the fixed bottom nav */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-36">
        {/* Profile Card */}
        {patient && (
          <div className="bg-card rounded-2xl p-4 border border-border shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-secondary rounded-full flex items-center justify-center text-primary font-bold text-xl shrink-0">
                {patient.displayName?.[0] ?? "?"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-foreground truncate">{patient.displayName}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {patient.sex} · {patient.dateOfBirth}
                </p>
              </div>
            </div>

            {/* Blood Type Selection */}
            <div className="mt-4 pt-3 border-t border-border/60">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Droplet className="w-4 h-4 text-destructive" />
                  <span>Blood Type / فصيلة الدم</span>
                </div>
                {savingField === "bloodType" && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {BLOOD_TYPES.map((bt) => (
                  <button
                    key={bt}
                    type="button"
                    onClick={() => handleSelectBloodType(bt)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      bloodType === bt
                        ? "bg-destructive text-destructive-foreground shadow-sm"
                        : "bg-muted text-foreground hover:bg-muted/70"
                    }`}
                  >
                    {bt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 1. Emergency Contacts Section */}
        <div className="bg-card rounded-2xl p-4 border border-border shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-destructive" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Emergency Contacts</h2>
                <p className="text-[10px] text-muted-foreground">جهات الاتصال في حالات الطوارئ</p>
              </div>
            </div>
            {!showAddContact && (
              <button
                onClick={() => setShowAddContact(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold bg-secondary text-primary px-2.5 py-1.5 rounded-lg hover:bg-primary/10 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Contact</span>
              </button>
            )}
          </div>

          {/* List of Contacts */}
          {contacts.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 text-center bg-muted/30 rounded-xl">
              No emergency contacts added yet. Tap &quot;Add Contact&quot; to add one.
            </p>
          ) : (
            <div className="space-y-2">
              {contacts.map((c, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-3 bg-background rounded-xl border border-border text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-foreground">{c.name}</p>
                    <p className="text-[10px] text-muted-foreground">{c.relation}</p>
                    <a
                      href={`tel:${c.phone}`}
                      className="text-primary font-medium flex items-center gap-1 mt-0.5"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{c.phone}</span>
                    </a>
                  </div>
                  <button
                    onClick={() => handleDeleteContact(i)}
                    className="p-1.5 text-muted-foreground hover:text-destructive transition-colors ml-2"
                    title="Remove contact"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add Contact Form */}
          {showAddContact && (
            <form onSubmit={handleAddContact} className="p-3 bg-secondary/50 rounded-xl border border-border space-y-2 pt-3">
              <p className="text-xs font-bold text-foreground">Add New Emergency Contact</p>
              <input
                type="text"
                placeholder="Full Name (e.g. Ahmed Mohamed)"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full text-xs bg-background border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Relationship (e.g. Brother, Spouse)"
                  value={contactRelation}
                  onChange={(e) => setContactRelation(e.target.value)}
                  className="text-xs bg-background border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                />
                <input
                  type="tel"
                  placeholder="Phone (e.g. 01012345678)"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="text-xs bg-background border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddContact(false)}
                  className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingField === "contacts"}
                  className="px-3 py-1.5 text-xs font-bold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  {savingField === "contacts" ? "Saving..." : "Save Contact"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 2. Allergies Section */}
        <div className="bg-card rounded-2xl p-4 border border-border shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Allergies</h2>
                <p className="text-[10px] text-muted-foreground">الحساسية (أدوية أو أطعمة)</p>
              </div>
            </div>
            {!showAddAllergy && (
              <button
                onClick={() => setShowAddAllergy(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold bg-secondary text-primary px-2.5 py-1.5 rounded-lg hover:bg-primary/10 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Allergy</span>
              </button>
            )}
          </div>

          {/* List of Allergies */}
          {allergies.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 text-center bg-muted/30 rounded-xl">
              No allergies recorded. Tap &quot;Add Allergy&quot; to specify drug or food allergies.
            </p>
          ) : (
            <div className="space-y-2">
              {allergies.map((a, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-3 bg-background rounded-xl border border-border text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-foreground">{a.substance}</p>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          a.severity === "severe"
                            ? "bg-destructive/10 text-destructive border border-destructive/20"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {a.severity}
                      </span>
                    </div>
                    {a.reaction && (
                      <p className="text-[10px] text-muted-foreground mt-0.5">{a.reaction}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteAllergy(i)}
                    className="p-1.5 text-muted-foreground hover:text-destructive transition-colors ml-2"
                    title="Remove allergy"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add Allergy Form */}
          {showAddAllergy && (
            <form onSubmit={handleAddAllergy} className="p-3 bg-secondary/50 rounded-xl border border-border space-y-2 pt-3">
              <p className="text-xs font-bold text-foreground">Add Allergy</p>
              <input
                type="text"
                placeholder="Substance (e.g. Penicillin, Peanuts, Sulfa)"
                value={allergySubstance}
                onChange={(e) => setAllergySubstance(e.target.value)}
                className="w-full text-xs bg-background border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                required
              />
              <input
                type="text"
                placeholder="Reaction (e.g. Severe rash, Anaphylaxis)"
                value={allergyReaction}
                onChange={(e) => setAllergyReaction(e.target.value)}
                className="w-full text-xs bg-background border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
              />
              <div className="flex items-center gap-3 pt-1">
                <span className="text-xs font-semibold text-foreground">Severity:</span>
                <button
                  type="button"
                  onClick={() => setAllergySeverity("severe")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    allergySeverity === "severe"
                      ? "bg-destructive text-destructive-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  Severe
                </button>
                <button
                  type="button"
                  onClick={() => setAllergySeverity("mild")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    allergySeverity === "mild"
                      ? "bg-amber-500 text-white"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  Mild
                </button>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAllergy(false)}
                  className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingField === "allergies"}
                  className="px-3 py-1.5 text-xs font-bold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  {savingField === "allergies" ? "Saving..." : "Save Allergy"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 3. Medical Conditions Section */}
        <div className="bg-card rounded-2xl p-4 border border-border shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Medical Conditions</h2>
                <p className="text-[10px] text-muted-foreground">الحالات المرضية والأمراض المزمنة</p>
              </div>
            </div>
            {!showAddCondition && (
              <button
                onClick={() => setShowAddCondition(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold bg-secondary text-primary px-2.5 py-1.5 rounded-lg hover:bg-primary/10 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Condition</span>
              </button>
            )}
          </div>

          {/* List of Conditions */}
          {conditions.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 text-center bg-muted/30 rounded-xl">
              No chronic conditions recorded. Tap &quot;Add Condition&quot; to specify any medical conditions.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {conditions.map((cond, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 bg-secondary text-foreground text-xs px-3 py-1.5 rounded-full font-medium"
                >
                  <span>{cond}</span>
                  <button
                    onClick={() => handleDeleteCondition(i)}
                    className="p-0.5 text-muted-foreground hover:text-destructive transition-colors"
                    title="Remove condition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Add Condition Form */}
          {showAddCondition && (
            <form onSubmit={handleAddCondition} className="p-3 bg-secondary/50 rounded-xl border border-border space-y-2 pt-3">
              <p className="text-xs font-bold text-foreground">Add Medical Condition</p>
              <input
                type="text"
                placeholder="Condition (e.g. Type 2 Diabetes, Hypertension, Asthma)"
                value={conditionName}
                onChange={(e) => setConditionName(e.target.value)}
                className="w-full text-xs bg-background border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                required
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddCondition(false)}
                  className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingField === "conditions"}
                  className="px-3 py-1.5 text-xs font-bold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  {savingField === "conditions" ? "Saving..." : "Save Condition"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 4. Emergency NFC Card Link */}
        <Link
          href="/settings/emergency"
          className="flex items-center justify-between bg-card rounded-2xl px-4 py-4 border border-border hover:border-primary/40 transition-colors shadow-sm"
        >
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-primary" />
            <div>
              <p className="font-semibold text-foreground text-sm">{t("settings_emergency")}</p>
              <p className="text-xs text-muted-foreground">Configure what&apos;s shown on your NFC card</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-muted-foreground" />
        </Link>

        {/* 5. Language Switcher */}
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
          <div className="flex items-center justify-between px-4 py-4">
            <div className="flex items-center gap-3">
              <Globe className="w-5 h-5 text-primary" />
              <div>
                <p className="font-semibold text-foreground text-sm">{t("settings_language")}</p>
                <p className="text-xs text-muted-foreground">{lang === "en" ? "English" : "العربية"}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setLang("en")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  lang === "en" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setLang("ar")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  lang === "ar" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                عر
              </button>
            </div>
          </div>
        </div>

        {/* 6. Sign Out Button */}
        <button
          onClick={handleSignOut}
          className="flex items-center justify-center gap-2 w-full bg-card rounded-2xl px-4 py-4 border border-border hover:border-destructive/40 text-foreground font-semibold text-sm transition-colors shadow-sm"
        >
          <LogOut className="w-4 h-4 text-muted-foreground" />
          <span>Sign Out</span>
        </button>

        {/* 7. Delete Account Button */}
        <button className="flex items-center justify-center gap-2 w-full px-4 py-3 text-destructive/70 hover:text-destructive text-xs transition-colors">
          <Trash2 className="w-3.5 h-3.5" />
          <span>{t("settings_delete")}</span>
        </button>

        <p className="text-center text-[10px] text-muted-foreground pb-4">Segel — IMPACT 2026 · v0.1.0</p>
      </div>
    </div>
  );
}
