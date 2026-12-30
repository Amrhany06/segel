// Run with `npm run test:rules` (needs the Firebase CLI and Java for the emulator).
import { readFileSync } from "node:fs";
import test, { after, before, describe } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

const future = Timestamp.fromMillis(Date.now() + 3_600_000);
const past = Timestamp.fromMillis(Date.now() - 3_600_000);

let env;
let alice;
let bob;
let anon;

const grant = (grantId, overrides = {}) => ({
  grantId,
  patientUid: "alice",
  permission: "readOnly",
  revoked: false,
  expiresAt: future,
  recordSnapshot: { displayName: "Alice" },
  ...overrides,
});

const note = (overrides = {}) => ({
  diagnosis: "Follow-up",
  notes: "BP 125/80",
  prescriptions: "",
  orders: "",
  followUp: "3 months",
  createdAt: serverTimestamp(),
  ...overrides,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-segel",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
  });
  await env.clearFirestore();
  alice = env.authenticatedContext("alice").firestore();
  bob = env.authenticatedContext("bob").firestore();
  anon = env.unauthenticatedContext().firestore();

  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "patients/alice"), { displayName: "Alice", cardId: "cardA", recordVersion: 1 });
    for (const name of ["documents", "prescriptions", "labResults", "diagnoses", "alerts", "accessGrants", "labBookings"]) {
      await setDoc(doc(db, `patients/alice/${name}/one`), { value: "private" });
    }
    await setDoc(doc(db, "emergencyPublic/cardA"), { cardId: "cardA", patientUid: "alice", displayName: "Alice" });
    await setDoc(doc(db, "emergencyPublic/cardOff"), { cardId: "cardOff", patientUid: "alice", disabled: true });
    await setDoc(doc(db, "publicGrants/read"), grant("read"));
    await setDoc(doc(db, "publicGrants/write"), grant("write", { permission: "readWrite" }));
    await setDoc(doc(db, "publicGrants/expired"), grant("expired", { permission: "readWrite", expiresAt: past }));
    await setDoc(doc(db, "publicGrants/revoked"), grant("revoked", { permission: "readWrite", revoked: true }));
    for (const id of ["read", "write", "expired", "revoked"]) {
      await setDoc(doc(db, `publicGrants/${id}/doctorNotes/one`), note());
    }
  });
});

after(() => env?.cleanup());

describe("patient record", () => {
  test("the owner reads and writes it", async () => {
    await assertSucceeds(getDoc(doc(alice, "patients/alice")));
    await assertSucceeds(getDocs(collection(alice, "patients/alice/prescriptions")));
    await assertSucceeds(addDoc(collection(alice, "patients/alice/labBookings"), { status: "demo" }));
    const batch = writeBatch(alice);
    batch.set(doc(collection(alice, "patients/alice/documents")), { type: "prescription" });
    batch.set(doc(alice, "patients/alice"), { recordVersion: increment(1) }, { merge: true });
    await assertSucceeds(batch.commit());
  });

  test("another signed-in user cannot read any of it", async () => {
    await assertFails(getDoc(doc(bob, "patients/alice")));
    for (const name of ["documents", "prescriptions", "labResults", "diagnoses", "alerts", "accessGrants", "labBookings", "doctorNotes"]) {
      await assertFails(getDocs(collection(bob, `patients/alice/${name}`)));
      await assertFails(getDoc(doc(bob, `patients/alice/${name}/one`)));
    }
  });

  test("another signed-in user cannot write to it", async () => {
    await assertFails(setDoc(doc(bob, "patients/alice"), { displayName: "x" }, { merge: true }));
    await assertFails(setDoc(doc(bob, "patients/alice/prescriptions/x"), { drugName: "x" }));
    await assertFails(addDoc(collection(bob, "patients/alice/doctorNotes"), note()));
    await assertFails(deleteDoc(doc(bob, "patients/alice/prescriptions/one")));
  });

  test("a signed-out visitor cannot read, list or search it", async () => {
    await assertFails(getDoc(doc(anon, "patients/alice")));
    await assertFails(getDocs(collection(anon, "patients")));
    await assertFails(getDocs(query(collection(anon, "patients"), where("cardId", "==", "cardA"))));
    await assertFails(addDoc(collection(anon, "patients/alice/doctorNotes"), note()));
  });
});

