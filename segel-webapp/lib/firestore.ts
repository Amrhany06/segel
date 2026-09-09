// lib/firestore.ts
// All Firestore read/write helpers. Never import firebase/auth here.
// Rule: raw national ID is NEVER passed in. Only hashed values.

import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  addDoc,
  query,
  orderBy,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Patient, MedicalDocument, Prescription, Diagnosis, LabResult, Alert, AccessGrant } from "@/lib/types";

// ── Patient ───────────────────────────────────────────────────────────────────

export async function createPatient(uid: string, data: Partial<Patient>) {
  const ref = doc(db, "patients", uid);
  await setDoc(ref, {
    ...data,
    createdAt: serverTimestamp(),
    recordVersion: 1,
    viewers: {},
    writers: {},
  });
}

export async function getPatient(uid: string): Promise<Patient | null> {
  const snap = await getDoc(doc(db, "patients", uid));
  if (!snap.exists()) return null;
  return snap.data() as Patient;
}

export async function updatePatient(uid: string, data: Partial<Patient>) {
  await updateDoc(doc(db, "patients", uid), {
    ...data,
  });
}

// ── Medical Documents ─────────────────────────────────────────────────────────

export async function addMedicalDocument(uid: string, doc_data: Omit<MedicalDocument, "id">) {
  const ref = collection(db, "patients", uid, "documents");
  const added = await addDoc(ref, { ...doc_data, uploadedAt: serverTimestamp() });
  return added.id;
}

export async function getDocuments(uid: string): Promise<MedicalDocument[]> {
  const q = query(
    collection(db, "patients", uid, "documents"),
    orderBy("uploadedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as MedicalDocument));
}

// ── Prescriptions ─────────────────────────────────────────────────────────────

export async function addPrescription(uid: string, rx: Omit<Prescription, "id">) {
  const ref = collection(db, "patients", uid, "prescriptions");
  const added = await addDoc(ref, rx);
  return added.id;
}

export async function getPrescriptions(uid: string): Promise<Prescription[]> {
  const snap = await getDocs(collection(db, "patients", uid, "prescriptions"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Prescription));
}

// ── Diagnoses ─────────────────────────────────────────────────────────────────

export async function addDiagnosis(uid: string, diag: Omit<Diagnosis, "id">) {
  const ref = collection(db, "patients", uid, "diagnoses");
  const added = await addDoc(ref, diag);
  return added.id;
}

export async function getDiagnoses(uid: string): Promise<Diagnosis[]> {
  const snap = await getDocs(collection(db, "patients", uid, "diagnoses"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Diagnosis));
}

// ── Lab Results ───────────────────────────────────────────────────────────────

export async function addLabResult(uid: string, lab: Omit<LabResult, "id">) {
  const ref = collection(db, "patients", uid, "labResults");
  const added = await addDoc(ref, lab);
  return added.id;
}

export async function getLabResults(uid: string): Promise<LabResult[]> {
  const snap = await getDocs(collection(db, "patients", uid, "labResults"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as LabResult));
}

// ── Alerts ────────────────────────────────────────────────────────────────────

export async function addAlert(uid: string, alert: Omit<Alert, "id">) {
  const ref = collection(db, "patients", uid, "alerts");
  const added = await addDoc(ref, { ...alert, createdAt: serverTimestamp() });
  return added.id;
}

export async function getAlerts(uid: string): Promise<Alert[]> {
  const q = query(
    collection(db, "patients", uid, "alerts"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Alert));
}

// ── Access Grants (Share) ─────────────────────────────────────────────────────

export async function createAccessGrant(uid: string, grant: Omit<AccessGrant, "id">) {
  const ref = collection(db, "patients", uid, "accessGrants");
  const added = await addDoc(ref, { ...grant, createdAt: serverTimestamp() });
  return added.id;
}

export async function getAccessGrants(uid: string): Promise<AccessGrant[]> {
  const snap = await getDocs(collection(db, "patients", uid, "accessGrants"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AccessGrant));
}
