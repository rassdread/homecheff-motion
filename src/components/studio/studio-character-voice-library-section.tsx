"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useDebouncedMarketplaceSearch } from "@/hooks/use-debounced-marketplace-search";
import {
  buildMarketplaceAppliedFilters,
  resolveMarketplaceSearchQuery,
} from "@/lib/studio-voice-marketplace-search";
import { StudioAudioPreviewPlayer } from "@/components/studio/studio-audio-preview-player";
import { StudioVoiceFavoriteButton } from "@/components/studio/studio-voice-favorite-button";
import { useOptionalUserVoiceLibrary } from "@/components/studio/studio-user-voice-library-provider";
import { useOptionalVoiceLibrary } from "@/components/studio/studio-voice-library-provider";
import { useActiveTranslator } from "@/i18n/client";
import type { VoiceLibraryCatalog } from "@/lib/studio-voice-library-catalog";
import {
  buildVoiceLibraryStats,
  voiceCategoryBadgeLabelKey,
} from "@/lib/studio-voice-accent-coverage";
import {
  CANONICAL_ACCENT_DEFINITIONS,
  type VoiceLibraryFilterOptions,
  type VoiceLibraryFilters,
} from "@/lib/studio-voice-accent-model";
import type { VoiceAccentCoverageRow } from "@/lib/studio-voice-accent-coverage";
import { voiceLanguageLabelKey } from "@/lib/studio-voice-language-labels";
import type { VoiceLibraryPayload } from "@/lib/studio-voice-library-client";
import {
  CharacterVoicePreviewError,
  requestCharacterVoicePreview,
} from "@/lib/studio-character-voice-preview-client";
import type { VoicePersonaResolvedPreset } from "@/lib/studio-voice-persona-presets";
import {
  buildFacetedAccentCoverage,
  buildFacetedCountryCoverage,
  buildFacetedMarketplaceFilterOptions,
  buildFacetedRegionCoverage,
  buildMarketplaceEntries,
  buildVoiceRecommendations,
  computeVoiceCompatibilityScore,
  filterMarketplaceEntries,
  type VoiceMarketplaceContext,
  type VoiceMarketplaceEntry,
  type VoiceRecommendation,
} from "@/lib/studio-voice-marketplace";
import {
  voiceAccessTierLabelKey,
  type VoiceGeographyFilterOption,
} from "@/lib/studio-voice-geography-model";
import { StudioMyVoicesSection } from "@/components/studio/studio-my-voices-section";
import {
  STUDIO_VOICE_PROFILE_IDS,
  getVoiceProfilePreset,
} from "@/lib/studio-voice-profiles";
import {
  isClonedVoiceProfileRef,
  parseVoiceProfileRef,
  safeFormatLibraryVoiceProfileRef,
} from "@/lib/studio-voice-profile-ref";
import {
  VOICE_PERSONA_GROUP_LABEL_KEYS,
  type VoicePersonaPresetGroupId,
} from "@/lib/studio-voice-persona-presets";
import { buildVoiceQuickPicks, type VoiceQuickPick } from "@/lib/studio-voice-center-ux";
import type { VoiceSelectionMemory } from "@/lib/studio-voice-selection-memory";

export type VoiceLibraryTab = "presets" | "persona" | "my_voice";

const BROWSE_PAGE_SIZE = 24;

const PERSONA_PREVIEW_TYPES = new Set(["chef", "garden", "designer", "community"]);

function previewTypeForPersonaGroup(groupId: string): string | undefined {
  return PERSONA_PREVIEW_TYPES.has(groupId) ? groupId : undefined;
}

export type VoiceSelectMeta = {
  voiceName?: string;
  personaLabelKey?: string;
  selectionMemory?: VoiceSelectionMemory;
};

type Props = {
  activeTab: VoiceLibraryTab;
  voiceEnabled: boolean;
  selectedProfile: string;
  onSelectProfile: (profile: string, meta?: VoiceSelectMeta) => void;
  characterId?: string | null;
  characterName?: string;
  language?: string;
  canModify?: boolean;
  isAdmin?: boolean;
  marketplaceContext?: VoiceMarketplaceContext;
  browseOpen?: boolean;
  onBrowseOpen?: () => void;
};

export type StudioVoiceRecommendationsPanelProps = {
  payload: VoiceLibraryPayload;
  marketplaceContext: VoiceMarketplaceContext;
  selectedProfile: string;
  onSelectProfile: (profile: string, meta?: VoiceSelectMeta) => void;
  characterId?: string | null;
  characterName?: string;
  language?: string;
  previewText: string;
  onPreviewError?: (message: string) => void;
  embedded?: boolean;
};

export type StudioVoicePersonaPresetsPanelProps = {
  personaPresets: VoicePersonaResolvedPreset[];
  selectedProfile: string;
  onSelectProfile: (profile: string, meta?: VoiceSelectMeta) => void;
  characterId?: string | null;
  characterName?: string;
  language?: string;
  previewText: string;
  onPreviewError?: (message: string) => void;
  embedded?: boolean;
  preferredGroupId?: VoicePersonaPresetGroupId;
};

export type StudioVoiceQuickPicksPanelProps = {
  payload: VoiceLibraryPayload;
  marketplaceContext: VoiceMarketplaceContext;
  selectedProfile: string;
  onSelectProfile: (profile: string, meta?: VoiceSelectMeta) => void;
  characterId?: string | null;
  characterName?: string;
  language?: string;
  previewText: string;
  onPreviewError?: (message: string) => void;
};

function accentLabelForFilter(accentId: string, t: (key: never) => string): string {
  const def = CANONICAL_ACCENT_DEFINITIONS.find((d) => d.id === accentId);
  return def ? t(def.labelKey as never) : accentId;
}

