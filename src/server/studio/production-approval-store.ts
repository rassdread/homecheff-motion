import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProductionApproval } from "@/lib/studio-2-production-approval";

/** No approval is seeded. The finished image order does not create one. */
export function readProductionApprovals(): ProductionApproval[] {
  try {
    const parsed = JSON.parse(readFileSync(path.join(process.cwd(), ".local-media", "orders", "approvals.json"), "utf8")) as { approvals?: ProductionApproval[] };
    return Array.isArray(parsed.approvals) ? parsed.approvals : [];
  } catch {
    return [];
  }
}
