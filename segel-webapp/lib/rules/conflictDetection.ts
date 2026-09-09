// lib/rules/conflictDetection.ts
// Deterministic conflict detection engine — no AI required.
// Runs client-side after every document commit.
// Returns a list of Alert objects to be written to Firestore.

import type { Prescription, LabResult, Alert } from "@/lib/types";

// Known drug class groupings for duplicate detection
const DRUG_CLASSES: Record<string, string[]> = {
  "Sulfonylurea": ["glimepiride", "gliclazide", "glibenclamide", "amaryl", "diamicron"],
  "Biguanide": ["metformin", "glucophage"],
  "SGLT2 Inhibitor": ["empagliflozin", "dapagliflozin", "jardiance", "forxiga"],
  "Beta-blocker": ["bisoprolol", "carvedilol", "metoprolol", "concor", "coreg"],
  "ACE Inhibitor": ["enalapril", "lisinopril", "ramipril", "captopril"],
  "Statin": ["atorvastatin", "rosuvastatin", "simvastatin", "lipitor", "crestor"],
  "Antiplatelet": ["aspirin", "clopidogrel", "aspocid", "plavix"],
  "NSAID": ["ibuprofen", "diclofenac", "naproxen", "voltaren", "brufen"],
  "Anticoagulant": ["warfarin", "rivaroxaban", "apixaban", "xarelto", "eliquis"],
};

// Dangerous drug class combinations
const CONFLICT_PAIRS: Array<{ classes: [string, string]; explanationAr: string; explanationEn: string; severity: Alert["severity"] }> = [
  {
    classes: ["Antiplatelet", "Anticoagulant"],
    explanationAr: "⚠️ تعارض عالي الخطورة: تناول مضادات الصفائح (مثل الأسبرين أو بلافيكس) مع مميعات الدم ومضادات التخثر يضاعف خطر النزيف الحاد. يرجى مراجعة الطبيب للتأكد من أن هذا الجمع مقصود.",
    explanationEn: "⚠️ High Risk Conflict: Antiplatelets (e.g. Aspirin or Plavix) combined with anticoagulants significantly escalate acute bleeding risk. Confirm with your doctor this combination is intentional.",
    severity: "high",
  },
  {
    classes: ["NSAID", "Anticoagulant"],
    explanationAr: "⚠️ تعارض عالي الخطورة: المسكنات غير الستيرويدية (NSAIDs) مع مضادات التخثر تزيد خطر نزيف وقرحة الجهاز الهضمي الحادة وتؤثر على وظائف الكلى.",
    explanationEn: "⚠️ High Risk Conflict: NSAIDs combined with anticoagulants markedly increase gastric ulceration, internal hemorrhage, and renal stress.",
    severity: "high",
  },
  {
    classes: ["NSAID", "Antiplatelet"],
    explanationAr: "⚠️ تنبيه تعارض: المسكنات (مثل البروفين أو الكتافلام) مع الأسبرين تزيد تهيج المعدة وتقلل حماية القلب. استشر طبيبك أو استبدلها بمسكن آمن.",
    explanationEn: "⚠️ Moderate Precaution: NSAIDs combined with antiplatelet therapy increase gastric irritation and counteract cardioprotection. Consult your doctor for safe alternatives.",
    severity: "warning",
  },
  {
    classes: ["Sulfonylurea", "Biguanide"],
    explanationAr: "⚠️ تنبيه ضبط الجرعات: تناول أدوية سكر متعددة (سلفونيل يوريا مع ميتفورمين) من أطباء مختلفين قد يسبب هبوطاً حاداً في سكر الدم إذا لم تُنسق الجرعات بدقة.",
    explanationEn: "⚠️ Dosage Coordination: Multiple diabetes drugs (Sulfonylurea + Metformin) from different physicians may cause acute hypoglycemia if dosages are uncoordinated.",
    severity: "warning",
  },
];

function getDrugClass(drugName: string, genericName?: string): string | null {
  const searchTerms = [drugName, genericName ?? ""].map(s => s.toLowerCase());
  for (const [cls, members] of Object.entries(DRUG_CLASSES)) {
    for (const term of searchTerms) {
      if (members.some(m => term.includes(m))) return cls;
    }
  }
  return null;
}

