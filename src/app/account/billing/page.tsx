import { Suspense } from "react";
import { StudioUnifiedBillingDashboard } from "@/components/account/studio-unified-billing-dashboard";
import { getTranslator } from "@/i18n";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { studioVisual } from "@/lib/studio-visual-tokens";
import { getAuthenticatedUser } from "@/server/auth/session";
import { loadStudioAccountOverview } from "@/server/studio-account/studio-account-service";
import { getPlanBenefits } from "@/server/studio-account/studio-billing-policy-service";
import { decideUserStorageQuota } from "@/server/studio-account/studio-storage-enforcement";
import { DECIMAL_GB_BYTES } from "@/lib/studio-storage-quota";

export default async function AccountBillingPage() {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const t = getTranslator(await resolveStudioRequestLocale());
  const overview = await loadStudioAccountOverview(user.id, user.email);
  const planBenefits = await getPlanBenefits(overview.account.studioPlan);
  const storage = await decideUserStorageQuota(user.id, 0);
  const gb = (bytes: number) => (bytes / DECIMAL_GB_BYTES).toFixed(2);
  const storageFull = storage.limitBytes != null && storage.usedBytes >= storage.limitBytes;
  const storageWarning =
    storage.percentUsed != null && storage.percentUsed >= 80 && !storageFull;

  return (
    <div className="space-y-4">
      <div className={`${studioVisual.cardOnDark} p-5`}>
        <h2 className="text-lg font-semibold text-white">{t("account.billing.pageTitle")}</h2>
        <p className="mt-2 text-sm text-white/60">
          {t("account.billing.pageIntro", { percent: planBenefits.creditDiscountPercent })}
        </p>
      </div>
      {storage.limitBytes != null ? (
        <div className={`${studioVisual.cardOnDark} p-5`}>
          <h3 className="text-base font-semibold text-white">{t("account.billing.storageUsageTitle")}</h3>
          <p className="mt-2 text-sm text-white/80">
            {t("account.billing.storageUsageBody", {
              used: gb(storage.usedBytes),
              limit: gb(storage.limitBytes),
            })}
          </p>
          <p className="mt-1 text-sm text-white/60">
            {t("account.billing.storageRemaining", { remaining: gb(storage.remainingBytes ?? 0) })}
            {" · "}
            {t("account.billing.storagePercent", { percent: storage.percentUsed ?? 0 })}
          </p>
          {storageWarning ? (
            <p className="mt-2 text-sm text-amber-200">{t("account.billing.storageWarning")}</p>
          ) : null}
          {storageFull ? (
            <p className="mt-2 text-sm text-amber-200">{t("account.billing.storageFull")}</p>
          ) : null}
          <p className="mt-2 text-sm text-white/60">{t("account.billing.storageUpgrade")}</p>
          {storage.unresolvedCount > 0 ? (
            <p className="mt-2 text-sm text-amber-200">
              {t("account.billing.storageUnresolved", { count: storage.unresolvedCount })}
            </p>
          ) : null}
        </div>
      ) : null}
      <Suspense
        fallback={
          <div className={`${studioVisual.cardOnDark} p-5 text-sm text-white/60`}>
            {t("account.billing.loading")}
          </div>
        }
      >
        <StudioUnifiedBillingDashboard
          initial={overview}
          planDiscountPercent={planBenefits.creditDiscountPercent}
        />
      </Suspense>
    </div>
  );
}