describe("emergency card", () => {
  test("anyone can open a card by id, but not list cards", async () => {
    await assertSucceeds(getDoc(doc(anon, "emergencyPublic/cardA")));
    await assertSucceeds(getDoc(doc(anon, "emergencyPublic/missing")));
    await assertFails(getDocs(collection(anon, "emergencyPublic")));
    await assertFails(getDocs(query(collection(bob, "emergencyPublic"), where("cardId", "==", "cardA"))));
  });

  test("a disabled card is hidden from everyone but the owner", async () => {
    await assertFails(getDoc(doc(anon, "emergencyPublic/cardOff")));
    await assertFails(getDoc(doc(bob, "emergencyPublic/cardOff")));
    await assertSucceeds(getDoc(doc(alice, "emergencyPublic/cardOff")));
  });

  test("only the owner can change a card", async () => {
    await assertSucceeds(setDoc(doc(alice, "emergencyPublic/cardA"), { bloodType: "O+" }, { merge: true }));
    await assertFails(setDoc(doc(bob, "emergencyPublic/cardA"), { bloodType: "AB-" }, { merge: true }));
    await assertFails(setDoc(doc(bob, "emergencyPublic/cardA"), { cardId: "cardA", patientUid: "bob" }));
    await assertFails(setDoc(doc(bob, "emergencyPublic/cardB"), { cardId: "cardB", patientUid: "alice" }));
    await assertFails(setDoc(doc(anon, "emergencyPublic/cardC"), { cardId: "cardC", patientUid: "alice" }));
  });
});

describe("share links", () => {
  test("a live link opens without signing in, but links cannot be listed", async () => {
    await assertSucceeds(getDoc(doc(anon, "publicGrants/read")));
    await assertSucceeds(getDoc(doc(anon, "publicGrants/missing")));
    await assertFails(getDocs(collection(anon, "publicGrants")));
    await assertFails(getDocs(query(collection(bob, "publicGrants"), where("patientUid", "==", "alice"))));
  });

  test("expired and revoked links are closed to everyone but the owner", async () => {
    for (const id of ["expired", "revoked"]) {
      await assertFails(getDoc(doc(anon, `publicGrants/${id}`)));
      await assertFails(getDoc(doc(bob, `publicGrants/${id}`)));
      await assertSucceeds(getDoc(doc(alice, `publicGrants/${id}`)));
    }
  });

  test("only the patient creates, extends and revokes links", async () => {
    await assertSucceeds(setDoc(doc(alice, "publicGrants/new"), grant("new")));
    await assertSucceeds(updateDoc(doc(alice, "publicGrants/new"), { revoked: true }));
    await assertFails(setDoc(doc(bob, "publicGrants/forged"), grant("forged")));
    await assertFails(updateDoc(doc(bob, "publicGrants/expired"), { expiresAt: future }));
    await assertFails(updateDoc(doc(anon, "publicGrants/read"), { permission: "readWrite" }));
  });
});

describe("visit notes on a share link", () => {
  const notes = (db, id) => collection(db, `publicGrants/${id}/doctorNotes`);

  test("a live read-write link can add notes, also when signed out", async () => {
    await assertSucceeds(addDoc(notes(anon, "write"), note()));
    await assertSucceeds(addDoc(notes(bob, "write"), note()));
  });

  test("read-only, expired, revoked and unknown links cannot", async () => {
    for (const id of ["read", "expired", "revoked", "missing"]) await assertFails(addDoc(notes(anon, id), note()));
  });

  test("malformed notes are rejected", async () => {
    const incomplete = note();
    delete incomplete.notes;
    await assertFails(addDoc(notes(anon, "write"), incomplete));
    await assertFails(addDoc(notes(anon, "write"), note({ doctorName: "Dr. Fake" })));
    await assertFails(addDoc(notes(anon, "write"), note({ diagnosis: 42 })));
    await assertFails(addDoc(notes(anon, "write"), note({ notes: "x".repeat(2001) })));
    await assertFails(addDoc(notes(anon, "write"), note({ createdAt: past })));
  });

  test("notes are readable through a live link and by the patient", async () => {
    await assertSucceeds(getDocs(notes(anon, "write")));
    await assertSucceeds(getDocs(notes(anon, "read")));
    for (const id of ["expired", "revoked"]) {
      await assertFails(getDocs(notes(anon, id)));
      await assertFails(getDocs(notes(bob, id)));
      await assertSucceeds(getDocs(notes(alice, id)));
    }
  });

  test("nobody edits a note and only the patient deletes one", async () => {
    await assertFails(updateDoc(doc(anon, "publicGrants/write/doctorNotes/one"), { notes: "changed" }));
    await assertFails(updateDoc(doc(alice, "publicGrants/write/doctorNotes/one"), { notes: "changed" }));
    await assertFails(deleteDoc(doc(anon, "publicGrants/write/doctorNotes/one")));
    await assertFails(deleteDoc(doc(bob, "publicGrants/write/doctorNotes/one")));
    await assertSucceeds(deleteDoc(doc(alice, "publicGrants/write/doctorNotes/one")));
  });
});

test("everything else is denied", async () => {
  await assertFails(getDoc(doc(alice, "other/one")));
  await assertFails(setDoc(doc(alice, "other/one"), { value: 1 }));
});