// Robust date parser handling Firestore Timestamp, string date, or Date object
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseSafeDate(d: any): Date | null {
  if (!d) return null;
  if (d instanceof Date) return isNaN(d.getTime()) ? null : d;
  if (typeof d?.toDate === "function") {
    try { return d.toDate(); } catch { /* ignore */ }
  }
  if (typeof d?.seconds === "number") {
    return new Date(d.seconds * 1000);
  }
  if (typeof d === "string" || typeof d === "number") {
    const parsed = new Date(d);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export interface GeneratedAlert {
  type: Alert["type"];
  ruleId: string;
  relatedPrescriptionIds: string[];
  relatedLabResultIds: string[];
  severity: Alert["severity"];
  explanationAr: string;
  explanationEn?: string;
  status: "open";
}

export function detectConflicts(
  prescriptions: Prescription[],
  labResults: LabResult[],
  _recordVersion?: number
): GeneratedAlert[] {
  const alerts: GeneratedAlert[] = [];
  const activePrescriptions = prescriptions.filter(p => p.status === "Active");

  // ── 1. Drug class conflicts ───────────────────────────────────────────────
  for (const conflict of CONFLICT_PAIRS) {
    const [classA, classB] = conflict.classes;
    const groupA = activePrescriptions.filter(p => getDrugClass(p.drugName, p.genericName) === classA);
    const groupB = activePrescriptions.filter(p => getDrugClass(p.drugName, p.genericName) === classB);

    if (groupA.length > 0 && groupB.length > 0) {
      alerts.push({
        type: "conflict",
        ruleId: `conflict_${classA}_${classB}`.toLowerCase().replace(/\s+/g, "_"),
        relatedPrescriptionIds: [...groupA.map(p => p.id!), ...groupB.map(p => p.id!)],
        relatedLabResultIds: [],
        severity: conflict.severity,
        explanationAr: conflict.explanationAr,
        explanationEn: conflict.explanationEn,
        status: "open",
      });
    }
  }

  // ── 2. Duplicate active prescriptions in same class ───────────────────────
  const classCounts: Record<string, Prescription[]> = {};
  for (const rx of activePrescriptions) {
    const cls = getDrugClass(rx.drugName, rx.genericName);
    if (cls) {
      if (!classCounts[cls]) classCounts[cls] = [];
      classCounts[cls].push(rx);
    }
  }
  for (const [cls, rxList] of Object.entries(classCounts)) {
    if (rxList.length >= 2) {
      const ruleId = `dup_active_${cls.toLowerCase().replace(/\s+/g, "_")}`;
      const alreadyFlagged = alerts.some(a => a.relatedPrescriptionIds.some(id => rxList.map(r => r.id!).includes(id)));
      if (!alreadyFlagged) {
        alerts.push({
          type: "duplicate_active",
          ruleId,
          relatedPrescriptionIds: rxList.map(r => r.id!),
          relatedLabResultIds: [],
          severity: "warning",
          explanationAr: `⚠️ تكرار علاجي: تم رصد أكثر من دواء نشط من نفس العائلة العلاجية (${cls}): (${rxList.map(r => r.drugName).join(" و ")}). تأكد مع طبيبك من عدم وجود ازدواجية في الوصفات.`,
          explanationEn: `⚠️ Therapeutic Duplication: Multiple active prescriptions in the ${cls} class detected (${rxList.map(r => r.drugName).join(", ")}). Confirm this duplication with your doctor.`,
          status: "open",
        });
      }
    }
  }

  // ── 3. Overdue lab rechecks ───────────────────────────────────────────────
  const labsByCode: Record<string, LabResult[]> = {};
  for (const lab of labResults) {
    const code = lab.testCode || lab.testName?.toLowerCase().replace(/\s+/g, "");
    if (!labsByCode[code]) labsByCode[code] = [];
    labsByCode[code].push(lab);
  }

  const RECHECK_RULES: Array<{ code: string; nameAr: string; nameEn: string; maxMonths: number; condition?: string }> = [
    { code: "hba1c", nameAr: "تحليل السكر التراكمي (HbA1c)", nameEn: "HbA1c (Cumulative Glucose)", maxMonths: 3, condition: "diabetes" },
    { code: "creatinine", nameAr: "تحليل وظائف الكلى (Creatinine)", nameEn: "Serum Creatinine (Kidney Function)", maxMonths: 6 },
    { code: "ldl", nameAr: "تحليل دهون وكولسترول الدم (Lipid Profile)", nameEn: "Lipid & Cholesterol Profile", maxMonths: 6 },
  ];

  const now = new Date();
  for (const rule of RECHECK_RULES) {
    const results = labsByCode[rule.code];
    if (!results || results.length === 0) continue;

    const validDates = results
      .map(r => parseSafeDate(r.date))
      .filter((d): d is Date => d !== null)
      .sort((a, b) => b.getTime() - a.getTime());

    const latestDate = validDates[0];
    if (!latestDate) continue;

    const monthsDiff = (now.getTime() - latestDate.getTime()) / (1000 * 60 * 60 * 24 * 30.4375);
    if (monthsDiff >= rule.maxMonths) {
      alerts.push({
        type: "overdue_recheck",
        ruleId: `overdue_${rule.code}`,
        relatedPrescriptionIds: [],
        relatedLabResultIds: results.map(r => r.id!).filter(Boolean),
        severity: "info",
        explanationAr: `🗓️ موعد إعادة فحص دوري: ${rule.nameAr} متأخر عن موعده الموصى به — آخر فحص مسجل كان منذ ${Math.round(monthsDiff)} شهور (الموصى به كل ${rule.maxMonths} شهور).`,
        explanationEn: `🗓️ Overdue Screening: ${rule.nameEn} is overdue — last recorded test was ${Math.round(monthsDiff)} months ago (recommended every ${rule.maxMonths} months).`,
        status: "open",
      });
    }
  }

  return alerts;
}
