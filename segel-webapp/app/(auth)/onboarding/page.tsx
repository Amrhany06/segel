"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { auth, db } from "@/lib/firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { hashNationalId, last4 } from "@/lib/auth/hashId";
import { nanoid } from "nanoid";

type Step = "nationalId" | "name" | "bloodType";

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const GOVERNORATES: Record<string, string> = {
  "01": "Cairo", "02": "Alexandria", "03": "Port Said", "04": "Suez",
  "11": "Damietta", "12": "Dakahlia", "13": "Sharkia", "14": "Qalyubia",
  "15": "Kafr El Sheikh", "16": "Gharbia", "17": "Menofia", "18": "Beheira",
  "19": "Ismailia", "21": "Giza", "22": "Beni Suef", "23": "Faiyum",
  "24": "Minya", "25": "Asyut", "26": "Sohag", "27": "Qena",
  "28": "Aswan", "29": "Luxor", "31": "Red Sea", "32": "New Valley",
  "33": "Matrouh", "34": "North Sinai", "35": "South Sinai", "88": "Abroad",
};

function parseNationalId(id: string) {
  if (id.length !== 14) return { valid: false };
  const century = id[0];
  if (century !== "2" && century !== "3") return { valid: false };
  const year = (century === "2" ? "19" : "20") + id.slice(1, 3);
  const month = id.slice(3, 5);
  const day = id.slice(5, 7);
  const govCode = id.slice(7, 9);
  const seq = parseInt(id.slice(9, 13));
  const monthNum = parseInt(month);
  const dayNum = parseInt(day);
  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return { valid: false };
  return {
    valid: true,
    dob: `${year}-${month}-${day}`,
    sex: seq % 2 === 0 ? "female" : "male" as "male" | "female",
    governorateCode: govCode,
    governorateName: GOVERNORATES[govCode] ?? govCode,
  };
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("nationalId");
  const [nationalId, setNationalId] = useState("");
  const [name, setName] = useState("");
  const [bloodType, setBloodType] = useState("");
  const [parsed, setParsed] = useState<ReturnType<typeof parseNationalId> | null>(null);
  const [idError, setIdError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleIdSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = parseNationalId(nationalId);
    if (!result.valid) {
      setIdError("Invalid National ID — check all 14 digits");
      return;
    }
    setIdError("");
    setParsed(result);
    setStep("name");
  };

  const handleComplete = async (skipBloodType = false) => {
    if (!parsed || !parsed.valid) return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    setSaving(true);
    try {
      const idHash = await hashNationalId(nationalId);
      const cardId = nanoid(16); // unique NFC card ID

      await setDoc(doc(db, "patients", uid), {
        displayName: name.trim(),
        nationalIdHash: idHash,
        nationalIdLast4: last4(nationalId),
        dateOfBirth: parsed.dob,
        sex: parsed.sex,
        governorateCode: parsed.governorateCode,
        bloodType: skipBloodType ? null : (bloodType || null),
        allergies: [],
        emergencyContacts: [],
        cardId,
        emergency: {
          enabled: false,
          showBloodType: true,
          showAllergies: true,
          showConditions: true,
          showCriticalMeds: true,
          showContacts: true,
          conditionIds: [],
          criticalPrescriptionIds: [],
        },
        viewers: {},
        writers: {},
        recordVersion: 1,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, "emergencyPublic", cardId), {
        cardId,
        patientUid: uid,
        displayName: name.trim(),
        bloodType: skipBloodType ? null : (bloodType || null),
        allergies: [],
        conditions: [],
        criticalMeds: [],
        contacts: [],
        updatedAt: new Date().toLocaleDateString("en-GB"),
        disabled: false,
      });

      // Signal AuthGuard that onboarding is done (bypasses Firestore sync race)
      if (typeof window !== "undefined") {
        sessionStorage.setItem("segel_onboarded", uid);
      }

      router.push("/timeline");
    } catch (err) {
      console.error("Failed to save patient:", err);
      alert("Failed to save your profile. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-card max-w-md mx-auto px-6 py-12">
      {/* Logo */}
      <div className="mb-8 flex items-center gap-3">
        <Image
          src="/segel-logo.jpg"
          alt="Segel"
          width={40}
          height={40}
          priority
          className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 border border-border shadow-xs"
        />
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-primary">Segel</span>
          <span className="text-lg font-bold text-muted-foreground">سجل</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="flex gap-2 mb-8">
        {(["nationalId", "name", "bloodType"] as Step[]).map((s, i) => {
          const stepIndex = ["nationalId", "name", "bloodType"].indexOf(step);
          const thisIndex = i;
          return (
            <div
              key={s}
              className={`h-1.5 flex-1 rounded-full transition-colors ${thisIndex <= stepIndex ? "bg-primary" : "bg-border"}`}
            />
          );
        })}
      </div>

      {step === "nationalId" && (
        <>
          <h1 className="text-2xl font-bold mb-1 text-foreground">National ID</h1>
          <p className="text-muted-foreground mb-6 text-sm">Used only to link your record — never stored</p>
          <form onSubmit={handleIdSubmit} className="space-y-4">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value.replace(/\D/g, "").slice(0, 14))}
              placeholder="XXXXXXXXXXXXXX"
              className="w-full border border-border rounded-xl px-4 py-4 text-center text-xl tracking-widest outline-none focus:ring-2 focus:ring-ring bg-card text-foreground"
            />
            {idError && <p className="text-destructive text-xs text-center">{idError}</p>}
            <button type="submit" className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg hover:bg-primary/90 transition-colors">
              Continue
            </button>
          </form>
        </>
      )}

      {step === "name" && parsed && parsed.valid && (
        <>
          <h1 className="text-2xl font-bold mb-1 text-foreground">What&apos;s your name?</h1>

          {/* Auto-filled from ID */}
          <div className="bg-secondary rounded-xl p-4 mb-6 text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date of birth</span>
              <span className="font-medium text-foreground">{parsed.dob}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sex</span>
              <span className="font-medium text-foreground capitalize">{parsed.sex}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Governorate</span>
              <span className="font-medium text-foreground">{parsed.governorateCode && GOVERNORATES[parsed.governorateCode] ? GOVERNORATES[parsed.governorateCode] : parsed.governorateCode ?? ""}</span>
            </div>
          </div>

          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full border border-border rounded-xl px-4 py-4 outline-none focus:ring-2 focus:ring-ring mb-4 bg-card text-foreground"
          />
          <button
            onClick={() => name.trim() && setStep("bloodType")}
            className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg hover:bg-primary/90 transition-colors"
          >
            Continue
          </button>
        </>
      )}

      {step === "bloodType" && (
        <>
          <h1 className="text-2xl font-bold mb-1 text-foreground">Blood Type</h1>
          <p className="text-muted-foreground mb-6 text-sm">You can skip and add this later</p>
          <div className="grid grid-cols-4 gap-3 mb-6">
            {BLOOD_TYPES.map((bt) => (
              <button
                key={bt}
                onClick={() => setBloodType(bt)}
                className={`py-4 rounded-xl font-bold text-lg border-2 transition-colors ${bloodType === bt ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
              >
                {bt}
              </button>
            ))}
          </div>
          <button
            onClick={() => handleComplete(false)}
            disabled={saving}
            className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg mb-3 disabled:opacity-50 hover:bg-primary/90 transition-colors"
          >
            {saving ? "Saving..." : "Finish Setup"}
          </button>
          <button
            onClick={() => handleComplete(true)}
            disabled={saving}
            className="w-full text-muted-foreground py-3 text-sm"
          >
            Skip for now
          </button>
        </>
      )}
    </div>
  );
}
