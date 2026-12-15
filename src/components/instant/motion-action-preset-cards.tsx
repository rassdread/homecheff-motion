"use client";

import { useActiveTranslator } from "@/i18n/client";
import { studioVisual } from "@/lib/studio-visual-tokens";
import {
  MOTION_ACTION_PRESET_FEATURED_IDS,
  getMotionActionPreset,
} from "@/lib/motion-action-presets";
import { buildMotionActionPresetPrefillPackage } from "@/lib/assistant-prefill-engine";
import {
  buildAssistantPrefillRoute,
  storeAssistantPrefillPackage,
} from "@/lib/assistant-prefill-storage";
import { resolvePresetInputConfigurationById } from "@/lib/motion-preset-input-config";
import type { MotionActionPresetId } from "@/types/motion-action-presets";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  className?: string;
};

export function MotionActionPresetCards({ className = "" }: Props) {
  const t = useActiveTranslator();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<MotionActionPresetId | null>(null);
  const selected = selectedId ? resolvePresetInputConfigurationById(selectedId) : null;

  const handleSelect = (presetId: MotionActionPresetId) => {
    const pkg = buildMotionActionPresetPrefillPackage({ presetId });
    if (!pkg) {
      return;
    }
    storeAssistantPrefillPackage(pkg);
    router.push(buildAssistantPrefillRoute(pkg.targetRoute, pkg.id));
  };

  return (
    <section
      className={`mb-4 rounded-2xl border border-zinc-200 bg-white p-4 ${className}`}
      data-testid="motion-action-preset-cards"
    >
      <h2 className="text-sm font-semibold text-zinc-900">
        {t("instant.actionPresets.title" as never)}
      </h2>
      <p className="mt-1 text-xs text-zinc-500">
        {t("instant.actionPresets.subtitle" as never)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MOTION_ACTION_PRESET_FEATURED_IDS.map((presetId) => {
          const preset = getMotionActionPreset(presetId);
          if (!preset) {
            return null;
          }
          return (
            <button
              key={presetId}
              type="button"
              data-testid={`motion-action-preset-card-${presetId}`}
              className={`${studioVisual.btnOutline} flex flex-col items-start gap-1 px-3 py-2.5 text-left text-xs`}
              onClick={() => setSelectedId(presetId)}
            >
              <span className="font-semibold text-zinc-900">{preset.title}</span>
              <span className="line-clamp-2 text-[11px] text-zinc-500">
                {preset.shortDescription}
              </span>
            </button>
          );
        })}
      </div>
      {selected ? (
        <div className="mt-4 border-t border-zinc-200 pt-3" data-testid="creative-preset-inputs">
          <p className="text-sm font-semibold text-zinc-900">{selected.title}</p>
          <p className="mt-1 text-xs text-zinc-600">{selected.photoGuidanceNl}</p>
          <ul className="mt-2 space-y-2">
            {selected.slots.filter((slot) => slot.required).map((slot) => (
              <li key={slot.id} className="text-xs text-zinc-800">
                <span className="font-medium">{slot.titleNl}</span>
                <span className="mt-0.5 block text-zinc-500">{slot.guidanceNl}</span>
              </li>
            ))}
          </ul>
          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-zinc-700">Meer personaliseren</summary>
            <ul className="mt-2 space-y-2">
              {selected.slots.filter((slot) => !slot.required).map((slot) => (
                <li key={slot.id} className="text-xs text-zinc-600">{slot.titleNl}</li>
              ))}
            </ul>
          </details>
          <button
            type="button"
            className={`${studioVisual.btnOutline} mt-3 px-3 py-2 text-xs`}
            onClick={() => selectedId && handleSelect(selectedId)}
          >
            Ga verder
          </button>
          <p className="mt-2 text-[11px] text-zinc-500">{selected.safeFallbackNl}</p>
        </div>
      ) : null}
    </section>
  );
}
