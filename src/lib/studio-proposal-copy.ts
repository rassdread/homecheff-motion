import { getTranslator, type Locale, type TranslationKey } from "@/i18n";
import type { ProposalTextResolver } from "@/lib/studio-director-proposal-apply";

/** Resolve story beat keys with the existing locale dictionaries. */
export function createProposalCopyResolver(locale: Locale): ProposalTextResolver {
  const translate = getTranslator(locale);
  return (key, params) => translate(key as TranslationKey, params);
}
