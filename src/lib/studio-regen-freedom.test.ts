import assert from "node:assert/strict";
import test from "node:test";
import { keepBestVersion, paidRepairAllowed, resolveRegenFreedom } from "./studio-regen-freedom";

test("default freedom keeps paid repair behind owner review", () => {
  const settings = resolveRegenFreedom(null);
  assert.equal(settings.mode, "review_myself");
  assert.equal(paidRepairAllowed({
    settings,
    attemptsUsed: 0,
    extraHcUsed: 0,
    confirmedMaxHc: 80,
  }).allowed, false);
});

test("smart repair stays inside the confirmed maximum", () => {
  const settings = resolveRegenFreedom({ mode: "smart_repair" });
  assert.equal(paidRepairAllowed({
    settings,
    attemptsUsed: 0,
    extraHcUsed: 0,
    confirmedMaxHc: 40,
  }).allowed, true);
  assert.equal(paidRepairAllowed({
    settings,
    attemptsUsed: 1,
    extraHcUsed: 0,
    confirmedMaxHc: 40,
  }).allowed, false);
  assert.equal(paidRepairAllowed({
    settings,
    attemptsUsed: 0,
    extraHcUsed: 40,
    confirmedMaxHc: 40,
  }).allowed, false);
});

test("a weaker new take never replaces the better stored version", () => {
  assert.equal(keepBestVersion({ score: 0.8 }, { score: 0.6 }).score, 0.8);
  assert.equal(keepBestVersion({ score: 0.8 }, { score: 0.9 }).score, 0.9);
});
