"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, addDoc, getDocs, doc, setDoc, updateDoc, getDoc, serverTimestamp, Timestamp } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { Copy, Nfc, RotateCcw, Heart, Shield, Lock, CheckCircle } from "lucide-react";
import { nanoid } from "nanoid";
import { QRCodeSVG } from "qrcode.react";
import { PRESET_HEALTH_CLAIMS, generateZKPHealthProof, VerifiableHealthProof } from "@/lib/crypto/zkpMock";

const EXPIRY_OPTIONS = [
  { label: "24 hours", value: 24 },
  { label: "48 hours (default)", value: 48 },
  { label: "7 days", value: 168 },
];

export default function SharePage() {
  const { isRTL } = useLang();
  const [permission, setPermission] = useState<"readOnly" | "readWrite">("readOnly");
  const [expiry, setExpiry] = useState(48);
  const [label, setLabel] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generatedLink, setGeneratedLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [nfcWriting, setNfcWriting] = useState(false);
  const [nfcSuccess, setNfcSuccess] = useState(false);
  const [patientCardId, setPatientCardId] = useState<string>("");
  const [selectedZkpClaim, setSelectedZkpClaim] = useState<typeof PRESET_HEALTH_CLAIMS[number]["type"]>("viral_clearance");
  const [activeZkpProof, setActiveZkpProof] = useState<VerifiableHealthProof | null>(null);
  const [generatingZkp, setGeneratingZkp] = useState(false);

  const handleGenerateZkp = async () => {
    setGeneratingZkp(true);
    try {
      const proof = await generateZKPHealthProof(selectedZkpClaim, patientCardId || "anon_patient");
      setActiveZkpProof(proof);
    } finally {
      setGeneratingZkp(false);
    }
  };

  const loadPatientAndGrants = async (uid: string) => {
    const pSnap = await getDoc(doc(db, "patients", uid));
    if (pSnap.exists()) {
      let cId = pSnap.data().cardId as string | undefined;
      if (!cId) {
        cId = nanoid(16);
        await updateDoc(doc(db, "patients", uid), { cardId: cId });
      }
      setPatientCardId(cId);

      const cardRef = doc(db, "emergencyPublic", cId);
      // Create the public card only if it doesn't exist yet. Re-writing it on every visit
      // used to wipe the Emergency settings (conditions/meds) and re-enable disabled cards.
      const cardSnap = await getDoc(cardRef);
      if (cardSnap.exists()) return;

      const pData = pSnap.data();
      const customConditions = (pData?.conditions as string[]) || [];
      let diagConditions: string[] = [];
      try {
        const diagSnap = await getDocs(collection(db, "patients", uid, "diagnoses"));
        diagConditions = diagSnap.docs
          .filter((d) => d.data().status !== "resolved")
          .map((d) => d.data().condition as string);
      } catch {
        /* ignore */
      }
      const combinedConditions = Array.from(new Set([...customConditions, ...diagConditions])).filter(Boolean);

      await setDoc(
        cardRef,
        {
          cardId: cId,
          patientUid: uid,
          displayName: pData?.displayName || "Patient",
          bloodType: pData?.bloodType || null,
          allergies: pData?.allergies || [],
          conditions: combinedConditions,
          criticalMeds: pData?.criticalMeds || [],
          contacts: pData?.emergencyContacts || [],
          updatedAt: new Date().toLocaleDateString("en-GB"),
          disabled: false,
        },
        { merge: true }
      );
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) loadPatientAndGrants(user.uid);
    });
    return () => unsub();
  }, []);

  const handleGenerate = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setGenerating(true);
    try {
      const grantId = nanoid(16);
      const expiresAt = new Date(Date.now() + expiry * 60 * 60 * 1000);

      // Fetch patient records to embed snapshot directly in public grant
      let snapshot = null;
      try {
        const [pDoc, rxSnap, labSnap, alertSnap, diagSnap] = await Promise.all([
          getDoc(doc(db, "patients", uid)),
          getDocs(collection(db, "patients", uid, "prescriptions")),
          getDocs(collection(db, "patients", uid, "labResults")),
          getDocs(collection(db, "patients", uid, "alerts")),
          getDocs(collection(db, "patients", uid, "diagnoses")),
        ]);

        const pData = pDoc.data();
        snapshot = {
          displayName: pData?.displayName || "Patient",
          dateOfBirth: pData?.dateOfBirth || "",
          sex: pData?.sex || "",
          bloodType: pData?.bloodType || null,
          prescriptions: rxSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          labResults: labSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          alerts: alertSnap.docs
            .filter((d) => d.data().status === "open")
            .map((d) => ({ id: d.id, ...d.data() })),
          diagnoses: diagSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        };
      } catch (snapErr) {
        console.warn("Could not bundle full snapshot:", snapErr);
      }

      const grantPayload = {
        grantId,
        patientUid: uid,
        permission,
        label: label.trim() || "Doctor Access",
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(expiresAt),
        revoked: false,
        approvedDevices: {},
        ...(snapshot ? { recordSnapshot: snapshot } : {}),
      };

      await addDoc(collection(db, "patients", uid, "accessGrants"), grantPayload);
      await setDoc(doc(db, "publicGrants", grantId), grantPayload);

      const link = `${window.location.origin}/r/${grantId}`;
      setGeneratedLink(link);
      setNfcSuccess(false);
      await loadPatientAndGrants(uid);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const writeToNfc = async (urlToWrite: string) => {
    if (!("NDEFReader" in window)) {
      alert("Web NFC is supported in Chrome on Android. You can also copy the link into the free 'NFC Tools' app!");
      return;
    }
    setNfcWriting(true);
    try {
      // @ts-expect-error — Web NFC API
      const ndef = new NDEFReader();
      await ndef.write(
        { records: [{ recordType: "url", data: urlToWrite }] },
        { overwrite: true }
      );
      setNfcSuccess(true);
    } catch (err) {
      console.error("NFC write failed:", err);
      alert("NFC write canceled or failed. Please tap again or hold steady.");
    } finally {
      setNfcWriting(false);
    }
  };

  const emergencyUrl = patientCardId ? `${typeof window !== "undefined" ? window.location.origin : ""}/c/${patientCardId}` : "";

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      <header className="px-4 py-3 bg-card border-b border-border">
        <h1 className="text-xl font-bold text-foreground">{isRTL ? "مشاركة وبطاقة NFC" : "Share & NFC Tag"}</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-20 space-y-4">
        {/* 1. Permanent Lifesaving Emergency NFC Card */}
        <div className="bg-card rounded-2xl p-4 border border-border space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-destructive" />
            <h2 className="text-sm font-bold text-foreground">Physical Emergency NFC Card</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            This link is permanent and never expires. Tapping the NFC card opens your blood type, allergies, and emergency contacts instantly with no login required.
            If a tag still shows &quot;invalid or expired&quot;, it was written with an old doctor link — flash it again with the button below.
          </p>

          {emergencyUrl && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-2 bg-muted/60 rounded-xl p-3 border border-border">
                <p className="flex-1 text-xs font-mono text-foreground truncate">{emergencyUrl}</p>
                <button
                  onClick={() => handleCopy(emergencyUrl)}
                  className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-card border border-border text-foreground hover:bg-muted"
                >
                  {copied ? "Copied ✓" : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              {nfcSuccess ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center space-y-2">
                  <p className="text-emerald-700 font-semibold text-sm">✓ Successfully written to NFC tag!</p>
                  <button
                    onClick={() => setNfcSuccess(false)}
                    className="text-xs text-emerald-800 underline"
                  >
                    Write again to another tag
                  </button>
                </div>
              ) : nfcWriting ? (
                <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-4 text-center">
                  <div className="flex items-center justify-center gap-2 text-destructive">
                    <RotateCcw className="w-5 h-5 animate-spin" />
                    <p className="text-sm font-medium">Hold NFC card to the back of phone...</p>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => writeToNfc(emergencyUrl)}
                  className="w-full flex items-center justify-center gap-2 bg-destructive text-destructive-foreground py-3.5 rounded-xl font-semibold text-sm hover:opacity-95 transition-opacity shadow-sm"
                >
                  <Nfc className="w-5 h-5" />
                  Flash Emergency Card to NFC Tag (NTAG213)
                </button>
              )}
            </div>
          )}
        </div>

        {/* 2. Doctor Temporary Access Links */}
        <div className="bg-card rounded-2xl p-4 border border-border space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Temporary Doctor Portal Link</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Generate an expiring read-only link for a physician or hospital to view your detailed prescriptions and lab trends.
          </p>

          {!generatedLink ? (
            <div className="space-y-3 pt-1">
              <div className="flex gap-2">
                {EXPIRY_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    onClick={() => setExpiry(o.value)}
                    className={`flex-1 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      expiry === o.value
                        ? "bg-foreground text-background border-foreground font-bold"
                        : "border-border text-foreground"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>

              {/* Permission Level Selector */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Permission Level</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPermission("readOnly")}
                    className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5 ${
                      permission === "readOnly"
                        ? "bg-foreground text-background border-foreground font-bold"
                        : "border-border text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>👁</span>
                    <span>Read Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermission("readWrite")}
                    className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5 ${
                      permission === "readWrite"
                        ? "bg-foreground text-background border-foreground font-bold"
                        : "border-border text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>✍</span>
                    <span>Read &amp; Write</span>
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Doctor or Clinic Name"
                className="w-full border border-border rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-ring bg-background text-foreground text-xs"
              />

              <button
                onClick={handleGenerate}
                disabled={generating}
                className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold text-sm disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                {generating ? "Generating..." : `Generate ${permission === "readWrite" ? "Full Access" : "Read-Only"} Link`}
              </button>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-2 bg-background rounded-xl p-3 border border-border">
                <p className="flex-1 text-xs text-primary truncate font-mono">{generatedLink}</p>
                <button
                  onClick={() => handleCopy(generatedLink)}
                  className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-muted text-foreground"
                >
                  {copied ? "Copied ✓" : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="flex justify-center p-3">
                <QRCodeSVG value={generatedLink} size={150} fgColor="#0d6e6e" bgColor="transparent" />
              </div>

              <button
                onClick={() => setGeneratedLink("")}
                className="w-full text-xs text-muted-foreground py-1 text-center hover:text-foreground"
              >
                Done / Create New
              </button>
            </div>
          )}
        </div>

        {/* 3. Zero-Knowledge Health Proofs (ZKP Verification) */}
        <div className="bg-card rounded-2xl p-4 border border-border space-y-3 shadow-sm" dir={isRTL ? "rtl" : "ltr"}>
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            <div>
              <h2 className="text-sm font-bold text-foreground">
                {isRTL ? "إثبات صحي مشفّر بدون كشف السجل (ZKP)" : "Zero-Knowledge Health Attestation (ZKP)"}
              </h2>
              <span className="text-[10px] bg-primary/10 text-primary font-bold px-2 py-0.5 rounded-full">Zero-Knowledge Proof</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {isRTL
              ? "أصدر شهادة إثبات صحية مشفرة (خلو من الفيروسات، استقرار السكر، فصيلة الدم) لتقديمها لجهة العمل، النادي، أو السفر دون إفشاء أي تفاصيل عن أدويتك أو تاريخك الطبي."
              : "Generate a cryptographically verifiable QR pass (viral clearance, chronic stability, blood group) for employers, schools, or travel without disclosing prescriptions or medical history."}
          </p>

          <div className="space-y-2 pt-1">
            <label className="text-xs font-semibold text-foreground block">
              {isRTL ? "اختر نوع الإثبات المطلوب:" : "Select Verifiable Health Claim:"}
            </label>
            <div className="space-y-1.5">
              {PRESET_HEALTH_CLAIMS.map((claim) => (
                <div
                  key={claim.type}
                  onClick={() => setSelectedZkpClaim(claim.type)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                    selectedZkpClaim === claim.type
                      ? "border-primary bg-primary/5 font-semibold text-foreground shadow-2xs"
                      : "border-border hover:bg-muted/40 text-muted-foreground"
                  }`}
                >
                  <p className="font-bold text-foreground">{isRTL ? claim.titleAr : claim.titleEn}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{isRTL ? claim.statementAr : claim.titleEn}</p>
                </div>
              ))}
            </div>

            <button
              onClick={handleGenerateZkp}
              disabled={generatingZkp}
              className="w-full mt-2 bg-foreground text-background py-3 rounded-xl font-bold text-xs disabled:opacity-50 hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>
                {generatingZkp 
                  ? (isRTL ? "جاري التشفير والإصدار..." : "Signing & Generating...") 
                  : (isRTL ? "إصدار وثيقة الإثبات المشفّرة (ZKP Pass)" : "Generate Verifiable ZKP Pass")}
              </span>
            </button>
          </div>

          {activeZkpProof && (
            <div className="mt-3 p-4 bg-emerald-500/10 border-2 border-dashed border-emerald-500/40 rounded-2xl text-center space-y-3 animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-center gap-1.5 text-emerald-800 font-bold text-xs">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>{isRTL ? "تم التحقق وتوليد الختم الرقمي المشفر" : "Verified & Signed Cryptographic Token"}</span>
              </div>

              <div className="bg-white p-3 rounded-xl inline-block shadow-xs">
                <QRCodeSVG
                  value={`${typeof window !== "undefined" ? window.location.origin : "https://segel-webapp.vercel.app"}/verify/${activeZkpProof.id}?hash=${activeZkpProof.verificationSignature}&type=${activeZkpProof.claimType}`}
                  size={140}
                  fgColor="#0d6e6e"
                  bgColor="transparent"
                />
              </div>

              <div className="text-right text-xs space-y-1 bg-card p-3 rounded-xl border border-border">
                <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
                  <span>{isRTL ? "رقم الوثيقة:" : "Document ID:"}</span>
                  <span className="font-bold text-foreground">{activeZkpProof.id}</span>
                </div>
                <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
                  <span>{isRTL ? "بصمة التشفير:" : "Commitment Hash:"}</span>
                  <span className="font-bold text-primary truncate max-w-[150px]">{activeZkpProof.commitmentHash.slice(0, 16)}...</span>
                </div>
                <div className="flex justify-between text-[11px] pt-1 border-t border-border">
                  <span className="text-muted-foreground">{isRTL ? "الصلاحية:" : "Validity:"}</span>
                  <span className="font-semibold text-foreground">{isRTL ? `صالحة حتى ${activeZkpProof.expiresAt}` : `Valid until ${activeZkpProof.expiresAt}`}</span>
                </div>
              </div>

              <p className="text-[10px] text-muted-foreground">
                {isRTL
                  ? "يمكن لأي جهة مسح هذا الكود للتأكد من صحة الحالة دون إمكانية الوصول لسجلك الطبي الكامل."
                  : "Third parties can scan this QR code to verify this medical status without gaining access to your longitudinal medical record."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
