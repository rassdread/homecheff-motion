/**
 * Writes a generic finish plan from measured stems and windows.
 * Episode files stay in the caller. This script only applies shared rules.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { planPublishFinish, type FinishPlanInput } from "../src/lib/studio-2-publish-finish";

const inputPath = process.argv[2];
const outputPath = process.argv[3];
if (!inputPath || !outputPath) {
  throw new Error("usage: plan-publish-finish.ts <input.json> <output.json>");
}
const input = JSON.parse(readFileSync(inputPath, "utf8")) as FinishPlanInput;
const plan = planPublishFinish(input);
writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`);
console.log(JSON.stringify({ ok: true, providerCalls: plan.providerCalls, subtitleY: plan.subtitleY, makerY: plan.makerY }));
