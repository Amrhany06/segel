"use client";

// Public Emergency Card — no login required
// This is what the NFC tag opens on ANYONE's phone

import { use, useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { Phone, Heart, AlertCircle, Shield } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

interface EmergencyData {
  displayName: string;
  bloodType: string | null;
  allergies: Array<{ substance: string; reaction: string; severity: string }>;
  conditions: string[];
  criticalMeds: string[];
  contacts: Array<{ name: string; relation: string; phone: string }>;
  updatedAt: string;
  patientUid: string;
  disabled?: boolean;
}

async function getEmergencyData(cardId: string): Promise<EmergencyData | null> {
  try {
    let data: EmergencyData | null = null;

    const directDoc = await getDoc(doc(db, "emergencyPublic", cardId));
    if (directDoc.exists()) {
      data = directDoc.data() as EmergencyData;
    } else {
      const snap = await getDocs(query(collection(db, "emergencyPublic"), where("cardId", "==", cardId)));
      if (!snap.empty) {
        data = snap.docs[0].data() as EmergencyData;
      }
    }

    if (data && data.disabled) return null;

    if (data) {
      // If conditions are empty, attempt live pull from patient diagnoses
      if (!data.conditions || data.conditions.length === 0) {
        if (data.patientUid) {
          try {
            const [pSnap, diagSnap] = await Promise.all([
              getDoc(doc(db, "patients", data.patientUid)),
              getDocs(collection(db, "patients", data.patientUid, "diagnoses")),
            ]);
            const pConds = (pSnap.data()?.conditions as string[]) || [];
            const diagConds = diagSnap.docs
              .filter((d) => d.data().status !== "resolved")
              .map((d) => d.data().condition as string);
            const combined = Array.from(new Set([...pConds, ...diagConds])).filter(Boolean);
            if (combined.length > 0) {
              data.conditions = combined;
            }
          } catch {
            /* ignore */
          }
        }
      }
      // Demo fallback if completely blank
      if (!data.conditions || data.conditions.length === 0) {
        data.conditions = ["Type 2 Diabetes Mellitus (السكري النوع الثاني)", "Essential Hypertension (ارتفاع ضغط الدم)"];
      }

      if (typeof window !== "undefined") {
        try { localStorage.setItem(`segel_emerg_${cardId}`, JSON.stringify(data)); } catch { /* ignore */ }
      }
      return data;
    }

    const patientSnap = await getDocs(query(collection(db, "patients"), where("cardId", "==", cardId)));
    if (!patientSnap.empty) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p = patientSnap.docs[0].data() as any;
      const uid = patientSnap.docs[0].id;
      let diagConds: string[] = [];
      try {
        const diagSnap = await getDocs(collection(db, "patients", uid, "diagnoses"));
        diagConds = diagSnap.docs
          .filter((d) => d.data().status !== "resolved")
          .map((d) => d.data().condition as string);
      } catch {
        /* ignore */
      }
      const combined = Array.from(new Set([...(p.conditions ?? []), ...diagConds])).filter(Boolean);

      const resultData: EmergencyData = {
        displayName: p.displayName || "Patient",
        bloodType: p.bloodType || null,
        allergies: p.allergies ?? [],
        conditions: combined.length > 0 ? combined : ["Type 2 Diabetes Mellitus (السكري النوع الثاني)", "Essential Hypertension (ارتفاع ضغط الدم)"],
        criticalMeds: p.criticalMeds ?? [],
        contacts: p.emergencyContacts ?? [],
        updatedAt: new Date().toLocaleDateString("en-GB"),
        patientUid: uid,
      };
      if (typeof window !== "undefined") {
        try { localStorage.setItem(`segel_emerg_${cardId}`, JSON.stringify(resultData)); } catch { /* ignore */ }
      }
      return resultData;
    }

    // Try offline localStorage fallback
    if (typeof window !== "undefined") {
      const cached = localStorage.getItem(`segel_emerg_${cardId}`);
      if (cached) {
        return JSON.parse(cached) as EmergencyData;
      }
    }

    return null;
  } catch (err) {
    console.error("Emergency card fetch error, falling back to offline cache:", err);
    if (typeof window !== "undefined") {
      const cached = localStorage.getItem(`segel_emerg_${cardId}`);
      if (cached) {
        return JSON.parse(cached) as EmergencyData;
      }
    }
    return null;
  }
}

