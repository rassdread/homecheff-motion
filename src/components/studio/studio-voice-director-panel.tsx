"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  STUDIO_NARRATION_MODES,
  STUDIO_VOICE_PROFILE_IDS,
  getVoiceProfilePreset,
  normalizeStudioNarrationMode,
  profileIdForNarrationMode,
  voiceStyleFromProfile,
  type StudioVoiceProfileId,
} from "@/lib/studio-voice-profiles";
import {
  isProviderVoiceProfileRef,
  resolvePlanningVoiceProfile,
} from "@/lib/studio-voice-profile-ref";
import {
  applyVoiceProfileToneHints,
  buildVoiceScriptBundle,
} from "@/lib/studio-voice-script-builder";
import { analyzeVoiceDirector } from "@/lib/studio-voice-director";
import { useActiveTranslator } from "@/i18n/client";
import type { TranslationKey } from "@/i18n";
import type { StudioStoryboardDetail } from "@/types/studio-api";
import { StudioSubtitlePreviewPanel } from "@/components/studio/studio-subtitle-preview-panel";
import { StudioVoicePreviewPanel } from "@/components/studio/studio-voice-preview-panel";
import { updateStudioStoryboardApi } from "@/lib/studio-storyboards-client";
import { KNOWN_TTS_MODELS } from "@/lib/elevenlabs-voice";
import { quoteLockedSpeechCharge } from "@/lib/elevenlabs-audio-pricing";
import { resolveVoiceModelRoute } from "@/lib/studio-voice-model-route";
import { applyVoicePerformance } from "@/lib/studio-voice-performance";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

type Props = {
  storyboard: StudioStoryboardDetail;
  canModify?: boolean;
  onStoryboardUpdated?: (storyboard: StudioStoryboardDetail) => void;
};

const VOICE_LANGUAGES = ["en", "nl", "es", "fr"] as const;

function resolveVoiceStyleForProfile(voiceProfile: string, fallback?: string): string {
  if (isProviderVoiceProfileRef(voiceProfile)) {
    return fallback?.trim() || "balanced";
  }
  return voiceStyleFromProfile(voiceProfile as StudioVoiceProfileId);
}

