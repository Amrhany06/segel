// lib/rules/otcChecker.ts
// Deterministic OTC interaction checker engine.
// Cross-checks any over-the-counter (OTC) Egyptian medicine against patient's active prescriptions.

export interface ActivePrescriptionInput {
  id?: string;
  drugName: string;
  genericName?: string;
  drugClass?: string;
  status?: string;
}

export interface OTCResult {
  otcName: string;
  otcClass: string;
  isSafe: boolean;
  severity: "safe" | "warning" | "high";
  conflictingMeds: string[];
  explanationAr: string;
  explanationEn?: string;
  safeAlternative?: {
    name: string;
    reasonAr: string;
    reasonEn?: string;
    discountCode: string;
    pharmacyPromo: string;
    pharmacyPromoEn?: string;
  };
}

// Egyptian common OTC brand mappings with Arabic aliases
export const COMMON_EGYPTIAN_OTC: Record<string, { brand: string; generic: string; drugClass: string; aliases: string[]; isPainkiller?: boolean }> = {
  "brufen": { brand: "Brufen (بروفين)", generic: "Ibuprofen", drugClass: "NSAID", aliases: ["بروفين", "brufen", "ibuprofen"], isPainkiller: true },
  "cataflam": { brand: "Cataflam (كتافلام)", generic: "Diclofenac Potassium", drugClass: "NSAID", aliases: ["كتافلام", "cataflam", "potassium"], isPainkiller: true },
  "voltaren": { brand: "Voltaren (فولتارين)", generic: "Diclofenac Sodium", drugClass: "NSAID", aliases: ["فولتارين", "voltaren", "diclofenac"], isPainkiller: true },
  "ketofan": { brand: "Ketofan (كيتوفان)", generic: "Ketoprofen", drugClass: "NSAID", aliases: ["كيتوفان", "ketofan", "ketoprofen"], isPainkiller: true },
  "antiflam": { brand: "Antiflam (أنتيفلام)", generic: "Diclofenac", drugClass: "NSAID", aliases: ["أنتيفلام", "انتيفلام", "antiflam"], isPainkiller: true },
  "aspirin": { brand: "Aspirin (أسبرين)", generic: "Acetylsalicylic acid", drugClass: "Antiplatelet", aliases: ["أسبرين", "اسبرين", "aspirin", "aspocid", "اسبوسيد"], isPainkiller: true },
  "congestal": { brand: "Congestal (كونجستال)", generic: "Paracetamol + Pseudoephedrine + Chlorpheniramine", drugClass: "Decongestant_Combo", aliases: ["كونجستال", "congestal"] },
  "comtrex": { brand: "Comtrex (كومتركس)", generic: "Acetaminophen + Pseudoephedrine", drugClass: "Decongestant_Combo", aliases: ["كومتركس", "comtrex"] },
  "123": { brand: "1,2,3 (وان تو ثري)", generic: "Paracetamol + Pseudoephedrine", drugClass: "Decongestant_Combo", aliases: ["123", "وان تو ثري", "1,2,3", "one two three"] },
  "panadol": { brand: "Panadol Advance (بنادول)", generic: "Paracetamol", drugClass: "Analgesic_Paracetamol", aliases: ["بنادول", "panadol", "paracetamol", "باراسيتامول"], isPainkiller: true },
  "paramol": { brand: "Paramol (بارامول)", generic: "Paracetamol", drugClass: "Analgesic_Paracetamol", aliases: ["بارامول", "paramol"], isPainkiller: true },
  "adol": { brand: "Adol (أدول)", generic: "Paracetamol", drugClass: "Analgesic_Paracetamol", aliases: ["أدول", "ادول", "adol"], isPainkiller: true },
  "antinal": { brand: "Antinal (أنتينال)", generic: "Nifuroxazide", drugClass: "Intestinal_Antiseptic", aliases: ["أنتينال", "انتينال", "antinal"] },
  "strepsils": { brand: "Strepsils (ستربسلز)", generic: "Amylmetacresol", drugClass: "Lozenges", aliases: ["ستربسلز", "strepsils"] },
  "gaviscon": { brand: "Gaviscon (جافيسكون)", generic: "Sodium alginate", drugClass: "Antacid", aliases: ["جافيسكون", "gaviscon"] },
  "maalox": { brand: "Maalox (مالوكس)", generic: "Aluminum + Magnesium hydroxide", drugClass: "Antacid", aliases: ["مالوكس", "maalox"] },
};