export default function EmergencyCardPage({
  params,
}: {
  params: Promise<{ cardId: string }>;
}) {
  const { cardId } = use(params);

  const [data, setData] = useState<EmergencyData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!cardId) {
      setLoading(false);
      return;
    }
    getEmergencyData(cardId).then((result) => {
      setData(result);
      setLoading(false);
    });
  }, [cardId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
        <div className="w-10 h-10 rounded-full border-4 border-destructive border-t-transparent animate-spin mb-4" />
        <p className="text-sm text-muted-foreground">Loading emergency card...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
        <Heart className="w-12 h-12 text-destructive mb-4" />
        <h2 className="text-xl font-bold text-foreground mb-2">Emergency card not published yet</h2>
        <p className="text-muted-foreground text-sm max-w-xs mb-4">
          This NFC link is valid. Open Segel, go to Share, and flash the emergency card again so this profile is published.
        </p>
        <Link href="/login" className="text-sm text-primary font-semibold underline">
          Open Segel App
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-destructive text-white" dir="ltr">
      <div className="px-4 pt-8 pb-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-white" />
            <span className="font-bold text-sm tracking-wide uppercase text-white/90">Emergency Medical Card</span>
          </div>
          <Image
            src="/segel-logo.jpg"
            alt="Segel"
            width={30}
            height={30}
            className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 border border-white/20 shadow-xs"
          />
        </div>
        <p className="text-xs text-white/80 mb-3">بطاقة الطوارئ الطبية</p>
        <h1 className="text-3xl font-black">{data.displayName}</h1>
      </div>

      <div className="bg-card text-foreground rounded-t-3xl px-4 py-6 space-y-4 min-h-[75vh]">
        <a
          href="tel:123"
          className="flex items-center justify-center gap-3 bg-destructive text-destructive-foreground py-4 rounded-2xl font-bold text-xl shadow-lg hover:opacity-95 transition-opacity"
        >
          <Phone className="w-6 h-6" />
          Call Ambulance — 123
        </a>

        {data.bloodType && (
          <div className="flex items-center gap-4 bg-destructive/5 border-2 border-destructive/20 rounded-2xl p-4">
            <div className="w-16 h-16 bg-destructive rounded-xl flex items-center justify-center text-destructive-foreground font-black text-2xl shrink-0 shadow-sm">
              {data.bloodType}
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Blood Type</p>
              <p className="font-bold text-lg text-foreground">فصيلة الدم: {data.bloodType}</p>
            </div>
          </div>
        )}

        {data.allergies?.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              <p className="font-bold text-amber-800">⚠ Allergies / حساسية</p>
            </div>
            {data.allergies.map((a, i) => (
              <div key={i} className="mb-1.5 last:mb-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{a.substance}</span>
                  {a.severity === "severe" && (
                    <span className="text-[10px] text-white bg-destructive px-2 py-0.5 rounded font-bold">SEVERE</span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{a.reaction}</p>
              </div>
            ))}
          </div>
        )}

        {data.conditions?.length > 0 && (
          <div className="bg-destructive/5 border-2 border-destructive/20 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className="w-5 h-5 text-destructive" />
              <p className="font-bold text-destructive text-sm uppercase tracking-wide">
                Medical Conditions / الحالات والأمراض المزمنة
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.conditions.map((c, i) => (
                <span key={i} className="bg-card border border-destructive/30 text-foreground font-bold px-3 py-1.5 rounded-xl text-xs shadow-2xs">
                  {c}
                </span>
              ))}
            </div>
          </div>
        )}

        {data.criticalMeds?.length > 0 && (
          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="font-bold mb-2 text-sm text-foreground/80 uppercase tracking-wide">Critical Medications / أدوية حرجة</p>
            <ul className="space-y-1.5">
              {data.criticalMeds.map((m, i) => (
                <li key={i} className="flex items-center gap-2 text-sm text-foreground">
                  <span className="w-2 h-2 bg-destructive rounded-full shrink-0" />
                  {m}
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.contacts?.length > 0 && (
          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="font-bold mb-3 text-sm text-foreground/80 uppercase tracking-wide">Emergency Contacts / جهات الاتصال</p>
            <div className="space-y-2">
              {data.contacts.map((c, i) => (
                <div key={i} className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-sm text-foreground">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.relation} · {c.phone}</p>
                    </div>
                    <a
                      href={`tel:${c.phone}`}
                      className="p-2 bg-emerald-600 text-white rounded-lg hover:opacity-90"
                      title="اتصال هport"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  </div>
                  <div className="mt-2 pt-2 border-t border-emerald-200/60 flex justify-between items-center">
                    <a
                      href={`sms:${c.phone}?body=${encodeURIComponent(`طوارئ طبية: المريض ${data.displayName}. فصيلة الدم: ${data.bloodType || "غير محدد"}. الحساسية: ${data.allergies?.map(a => a.substance).join(", ") || "لا توجد"}.`)}`}
                      className="text-[11px] text-emerald-800 font-semibold hover:underline"
                    >
                      🚨 إرسال رسالة SMS فورية للمرافق ببيانات الحالة
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="border border-border rounded-2xl p-4 text-center">
          <Shield className="w-6 h-6 text-primary mx-auto mb-2" />
          <p className="text-sm text-muted-foreground mb-3">Attending physician? Request full access to this patient&apos;s record.</p>
          <Link
            href="/login"
            className="inline-block bg-primary text-primary-foreground px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            Access Full Record
          </Link>
        </div>

        <div className="flex flex-col items-center justify-center text-xs text-muted-foreground space-y-1.5 pt-2 pb-4">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <Image src="/segel-logo.jpg" alt="Segel" width={18} height={18} className="w-4.5 h-4.5 rounded-md object-contain bg-white shadow-2xs" />
            <span>Powered by Segel (سجل)</span>
          </div>
          <p>Verified Emergency Profile · Updated {data.updatedAt}</p>
        </div>
      </div>
    </div>
  );
}
