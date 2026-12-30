import { collection, doc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { detectConflicts } from "@/lib/rules/conflictDetection";
import type { LabResult, Prescription } from "@/lib/types";

/**
 * Checks the patient's record and stores alerts for newly found conflicts.
 * The rule id is the document id, so the header panel and the Alerts page can both
 * run this at the same time without saving the same alert twice.
 */
export async function syncAlerts(uid: string): Promise<void> {
  const alertsRef = collection(db, "patients", uid, "alerts");
  const [rxSnap, labSnap, alertSnap] = await Promise.all([
    getDocs(collection(db, "patients", uid, "prescriptions")),
    getDocs(collection(db, "patients", uid, "labResults")),
    getDocs(alertsRef),
  ]);

  const prescriptions = rxSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Prescription);
  const labResults = labSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as LabResult);
  const existingRuleIds = new Set(alertSnap.docs.map((d) => d.data().ruleId as string));

  for (const alert of detectConflicts(prescriptions, labResults)) {
    if (existingRuleIds.has(alert.ruleId)) continue;
    await setDoc(doc(alertsRef, alert.ruleId.replaceAll("/", "_")), {
      ...alert,
      createdAt: serverTimestamp(),
      recordVersionAtCreation: 1,
    });
  }
}
