"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { collection, doc, writeBatch, increment, serverTimestamp } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { ChevronRight, AlertCircle, CheckCircle2, Pencil, Trash2, Check } from "lucide-react";
import { normalizeExtraction } from "@/lib/ai/normalize";
import type { ExtractionResult, ExtractedMedication } from "@/lib/types";

const LOW = 0.6;

function ConfidenceBadge({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  if (confidence >= LOW)
    return <span className="shrink-0 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">{pct}%</span>;
  return <span className="shrink-0 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">⚠ {pct}%</span>;
}

function loadBatch(batchId: string): ExtractionResult[] {
  const raw = sessionStorage.getItem(`segel_batch_${batchId}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p: { extractionResult?: unknown }) => p?.extractionResult)
      .filter(Boolean)
      .map((r: unknown) => normalizeExtraction(r));
  } catch (e) {
    console.error("Failed to parse batch JSON:", e);
    return [];
  }
}

const label = (t?: string | null) => (t || "document").replace(/_/g, " ");

export default function ReviewPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { t } = useLang();
  const router = useRouter();
  const { batchId } = use(params);

  const [items, setItems] = useState<ExtractionResult[] | null>(null);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [edited, setEdited] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState("");

  useEffect(() => {
    // sessionStorage only exists in the browser, so this has to run after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(batchId ? loadBatch(batchId) : []);
  }, [batchId]);

  if (items === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (items.length === 0) {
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

  // ── mutations ──────────────────────────────────────────────────────────────
  const updateItem = (i: number, fn: (r: ExtractionResult) => ExtractionResult) =>
    setItems((prev) => (prev ? prev.map((r, idx) => (idx === i ? fn(r) : r)) : prev));

  const updateMed = (i: number, j: number, field: keyof ExtractedMedication, value: string) => {
    updateItem(i, (r) => ({
      ...r,
      medications: r.medications.map((m, k) =>
        k === j
          ? { ...m, [field]: field === "course_length_days" ? (value ? Math.max(0, parseInt(value, 10)) || null : null) : value }
          : m
      ),
    }));
    setEdited((e) => ({ ...e, [`med_${i}_${j}`]: true }));
    setConfirmed((c) => ({ ...c, [`med_${i}_${j}`]: true }));
  };

  const removeAt = <K extends "medications" | "lab_results" | "diagnosis_mentions">(i: number, key: K, j: number) => {
    updateItem(i, (r) => ({ ...r, [key]: (r[key] as unknown[]).filter((_, k) => k !== j) }));
    // indices shift after removal; reset per-item flags for that list
    const prefix = key === "medications" ? `med_${i}_` : key === "diagnosis_mentions" ? `diag_${i}_` : `lab_${i}_`;
    const strip = (o: Record<string, boolean>) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(prefix)));
    setConfirmed(strip);
    setEdited(strip);
    setEditing(null);
  };

  // ── derived ───────────────────────────────────────────────────────────────
  const meds = items.flatMap((r, i) => r.medications.map((m, j) => ({ m, i, j, doctor: r.issuer.doctor_name })));
  const labs = items.flatMap((r, i) => r.lab_results.map((l, j) => ({ l, i, j })));
  const diags = items.flatMap((r, i) => r.diagnosis_mentions.map((d, j) => ({ d, i, j })));
  const illegible = items.flatMap((r) => r.illegible_regions);
  const overall = Math.min(...items.map((r) => r.overall_confidence));
  const totalFound = meds.length + labs.length + diags.length;

  const pendingConfirm =
    meds.filter(({ m, i, j }) => m.confidence < LOW && !confirmed[`med_${i}_${j}`]).length +
    diags.filter(({ d, i, j }) => d.confidence < LOW && !confirmed[`diag_${i}_${j}`]).length;

  const handleCommit = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setCommitError("You are signed out. Please sign in again.");
      return;
    }
    setCommitting(true);
    setCommitError("");
    try {
      // One atomic batch: either everything is saved or nothing is.
      const batch = writeBatch(db);
      items.forEach((item, i) => {
        const docRef = doc(collection(db, "patients", uid, "documents"));
        const correctedFields = Object.keys(edited).filter((k) => k.startsWith(`med_${i}_`));
        batch.set(docRef, {
          type: item.document_type || "other",
          documentDate: item.document_date ?? null,
          issuer: { doctorName: item.issuer.doctor_name, facility: item.issuer.facility },
          sourcePhotoPath: "",
          uploadedByRole: "patient",
          uploadedByUid: uid,
          uploadedAt: serverTimestamp(),
          extractionConfidence: item.overall_confidence,
          rawExtractionJson: JSON.stringify(item),
          reviewed: true,
          correctedFields,
        });

        for (const med of item.medications) {
          if (!med.drug_name.trim()) continue;
          batch.set(doc(collection(db, "patients", uid, "prescriptions")), {
            drugName: med.drug_name.trim(),
            genericName: med.generic_name_guess,
            drugClass: "",
            dose: med.dose,
            frequency: med.frequency,
            route: med.route,
            prescribedBy: item.issuer.doctor_name,
            startDate: item.document_date ?? null,
            courseLengthDays: med.course_length_days ?? null,
            status: "Active",
            statusSetBy: "extraction",
            sourceDocumentId: docRef.id,
            confidence: med.confidence,
          });
        }

        for (const diag of item.diagnosis_mentions) {
          batch.set(doc(collection(db, "patients", uid, "diagnoses")), {
            condition: diag.condition,
            conditionNormalized: diag.condition.toLowerCase().trim(),
            diagnosedBy: item.issuer.doctor_name,
            diagnosedDate: item.document_date ?? null,
            status: diag.status_guess === "unknown" ? "active" : diag.status_guess,
            sourceDocumentId: docRef.id,
            confidence: diag.confidence,
          });
        }

        for (const lab of item.lab_results) {
          const numeric = parseFloat(lab.value.replace(",", "."));
          batch.set(doc(collection(db, "patients", uid, "labResults")), {
            testName: lab.test_name,
            testCode: lab.test_name.toLowerCase().trim().replace(/\s+/g, "_"),
            date: item.document_date ?? null,
            orderedBy: item.issuer.doctor_name,
            value: Number.isFinite(numeric) ? numeric : null,
            valueText: lab.value,
            unit: lab.unit,
            referenceRange: lab.reference_range,
            flag: lab.flag,
            sourceDocumentId: docRef.id,
            confidence: lab.confidence,
          });
        }
      });
      batch.set(doc(db, "patients", uid), { recordVersion: increment(1) }, { merge: true });
      await batch.commit();

      if (batchId) sessionStorage.removeItem(`segel_batch_${batchId}`);
      router.push("/timeline");
    } catch (err: unknown) {
      setCommitError(err instanceof Error ? err.message : "Failed to save. Please try again.");
      setCommitting(false);
    }
  };

  const first = items[0];
  const inputCls =
    "w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40";

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 pt-12 pb-4 bg-card border-b border-border sticky top-0 z-10">
        <button onClick={() => router.back()} className="text-muted-foreground" aria-label="Back">
          <ChevronRight className="w-6 h-6" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold text-foreground">{t("review_title")}</h1>
          <p className="text-xs text-muted-foreground capitalize truncate">
            {items.length > 1 ? `${items.length} documents` : `${label(first.document_type)} · ${first.document_date ?? "Unknown date"}`}
          </p>
        </div>
        <ConfidenceBadge confidence={overall} />
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Issuers */}
        {items.some((r) => r.issuer.doctor_name || r.issuer.facility) || items.length > 1 ? (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border space-y-2">
            <p className="text-xs text-muted-foreground font-semibold">
              {items.length > 1 ? `Detected Doctors (${items.length} documents)` : "Doctor & Facility"}
            </p>
            {items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 py-1.5 border-b border-border/50 last:border-0 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate">{item.issuer.doctor_name || `Doctor ${idx + 1}`}</p>
                  <p className="text-[10px] text-muted-foreground capitalize">
                    {label(item.document_type)} · {item.document_date || "Date unknown"}
                  </p>
                </div>
                {item.issuer.facility && <span className="text-muted-foreground text-right truncate">{item.issuer.facility}</span>}
              </div>
            ))}
          </div>
        ) : null}

        {totalFound === 0 && (
          <div className="bg-card rounded-2xl px-4 py-6 border border-border text-center">
            <p className="text-sm font-semibold text-foreground mb-1">Nothing could be read from this photo</p>
            <p className="text-xs text-muted-foreground mb-4">Try retaking it closer, flat, and in good light.</p>
            <button onClick={() => router.push("/capture")} className="bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold">
              Retake Photo
            </button>
          </div>
        )}

        {/* Medications */}
        {meds.length > 0 && (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border">
            <p className="text-xs text-muted-foreground mb-3">Medications ({meds.length}) · tap ✎ to correct</p>
            <div className="space-y-3">
              {meds.map(({ m, i, j, doctor }) => {
                const key = `med_${i}_${j}`;
                const isLow = m.confidence < LOW;
                const isEditing = editing === key;
                return (
                  <div key={key} className={`rounded-xl p-3 border ${isLow && !confirmed[key] ? "border-amber-300 bg-amber-50" : "border-border bg-background"}`}>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      {isEditing ? (
                        <input
                          autoFocus
                          className={inputCls + " font-semibold"}
                          value={m.drug_name}
                          onChange={(e) => updateMed(i, j, "drug_name", e.target.value)}
                          placeholder="Drug name"
                        />
                      ) : (
                        <span className="font-semibold text-sm text-foreground break-words min-w-0">{m.drug_name}</span>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        {edited[key] ? (
                          <span className="text-xs text-primary bg-primary/10 px-2 py-0.5 rounded-full">edited</span>
                        ) : (
                          <ConfidenceBadge confidence={m.confidence} />
                        )}
                        <button
                          onClick={() => setEditing(isEditing ? null : key)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"
                          aria-label={isEditing ? "Done editing" : "Edit medication"}
                        >
                          {isEditing ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => removeAt(i, "medications", j)}
                          className="p-1.5 rounded-lg text-destructive/80 hover:bg-destructive/10"
                          aria-label="Remove medication"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {isEditing ? (
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        <input className={inputCls} value={m.dose} onChange={(e) => updateMed(i, j, "dose", e.target.value)} placeholder="Dose (e.g. 500mg)" />
                        <input className={inputCls} value={m.frequency} onChange={(e) => updateMed(i, j, "frequency", e.target.value)} placeholder="Frequency (e.g. 1x3)" />
                        <input className={inputCls} value={m.route} onChange={(e) => updateMed(i, j, "route", e.target.value)} placeholder="Route (e.g. oral)" />
                        <input
                          className={inputCls}
                          inputMode="numeric"
                          value={m.course_length_days ?? ""}
                          onChange={(e) => updateMed(i, j, "course_length_days", e.target.value.replace(/\D/g, ""))}
                          placeholder="Days"
                        />
                        <input
                          className={inputCls + " col-span-2"}
                          value={m.generic_name_guess}
                          onChange={(e) => updateMed(i, j, "generic_name_guess", e.target.value)}
                          placeholder="Generic name"
                        />
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground space-y-0.5">
                        <p>{[m.dose, m.frequency, m.route].filter(Boolean).join(" · ") || "No dose details"}</p>
                        {m.generic_name_guess && <p>Generic: {m.generic_name_guess}</p>}
                        {m.course_length_days && <p>Duration: {m.course_length_days} days</p>}
                        {doctor && <p className="text-primary font-medium pt-0.5">Prescribed by: {doctor}</p>}
                      </div>
                    )}
                    {isLow && !confirmed[key] && !isEditing && (
                      <button
                        onClick={() => setConfirmed((c) => ({ ...c, [key]: true }))}
                        className="mt-2 w-full text-amber-700 bg-amber-100 hover:bg-amber-200 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1"
                      >
                        <AlertCircle className="w-3.5 h-3.5" /> Low confidence — tap to confirm, or ✎ to correct
                      </button>
                    )}
                    {isLow && confirmed[key] && !edited[key] && (
                      <p className="mt-1.5 text-xs text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Lab Results */}
        {labs.length > 0 && (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border">
            <p className="text-xs text-muted-foreground mb-3">Lab Results ({labs.length})</p>
            <div className="space-y-2">
              {labs.map(({ l, i, j }) => (
                <div key={`lab_${i}_${j}`} className="flex items-center justify-between gap-2 py-1.5 border-b border-border/50 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground break-words">{l.test_name}</p>
                    {l.reference_range && <p className="text-xs text-muted-foreground">Ref: {l.reference_range}</p>}
                  </div>
                  <div className="text-right flex items-center gap-2 shrink-0">
                    <span className={`text-sm font-bold ${l.flag === "abnormal" ? "text-destructive" : "text-foreground"}`}>
                      {l.value} {l.unit}
                    </span>
                    <ConfidenceBadge confidence={l.confidence} />
                    <button
                      onClick={() => removeAt(i, "lab_results", j)}
                      className="p-1 rounded-lg text-destructive/80 hover:bg-destructive/10"
                      aria-label="Remove lab result"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Diagnoses */}
        {diags.length > 0 && (
          <div className="bg-card rounded-2xl px-4 py-3 border border-border">
            <p className="text-xs text-muted-foreground mb-3">Mentioned Diagnoses</p>
            <div className="space-y-2">
              {diags.map(({ d, i, j }) => {
                const key = `diag_${i}_${j}`;
                const isLow = d.confidence < LOW;
                return (
                  <div key={key} className={`rounded-xl p-3 border ${isLow && !confirmed[key] ? "border-amber-300 bg-amber-50" : "border-border bg-background"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground break-words min-w-0">{d.condition}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-muted-foreground capitalize">{d.status_guess}</span>
                        <ConfidenceBadge confidence={d.confidence} />
                        <button
                          onClick={() => removeAt(i, "diagnosis_mentions", j)}
                          className="p-1 rounded-lg text-destructive/80 hover:bg-destructive/10"
                          aria-label="Remove diagnosis"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {isLow && !confirmed[key] && (
                      <button
                        onClick={() => setConfirmed((c) => ({ ...c, [key]: true }))}
                        className="mt-2 w-full text-amber-700 bg-amber-100 hover:bg-amber-200 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1"
                      >
                        <AlertCircle className="w-3.5 h-3.5" /> Low confidence — tap to confirm
                      </button>
                    )}
                    {isLow && confirmed[key] && (
                      <p className="mt-1.5 text-xs text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Illegible regions */}
        {illegible.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
            <p className="text-xs font-semibold text-amber-800 mb-1">⚠ Some parts were hard to read</p>
            <ul className="text-xs text-amber-700 list-disc list-inside space-y-0.5">
              {illegible.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="h-4" />
      </div>

      {/* Action bar */}
      <div className="px-4 pb-8 pt-3 bg-card border-t border-border space-y-2 sticky bottom-0">
        {pendingConfirm > 0 && (
          <p className="text-xs text-amber-600 text-center flex items-center justify-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" /> Confirm or correct {pendingConfirm} highlighted {pendingConfirm === 1 ? "item" : "items"} first
          </p>
        )}
        {commitError && <p className="text-xs text-destructive text-center">{commitError}</p>}
        <button
          onClick={handleCommit}
          disabled={pendingConfirm > 0 || committing || totalFound === 0}
          className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg disabled:opacity-40 transition-opacity hover:bg-primary/90"
        >
          {committing ? t("review_committing") : t("review_commit")}
        </button>
        <button
          onClick={() => {
            if (batchId) sessionStorage.removeItem(`segel_batch_${batchId}`);
            router.push("/timeline");
          }}
          className="w-full text-destructive py-2 text-sm hover:opacity-80"
        >
          {t("review_discard")}
        </button>
      </div>
    </div>
  );
}
