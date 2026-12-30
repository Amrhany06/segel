// Doctor view — /r/[grantId]
// Validates the grant, displays a clean read-only view of the patient's record.

"use client";

import { useState, useEffect, use } from "react";
import Image from "next/image";
import { db } from "@/lib/firebase";
import {
  collection,
  getDocs,
  doc,
  getDoc,
  addDoc,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import {
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Clock,
  Stethoscope,
  Pill,
  TestTube2,
  Calendar,
  FileText,
} from "lucide-react";

type ViewState = "loading" | "record" | "expired" | "invalid";

interface PatientRecord {
  displayName: string;
  dateOfBirth: string;
  sex: string;
  bloodType: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prescriptions: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  labResults: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  alerts: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  diagnoses: any[];
}

function Section({
  title,
  id,
  open,
  toggle,
  children,
  badge,
  badgeColor = "bg-muted text-muted-foreground",
}: {
  title: string;
  id: string;
  open: string | null;
  toggle: (id: string | null) => void;
  children: React.ReactNode;
  badge?: string | number;
  badgeColor?: string;
}) {
  const isOpen = open === id;
  return (
    <div className="bg-card rounded-2xl overflow-hidden border border-border">
      <button onClick={() => toggle(isOpen ? null : id)} className="w-full flex items-center justify-between px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm text-foreground">{title}</span>
          {badge !== undefined && <span className={`text-xs px-2 py-0.5 rounded-full ${badgeColor}`}>{badge}</span>}
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {isOpen && <div className="border-t border-border px-4 py-3">{children}</div>}
    </div>
  );
}

interface GrantLoad {
  state: ViewState;
  record?: PatientRecord;
  expiresAt?: Date;
  permission?: "readOnly" | "readWrite";
  label?: string;
}

async function loadGrant(id: string): Promise<GrantLoad> {
  try {
    const grantSnap = await getDoc(doc(db, "publicGrants", id));
    if (!grantSnap.exists()) return { state: "invalid" };

    const grantData = grantSnap.data();
    const permission = grantData.permission === "readWrite" ? "readWrite" : "readOnly";
    const expiresAt = (grantData.expiresAt as Timestamp)?.toDate
      ? (grantData.expiresAt as Timestamp).toDate()
      : new Date(Date.now() + 86400000);

    if (grantData.revoked || expiresAt < new Date()) return { state: "expired" };

    // Grants always embed a snapshot; the private patient record is never read from here.
    if (!grantData.recordSnapshot) return { state: "invalid" };

    return {
      state: "record",
      record: grantData.recordSnapshot as PatientRecord,
      expiresAt,
      permission,
      label: grantData.label as string | undefined,
    };
  } catch (err) {
    // Security rules deny reads of revoked/expired grants.
    if ((err as { code?: string })?.code === "permission-denied") return { state: "expired" };
    console.error("Failed to load grant:", err);
    return { state: "invalid" };
  }
}

// Visit notes live under the share link, not in the private patient record. firestore.rules
// checks these exact fields and lengths, and only accepts them on a live read-write link.
interface EncounterInput {
  diagnosis: string;
  notes: string;
  prescriptions: string;
  orders: string;
  followUp: string;
}

interface EncounterItem extends EncounterInput {
  id: string;
  time: string;
}

const MAX_NOTE_LENGTH = 2000;

const notesRef = (grantId: string) => collection(db, "publicGrants", grantId, "doctorNotes");

async function loadEncounters(grantId: string): Promise<EncounterItem[]> {
  const snap = await getDocs(query(notesRef(grantId), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => {
    const { createdAt, ...note } = d.data() as EncounterInput & { createdAt?: Timestamp };
    return { ...note, id: d.id, time: createdAt?.toDate().toLocaleString("ar-EG") ?? "" };
  });
}

export default function DoctorViewPage({ params }: { params: Promise<{ grantId: string }> }) {
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [record, setRecord] = useState<PatientRecord | null>(null);
  const [openSection, setOpenSection] = useState<string | null>("alerts");
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [permission, setPermission] = useState<"readOnly" | "readWrite">("readOnly");
  const [grantLabel, setGrantLabel] = useState("");
  const [encounters, setEncounters] = useState<EncounterItem[]>([]);
  const [encDiagnosis, setEncDiagnosis] = useState("");
  const [encNotes, setEncNotes] = useState("");
  const [encPrescriptions, setEncPrescriptions] = useState("");
  const [encOrders, setEncOrders] = useState("");
  const [encFollowUp, setEncFollowUp] = useState("بعد 3 شهور");
  const [savingEncounter, setSavingEncounter] = useState(false);
  const [encounterStatus, setEncounterStatus] = useState<"idle" | "empty" | "saved" | "failed">("idle");
  const { grantId } = use(params);

  useEffect(() => {
    let cancelled = false;
    loadGrant(grantId).then((res) => {
      if (cancelled) return;
      if (res.record) setRecord(res.record);
      if (res.expiresAt) setExpiresAt(res.expiresAt);
      if (res.permission) setPermission(res.permission);
      if (res.label) setGrantLabel(res.label);
      setViewState(res.state);
      if (res.state !== "record") return;
      loadEncounters(grantId)
        .then((items) => {
          if (!cancelled) setEncounters(items);
        })
        .catch((err) => console.warn("Could not load visit notes:", err));
    });
    return () => {
      cancelled = true;
    };
  }, [grantId]);

  const applyQuickPreset = (presetText: string) => {
    setEncNotes((prev) => (prev ? `${prev} · ${presetText}` : presetText).slice(0, MAX_NOTE_LENGTH));
  };

  const handleSaveEncounter = async () => {
    const note: EncounterInput = {
      diagnosis: encDiagnosis.trim(),
      notes: encNotes.trim(),
      prescriptions: encPrescriptions.trim(),
      orders: encOrders.trim(),
      followUp: encFollowUp,
    };
    if (!note.diagnosis && !note.notes && !note.prescriptions && !note.orders) {
      setEncounterStatus("empty");
      return;
    }

    setSavingEncounter(true);
    setEncounterStatus("idle");
    try {
      const added = await addDoc(notesRef(grantId), { ...note, createdAt: serverTimestamp() });
      setEncounters((prev) => [{ ...note, id: added.id, time: new Date().toLocaleString("ar-EG") }, ...prev]);
      setEncDiagnosis("");
      setEncNotes("");
      setEncPrescriptions("");
      setEncOrders("");
      setEncounterStatus("saved");
    } catch (err) {
      // Keep what the doctor typed so nothing is lost when the link has just expired.
      console.error("Saving visit note failed:", err);
      setEncounterStatus("failed");
    } finally {
      setSavingEncounter(false);
    }
  };

  if (viewState === "loading") {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin mb-4" />
        <p className="text-sm text-muted-foreground">Loading medical record...</p>
      </div>
    );
  }

  if (viewState === "invalid") {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
        <p className="text-5xl mb-4">🔗</p>
        <h2 className="text-xl font-bold text-foreground mb-2">Invalid or Deleted Link</h2>
        <p className="text-muted-foreground text-sm">This link does not exist or has expired.</p>
      </div>
    );
  }

  if (viewState === "expired") {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
        <p className="text-5xl mb-4">⏰</p>
        <h2 className="text-xl font-bold text-foreground mb-2">Access Link Expired</h2>
        <p className="text-muted-foreground text-sm">This link has reached its expiration time or was revoked by the patient.</p>
      </div>
    );
  }

  if (!record) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeMeds = record.prescriptions.filter((p: any) => p.status === "Active");

  return (
    <div className="min-h-screen bg-background max-w-lg mx-auto" dir="ltr">
      <header className="bg-card border-b border-border px-4 pt-8 pb-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Image
                src="/segel-logo.jpg"
                alt="Segel"
                width={24}
                height={24}
                className="w-6 h-6 rounded-lg object-contain bg-white p-0.5 border border-border shadow-2xs"
              />
              <span className="text-xs font-bold text-primary uppercase tracking-wide">Segel · Doctor Access View</span>
            </div>
            <h1 className="text-xl font-bold text-foreground">{record.displayName}</h1>
            <p className="text-sm text-muted-foreground capitalize">
              {record.sex}
              {record.dateOfBirth ? ` · ${record.dateOfBirth}` : ""}
              {record.bloodType ? ` · Blood: ${record.bloodType}` : ""}
            </p>
          </div>
          {permission === "readWrite" ? (
            <span className="text-xs bg-emerald-100 text-emerald-800 border border-emerald-300 px-3 py-1.5 rounded-full font-bold flex items-center gap-1">
              ✍ Read &amp; Write
            </span>
          ) : (
            <span className="text-xs bg-secondary text-foreground/70 px-3 py-1.5 rounded-full font-medium flex items-center gap-1">
              👁 Read Only
            </span>
          )}
        </div>
        {expiresAt && (
          <div className="flex items-center gap-2 mt-3 text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200">
            <Clock className="w-4 h-4" />
            <span>Access active until {expiresAt.toLocaleString()}</span>
          </div>
        )}
      </header>

      <div className="px-4 py-4 space-y-3">
        {/* Alerts first */}
        {record.alerts.length > 0 && (
          <Section
            title="⚠ Clinical Alerts & Conflicts"
            id="alerts"
            open={openSection}
            toggle={setOpenSection}
            badge={record.alerts.length}
            badgeColor="bg-amber-100 text-amber-700"
          >
            <div className="space-y-3">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {record.alerts.map((alert: any) => (
                <div key={alert.id} className="border border-amber-300 bg-amber-50 rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-semibold text-amber-800 uppercase">
                      {alert.type?.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-foreground leading-relaxed">{alert.explanationAr}</p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* Comprehensive Doctor Consultation & Clinical Encounter */}
        <Section
          title="Clinical Consultation & Encounter (كشف ومتابعة العيادة)"
          id="notes"
          open={openSection}
          toggle={setOpenSection}
          badge={encounters.length}
          badgeColor="bg-primary/10 text-primary font-bold"
        >
          <div className="space-y-4" dir="rtl">
            {permission === "readWrite" ? (
            <>
            {/* Quick Clinical Status Presets */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-foreground">إجراءات سريرية سريعة بنقرة واحدة:</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => applyQuickPreset("✅ استمرار على نفس الخطة العلاجية الحالية دون تعديل")}
                  className="p-2 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-emerald-800 rounded-xl text-xs font-bold text-right transition-colors"
                >
                  ✅ استمرار على العلاج
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset("⚖️ تم تعديل الجرعات الدوائية بناءً على نتائج التحاليل والفحص")}
                  className="p-2 bg-primary/10 border border-primary/30 hover:bg-primary/20 text-primary rounded-xl text-xs font-bold text-right transition-colors"
                >
                  ⚖️ تعديل الجرعات
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset("🗓️ فحص دوري مستقر ومتابعة سريرية بعد 3 شهور")}
                  className="p-2 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-800 rounded-xl text-xs font-bold text-right transition-colors"
                >
                  🗓️ متابعة بعد 3 شهور
                </button>
              </div>
            </div>

            {/* Clinical Examination Card Form */}
            <div className="p-3.5 bg-muted/30 border border-border rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-primary" />
                  <h3 className="font-bold text-xs text-foreground">توثيق الكشف السريري الحالي:</h3>
                </div>
              </div>

              {/* 1. Diagnosis */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground block">
                  1. التشخيص السريري / Clinical Diagnosis:
                </label>
                <input
                  type="text"
                  placeholder="مثال: Type 2 Diabetes Mellitus - Uncontrolled / التهاب معوي حاد"
                  maxLength={MAX_NOTE_LENGTH}
                  value={encDiagnosis}
                  onChange={(e) => setEncDiagnosis(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* 2. Physical Exam & Clinical Notes */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground block">
                  2. الفحص السريري والملاحظات / Physical Exam & Notes:
                </label>
                <textarea
                  rows={2}
                  placeholder="الضغط: 130/80 - النبض: 76 bpm - فحص الصدر والقلب طبيعي، لا توجد وذمة بالأطراف..."
                  maxLength={MAX_NOTE_LENGTH}
                  value={encNotes}
                  onChange={(e) => setEncNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                />
              </div>

              {/* 3. Prescriptions & Medication Changes */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Pill className="w-3.5 h-3.5 text-primary" />
                  <span>3. الروشتة والأدوية الجديدة / Prescriptions & Dose Changes:</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="مثال: Glucophage 1000mg (قرص بعد العشاء) · Concor 5mg (قرص صباحاً)..."
                  maxLength={MAX_NOTE_LENGTH}
                  value={encPrescriptions}
                  onChange={(e) => setEncPrescriptions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                />
              </div>

              {/* 4. Requested Labs or Scans */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <TestTube2 className="w-3.5 h-3.5 text-primary" />
                  <span>4. التحاليل أو الأشعة المطلوبة / Ordered Tests & Scans:</span>
                </label>
                <input
                  type="text"
                  placeholder="مثال: سكر تراكمي HbA1c + وظائف كلى / أشعة سونار على البطن"
                  maxLength={MAX_NOTE_LENGTH}
                  value={encOrders}
                  onChange={(e) => setEncOrders(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* 5. Follow-up Interval */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-primary" />
                  <span>5. موعد المتابعة والاستشارة القادمة:</span>
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {["بعد أسبوعين", "بعد شهر", "بعد 3 شهور", "عند اللزوم"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setEncFollowUp(f)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors ${
                        encFollowUp === f
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-muted text-foreground hover:bg-muted/80"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleSaveEncounter}
                  disabled={savingEncounter}
                  className="w-full py-2.5 bg-primary text-primary-foreground font-bold rounded-xl text-xs hover:opacity-95 transition-opacity flex items-center justify-center gap-2 shadow-sm"
                >
                  <FileText className="w-4 h-4" />
                  <span>{savingEncounter ? "جاري التوثيق..." : "حفظ ملاحظات الكشف"}</span>
                </button>
                {encounterStatus === "saved" && (
                  <p role="status" className="text-center text-xs text-emerald-700 font-bold mt-2 bg-emerald-50 border border-emerald-200 py-1.5 rounded-lg animate-in fade-in">
                    ✓ تم الحفظ. تظهر الملاحظات لمن يملك هذا الرابط حتى انتهاء صلاحيته.
                  </p>
                )}
                {encounterStatus === "empty" && (
                  <p role="alert" className="text-center text-xs text-amber-800 font-bold mt-2 bg-amber-50 border border-amber-200 py-1.5 rounded-lg">
                    يرجى إدخال التشخيص أو الملاحظات أو الروشتة أولاً.
                  </p>
                )}
                {encounterStatus === "failed" && (
                  <p role="alert" className="text-center text-xs text-destructive font-bold mt-2 bg-destructive/5 border border-destructive/30 py-1.5 rounded-lg">
                    لم يتم الحفظ. تأكد من الاتصال ومن أن الرابط ما زال صالحاً، ثم حاول مرة أخرى.
                  </p>
                )}
              </div>
            </div>
            </>
            ) : (
              <p className="text-xs text-muted-foreground bg-muted/40 rounded-xl p-3">
                هذا الرابط للقراءة فقط، ولا يسمح بإضافة ملاحظات.
              </p>
            )}

            {/* Documented Session History Log */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <p className="text-xs font-bold text-foreground">ملاحظات الكشف على هذا الرابط:</p>
              {encounters.length === 0 && (
                <p className="text-xs text-muted-foreground">لا توجد ملاحظات بعد.</p>
              )}
              {encounters.map((enc) => (
                <div key={enc.id} className="p-3.5 bg-card border border-border rounded-2xl text-xs space-y-2 shadow-2xs">
                  <div className="flex justify-between items-start border-b border-border/60 pb-2">
                    <div>
                      <p className="font-bold text-sm text-primary">{enc.diagnosis || "ملاحظة كشف"}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{grantLabel || "عبر رابط المشاركة"}</p>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded">
                      {enc.time}
                    </span>
                  </div>

                  {enc.notes && (
                    <div>
                      <span className="text-[10px] font-bold text-muted-foreground block">الفحص والملاحظات:</span>
                      <p className="text-foreground text-xs leading-relaxed">{enc.notes}</p>
                    </div>
                  )}

                  {enc.prescriptions && (
                    <div className="bg-primary/5 p-2 rounded-xl border border-primary/20">
                      <span className="text-[10px] font-bold text-primary block">الروشتة والعلاج:</span>
                      <p className="text-foreground text-xs font-medium">{enc.prescriptions}</p>
                    </div>
                  )}

                  {enc.orders && (
                    <div className="bg-amber-500/5 p-2 rounded-xl border border-amber-500/20">
                      <span className="text-[10px] font-bold text-amber-800 block">طلبات التحاليل والأشعة:</span>
                      <p className="text-foreground text-xs">{enc.orders}</p>
                    </div>
                  )}

                  <div className="flex justify-between items-center text-[10px] text-muted-foreground pt-1 border-t border-border/40">
                    <span>موعد المتابعة: <strong className="text-foreground">{enc.followUp}</strong></span>
                    <span className="text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      هوية الكاتب غير موثقة
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* Active Medications */}
        <Section title="Active Prescriptions" id="meds" open={openSection} toggle={setOpenSection} badge={activeMeds.length}>
          {activeMeds.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active prescriptions</p>
          ) : (
            <div className="space-y-2">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {activeMeds.map((med: any) => (
                <div key={med.id} className="bg-background border border-border rounded-xl px-3 py-2.5">
                  <p className="font-semibold text-sm text-foreground">{med.drugName}</p>
                  <p className="text-xs text-muted-foreground">
                    {med.dose} · {med.frequency}
                  </p>
                  {med.prescribedBy && <p className="text-xs text-muted-foreground">{med.prescribedBy}</p>}
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Lab Results */}
        <Section
          title="Lab Trends & Diagnostics"
          id="labs"
          open={openSection}
          toggle={setOpenSection}
          badge={record.labResults.length}
        >
          {record.labResults.length === 0 ? (
            <p className="text-sm text-muted-foreground">No lab reports found</p>
          ) : (
            <div className="space-y-2">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {record.labResults.slice(0, 10).map((lab: any) => (
                <div key={lab.id} className="bg-background border border-border rounded-xl px-3 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm text-foreground">{lab.testName}</p>
                    <p className="text-xs text-muted-foreground">
                      Ref: {lab.referenceRange} {lab.unit}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold ${lab.flag === "abnormal" ? "text-destructive" : "text-foreground"}`}>
                      {lab.valueText}
                    </p>
                    <p className="text-xs text-muted-foreground">{lab.unit}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Diagnoses */}
        <Section title="Diagnoses & Conditions" id="diag" open={openSection} toggle={setOpenSection} badge={record.diagnoses.length}>
          {record.diagnoses.length === 0 ? (
            <p className="text-sm text-muted-foreground">None recorded</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {record.diagnoses.map((d: any) => (
                <span key={d.id} className="bg-muted text-foreground/80 text-xs px-3 py-1.5 rounded-full capitalize">
                  {d.condition} · {d.status}
                </span>
              ))}
            </div>
          )}
        </Section>

        <p className="text-xs text-center text-muted-foreground pt-4 pb-6">
          Verified Medical Profile · Segel (segel-webapp.vercel.app)
        </p>
      </div>
    </div>
  );
}
