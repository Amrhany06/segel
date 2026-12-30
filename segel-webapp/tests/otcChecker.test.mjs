import test from "node:test";
import assert from "node:assert/strict";
import { checkOTCInteraction } from "../lib/rules/otcChecker.ts";

const warfarin = [{ drugName: "Marevan", genericName: "Warfarin", status: "Active" }];

test("an NSAID with a blood thinner is high risk", () => {
  const result = checkOTCInteraction("Brufen", warfarin);
  assert.equal(result.severity, "high");
  assert.deepEqual(result.conflictingMeds, ["Marevan"]);
});

test("a cold medicine with hypertension is a warning", () => {
  assert.equal(checkOTCInteraction("Congestal", [], ["Essential Hypertension"]).severity, "warning");
});

test("a listed medicine with no conflict is reported as such", () => {
  assert.equal(checkOTCInteraction("Panadol", warfarin).severity, "safe");
});

test("Arabic names and partial names still match", () => {
  assert.equal(checkOTCInteraction("بروفين", warfarin).severity, "high");
  assert.equal(checkOTCInteraction("Cataflam 50mg", warfarin).severity, "high");
  assert.equal(checkOTCInteraction("volta", warfarin).severity, "high");
});

test("medicines we do not know are never called safe", () => {
  for (const name of ["Amoxicillin", "Tramadol", "xyz", "", "a"]) {
    const result = checkOTCInteraction(name, []);
    assert.equal(result.severity, "unknown", name);
    assert.equal(result.isSafe, false, name);
  }
});
