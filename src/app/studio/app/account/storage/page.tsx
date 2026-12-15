import Link from "next/link";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { customerPlanLabel } from "@/lib/studio-2-customer-status";
import { OFFICIAL_PLAN_STORAGE_GB, type OfficialStoragePlanId } from "@/lib/studio-subscription-storage";
import { DECIMAL_GB_BYTES } from "@/lib/studio-storage-quota";
import { getAuthenticatedUser } from "@/server/auth/session";
import { loadUserStorageUsage } from "@/server/studio-account/studio-storage-enforcement";

export default async function StoragePage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return (
      <main>
        <h1>Mijn opslag</h1>
        <p><Link href="/login?next=%2Fstudio%2Fapp%2Faccount%2Fstorage">Log in</Link> om je opslag te zien.</p>
      </main>
    );
  }

  const locale = await resolveStudioRequestLocale();
  const usage = await loadUserStorageUsage(user.id);
  const planId = usage.planId as OfficialStoragePlanId;
  const limitGb = planId in OFFICIAL_PLAN_STORAGE_GB ? OFFICIAL_PLAN_STORAGE_GB[planId] : null;
  const usedGb = usage.permanentBytes / DECIMAL_GB_BYTES;

  return (
    <main>
      <h1>{locale === "en" ? "My storage" : "Mijn opslag"}</h1>
      <p>{locale === "en" ? "Plan" : "Plan"}: {customerPlanLabel(String(usage.planId), "", locale)}</p>
      <p>{locale === "en" ? "Used" : "Gebruikt"}: {usedGb.toFixed(2)} GB{limitGb == null ? "" : ` ${locale === "en" ? "of" : "van"} ${limitGb} GB`}</p>
      {usage.reservedBytes > 0 ? <p className="s2-muted">{locale === "en" ? "Reserved" : "Gereserveerd"}: {(usage.reservedBytes / DECIMAL_GB_BYTES).toFixed(2)} GB</p> : null}
      <p className="s2-muted">{locale === "en" ? "Marketplace video and the shared music catalogue do not count toward this Studio storage." : "Marketplace-video en de gedeelde muziekcatalogus tellen niet mee voor deze Studio-opslag."}</p>
    </main>
  );
}