function VoiceMarketplaceActiveFilters({
  filters,
  setFilters,
  filterOptions,
  appliedSearchQuery,
  onClearSearch,
}: {
  filters: VoiceLibraryFilters;
  setFilters: Dispatch<SetStateAction<VoiceLibraryFilters>>;
  filterOptions: VoiceLibraryFilterOptions;
  appliedSearchQuery?: string;
  onClearSearch?: () => void;
}) {
  const t = useActiveTranslator();
  const chips: Array<{ key: keyof VoiceLibraryFilters; label: string }> = [];

  if (filters.countryId) {
    chips.push({
      key: "countryId",
      label: t(`studio.voiceLibrary.country.${filters.countryId}` as never),
    });
  }
  if (filters.regionId) {
    chips.push({
      key: "regionId",
      label: t(`studio.voiceLibrary.region.${filters.regionId}` as never),
    });
  }
  if (filters.accentId) {
    chips.push({ key: "accentId", label: accentLabelForFilter(filters.accentId, t) });
  }
  if (filters.language) {
    const langKey = voiceLanguageLabelKey(filters.language);
    chips.push({ key: "language", label: t(langKey as never) });
  }
  if (filters.gender) {
    const gender = filterOptions.genders.find((g) => g.value === filters.gender);
    chips.push({
      key: "gender",
      label: gender ? t(gender.labelKey as never) : filters.gender,
    });
  }
  if (filters.age) {
    const age = filterOptions.ages.find((a) => a.value === filters.age);
    chips.push({
      key: "age",
      label: age ? t(age.labelKey as never) : filters.age,
    });
  }
  if (filters.category) {
    const cat = filterOptions.categories?.find((c) => c.value === filters.category);
    chips.push({
      key: "category",
      label:
        filters.category === "my_clone"
          ? t("studio.voiceLibrary.badge.myVoice" as never)
          : cat
          ? t(cat.labelKey as never)
          : filters.category,
    });
  }
  if (appliedSearchQuery) {
    chips.push({ key: "query", label: `"${appliedSearchQuery}"` });
  }

  if (chips.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-violet-800">{t("studio.voiceLibrary.activeFilters")}</span>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => {
            if (chip.key === "query") {
              onClearSearch?.();
              setFilters((prev) => ({ ...prev, query: undefined }));
              return;
            }
            setFilters((prev) => ({ ...prev, [chip.key]: undefined }));
          }}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-900 hover:bg-violet-100"
        >
          {chip.label}
          <span aria-hidden>×</span>
        </button>
      ))}
      <button
        type="button"
        onClick={() => {
          onClearSearch?.();
          setFilters({});
        }}
        className="text-xs font-semibold text-[#0067B1] hover:underline"
      >
        {t("studio.voiceLibrary.resetFilters")}
      </button>
    </div>
  );
}

function VoiceMarketplaceGeographyChips({
  titleKey,
  options,
  activeValue,
  onSelect,
}: {
  titleKey: string;
  options: VoiceGeographyFilterOption[];
  activeValue?: string;
  onSelect: (value: string | undefined) => void;
}) {
  const t = useActiveTranslator();
  if (options.length === 0) {
    return null;
  }

  return (
    <div className="mt-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-violet-900">
        {t(titleKey as never)}
      </h4>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((row) => {
          const active = activeValue === row.value;
          return (
            <button
              key={row.value}
              type="button"
              onClick={() => onSelect(active ? undefined : row.value)}
              className={`min-h-[40px] rounded-full border px-3 py-1.5 text-xs font-semibold ${
                active
                  ? "border-violet-500 bg-violet-600 text-white"
                  : row.voiceCount === 0
                  ? "border-violet-100 bg-violet-50/50 text-violet-500"
                  : "border-violet-200 bg-white text-violet-900 hover:bg-violet-50"
              }`}
            >
              {t(row.labelKey as never)} ({row.voiceCount})
            </button>
          );
        })}
      </div>
    </div>
  );
}

function VoiceMarketplaceAccentChips({
  accentCoverage,
  filters,
  setFilters,
}: {
  accentCoverage: VoiceAccentCoverageRow[];
  filters: VoiceLibraryFilters;
  setFilters: Dispatch<SetStateAction<VoiceLibraryFilters>>;
}) {
  const t = useActiveTranslator();
  const coverage = accentCoverage;

  return (
    <div className="mt-4">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-violet-900">
        {t("studio.voiceLibrary.discoverByAccent")}
      </h4>
      <div className="mt-2 flex flex-wrap gap-2">
        {coverage.map((row) => {
          const active = filters.accentId === row.accentId;
          return (
            <button
              key={row.accentId}
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  accentId: active ? undefined : row.accentId,
                }))
              }
              className={`min-h-[40px] rounded-full border px-3 py-1.5 text-xs font-semibold ${
                active
                  ? "border-violet-500 bg-violet-600 text-white"
                  : row.voiceCount === 0
                  ? "border-violet-100 bg-violet-50/50 text-violet-500"
                  : "border-violet-200 bg-white text-violet-900 hover:bg-violet-50"
              }`}
            >
              {t(row.labelKey as never)} ({row.voiceCount})
            </button>
          );
        })}
      </div>
    </div>
  );
}

function resolvePersonaPreviewErrorMessage(
  error: unknown,
  t: (key: never) => string
): string {
  if (error instanceof CharacterVoicePreviewError && error.code === "VOICE_LIBRARY_ACCESS_DENIED") {
    return t("studio.voiceLibrary.ttsAccessDenied" as never);
  }
  if (error instanceof Error) {
    return error.message;
  }
  return t("studio.voiceCenter.previewFailed" as never);
}

