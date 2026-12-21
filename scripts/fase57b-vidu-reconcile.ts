/**
 * Reconcile running Vidu cost events with task status.
 * Does not start a new generation.
 */

import { reconcileRunningViduEvents } from "../src/server/studio/vidu-cost-reconcile";

async function main() {
  const apply = process.argv.includes("--apply");
  const result = await reconcileRunningViduEvents({ apply });
  console.log(JSON.stringify({
    apply,
    balanceCredits: result.balanceCredits,
    events: result.rows.length,
    stillRunning: result.stillRunning,
    completed: result.rows.filter((row) => row.nextStatus === "completed").length,
    failed: result.rows.filter((row) => row.nextStatus === "failed").length,
    credits: result.rows.reduce((sum, row) => sum + (row.credits ?? 0), 0),
    rows: result.rows,
  }, null, 2));
}

void main();
