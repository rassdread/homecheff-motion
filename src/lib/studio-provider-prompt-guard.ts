/**
 * Provider prompts must be creative text.
 * Interface keys and unresolved templates are rejected before a paid call.
 */

const UNRESOLVED_INTERFACE_KEY = /\bstudio\.[a-zA-Z0-9_.]+\b/;
const UNRESOLVED_TEMPLATE = /\{[a-zA-Z][a-zA-Z0-9_]*\}/;

export type ProviderPromptAssessment =
  | { ok: true }
  | { ok: false; code: "PROMPT_EMPTY" | "PROMPT_UNRESOLVED_KEY" | "PROMPT_UNRESOLVED_TEMPLATE"; reason: string };

export function assessProviderPrompt(prompt: string): ProviderPromptAssessment {
  const text = prompt.trim();
  if (text.length < 12) {
    return { ok: false, code: "PROMPT_EMPTY", reason: "Provider prompt has no usable scene description." };
  }
  if (UNRESOLVED_INTERFACE_KEY.test(text)) {
    return {
      ok: false,
      code: "PROMPT_UNRESOLVED_KEY",
      reason: "Provider prompt contains an unresolved interface key.",
    };
  }
  if (UNRESOLVED_TEMPLATE.test(text)) {
    return {
      ok: false,
      code: "PROMPT_UNRESOLVED_TEMPLATE",
      reason: "Provider prompt contains an unresolved template variable.",
    };
  }
  return { ok: true };
}

/** Explicit aspect request from the customer's production text. */
export function resolveRequestedAspectRatio(text: string): "9:16" | "16:9" | null {
  if (/9\s*[:/]\s*16/.test(text)) return "9:16";
  if (/16\s*[:/]\s*9/.test(text)) return "16:9";
  return null;
}