function VoicePersonaPresetCard({
  preset,
  selected,
  previewBusy,
  ttsPreviewUrl,
  previewError,
  onPreview,
  onSelect,
}: {
  preset: VoicePersonaResolvedPreset;
  selected: boolean;
  previewBusy: boolean;
  ttsPreviewUrl?: string;
  previewError?: string;
  onPreview: () => void;
  onSelect: () => void;
}) {
  const t = useActiveTranslator();
  const canSelect = preset.available && Boolean(preset.voiceId.trim());

  return (
    <article
      className={`rounded-lg border px-3 py-2.5 text-left text-sm ${
        !canSelect
          ? "border-amber-200 bg-amber-50/80 text-amber-950"
          : selected
          ? "border-violet-400 bg-violet-50 font-semibold text-violet-950"
          : "border-violet-100 bg-white text-violet-900"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-violet-950">{t(preset.labelKey as never)}</p>
          {canSelect ?
            <>
              <p className="mt-0.5 text-xs text-violet-700">{preset.voiceName}</p>
              {preset.personaScore > 0 ?
                <p className="mt-0.5 text-xs text-violet-800">
                  {t("studio.voicePersona.personaScore", { score: preset.personaScore })}
                </p>
              : null}
              {preset.matchedAccentLabelKey ?
                <p className="mt-0.5 text-[11px] text-violet-600">
                  {t("studio.voicePersona.matchedAccent", {
                    accent: t(preset.matchedAccentLabelKey as never),
                  })}
                </p>
              : null}
              {preset.matchReasonKeys.length > 0 ?
                <ul className="mt-1 list-inside list-disc text-[10px] text-violet-600">
                  {preset.matchReasonKeys.map((key) => (
                    <li key={key}>{t(key as never)}</li>
                  ))}
                </ul>
              : null}
            </>
          : <>
              <p className="mt-0.5 text-xs text-amber-800">
                {t((preset.unavailableReasonKey ?? "studio.voicePersona.unavailable.noMatch") as never)}
              </p>
              {preset.unavailableSuggestionKey ?
                <p className="mt-1 text-[11px] text-amber-700">
                  {t(preset.unavailableSuggestionKey as never)}
                </p>
              : null}
            </>
          }
        </div>
        {canSelect ?
          <div className="flex shrink-0 flex-col gap-1.5">
            <button
              type="button"
              disabled={previewBusy}
              onClick={onPreview}
              className="min-h-[40px] rounded-full border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50 disabled:opacity-50"
            >
              {previewBusy ? t("button.loading") : t("studio.voiceCenter.preview")}
            </button>
            <button
              type="button"
              onClick={onSelect}
              className="min-h-[40px] rounded-full border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50"
            >
              {selected ? t("studio.voiceLibrary.selected") : t("studio.voiceLibrary.select")}
            </button>
          </div>
        : null}
      </div>
      {previewError ?
        <p className="mt-2 text-xs text-red-700">{previewError}</p>
      : null}
      {ttsPreviewUrl ?
        <div className="mt-2">
          <StudioAudioPreviewPlayer
            title={preset.voiceName}
            audioUrl={ttsPreviewUrl}
            source="voice_character"
            variant="compact"
            className="border-violet-100"
          />
        </div>
      : null}
      {canSelect && preset.previewUrl ?
        <div className="mt-2">
          <StudioAudioPreviewPlayer
            title={preset.voiceName}
            audioUrl={preset.previewUrl}
            source="voice_library"
            variant="compact"
            className="border-violet-100"
          />
        </div>
      : null}
    </article>
  );
}

const PersonaPresetGroupSection = memo(function PersonaPresetGroupSection({
  groupId,
  presets,
  open,
  onToggle,
  selectedProfile,
  previewBusyId,
  ttsPreviewById,
  previewErrorById,
  onPreview,
  onSelectProfile,
}: {
  groupId: string;
  presets: VoicePersonaResolvedPreset[];
  open: boolean;
  onToggle: () => void;
  selectedProfile: string;
  previewBusyId: string | null;
  ttsPreviewById: Record<string, string>;
  previewErrorById: Record<string, string>;
  onPreview: (preset: VoicePersonaResolvedPreset) => void;
  onSelectProfile: (profile: string, meta?: VoiceSelectMeta) => void;
}) {
  const t = useActiveTranslator();
  const groupLabelKey =
    VOICE_PERSONA_GROUP_LABEL_KEYS[groupId as keyof typeof VOICE_PERSONA_GROUP_LABEL_KEYS];

  return (
    <div className="rounded-lg border border-violet-100 bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-violet-50/60"
      >
        <span aria-hidden className="text-violet-600">
          {open ? "▼" : "▶"}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-semibold text-violet-950">
            {t(groupLabelKey as never)}
          </span>
          {!open ?
            <span className="text-[11px] text-violet-700">
              {t("studio.voiceCenter.personaGroupCount", { count: String(presets.length) })}
            </span>
          : null}
        </span>
      </button>
      {open ?
        <div className="border-t border-violet-100 px-3 pb-3 pt-2">
          <div className="grid gap-2 sm:grid-cols-2">
            {presets.map((preset) => {
              const canSelect = preset.available && Boolean(preset.voiceId.trim());
              const selectedRef = parseVoiceProfileRef(selectedProfile);
              const selected =
                canSelect &&
                selectedRef.kind === "library" &&
                selectedRef.providerVoiceId === preset.voiceId;
              return (
                <VoicePersonaPresetCard
                  key={preset.id}
                  preset={preset}
                  selected={selected}
                  previewBusy={previewBusyId === preset.id}
                  ttsPreviewUrl={ttsPreviewById[preset.id]}
                  previewError={previewErrorById[preset.id]}
                  onPreview={() => onPreview(preset)}
                  onSelect={() => {
                    const profileRef = safeFormatLibraryVoiceProfileRef(preset.voiceId);
                    if (!profileRef) {
                      return;
                    }
                    onSelectProfile(profileRef, {
                      voiceName: preset.voiceName,
                      personaLabelKey: preset.labelKey,
                    });
                  }}
                />
              );
            })}
          </div>
        </div>
      : null}
    </div>
  );
});

export const StudioVoicePersonaPresetsPanel = memo(function StudioVoicePersonaPresetsPanel({
  personaPresets,
  selectedProfile,
  onSelectProfile,
  characterId,
  characterName = "",
  language = "en",
  previewText,
  onPreviewError,
  embedded = false,
  preferredGroupId = "community",
}: StudioVoicePersonaPresetsPanelProps) {
  const t = useActiveTranslator();
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);
  const [ttsPreviewById, setTtsPreviewById] = useState<Record<string, string>>({});
  const [previewErrorById, setPreviewErrorById] = useState<Record<string, string>>({});

  const personaGroups = useMemo(() => {
    const groups = new Map<string, VoicePersonaResolvedPreset[]>();
    for (const preset of personaPresets) {
      const list = groups.get(preset.groupId) ?? [];
      list.push(preset);
      groups.set(preset.groupId, list);
    }
    return [...groups.entries()];
  }, [personaPresets]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const effectiveOpenGroups = useMemo(() => {
    const next: Record<string, boolean> = {};
    for (const [groupId] of personaGroups) {
      next[groupId] = openGroups[groupId] ?? groupId === preferredGroupId;
    }
    return next;
  }, [personaGroups, openGroups, preferredGroupId]);

  const toggleGroup = useCallback((groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !(prev[groupId] ?? groupId === preferredGroupId),
    }));
  }, [preferredGroupId]);

  if (personaPresets.length === 0) {
    return null;
  }

  const handlePreview = async (preset: VoicePersonaResolvedPreset) => {
    const profileRef = safeFormatLibraryVoiceProfileRef(preset.voiceId);
    if (!profileRef) {
      return;
    }
    setPreviewBusyId(preset.id);
    setPreviewErrorById((prev) => {
      const next = { ...prev };
      delete next[preset.id];
      return next;
    });
    try {
      const result = await requestCharacterVoicePreview({
        characterId: characterId ?? null,
        characterName,
        voiceProfile: profileRef,
        language,
        sampleLine: previewText,
        previewType: previewTypeForPersonaGroup(preset.groupId),
      });
      setTtsPreviewById((prev) => ({ ...prev, [preset.id]: result.audioUrl }));
    } catch (e) {
      const message = resolvePersonaPreviewErrorMessage(e, t);
      setPreviewErrorById((prev) => ({ ...prev, [preset.id]: message }));
      onPreviewError?.(message);
    } finally {
      setPreviewBusyId(null);
    }
  };

  return (
    <section className={embedded ? undefined : "mt-6"}>
      {!embedded ?
        <>
          <h3 className="text-sm font-bold text-violet-950">
            {t("studio.voiceLibrary.personaPresets")}
          </h3>
          <p className="mt-1 text-xs text-violet-800">{t("studio.voiceLibrary.personaPresetsHint")}</p>
        </>
      : <p className="text-xs text-violet-800">{t("studio.voiceLibrary.personaPresetsHint")}</p>}
      <div className="mt-3 space-y-2">
        {personaGroups.map(([groupId, presets]) => (
          <PersonaPresetGroupSection
            key={groupId}
            groupId={groupId}
            presets={presets}
            open={effectiveOpenGroups[groupId] ?? false}
            onToggle={() => toggleGroup(groupId)}
            selectedProfile={selectedProfile}
            previewBusyId={previewBusyId}
            ttsPreviewById={ttsPreviewById}
            previewErrorById={previewErrorById}
            onPreview={(preset) => void handlePreview(preset)}
            onSelectProfile={onSelectProfile}
          />
        ))}
      </div>
    </section>
  );
});

function VoiceRecommendationCard({
  recommendation,
  selected,
  onSelect,
  onPreview,
  previewBusy,
  ttsPreviewUrl,
}: {
  recommendation: VoiceRecommendation;
  selected: boolean;
  onSelect: () => void;
  onPreview: () => void;
  previewBusy: boolean;
  ttsPreviewUrl?: string;
}) {
  const t = useActiveTranslator();
  const { entry, compatibilityScore, starRating } = recommendation;
  const stars = "★".repeat(starRating) + "☆".repeat(5 - starRating);
  const [catalogPreviewError, setCatalogPreviewError] = useState(false);

  return (
    <article className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-violet-950">{entry.name}</p>
          <p className="mt-0.5 text-xs text-amber-900" aria-label={t("studio.voiceLibrary.compatibilityScore")}>
            {stars} · {compatibilityScore}%
          </p>
          {entry.accentLabelKey ?
            <p className="mt-0.5 text-xs text-violet-800">
              {t(entry.accentLabelKey as never)}
            </p>
          : null}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <StudioVoiceFavoriteButton voiceRef={entry.id} />
          <button
            type="button"
            disabled={previewBusy}
            onClick={onPreview}
            className="min-h-[40px] rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
          >
            {previewBusy ? t("button.loading") : t("studio.voiceCenter.preview")}
          </button>
          <button
            type="button"
            onClick={onSelect}
            className="min-h-[40px] rounded-full border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50"
          >
            {selected ? t("studio.voiceLibrary.selected") : t("studio.voiceLibrary.select")}
          </button>
        </div>
      </div>
      {ttsPreviewUrl ?
        <div className="mt-2">
          <StudioAudioPreviewPlayer
            title={entry.name}
            audioUrl={ttsPreviewUrl}
            source="voice_character"
            variant="compact"
            className="border-amber-200"
          />
        </div>
      : null}
      {entry.previewUrl && !catalogPreviewError ?
        <div className="mt-2">
          <StudioAudioPreviewPlayer
            title={entry.name}
            audioUrl={entry.previewUrl}
            source="voice_library"
            variant="compact"
            className="border-amber-200"
          />
        </div>
      : null}
      {entry.previewUrl ?
        <audio
          className="hidden"
          src={entry.previewUrl}
          onError={() => setCatalogPreviewError(true)}
          preload="none"
        />
      : null}
    </article>
  );
}

function buildRecommendationSelectionMemory(
  entry: VoiceMarketplaceEntry,
  marketplaceContext: VoiceMarketplaceContext,
  personaPresets: VoiceLibraryPayload["personaPresets"],
  personaLabelKey?: string
): VoiceSelectMeta {
  const match = computeVoiceCompatibilityScore(entry, marketplaceContext, personaPresets);
  const memory: VoiceSelectionMemory = {
    selectedAt: new Date().toISOString(),
    profileRef: entry.profileRef,
    voiceName: entry.name,
    compatibilityScore: match.score,
    matchedAccentId: entry.accentCanonicalId,
    matchedAccentLabelKey: entry.accentLabelKey,
    personaPresetId: personaLabelKey ? null : match.personaPresetId,
    personaLabelKey: personaLabelKey ?? match.personaLabelKey,
    matchingReasons: match.reasons,
  };
  return {
    voiceName: entry.name,
    personaLabelKey,
    selectionMemory: memory,
  };
}

export const StudioVoiceRecommendationsPanel = memo(function StudioVoiceRecommendationsPanel({
  payload,
  marketplaceContext,
  selectedProfile,
  onSelectProfile,
  characterId,
  characterName = "",
  language = "en",
  previewText,
  onPreviewError,
  embedded = false,
}: StudioVoiceRecommendationsPanelProps) {
  const t = useActiveTranslator();
  const userVoiceLibrary = useOptionalUserVoiceLibrary();
  const clones = userVoiceLibrary?.library?.voices ?? [];
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);
  const [ttsPreviewById, setTtsPreviewById] = useState<Record<string, string>>({});

  const recommendations = useMemo(
    () =>
      buildVoiceRecommendations({
        catalog: payload.catalog,
        clones,
        context: marketplaceContext,
        personaPresets: payload.personaPresets,
        limit: 6,
      }),
    [payload.catalog, payload.personaPresets, clones, marketplaceContext]
  );

  if (recommendations.length === 0) {
    return null;
  }

  const handlePreview = async (entry: VoiceMarketplaceEntry) => {
    setPreviewBusyId(entry.id);
    try {
      const result = await requestCharacterVoicePreview({
        characterId: characterId ?? null,
        characterName,
        voiceProfile: entry.profileRef,
        language,
        sampleLine: previewText,
        previewType: "generic",
      });
      setTtsPreviewById((prev) => ({ ...prev, [entry.id]: result.audioUrl }));
    } catch (e) {
      if (e instanceof CharacterVoicePreviewError && e.code === "VOICE_LIBRARY_ACCESS_DENIED") {
        onPreviewError?.(t("studio.voiceLibrary.ttsAccessDenied" as never));
      } else {
        onPreviewError?.(e instanceof Error ? e.message : t("studio.voiceCenter.previewFailed"));
      }
    } finally {
      setPreviewBusyId(null);
    }
  };

  return (
    <section className={embedded ? undefined : "mt-6"}>
      {!embedded ?
        <>
          <h3 className="text-sm font-bold text-violet-950">
            {t("studio.voiceLibrary.recommendations")}
          </h3>
          <p className="mt-1 text-xs text-violet-700">{t("studio.voiceLibrary.recommendationsHint")}</p>
        </>
      : <p className="text-xs text-violet-700">{t("studio.voiceLibrary.recommendationsHint")}</p>}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {recommendations.map((rec) => (
          <VoiceRecommendationCard
            key={rec.entry.id}
            recommendation={rec}
            selected={selectedProfile === rec.entry.profileRef}
            previewBusy={previewBusyId === rec.entry.id}
            ttsPreviewUrl={ttsPreviewById[rec.entry.id]}
            onPreview={() => void handlePreview(rec.entry)}
            onSelect={() =>
              onSelectProfile(
                rec.entry.profileRef,
                buildRecommendationSelectionMemory(
                  rec.entry,
                  marketplaceContext,
                  payload.personaPresets,
                  rec.personaLabelKey ?? undefined
                )
              )
            }
          />
        ))}
      </div>
    </section>
  );
});

const VoiceQuickPickCard = memo(function VoiceQuickPickCard({
  pick,
  selected,
  previewBusy,
  ttsPreviewUrl,
  onPreview,
  onSelect,
}: {
  pick: VoiceQuickPick;
  selected: boolean;
  previewBusy: boolean;
  ttsPreviewUrl?: string;
  onPreview: () => void;
  onSelect: () => void;
}) {
  const t = useActiveTranslator();
  const { entry } = pick;

  return (
    <article className="rounded-lg border border-violet-200 bg-violet-50/40 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700">
        {t(pick.labelKey as never)}
      </p>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-violet-950">{entry.name}</p>
          {entry.accentLabelKey ?
            <p className="mt-0.5 text-xs text-violet-800">{t(entry.accentLabelKey as never)}</p>
          : null}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <button
            type="button"
            disabled={previewBusy}
            onClick={onPreview}
            className="min-h-[44px] rounded-full border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50 disabled:opacity-50"
          >
            {previewBusy ? t("button.loading") : t("studio.voiceCenter.preview")}
          </button>
          <button
            type="button"
            onClick={onSelect}
            className="min-h-[44px] rounded-full border border-violet-400 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50"
          >
            {selected ? t("studio.voiceLibrary.selected") : t("studio.voiceLibrary.select")}
          </button>
        </div>
      </div>
      {ttsPreviewUrl ?
        <div className="mt-2">
          <StudioAudioPreviewPlayer
            title={entry.name}
            audioUrl={ttsPreviewUrl}
            source="voice_character"
            variant="compact"
            className="border-violet-100"
          />
        </div>
      : null}
    </article>
  );
});

export const StudioVoiceQuickPicksPanel = memo(function StudioVoiceQuickPicksPanel({
  payload,
  marketplaceContext,
  selectedProfile,
  onSelectProfile,
  characterId,
  characterName = "",
  language = "en",
  previewText,
  onPreviewError,
}: StudioVoiceQuickPicksPanelProps) {
  const t = useActiveTranslator();
  const userVoiceLibrary = useOptionalUserVoiceLibrary();
  const clones = userVoiceLibrary?.library?.voices ?? [];
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);
  const [ttsPreviewById, setTtsPreviewById] = useState<Record<string, string>>({});

  const quickPicks = useMemo(() => {
    const entries = buildMarketplaceEntries(payload.catalog, clones);
    return buildVoiceQuickPicks(entries, payload.personaPresets, 8);
  }, [payload.catalog, payload.personaPresets, clones]);

  if (quickPicks.length === 0) {
    return null;
  }

  const handlePreview = async (entry: VoiceMarketplaceEntry, previewType = "generic") => {
    setPreviewBusyId(entry.id);
    try {
      const result = await requestCharacterVoicePreview({
        characterId: characterId ?? null,
        characterName,
        voiceProfile: entry.profileRef,
        language,
        sampleLine: previewText,
        previewType,
      });
      setTtsPreviewById((prev) => ({ ...prev, [entry.id]: result.audioUrl }));
    } catch (e) {
      if (e instanceof CharacterVoicePreviewError && e.code === "VOICE_LIBRARY_ACCESS_DENIED") {
        onPreviewError?.(t("studio.voiceLibrary.ttsAccessDenied" as never));
      } else {
        onPreviewError?.(e instanceof Error ? e.message : t("studio.voiceCenter.previewFailed"));
      }
    } finally {
      setPreviewBusyId(null);
    }
  };

  return (
    <section>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-violet-900">
        {t("studio.voiceCenter.quickPicksTitle")}
      </h4>
      <p className="mt-1 text-xs text-violet-700">{t("studio.voiceCenter.quickPicksHint")}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {quickPicks.map((pick) => (
          <VoiceQuickPickCard
            key={pick.id}
            pick={pick}
            selected={selectedProfile === pick.entry.profileRef}
            previewBusy={previewBusyId === pick.entry.id}
            ttsPreviewUrl={ttsPreviewById[pick.entry.id]}
            onPreview={() =>
              void handlePreview(
                pick.entry,
                pick.labelKey.includes("chef")
                  ? "chef"
                  : pick.labelKey.includes("community")
                  ? "community"
                  : "generic"
              )
            }
            onSelect={() =>
              onSelectProfile(
                pick.entry.profileRef,
                buildRecommendationSelectionMemory(
                  pick.entry,
                  marketplaceContext,
                  payload.personaPresets
                )
              )
            }
          />
        ))}
      </div>
    </section>
  );
});

function VoiceMarketplaceCard({
  entry,
  selected,
  compatibilityScore,
  onSelect,
}: {
  entry: VoiceMarketplaceEntry;
  selected: boolean;
  compatibilityScore?: number;
  onSelect: () => void;
}) {
  const t = useActiveTranslator();
  const [previewError, setPreviewError] = useState(false);
  const catalogAudioRef = useRef<HTMLAudioElement>(null);

  const accentLabel = entry.accentLabelKey
    ? t(entry.accentLabelKey as never)
    : entry.accent || t("studio.voiceLibrary.badge.accentUnknown" as never);
  const languageLabel = entry.language
    ? t(voiceLanguageLabelKey(entry.language) as never)
    : t("studio.voiceLibrary.badge.languageUnknown" as never);
  const categoryKey =
    entry.isMyVoice
      ? "studio.voiceLibrary.badge.myVoice"
      : voiceCategoryBadgeLabelKey(entry.category);
  const accessKey = voiceAccessTierLabelKey(entry.accessTier);
  const geo = entry.geography;
  const countryLabel = geo.countryLabelKey ? t(geo.countryLabelKey as never) : null;
  const regionLabel = geo.regionLabelKey ? t(geo.regionLabelKey as never) : null;
  const geoLine = [countryLabel, regionLabel, accentLabel].filter(Boolean).join(" · ");

  return (
    <article
      className={`rounded-lg border p-3 ${selected ? "border-violet-400 bg-violet-50" : "border-violet-100 bg-white"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-violet-950">{entry.name}</p>
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-medium uppercase text-violet-800">
              {t(categoryKey as never)}
            </span>
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-sky-900">
              {t(accessKey as never)}
            </span>
            {entry.isMyVoice ?
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                {t("studio.voiceLibrary.badge.myVoice")}
              </span>
            : null}
          </div>
          {geoLine ?
            <p className="mt-1 text-xs font-medium text-violet-900">{geoLine}</p>
          : null}
          <p className="mt-1 text-xs text-violet-800">
            {[languageLabel, entry.gender, entry.age].filter(Boolean).join(" · ")}
          </p>
          {geo.locale ?
            <p className="mt-0.5 text-[10px] text-violet-600">
              {t("studio.voiceLibrary.card.locale", { locale: geo.locale })}
            </p>
          : null}
          {geo.useCase ?
            <p className="mt-0.5 text-[10px] text-violet-600">
              {t("studio.voiceLibrary.card.useCase", { useCase: geo.useCase })}
            </p>
          : null}
          <p className="mt-0.5 text-[10px] uppercase tracking-wide text-violet-500">
            {t("studio.voiceLibrary.providerLabel", { provider: entry.provider })}
          </p>
          {compatibilityScore !== undefined ?
            <p className="mt-1 text-xs font-medium text-violet-700">
              {t("studio.voiceLibrary.compatibilityScoreValue", { score: String(compatibilityScore) })}
            </p>
          : null}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          {entry.previewUrl ?
            <button
              type="button"
              onClick={() => void catalogAudioRef.current?.play()}
              className="min-h-[40px] rounded-full border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50"
            >
              {t("studio.voiceCenter.preview")}
            </button>
          : null}
          <button
            type="button"
            onClick={onSelect}
            className="min-h-[44px] rounded-full border border-violet-300 bg-white px-4 py-2 text-sm font-semibold text-violet-900 hover:bg-violet-50"
          >
            {selected ? t("studio.voiceLibrary.selected") : t("studio.voiceLibrary.select")}
          </button>
        </div>
      </div>
      {entry.previewUrl && !previewError ?
        <div className="mt-2">
          <StudioAudioPreviewPlayer
            title={entry.name}
            audioUrl={entry.previewUrl}
            source="voice_library"
            variant="compact"
            className="border-violet-100"
          />
        </div>
      : previewError ?
        <p className="mt-2 text-xs text-red-700">{t("studio.voiceLibrary.previewFailed")}</p>
      : null}
      {entry.previewUrl ?
        <audio
          ref={catalogAudioRef}
          className="hidden"
          src={entry.previewUrl}
          onError={() => setPreviewError(true)}
          preload="none"
        />
      : null}
    </article>
  );
}

function VoiceLibraryBrowsePanel({
  payload,
  filters,
  setFilters,
  selectedProfile,
  onSelectProfile,
  marketplaceContext,
  loadingVoices = false,
}: {
  payload: VoiceLibraryPayload;
  filters: VoiceLibraryFilters;
  setFilters: Dispatch<SetStateAction<VoiceLibraryFilters>>;
  selectedProfile: string;
  onSelectProfile: Props["onSelectProfile"];
  marketplaceContext: VoiceMarketplaceContext;
  loadingVoices?: boolean;
}) {
  const t = useActiveTranslator();
  const userVoiceLibrary = useOptionalUserVoiceLibrary();
  const voicesPending =
    payload.catalog.voices.length === 0 &&
    (loadingVoices || (payload.stats?.totalVoices ?? 0) > 0);

  const {
    searchInput,
    setSearchInput,
    debouncedSearch,
    flushSearch,
    clearSearch,
    isSearchPending,
  } = useDebouncedMarketplaceSearch();

  const appliedFilters = useMemo(
    () => buildMarketplaceAppliedFilters(filters, debouncedSearch),
    [filters, debouncedSearch]
  );
  const appliedSearchQuery = resolveMarketplaceSearchQuery(debouncedSearch);
  const filterKey = JSON.stringify(appliedFilters);
  const [searchedCatalog, setSearchedCatalog] = useState<VoiceLibraryCatalog | null>(null);
  const [searchedQuery, setSearchedQuery] = useState("");

  useEffect(() => {
    if (!appliedSearchQuery) {
      return;
    }
    const controller = new AbortController();
    const query = appliedSearchQuery;
    void fetch(`/api/studio/voice-library?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          return null;
        }
        return (await response.json()) as { catalog?: VoiceLibraryCatalog };
      })
      .then((body) => {
        if (controller.signal.aborted) {
          return;
        }
        setSearchedQuery(query);
        setSearchedCatalog(body?.catalog?.voices.length ? body.catalog : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSearchedQuery(query);
          setSearchedCatalog(null);
        }
      });
    return () => controller.abort();
  }, [appliedSearchQuery]);

  const clones = userVoiceLibrary?.library?.voices ?? [];
  const catalogForEntries =
    appliedSearchQuery && searchedQuery === appliedSearchQuery && searchedCatalog
      ? searchedCatalog
      : payload.catalog;

  const allEntries = useMemo(
    () => buildMarketplaceEntries(catalogForEntries, clones),
    [catalogForEntries, clones]
  );

  const facetedFilterOptions = useMemo(
    () => buildFacetedMarketplaceFilterOptions(allEntries, appliedFilters),
    [allEntries, appliedFilters]
  );

  const facetedAccentCoverage = useMemo(
    () => buildFacetedAccentCoverage(allEntries, appliedFilters),
    [allEntries, appliedFilters]
  );

  const facetedCountryCoverage = useMemo(
    () => buildFacetedCountryCoverage(allEntries, appliedFilters),
    [allEntries, appliedFilters]
  );

  const facetedRegionCoverage = useMemo(
    () => buildFacetedRegionCoverage(allEntries, appliedFilters),
    [allEntries, appliedFilters]
  );

  const allFiltered = useMemo(
    () => filterMarketplaceEntries(allEntries, appliedFilters),
    [allEntries, appliedFilters]
  );

  const [paging, setPaging] = useState({ filterKey, limit: BROWSE_PAGE_SIZE });
  const effectiveLimit = paging.filterKey === filterKey ? paging.limit : BROWSE_PAGE_SIZE;
  const visibleEntries = allFiltered.slice(0, effectiveLimit);
  const canLoadMore = effectiveLimit < allFiltered.length;

  const stats =
    payload.stats ??
    buildVoiceLibraryStats({
      catalog: payload.catalog,
      filterOptions: payload.filterOptions,
      personaPresets: payload.personaPresets,
    });

  const handleSelectEntry = (entry: VoiceMarketplaceEntry, personaLabelKey?: string) => {
    onSelectProfile(
      entry.profileRef,
      buildRecommendationSelectionMemory(
        entry,
        marketplaceContext,
        payload.personaPresets,
        personaLabelKey
      )
    );
  };

  if (voicesPending) {
    return (
      <section>
        <div className="rounded-xl border border-violet-200 bg-white p-4">
          <h3 className="text-sm font-bold text-violet-950">{t("studio.voiceLibrary.title")}</h3>
          <p className="mt-2 text-sm text-violet-700">{t("studio.voiceLibrary.loadingVoices")}</p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="rounded-xl border border-violet-200 bg-white p-4">
        <h3 className="text-sm font-bold text-violet-950">{t("studio.voiceLibrary.title")}</h3>
        <p className="mt-1 text-xs text-violet-700">
          {t("studio.voiceLibrary.stats.summary", {
            voices: stats.totalVoices,
            accents: stats.accentCount,
            languages: stats.languageCount,
            personas: stats.personaCount,
          })}
        </p>
        {stats.paginationLimited ?
          <p className="mt-1 text-xs text-amber-800">{t("studio.voiceLibrary.catalogLimited")}</p>
        : null}
      </div>

      <label className="mt-4 block text-xs font-medium text-violet-900">
        {t("studio.voiceLibrary.search")}
        <input
          type="search"
          className="mt-1 w-full min-h-[44px] rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
          value={searchInput}
          onChange={(e) => {
            const next = e.target.value;
            if (!next) {
              clearSearch();
              return;
            }
            setSearchInput(next);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              flushSearch();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              clearSearch();
            }
          }}
          placeholder={t("studio.voiceLibrary.searchPlaceholder")}
        />
      </label>
      {isSearchPending ?
        <p className="mt-1 text-xs text-violet-600" aria-live="polite">
          {t("studio.voiceLibrary.searchPending")}
        </p>
      : null}

      <p className="mt-4 text-xs text-violet-700">{t("studio.voiceLibrary.filter.hierarchyHint")}</p>

      <VoiceMarketplaceGeographyChips
        titleKey="studio.voiceLibrary.filter.country"
        options={facetedCountryCoverage}
        activeValue={filters.countryId}
        onSelect={(value) =>
          setFilters((prev) => ({
            ...prev,
            countryId: value,
            regionId: !value || prev.countryId !== value ? undefined : prev.regionId,
          }))
        }
      />

      {filters.countryId || facetedRegionCoverage.length > 0 ?
        <VoiceMarketplaceGeographyChips
          titleKey="studio.voiceLibrary.filter.region"
          options={facetedRegionCoverage}
          activeValue={filters.regionId}
          onSelect={(value) => setFilters((prev) => ({ ...prev, regionId: value }))}
        />
      : null}

      <VoiceMarketplaceAccentChips
        accentCoverage={facetedAccentCoverage}
        filters={filters}
        setFilters={setFilters}
      />

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-xs font-medium text-violet-900">
          {t("studio.voiceLibrary.filter.language")}
          <select
            className="mt-1 w-full min-h-[44px] rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
            value={filters.language ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, language: e.target.value || undefined }))
            }
          >
            <option value="">{t("studio.voiceLibrary.filter.all")}</option>
            {facetedFilterOptions.languages.map((language) => (
              <option key={language.value} value={language.value}>
                {t(voiceLanguageLabelKey(language.value) as never)} ({language.voiceCount})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-violet-900">
          {t("studio.voiceLibrary.filter.gender")}
          <select
            className="mt-1 w-full min-h-[44px] rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
            value={filters.gender ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, gender: e.target.value || undefined }))
            }
          >
            <option value="">{t("studio.voiceLibrary.filter.all")}</option>
            {facetedFilterOptions.genders.map((gender) => (
              <option key={gender.value} value={gender.value}>
                {t(gender.labelKey as never)} ({gender.voiceCount})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-violet-900">
          {t("studio.voiceLibrary.filter.age")}
          <select
            className="mt-1 w-full min-h-[44px] rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
            value={filters.age ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, age: e.target.value || undefined }))
            }
          >
            <option value="">{t("studio.voiceLibrary.filter.all")}</option>
            {facetedFilterOptions.ages.map((age) => (
              <option key={age.value} value={age.value}>
                {t(age.labelKey as never)} ({age.voiceCount})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-violet-900">
          {t("studio.voiceLibrary.filter.category")}
          <select
            className="mt-1 w-full min-h-[44px] rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
            value={filters.category ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, category: e.target.value || undefined }))
            }
          >
            <option value="">{t("studio.voiceLibrary.filter.all")}</option>
            {(facetedFilterOptions.categories ?? []).map((category) => (
              <option key={category.value} value={category.value}>
                {t(category.labelKey as never)} ({category.voiceCount})
              </option>
            ))}
          </select>
        </label>
      </div>

      <VoiceMarketplaceActiveFilters
        filters={filters}
        setFilters={setFilters}
        filterOptions={facetedFilterOptions}
        appliedSearchQuery={appliedSearchQuery}
        onClearSearch={clearSearch}
      />

      <p className="mt-4 text-xs font-medium text-violet-800">
        {visibleEntries.length >= allFiltered.length
          ? t("studio.voiceLibrary.stats.allVisible", { count: allFiltered.length })
          : t("studio.voiceLibrary.stats.visible", {
              visible: visibleEntries.length,
              filtered: allFiltered.length,
            })}
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {visibleEntries.map((entry) => {
          const match = computeVoiceCompatibilityScore(entry, marketplaceContext, payload.personaPresets);
          return (
            <VoiceMarketplaceCard
              key={`${entry.kind}-${entry.id}`}
              entry={entry}
              selected={selectedProfile === entry.profileRef}
              compatibilityScore={match.score}
              onSelect={() => handleSelectEntry(entry)}
            />
          );
        })}
      </div>

      {canLoadMore ?
        <button
          type="button"
          onClick={() =>
            setPaging({ filterKey, limit: effectiveLimit + BROWSE_PAGE_SIZE })
          }
          className="mt-3 min-h-[44px] w-full rounded-lg border border-violet-300 bg-white px-4 py-2 text-sm font-semibold text-violet-900 hover:bg-violet-50"
        >
          {t("studio.voiceLibrary.loadMore", {
            remaining: allFiltered.length - effectiveLimit,
          })}
        </button>
      : null}

      {allFiltered.length === 0 ?
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {t("studio.voiceLibrary.emptyWithFilters")}
        </p>
      : null}
    </section>
  );
}

export const StudioCharacterVoiceLibrarySection = memo(function StudioCharacterVoiceLibrarySection({
  activeTab,
  voiceEnabled: _voiceEnabled,
  selectedProfile,
  onSelectProfile,
  characterId: _characterId,
  characterName = "",
  language = "en",
  canModify: _canModify = false,
  isAdmin: _isAdmin = false,
  marketplaceContext: marketplaceContextProp,
  browseOpen = false,
  onBrowseOpen,
}: Props) {
  const t = useActiveTranslator();
  const library = useOptionalVoiceLibrary();
  const [filters, setFilters] = useState<VoiceLibraryFilters>({});
  const payload = library?.payload;

  const marketplaceContext: VoiceMarketplaceContext = useMemo(
    () => ({
      characterName,
      language,
      ...marketplaceContextProp,
    }),
    [characterName, language, marketplaceContextProp]
  );

  if (activeTab === "my_voice") {
    return (
      <div className="mt-6">
        <StudioMyVoicesSection
          selectedProfile={selectedProfile}
          characterId={_characterId}
          characterName={characterName}
          language={language}
          canModify={_canModify}
          onSelectProfile={onSelectProfile}
        />
        <p className="mt-4 text-xs text-violet-700">{t("studio.voiceLibrary.clonesInLibraryHint")}</p>
      </div>
    );
  }

  if (activeTab === "presets") {
    return (
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {STUDIO_VOICE_PROFILE_IDS.map((id) => {
          const selected = selectedProfile === id && !isClonedVoiceProfileRef(selectedProfile);
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectProfile(id)}
              className={`min-h-[44px] rounded-lg border px-3 py-2.5 text-left text-sm ${
                selected
                  ? "border-violet-400 bg-violet-50 font-semibold text-violet-950"
                  : "border-violet-100 bg-white text-violet-900 hover:bg-violet-50/80"
              }`}
            >
              {t(getVoiceProfilePreset(id).labelKey as never)}
            </button>
          );
        })}
      </div>
    );
  }

  if (!library) {
    return null;
  }

  if (library.loading) {
    return (
      <p className="mt-4 text-sm text-violet-700">{t("studio.voiceLibrary.loading")}</p>
    );
  }

  if (library.error) {
    return (
      <p className="mt-4 text-sm text-red-700">{library.error}</p>
    );
  }

  if (!payload) {
    return null;
  }

  const stats =
    payload.stats ??
    buildVoiceLibraryStats({
      catalog: payload.catalog,
      filterOptions: payload.filterOptions,
      personaPresets: payload.personaPresets,
    });

  if (!browseOpen) {
    return (
      <div className="rounded-xl border border-violet-200 bg-white p-4">
        <p className="text-sm text-violet-800">{t("studio.voiceCenter.libraryIntro")}</p>
        <p className="mt-2 text-xs text-violet-700">
          {t("studio.voiceLibrary.stats.summary", {
            voices: stats.totalVoices,
            accents: stats.accentCount,
            languages: stats.languageCount,
            personas: stats.personaCount,
          })}
        </p>
        <button
          type="button"
          onClick={onBrowseOpen}
          className="mt-4 min-h-[44px] rounded-full border border-violet-400 bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
        >
          {t("studio.voiceCenter.openLibrary")}
        </button>
      </div>
    );
  }

  return (
    <VoiceLibraryBrowsePanel
      payload={payload}
      filters={filters}
      setFilters={setFilters}
      selectedProfile={selectedProfile}
      onSelectProfile={onSelectProfile}
      marketplaceContext={marketplaceContext}
      loadingVoices={library.loadingVoices}
    />
  );
});
