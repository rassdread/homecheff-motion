/**
 * Customer-facing rows from the existing Growth wallet activity read.
 * The source does not supply a running balance or a project id.
 */

export type HcCustomerTransaction = {
  id: string;
  createdAt: string;
  description: string;
  deltaHc: number;
  direction: "credit" | "debit";
  product: string | null;
};

export function mapGrowthCustomerActivity(activity: unknown): HcCustomerTransaction[] {
  if (!Array.isArray(activity)) return [];
  const rows: HcCustomerTransaction[] = [];
  for (const entry of activity) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const createdAt = typeof row.createdAt === "string" ? row.createdAt : "";
    const description = typeof row.labelNl === "string" ? row.labelNl : "";
    const deltaHc = typeof row.deltaHc === "number" && Number.isFinite(row.deltaHc) ? row.deltaHc : null;
    const direction = row.direction === "credit" || row.direction === "debit" ? row.direction : null;
    if (!id || !createdAt || !description || deltaHc == null || deltaHc === 0 || !direction) continue;
    rows.push({
      id,
      createdAt,
      description,
      deltaHc,
      direction,
      product: typeof row.product === "string" ? row.product : null,
    });
  }
  return rows;
}
