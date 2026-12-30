// lib/crypto/demoHealthPass.ts
// Concept demo of a "health pass": a patient proves one health fact without sharing the record.
// This is NOT a zero-knowledge proof and nothing is checked against the patient's data.
// Every screen that shows a pass must say so.

export type DemoClaimType = "viral_clearance" | "chronic_stability" | "allergy_clearance" | "blood_type";

export interface DemoHealthPass {
  id: string;
  claimType: DemoClaimType;
  commitmentHash: string;
}

export const DEMO_HEALTH_CLAIMS: {
  type: DemoClaimType;
  titleAr: string;
  titleEn: string;
}[] = [
  { type: "viral_clearance", titleAr: "الخلو من التهاب الكبد B وC", titleEn: "No hepatitis B or C" },
  { type: "chronic_stability", titleAr: "استقرار السكر التراكمي (أقل من 7%)", titleEn: "Stable HbA1c (below 7.0%)" },
  { type: "allergy_clearance", titleAr: "عدم وجود حساسية من البنسلين", titleEn: "No penicillin allergy" },
  { type: "blood_type", titleAr: "فصيلة الدم", titleEn: "Blood type" },
];

export async function createDemoHealthPass(claimType: DemoClaimType): Promise<DemoHealthPass> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`segel-demo:${claimType}:${crypto.randomUUID()}`)
  );
  const commitmentHash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { id: `DEMO-${commitmentHash.slice(0, 10).toUpperCase()}`, claimType, commitmentHash };
}
