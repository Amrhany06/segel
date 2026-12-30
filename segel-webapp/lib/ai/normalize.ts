// lib/ai/normalize.ts
// Coerces whatever the model returned into a well-formed ExtractionResult so the
// UI and Firestore writes never crash on missing fields, "97%" strings, etc.

import type {
  DocumentType,
  ExtractionResult,
  ExtractedMedication,
  ExtractedLabResult,
  ExtractedDiagnosis,
  ExtractedScanFinding,
} from "@/lib/types";

type Obj = Record<string, unknown>;

const DOC_TYPES: DocumentType[] = ["prescription", "lab_report", "scan", "discharge_summary", "other"];

const asObj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function s(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

function sOrNull(v: unknown): string | null {
  const out = s(v);
  return out && !/^(null|n\/a|none|unknown)$/i.test(out) ? out : null;
}

/** Accepts 0.8, "0.8", "80%", 80 → 0.8 (clamped to 0..1). */
export function toConfidence(v: unknown, fallback = 0.5): number {
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "string") {
    const pct = v.includes("%");
    n = parseFloat(v.replace(/[^\d.]/g, ""));
    if (pct) n = n / 100;
  } else return fallback;
  if (!Number.isFinite(n)) return fallback;
  if (n > 1) n = n / 100;
  return Math.min(1, Math.max(0, n));
}

function toDate(v: unknown): string | null {
  const raw = sOrNull(v);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  // dd/mm/yyyy or dd-mm-yyyy (regional format)
  const m = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const [, d, mo, y] = m;
    const year = y.length === 2 ? `20${y}` : y;
    if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  const val = s(v).toLowerCase() as T;
  return allowed.includes(val) ? val : fallback;
}

export function normalizeExtraction(raw: unknown): ExtractionResult {
  const r = asObj(raw);
  const issuer = asObj(r.issuer);

  const medications: ExtractedMedication[] = asArr(r.medications)
    .map(asObj)
    .map((m) => {
      const days = Number(m.course_length_days);
      return {
        drug_name: s(m.drug_name),
        generic_name_guess: s(m.generic_name_guess),
        dose: s(m.dose),
        frequency: s(m.frequency),
        route: s(m.route),
        course_length_days: Number.isFinite(days) && days > 0 ? Math.round(days) : null,
        confidence: toConfidence(m.confidence),
      };
    })
    .filter((m) => m.drug_name);

  const lab_results: ExtractedLabResult[] = asArr(r.lab_results)
    .map(asObj)
    .map((l) => ({
      test_name: s(l.test_name),
      value: s(l.value),
      unit: s(l.unit),
      reference_range: s(l.reference_range),
      flag: pick(l.flag, ["normal", "abnormal", "unknown"] as const, "unknown"),
      confidence: toConfidence(l.confidence),
    }))
    .filter((l) => l.test_name);

  const diagnosis_mentions: ExtractedDiagnosis[] = asArr(r.diagnosis_mentions)
    .map(asObj)
    .map((d) => ({
      condition: s(d.condition),
      status_guess: pick(d.status_guess, ["active", "resolved", "chronic", "unknown"] as const, "unknown"),
      confidence: toConfidence(d.confidence),
    }))
    .filter((d) => d.condition);

  const scan_findings: ExtractedScanFinding[] = asArr(r.scan_findings)
    .map(asObj)
    .map((f) => ({ region: s(f.region), finding: s(f.finding), confidence: toConfidence(f.confidence) }))
    .filter((f) => f.finding);

  const illegible_regions = asArr(r.illegible_regions).map(s).filter(Boolean);

  let document_type = pick(r.document_type, DOC_TYPES, "other");
  if (document_type === "other" && medications.length > 0) document_type = "prescription";
  else if (document_type === "other" && lab_results.length > 0) document_type = "lab_report";

  return {
    document_type,
    document_date: toDate(r.document_date),
    date_confidence: toConfidence(r.date_confidence, 0),
    issuer: {
      doctor_name: sOrNull(issuer.doctor_name),
      facility: sOrNull(issuer.facility),
      specialty: sOrNull(issuer.specialty),
    },
    language: pick(r.language, ["ar", "en", "mixed"] as const, "mixed"),
    overall_confidence: toConfidence(r.overall_confidence),
    medications,
    lab_results,
    diagnosis_mentions,
    scan_findings,
    illegible_regions,
  };
}