export function StudioVoiceDirectorPanel({
  storyboard,
  canModify,
  onStoryboardUpdated,
}: Props) {
  const t = useActiveTranslator();
  const [enabled, setEnabled] = useState(storyboard.voiceEnabled ?? false);
  const [language, setLanguage] = useState(storyboard.voiceLanguage ?? "en");
  const [narrationMode, setNarrationMode] = useState(
    normalizeStudioNarrationMode(storyboard.narrationMode)
  );
  const [voiceProfile, setVoiceProfile] = useState(
    resolvePlanningVoiceProfile(storyboard.voiceProfile)
  );
  const [generatedScript, setGeneratedScript] = useState(
    storyboard.voiceNarrationScript?.trim() ?? ""
  );
  const [speechModelId, setSpeechModelId] = useState(storyboard.speechModelId ?? "");
  const [saveBusy, setSaveBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setEnabled(storyboard.voiceEnabled ?? false);
      setLanguage(storyboard.voiceLanguage ?? "en");
      setNarrationMode(normalizeStudioNarrationMode(storyboard.narrationMode));
      setVoiceProfile(resolvePlanningVoiceProfile(storyboard.voiceProfile));
      setGeneratedScript(storyboard.voiceNarrationScript?.trim() ?? "");
      setSpeechModelId(storyboard.speechModelId ?? "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    storyboard.voiceEnabled,
    storyboard.voiceLanguage,
    storyboard.narrationMode,
    storyboard.voiceProfile,
    storyboard.voiceNarrationScript,
    storyboard.speechModelId,
  ]);

  const draftStoryboard = useMemo(
    (): StudioStoryboardDetail => ({
      ...storyboard,
      voiceEnabled: enabled,
      voiceLanguage: language,
      voiceStyle: resolveVoiceStyleForProfile(voiceProfile, storyboard.voiceStyle),
      voiceProfile,
      narrationMode,
      voiceNarrationScript: generatedScript,
    }),
    [storyboard, enabled, language, voiceProfile, narrationMode, generatedScript]
  );

  const report = useMemo(() => analyzeVoiceDirector(draftStoryboard), [draftStoryboard]);

  const handleModeChange = (mode: string) => {
    const normalized = normalizeStudioNarrationMode(mode);
    setNarrationMode(normalized);
    if (!isProviderVoiceProfileRef(voiceProfile)) {
      setVoiceProfile(profileIdForNarrationMode(normalized));
    }
  };

  const handleGenerateNarration = useCallback(() => {
    const bundle = applyVoiceProfileToneHints(
      buildVoiceScriptBundle({
        storyboard,
        narrationMode,
        aiDirectorPrompt: storyboard.aiDirectorPrompt,
        language,
      }),
      getVoiceProfilePreset(voiceProfile)
    );
    setGeneratedScript(bundle.fullNarration);
  }, [storyboard, narrationMode, language, voiceProfile]);

  const handleSaveSettings = async () => {
    if (!canModify) {
      return;
    }
    setSaveBusy(true);
    try {
      const res = await updateStudioStoryboardApi(storyboard.id, {
        voiceEnabled: enabled,
        voiceLanguage: language,
        voiceStyle: resolveVoiceStyleForProfile(voiceProfile, storyboard.voiceStyle),
        voiceProfile,
        narrationMode,
        voiceNarrationScript: generatedScript,
        speechModelId,
      });
      if (res.ok && res.data.storyboard) {
        onStoryboardUpdated?.(res.data.storyboard);
      }
    } finally {
      setSaveBusy(false);
    }
  };

  const handleCopyScript = async () => {
    const text = generatedScript || report.script.fullNarration;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (storyboard.scenes.length === 0) {
    return null;
  }

  return (
    <div className="mb-6 rounded-2xl border border-violet-200/60 bg-gradient-to-br from-violet-50/80 to-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-zinc-900">{t("studio.voice.title")}</p>
          <p className="mt-0.5 text-xs text-zinc-600">{t("studio.voice.hint")}</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-zinc-800">
          <input
            type="checkbox"
            checked={enabled}
            disabled={!canModify}
            onChange={(e) => setEnabled(e.target.checked)}
            className="rounded border-zinc-300"
          />
          {t("studio.voice.enabled")}
        </label>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-zinc-700">
          {t("studio.voice.language")}
          <select
            value={language}
            disabled={!canModify || !enabled}
            onChange={(e) => setLanguage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
          >
            {VOICE_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {t(`studio.voice.lang.${code}` as TranslationKey)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-zinc-700">
          {t("studio.voice.narrationMode")}
          <select
            value={narrationMode}
            disabled={!canModify || !enabled}
            onChange={(e) => handleModeChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
          >
            {STUDIO_NARRATION_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`studio.voice.mode.${mode}` as TranslationKey)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-zinc-700 sm:col-span-2">
          {t("studio.voice.preset")}
          {isProviderVoiceProfileRef(voiceProfile) ?
            <p className="mt-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1.5 text-sm text-violet-950">
              {t(report.presetLabelKey as TranslationKey)}
            </p>
          : <select
              value={voiceProfile}
              disabled={!canModify || !enabled}
              onChange={(e) => setVoiceProfile(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
            >
              {STUDIO_VOICE_PROFILE_IDS.map((id) => (
                <option key={id} value={id}>
                  {t(getVoiceProfilePreset(id).labelKey as TranslationKey)}
                </option>
              ))}
            </select>
          }
        </label>
      </div>

      {enabled ?
        <>
          <p className="mt-3 text-xs text-zinc-600">
            {t("studio.voice.score", { score: report.voiceScore })} ·{" "}
            {t("studio.voice.duration", { seconds: report.timing.estimatedSeconds })} ·{" "}
            {t("studio.voice.pace", { wpm: report.timing.speakingSpeedWpm })} ·{" "}
            {t("studio.voice.credits", { credits: report.estimatedCredits })}
          </p>

          {report.timing.warnings.length > 0 ?
            <ul className="mt-2 space-y-1">
              {report.timing.warnings.slice(0, 4).map((warning, index) => (
                <li
                  key={`${warning.code}-${index}`}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-950"
                >
                  {t(warning.messageKey as TranslationKey, warning.params)}
                </li>
              ))}
            </ul>
          : null}

          <label className="mt-4 block text-xs font-medium text-zinc-700">
            {t("studio.voice.scriptLabel")}
            <textarea
              value={generatedScript || report.script.fullNarration}
              onChange={(e) => setGeneratedScript(e.target.value)}
              rows={5}
              disabled={!canModify}
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm leading-relaxed"
            />
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGenerateNarration}
              className="rounded-full bg-violet-700 px-4 py-2 text-sm font-semibold text-white"
            >
              {generatedScript ?
                t("studio.voice.regenerateNarration")
              : t("studio.voice.generateNarration")}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyScript()}
              className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800"
            >
              {copied ? t("studio.voice.copied") : t("studio.voice.copyScript")}
            </button>
            {canModify ?
              <button
                type="button"
                disabled={saveBusy}
                onClick={() => void handleSaveSettings()}
                className="rounded-full border border-violet-300 px-4 py-2 text-sm font-medium text-violet-900"
              >
                {saveBusy ? t("studio.voice.saving") : t("studio.voice.saveSettings")}
              </button>
            : null}
          </div>

          <SpeechModelChoice
            value={speechModelId}
            disabled={!canModify || !enabled}
            script={generatedScript || report.script.fullNarration}
            onChange={setSpeechModelId}
          />
          <StudioVoicePreviewPanel
            storyboardId={storyboard.id}
            enabled={enabled}
            language={language}
            voiceProfile={voiceProfile}
            speechModelId={speechModelId}
            canModify={canModify}
          />
          <StudioSubtitlePreviewPanel
            storyboardId={storyboard.id}
            enabled={enabled}
            language={language}
            canModify={canModify}
          />
        </>
      : null}
    </div>
  );
}

function SpeechModelChoice({
  value,
  disabled,
  script,
  onChange,
}: {
  value: string;
  disabled: boolean;
  script: string;
  onChange: (modelId: string) => void;
}) {
  const t = useActiveTranslator();
  const route = resolveVoiceModelRoute({
    requestedModelId: value || null,
    textLength: script.length,
    production: "expressive_dialogue",
  });
  const quote = quoteLockedSpeechCharge({
    characterCount: script.length,
    modelId: route.ok ? route.modelId : "eleven_multilingual_v2",
  });
  const used = route.ok ? route.modelId : "eleven_multilingual_v2";
  const capabilityKey =
    used === "eleven_v4"
      ? "studio.voice.speechModel.capabilities.v4"
      : used === "eleven_v3"
        ? "studio.voice.speechModel.capabilities.v3"
        : "studio.voice.speechModel.capabilities.v2";
  const marks = applyVoicePerformance({ spokenText: script, modelId: used }).marks;
  return (
    <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-3" data-testid="studio-speech-model">
      <label className="block text-xs font-medium text-zinc-700">
        {t("studio.voice.speechModel")}
        <select
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
          data-testid="studio-speech-model-select"
        >
          <option value="">{t("studio.voice.speechModel.default")}</option>
          {KNOWN_TTS_MODELS.map((modelId) => (
            <option key={modelId} value={modelId}>
              {t(`studio.voice.speechModel.${modelId === "eleven_multilingual_v2" ? "v2" : modelId === "eleven_v3" ? "v3" : "v4"}` as TranslationKey)}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-xs text-zinc-700" data-testid="studio-speech-model-used">
        {t("studio.voice.speechModel.used", { model: used })}
      </p>
      <p className="mt-1 text-xs text-zinc-600">{t("studio.voice.speechModel.voiceStays")}</p>
      <p className="mt-1 text-xs text-zinc-600" data-testid="studio-speech-model-capabilities">
        {t(capabilityKey)}
      </p>
      {marks.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-zinc-700" data-testid="studio-speech-model-marks">
          {marks.map((mark) => (
            <li key={`${mark.kind}-${mark.control}`}>
              {t(
                mark.kind === "model_instruction"
                  ? "studio.voice.performance.sent"
                  : mark.kind === "unsupported"
                    ? "studio.voice.performance.unsupported"
                    : "studio.voice.performance.unguaranteed",
                { control: mark.control }
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-zinc-600">{t("studio.voice.speechModel.limits")}</p>
      )}
      <p className="mt-1 text-xs text-zinc-700" data-testid="studio-speech-model-price">
        {quote.chargeHc == null
          ? t("studio.voice.speechModel.blocked")
          : t("studio.voice.speechModel.price", { credits: STUDIO_NL_HC_ACTION_TARGETS.voice_generation })}
      </p>
    </div>
  );
}
