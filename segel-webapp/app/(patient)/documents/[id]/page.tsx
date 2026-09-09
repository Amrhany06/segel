"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
} from "firebase/firestore";
import {
  ArrowLeft,
  Calendar,
  Building2,
  Stethoscope,
  Pill,
  FlaskConical,
  Activity,
  Trash2,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import type { MedicalDocument, Prescription, LabResult, Diagnosis, ExtractionResult } from "@/lib/types";

export default function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [document, setDocument] = useState<MedicalDocument | null>(null);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [labs, setLabs] = useState<LabResult[]>([]);
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
  const [rawExtraction, setRawExtraction] = useState<ExtractionResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) return;

    let isMounted = true;

    const unsub = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        if (isMounted) {
          setLoading(false);
          setNotFound(true);
        }
        return;
      }

      const uid = user.uid;

      try {
        const docRef = doc(db, "patients", uid, "documents", id);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          if (isMounted) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }

        const docData = { id: docSnap.id, ...docSnap.data() } as MedicalDocument;
        if (isMounted) {
          setDocument(docData);
        }

        // Parse raw extraction JSON if available
        if (docData.rawExtractionJson) {
          try {
            const parsedRaw = JSON.parse(docData.rawExtractionJson);
            if (isMounted) setRawExtraction(parsedRaw);
          } catch (e) {
            console.error("Failed to parse rawExtractionJson:", e);
          }
        }

        // Query linked subcollections
        try {
          const [rxSnap, labSnap, diagSnap] = await Promise.all([
            getDocs(
              query(
                collection(db, "patients", uid, "prescriptions"),
                where("sourceDocumentId", "==", id)
              )
            ),
            getDocs(
              query(
                collection(db, "patients", uid, "labResults"),
                where("sourceDocumentId", "==", id)
              )
            ),
            getDocs(
              query(
                collection(db, "patients", uid, "diagnoses"),
                where("sourceDocumentId", "==", id)
              )
            ),
          ]);

          const loadedRx = rxSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Prescription));
          const loadedLabs = labSnap.docs.map((d) => ({ id: d.id, ...d.data() } as LabResult));
          const loadedDiag = diagSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Diagnosis));

          if (isMounted) {
            setPrescriptions(loadedRx);
            setLabs(loadedLabs);
            setDiagnoses(loadedDiag);
          }
        } catch (subErr) {
          console.error("Subcollection query error:", subErr);
        }
      } catch (err) {
        console.error("Error loading document:", err);
        if (isMounted) setNotFound(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, [id]);

  const handleDelete = async () => {
    if (!window.confirm("Are you sure you want to delete this document and its associated records?")) {
      return;
    }

    const uid = auth.currentUser?.uid;
    if (!uid || !id) return;

    setDeleting(true);
    try {
      // 1. Delete linked prescriptions
      for (const rx of prescriptions) {
        if (rx.id) await deleteDoc(doc(db, "patients", uid, "prescriptions", rx.id));
      }
      // 2. Delete linked lab results
      for (const lab of labs) {
        if (lab.id) await deleteDoc(doc(db, "patients", uid, "labResults", lab.id));
      }
      // 3. Delete linked diagnoses
      for (const diag of diagnoses) {
        if (diag.id) await deleteDoc(doc(db, "patients", uid, "diagnoses", diag.id));
      }
      // 4. Delete the document doc itself
      await deleteDoc(doc(db, "patients", uid, "documents", id));

      router.push("/timeline");
    } catch (err) {
      console.error("Failed to delete document:", err);
      alert("Failed to delete document. Please try again.");
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin mb-3" />
        <p className="text-sm text-muted-foreground">Loading document...</p>
      </div>
    );
  }

  if (notFound || !document) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
        <p className="text-4xl mb-4">📄</p>
        <h2 className="text-xl font-bold text-foreground mb-2">Document Not Found</h2>
        <p className="text-muted-foreground text-sm mb-6">
          This document could not be found or you don&apos;t have permission to view it.
        </p>
        <Link
          href="/timeline"
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-xl font-medium text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Timeline
        </Link>
      </div>
    );
  }

  // Determine medications to display (prefer subcollection, fallback to raw extraction)
  const displayMeds =
    prescriptions.length > 0
      ? prescriptions
      : (rawExtraction?.medications ?? []).map((m, idx) => ({
          id: `fallback_${idx}`,
          drugName: m.drug_name,
          genericName: m.generic_name_guess,
          dose: m.dose,
          frequency: m.frequency,
          route: m.route,
          prescribedBy: document.issuer?.doctorName || null,
          confidence: m.confidence,
          status: "Active" as const,
          drugClass: "",
          startDate: null,
          courseLengthDays: m.course_length_days,
          statusSetBy: "extraction" as const,
          sourceDocumentId: id,
        }));

  // Determine labs to display
  const displayLabs =
    labs.length > 0
      ? labs
      : (rawExtraction?.lab_results ?? []).map((l, idx) => ({
          id: `fallback_lab_${idx}`,
          testName: l.test_name,
          testCode: l.test_name.toLowerCase().replace(/\s+/g, "_"),
          value: parseFloat(l.value) || null,
          valueText: l.value,
          unit: l.unit,
          referenceRange: l.reference_range,
          flag: l.flag,
          confidence: l.confidence,
          date: new Date(),
          orderedBy: document.issuer?.doctorName || null,
          sourceDocumentId: id,
        }));

  // Determine diagnoses to display
  const displayDiagnoses =
    diagnoses.length > 0
      ? diagnoses
      : (rawExtraction?.diagnosis_mentions ?? []).map((d, idx) => ({
          id: `fallback_diag_${idx}`,
          condition: d.condition,
          conditionNormalized: d.condition.toLowerCase(),
          status: (d.status_guess === "unknown" ? "active" : d.status_guess) as "active" | "resolved" | "chronic",
          confidence: d.confidence,
          diagnosedBy: document.issuer?.doctorName || null,
          diagnosedDate: null,
          sourceDocumentId: id,
        }));

  const docDateStr = document.documentDate
    ? typeof document.documentDate === "string"
      ? document.documentDate
      : new Date(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (document.documentDate as any).seconds
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (document.documentDate as any).seconds * 1000
            : document.documentDate
        ).toLocaleDateString("en-GB")
    : null;

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      {/* Top Header */}
      <header className="flex items-center justify-between px-4 pt-12 pb-4 bg-card border-b border-border sticky top-0 z-10">
        <button
          onClick={() => router.back()}
          className="p-2 -ml-2 text-foreground/80 hover:text-foreground rounded-lg transition-colors"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="text-center flex-1 mx-2">
          <h1 className="text-base font-bold text-foreground capitalize truncate">
            {document.type?.replace("_", " ") || "Medical Document"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {docDateStr || "Date unknown"}
          </p>
        </div>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="p-2 -mr-2 text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
          title="Delete document"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-20">
        {/* Header Summary Card */}
        <div className="bg-card rounded-2xl p-4 border border-border shadow-sm space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center text-2xl font-bold">
                {document.type === "prescription"
                  ? "💊"
                  : document.type === "lab_report"
                  ? "🧪"
                  : document.type === "scan"
                  ? "📷"
                  : "📋"}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                  {document.type?.replace("_", " ")}
                </p>
                <h2 className="text-base font-bold text-foreground">
                  {document.issuer?.doctorName || "Prescribing Doctor"}
                </h2>
              </div>
            </div>

            {typeof document.extractionConfidence === "number" && (
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  document.extractionConfidence >= 0.6
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {Math.round(document.extractionConfidence * 100)}% Match
              </span>
            )}
          </div>

          <div className="pt-2 border-t border-border/60 space-y-2 text-xs">
            {document.issuer?.doctorName && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Stethoscope className="w-4 h-4 text-primary shrink-0" />
                <span>Doctor: <strong className="text-foreground">{document.issuer.doctorName}</strong></span>
              </div>
            )}
            {document.issuer?.facility && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Building2 className="w-4 h-4 text-primary shrink-0" />
                <span>Facility: <strong className="text-foreground">{document.issuer.facility}</strong></span>
              </div>
            )}
            {docDateStr && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="w-4 h-4 text-primary shrink-0" />
                <span>Issued Date: <strong className="text-foreground">{docDateStr}</strong></span>
              </div>
            )}
            <div className="flex items-center gap-2 text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Verified AI Reading</span>
            </div>
          </div>
        </div>

        {/* Extracted Medications */}
        {displayMeds.length > 0 && (
          <div className="bg-card rounded-2xl p-4 border border-border shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Pill className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm text-foreground">
                Prescribed Medications ({displayMeds.length})
              </h3>
            </div>
            <div className="space-y-2.5">
              {displayMeds.map((med, idx) => (
                <div
                  key={med.id || idx}
                  className="bg-background rounded-xl p-3 border border-border"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-foreground">{med.drugName}</p>
                      {med.genericName && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Generic: {med.genericName}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        {med.dose} · {med.frequency}
                        {med.route ? ` · ${med.route}` : ""}
                      </p>
                      {med.courseLengthDays && (
                        <p className="text-xs text-muted-foreground">
                          Duration: {med.courseLengthDays} days
                        </p>
                      )}
                    </div>
                    {med.confidence !== undefined && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          med.confidence >= 0.6
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {Math.round(med.confidence * 100)}%
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Lab Results */}
        {displayLabs.length > 0 && (
          <div className="bg-card rounded-2xl p-4 border border-border shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <FlaskConical className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm text-foreground">
                Lab Results ({displayLabs.length})
              </h3>
            </div>
            <div className="space-y-2">
              {displayLabs.map((lab, idx) => (
                <div
                  key={lab.id || idx}
                  className="flex items-center justify-between p-2.5 bg-background rounded-xl border border-border"
                >
                  <div>
                    <p className="font-semibold text-xs text-foreground">{lab.testName}</p>
                    {lab.referenceRange && (
                      <p className="text-[10px] text-muted-foreground">
                        Ref: {lab.referenceRange} {lab.unit}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-xs font-bold ${
                        lab.flag === "abnormal" ? "text-destructive" : "text-foreground"
                      }`}
                    >
                      {lab.valueText || lab.value} {lab.unit}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Diagnoses */}
        {displayDiagnoses.length > 0 && (
          <div className="bg-card rounded-2xl p-4 border border-border shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm text-foreground">
                Diagnoses &amp; Notes
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {displayDiagnoses.map((diag, idx) => (
                <span
                  key={diag.id || idx}
                  className="bg-secondary text-foreground text-xs px-3 py-1.5 rounded-full capitalize font-medium"
                >
                  {diag.condition} · {diag.status}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Illegible regions warning */}
        {rawExtraction?.illegible_regions && rawExtraction.illegible_regions.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <p className="text-xs font-semibold">Illegible or Unclear Regions</p>
            </div>
            <ul className="text-xs text-amber-700 list-disc list-inside space-y-0.5 pt-1">
              {rawExtraction.illegible_regions.map((region, i) => (
                <li key={i}>{region}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}