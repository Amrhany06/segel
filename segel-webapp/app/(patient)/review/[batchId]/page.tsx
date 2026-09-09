"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { collection, addDoc, doc, updateDoc, increment, serverTimestamp } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { ChevronRight, AlertCircle, CheckCircle2 } from "lucide-react";
import type { ExtractionResult } from "@/lib/types";

function ConfidenceBadge({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  if (confidence >= 0.6)
    return <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">{pct}%</span>;
  return <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">⚠ {pct}%</span>;
}

interface MergedBatchResult {
  merged: ExtractionResult;
  items: ExtractionResult[];
}

interface EnrichedMedication {
  drug_name: string;
  generic_name_guess: string;
  dose: string;
  frequency: string;
  route: string;
  course_length_days: number | null;
  confidence: number;
  prescribedBy?: string | null;
}

function mergeBatch(batch: unknown): MergedBatchResult | null {
  if (!Array.isArray(batch) || batch.length === 0) return null;
  const results = batch
    .map((p: { extractionResult?: ExtractionResult }) => p.extractionResult)
    .filter((r): r is ExtractionResult => !!r);
  if (results.length === 0) return null;

  const first = results[0];

  // Enrich medications, labs, diagnoses with their source doctor
  const allMeds: EnrichedMedication[] = results.flatMap((r) =>
    (r.medications ?? []).map((m) => ({
      ...m,
      prescribedBy: r.issuer?.doctor_name ?? null,
    }))
  );

  const allLabs = results.flatMap((r) => r.lab_results ?? []);
  const allDiags = results.flatMap((r) => r.diagnosis_mentions ?? []);
  const allScans = results.flatMap((r) => r.scan_findings ?? []);
  const allIllegible = results.flatMap((r) => r.illegible_regions ?? []);
  const minConfidence = Math.min(...results.map((r) => r.overall_confidence ?? 1));

  const merged: ExtractionResult = {
    ...first,
    overall_confidence: minConfidence,
    medications: allMeds as unknown as typeof first.medications,
    lab_results: allLabs,
    diagnosis_mentions: allDiags,
    scan_findings: allScans,
    illegible_regions: allIllegible,
  };

  return { merged, items: results };
}

export default function ReviewPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { t } = useLang();
  const router = useRouter();
  const { batchId } = use(params);

  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [batchItems, setBatchItems] = useState<ExtractionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState("");

  useEffect(() => {
    if (!batchId) return;
    
    // Read the exact batch written during capture
    const raw = sessionStorage.getItem(`segel_batch_${batchId}`);

    if (!raw) {
      setExtraction(null);
      setBatchItems([]);
      setLoading(false);
      return;
    }

    try {
      const mergedRes = mergeBatch(JSON.parse(raw));
      if (mergedRes) {
        setExtraction(mergedRes.merged);
        setBatchItems(mergedRes.items);
      } else {
        setExtraction(null);
        setBatchItems([]);
      }
    } catch (e) {
      console.error("Failed to parse batch JSON:", e);
      setExtraction(null);
      setBatchItems([]);
    }
    setLoading(false);
  }, [batchId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!extraction) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
        <p className="text-4xl mb-4">❌</p>
        <h2 className="text-xl font-bold text-foreground mb-2">No Document Data Found</h2>
        <p className="text-muted-foreground text-sm mb-6">Please take or upload a new photo of your document.</p>
        <button onClick={() => router.push("/capture")} className="bg-primary text-primary-foreground px-6 py-3 rounded-xl font-semibold">
          Take Photo
        </button>
      </div>
    );
  }

  // Build list of low-confidence fields that need confirmation
  const lowConfidenceMeds = (extraction.medications ?? []).filter(m => m.confidence < 0.6);
  const lowConfidenceDiags = (extraction.diagnosis_mentions ?? []).filter(d => d.confidence < 0.6);
  const allLowConfirmed =
    lowConfidenceMeds.every(m => confirmed[`med_${m.drug_name}`]) &&
    lowConfidenceDiags.every(d => confirmed[`diag_${d.condition}`]);

  const handleCommit = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setCommitting(true);
    setCommitError("");
    try {
      const patientRef = doc(db, "patients", uid);

      // Save each extraction as its own document to preserve multiple doctors & prescriptions
      const itemsToSave = batchItems.length > 0 ? batchItems : [extraction];

      for (const item of itemsToSave) {
        // 1. Save the raw document record
        const docRef = await addDoc(collection(db, "patients", uid, "documents"), {
          type: item.document_type || "prescription",
          documentDate: item.document_date ?? null,
          issuer: {
            doctorName: item.issuer?.doctor_name ?? null,
            facility: item.issuer?.facility ?? null,
          },
          sourcePhotoPath: "",
          uploadedByRole: "patient",
          uploadedByUid: uid,
          uploadedAt: serverTimestamp(),
          extractionConfidence: item.overall_confidence,
          rawExtractionJson: JSON.stringify(item),
          reviewed: true,
          correctedFields: [],
        });

        // 2. Save prescriptions for this document with this doctor
        for (const med of item.medications ?? []) {
          await addDoc(collection(db, "patients", uid, "prescriptions"), {
            drugName: med.drug_name,
            genericName: med.generic_name_guess,
            drugClass: "",
            dose: med.dose,
            frequency: med.frequency,
            route: med.route,
            prescribedBy: item.issuer?.doctor_name ?? null,
            startDate: item.document_date ?? null,
            courseLengthDays: med.course_length_days ?? null,
            status: "Active",
            statusSetBy: "extraction",
            sourceDocumentId: docRef.id,
            confidence: med.confidence,
          });
        }

        // 3. Save diagnoses for this document
        for (const diag of item.diagnosis_mentions ?? []) {
          await addDoc(collection(db, "patients", uid, "diagnoses"), {
            condition: diag.condition,
            conditionNormalized: diag.condition.toLowerCase(),
            diagnosedBy: item.issuer?.doctor_name ?? null,
            diagnosedDate: item.document_date ?? null,
            status: diag.status_guess === "unknown" ? "active" : diag.status_guess,
            sourceDocumentId: docRef.id,
            confidence: diag.confidence,
          });
        }

        // 4. Save lab results for this document
        for (const lab of item.lab_results ?? []) {
          await addDoc(collection(db, "patients", uid, "labResults"), {
            testName: lab.test_name,
            testCode: lab.test_name.toLowerCase().replace(/\s+/g, "_"),
            date: item.document_date ?? null,
            orderedBy: item.issuer?.doctor_name ?? null,
            value: parseFloat(lab.value) || null,
            valueText: lab.value,
            unit: lab.unit,
            referenceRange: lab.reference_range,
            flag: lab.flag,
            sourceDocumentId: docRef.id,
            confidence: lab.confidence,
          });
        }
      }

      // 5. Bump record version
      await updateDoc(patientRef, { recordVersion: increment(1) });

      // 6. Clean up sessionStorage so next upload is clean
      if (batchId) sessionStorage.removeItem(`segel_batch_${batchId}`);

      router.push("/timeline");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      setCommitError(err.message ?? "Failed to save. Please try again.");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 pt-12 pb-4 bg-card border-b border-border sticky top-0 z-10">
        <button onClick={() => router.back()} className="text-muted-foreground"><ChevronRight className="w-6 h-6" /></button>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-foreground">{t("review_title")}</h1>
          <p className="text-xs text-muted-foreground capitalize">{extraction.document_type.replace("_", " ")} · {extraction.document_date ?? "Unknown date"}</p>
        </div>
        <ConfidenceBadge confidence={extraction.overall_confidence} />
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Issuer / Doctors */}
        {batchItems.length > 1 ? (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border space-y-2">
            <p className="text-xs text-muted-foreground font-semibold">
              Detected Doctors ({batchItems.length} documents)
            </p>
            {batchItems.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between py-1.5 border-b border-border/50 last:border-0 text-xs"
              >
                <div>
                  <p className="font-semibold text-foreground">
                    {item.issuer?.doctor_name || `Doctor ${idx + 1}`}
                  </p>
                  <p className="text-[10px] text-muted-foreground capitalize">
                    {item.document_type?.replace("_", " ") || "Prescription"} · {item.document_date || "Date unknown"}
                  </p>
                </div>
                {item.issuer?.facility && (
                  <span className="text-muted-foreground text-right">{item.issuer.facility}</span>
                )}
              </div>
            ))}
          </div>
        ) : (extraction.issuer?.doctor_name || extraction.issuer?.facility) ? (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border space-y-1.5">
            <p className="text-xs text-muted-foreground mb-1">Doctor & Facility</p>
            {extraction.issuer?.doctor_name && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Doctor</span>
                <span className="text-sm font-medium text-foreground">{extraction.issuer.doctor_name}</span>
              </div>
            )}
            {extraction.issuer?.facility && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Facility</span>
                <span className="text-sm font-medium text-foreground">{extraction.issuer.facility}</span>
              </div>
            )}
          </div>
        ) : null}

        {/* Medications */}
        {(extraction.medications?.length ?? 0) > 0 && (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border">
            <p className="text-xs text-muted-foreground mb-3">Medications ({extraction.medications.length})</p>
            <div className="space-y-3">
              {extraction.medications.map((med, i) => {
                const isLow = med.confidence < 0.6;
                const key = `med_${med.drug_name}`;
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const doctorName = (med as any).prescribedBy;
                return (
                  <div key={i} className={`rounded-xl p-3 border ${isLow ? "border-amber-300 bg-amber-50" : "border-border bg-background"}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-semibold text-sm text-foreground">{med.drug_name}</span>
                      <ConfidenceBadge confidence={med.confidence} />
                    </div>
                    <div className="text-xs text-muted-foreground space-y-0.5">
                      <p>{med.dose} · {med.frequency}{med.route ? ` · ${med.route}` : ""}</p>
                      {med.generic_name_guess && <p>Generic: {med.generic_name_guess}</p>}
                      {med.course_length_days && <p>Duration: {med.course_length_days} days</p>}
                      {doctorName && (
                        <p className="text-primary font-medium pt-0.5">Prescribed by: {doctorName}</p>
                      )}
                    </div>
                    {isLow && !confirmed[key] && (
                      <button onClick={() => setConfirmed(c => ({ ...c, [key]: true }))}
                        className="mt-2 w-full text-amber-700 bg-amber-100 hover:bg-amber-200 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Low confidence — tap to confirm
                      </button>
                    )}
                    {isLow && confirmed[key] && (
                      <p className="mt-1.5 text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Confirmed</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Lab Results */}
        {(extraction.lab_results?.length ?? 0) > 0 && (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border">
            <p className="text-xs text-muted-foreground mb-3">Lab Results ({extraction.lab_results.length})</p>
            <div className="space-y-2">
              {extraction.lab_results.map((lab, i) => (
                <div key={i} className="flex items-center justify-between py-1.5 border-b border-border/50 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-foreground">{lab.test_name}</p>
                    <p className="text-xs text-muted-foreground">Ref: {lab.reference_range}</p>
                  </div>
                  <div className="text-right flex items-center gap-2">
                    <span className={`text-sm font-bold ${lab.flag === "abnormal" ? "text-destructive" : "text-foreground"}`}>{lab.value} {lab.unit}</span>
                    <ConfidenceBadge confidence={lab.confidence} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Diagnoses */}
        {(extraction.diagnosis_mentions?.length ?? 0) > 0 && (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border">
            <p className="text-xs text-muted-foreground mb-3">Mentioned Diagnoses</p>
            <div className="space-y-2">
              {extraction.diagnosis_mentions.map((diag, i) => {
                const isLow = diag.confidence < 0.6;
                const key = `diag_${diag.condition}`;
                return (
                  <div key={i} className={`rounded-xl p-3 border ${isLow ? "border-amber-300 bg-amber-50" : "border-border bg-background"}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">{diag.condition}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground capitalize">{diag.status_guess}</span>
                        <ConfidenceBadge confidence={diag.confidence} />
                      </div>
                    </div>
                    {isLow && !confirmed[key] && (
                      <button onClick={() => setConfirmed(c => ({ ...c, [key]: true }))}
                        className="mt-2 w-full text-amber-700 bg-amber-100 hover:bg-amber-200 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Low confidence — tap to confirm
                      </button>
                    )}
                    {isLow && confirmed[key] && (
                      <p className="mt-1.5 text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Confirmed</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Illegible regions warning */}
        {(extraction.illegible_regions?.length ?? 0) > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
            <p className="text-xs font-semibold text-amber-800 mb-1">⚠ Some regions were illegible</p>
            <ul className="text-xs text-amber-700 list-disc list-inside space-y-0.5">
              {extraction.illegible_regions.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>
        )}

        <div className="h-4" />
      </div>

      {/* Action bar */}
      <div className="px-4 pb-8 pt-3 bg-card border-t border-border space-y-2">
        {!allLowConfirmed && (
          <p className="text-xs text-amber-600 text-center flex items-center justify-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" /> Confirm all highlighted fields first
          </p>
        )}
        {commitError && <p className="text-xs text-destructive text-center">{commitError}</p>}
        <button
          onClick={handleCommit}
          disabled={!allLowConfirmed || committing}
          className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg disabled:opacity-40 transition-opacity hover:bg-primary/90">
          {committing ? t("review_committing") : t("review_commit")}
        </button>
        <button onClick={() => { if (batchId) sessionStorage.removeItem(`segel_batch_${batchId}`); router.push("/timeline"); }}
          className="w-full text-destructive py-2 text-sm hover:opacity-80">
          {t("review_discard")}
        </button>
      </div>
    </div>
  );
}