export function checkOTCInteraction(
  inputName: string,
  activePrescriptions: ActivePrescriptionInput[],
  chronicConditions: string[] = []
): OTCResult {
  const query = inputName.trim().toLowerCase();
  if (!query || query.length < 2) {
    return {
      otcName: inputName,
      otcClass: "General_OTC",
      isSafe: true,
      severity: "safe",
      conflictingMeds: [],
      explanationAr: "يرجى كتابة اسم الدواء بوضوح للتحقق من سلامته وتعارضاته.",
    };
  }

  // 1. Resolve OTC profile with exact or robust token matching
  let matchedOTC: { brand: string; generic: string; drugClass: string; isPainkiller?: boolean } | null = null;

  for (const item of Object.values(COMMON_EGYPTIAN_OTC)) {
    const isDirectMatch = item.aliases.some(alias => {
      const a = alias.toLowerCase();
      return query === a || (query.length >= 3 && (query.includes(a) || (a.length >= 4 && a.includes(query))));
    });
    if (isDirectMatch) {
      matchedOTC = item;
      break;
    }
  }

  // Fallback heuristic if unknown OTC
  if (!matchedOTC) {
    if (query.includes("ibuprofen") || query.includes("diclofenac") || query.includes("naproxen") || query.includes("بروفين") || query.includes("ديكلوفين")) {
      matchedOTC = { brand: inputName, generic: "NSAID Molecule", drugClass: "NSAID", isPainkiller: true };
    } else if (query.includes("paracetamol") || query.includes("acetaminophen") || query.includes("باراسيتامول") || query.includes("سيتال")) {
      matchedOTC = { brand: inputName, generic: "Paracetamol", drugClass: "Analgesic_Paracetamol", isPainkiller: true };
    } else {
      matchedOTC = { brand: inputName, generic: inputName, drugClass: "General_OTC" };
    }
  }

  // Helper to check if patient has a drug of a specific class
  const hasDrug = (keywords: string[]) => {
    return activePrescriptions.find(p => {
      const full = `${p.drugName} ${p.genericName ?? ""} ${p.drugClass ?? ""}`.toLowerCase();
      return keywords.some(k => full.includes(k.toLowerCase()));
    });
  };

  // Helper to check chronic conditions
  const hasCondition = (keywords: string[]) => {
    return chronicConditions.some(c => keywords.some(k => c.toLowerCase().includes(k.toLowerCase())));
  };

  // Check 1: NSAID + Blood Thinners / Anticoagulants
  if (matchedOTC.drugClass === "NSAID") {
    const thinner = hasDrug(["warfarin", "marevan", "clopidogrel", "plavix", "aspocid", "aspirin", "xarelto", "eliquis", "anticoagulant", "antiplatelet", "أسبرين", "بلافيكس"]);
    if (thinner) {
      return {
        otcName: matchedOTC.brand,
        otcClass: matchedOTC.drugClass,
        isSafe: false,
        severity: "high",
        conflictingMeds: [thinner.drugName],
        explanationAr: `⚠️ تحذير عالي الخطورة: مسكنات الـ NSAID مثل (${matchedOTC.brand}) تضاعف خطر النزيف وقرحة المعدة الحادة عند تناولها مع مميعات الدم ومضادات التخثر (${thinner.drugName}).`,
        explanationEn: `⚠️ High Risk Conflict: NSAIDs like (${matchedOTC.brand}) significantly increase acute gastrointestinal bleeding and ulcer risks when taken with blood thinners (${thinner.drugName}).`,
        safeAlternative: {
          name: "Panadol Advance (Safe Paracetamol)",
          reasonAr: "الباراسيتامول يسكن الألم وخافض للحرارة بدون التأثير على سيولة الدم أو جدار المعدة.",
          reasonEn: "Paracetamol relieves pain and fever without impairing blood coagulation or irritating the stomach lining.",
          discountCode: "SEGEL-SAFE-10",
          pharmacyPromo: "وفر 10% مع كود سجل لدى الصيدليات الشريكة",
          pharmacyPromoEn: "Save 10% with Segel code at partner pharmacies",
        },
      };
    }

    // Check 2: NSAID + Blood Pressure / ACEi / Beta Blocker
    const bpMed = hasDrug(["concor", "capoten", "tritace", "enalapril", "lisinopril", "ramipril", "bisoprolol", "amlodipine", "norvasc", "كونكور", "كابوتن"]);
    const isHypertensive = hasCondition(["hypertension", "ضغط", "blood pressure"]);
    if (bpMed || isHypertensive) {
      return {
        otcName: matchedOTC.brand,
        otcClass: matchedOTC.drugClass,
        isSafe: false,
        severity: "warning",
        conflictingMeds: bpMed ? [bpMed.drugName] : ["Chronic Hypertension"],
        explanationAr: `⚠️ تنبيه تعارض: مسكنات مثل (${matchedOTC.brand}) قد تقلل من فاعلية أدوية الضغط (${bpMed ? bpMed.drugName : "ضغط الدم"}) وتسبب احتباس السوائل وإجهاد الكلى عند تكرارها.`,
        explanationEn: `⚠️ Moderate Interaction: NSAIDs like (${matchedOTC.brand}) can diminish the efficacy of blood pressure medications (${bpMed ? bpMed.drugName : "hypertension regimen"}) and cause fluid retention and renal strain.`,
        safeAlternative: {
          name: "Panadol (Pure Paracetamol)",
          reasonAr: "خيار مسكن آمن لمرضى الضغط لا يتعارض مع أدوية القلب والشرايين.",
          reasonEn: "Safe analgesic for hypertensive patients with no cardiovascular antagonism.",
          discountCode: "SEGEL-SAFE-10",
          pharmacyPromo: "وفر 10% مع كود سجل عند أقرب صيدلية شريكة",
          pharmacyPromoEn: "Get 10% off with Segel code at nearest partner pharmacy",
        },
      };
    }
  }

  // Check 3: Decongestant (Pseudoephedrine in Cold meds like Congestal/Comtrex/1,2,3) + Hypertension
  if (matchedOTC.drugClass === "Decongestant_Combo") {
    const htnMed = hasDrug(["concor", "capoten", "tritace", "norvasc", "amlodipine", "hypertension", "كونكور"]);
    const isHypertensive = hasCondition(["hypertension", "ضغط", "blood pressure"]);
    if (htnMed || isHypertensive) {
      return {
        otcName: matchedOTC.brand,
        otcClass: matchedOTC.drugClass,
        isSafe: false,
        severity: "warning",
        conflictingMeds: htnMed ? [htnMed.drugName] : ["Hypertension"],
        explanationAr: `⚠️ تنبيه هام: أدوية البرد مثل (${matchedOTC.brand}) تحتوي على مادة منبهة قابضة للأوعية (Pseudoephedrine) قد ترفع ضغط الدم بشكل مفاجئ وتتعارض مع أدوية الضغط (${htnMed ? htnMed.drugName : "الضغط المزمن"}).`,
        explanationEn: `⚠️ Warning: Cold decongestants like (${matchedOTC.brand}) contain Pseudoephedrine, a vasoconstrictor that can trigger blood pressure spikes and antagonize anti-hypertensive therapy.`,
        safeAlternative: {
          name: "Paracetamol + Saline Nasal Spray",
          reasonAr: "استخدم بخاخات الأنف الملحية الطبيعية ومسكن باراسيتامول لتخفيف الاحتقان دون رفع الضغط.",
          reasonEn: "Use natural saline nasal sprays alongside paracetamol to relieve congestion without elevating blood pressure.",
          discountCode: "SEGEL-SAFE-10",
          pharmacyPromo: "وفر 10% عبر كود سجل لدى الصيدليات الشريكة",
          pharmacyPromoEn: "Save 10% with Segel code across partner pharmacies",
        },
      };
    }
  }

  // Safe / No recorded conflict
  return {
    otcName: matchedOTC.brand,
    otcClass: matchedOTC.drugClass,
    isSafe: true,
    severity: "safe",
    conflictingMeds: [],
    explanationAr: `✅ لا يوجد تعارض مسجل بين (${matchedOTC.brand}) وقائمتك الدوائية النشطة الحالية. ننصح دائماً بالالتزام بالجرعات المحددة في النشرة واستشارة الصيدلي.`,
    explanationEn: `✅ No known adverse interactions detected between (${matchedOTC.brand}) and your active prescriptions. Always follow package dosage guidelines.`,
    safeAlternative: {
      name: matchedOTC.brand,
      reasonAr: "مناسب لحالتك المسجلة، التزم بالجرعة المحددة في النشرة الداخلية.",
      reasonEn: "Compatible with your record. Follow product label instructions.",
      discountCode: "SEGEL-PHARM-10",
      pharmacyPromo: "احصل على خصم 10% مع كود سجل في الصيدلية الشريكة",
      pharmacyPromoEn: "Enjoy 10% off with Segel voucher at partner pharmacies",
    },
  };
}
