/**
 * Prepare the three Christmas reggae requests.
 * Paid generation stays blocked unless FASE511_MUSIC_BUDGET_RELEASED=1
 * and the owner has released MUSIC_GENERATION_BUDGET_USD = 0.50.
 */

import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { CHRISTMAS_REGGAE_VARIANTS, threeVariantQuoteUsd } from "../src/lib/studio-christmas-reggae-variants";
import {
  estimatedMusicUsd,
  fase511MusicAllows,
  fase511MusicBudgetReleased,
  MUSIC_GENERATION_BUDGET_USD,
  readFase511MusicLedger,
} from "../src/lib/studio-fase511-music-budget";
import { ELEVENLABS_MUSIC_USD_PER_MINUTE } from "../src/lib/elevenlabs-audio-pricing";

const outDir = path.join(process.cwd(), ".local-media", "fase511");
mkdirSync(outDir, { recursive: true });

const quote = {
  pricePerMinuteUsd: ELEVENLABS_MUSIC_USD_PER_MINUTE,
  oneVariantUsd: estimatedMusicUsd(42),
  threeVariantsUsd: threeVariantQuoteUsd(),
  budgetUsd: MUSIC_GENERATION_BUDGET_USD,
  released: fase511MusicBudgetReleased(),
  variants: CHRISTMAS_REGGAE_VARIANTS.map((variant) => ({
    id: variant.id,
    title: variant.titleNl,
    durationSeconds: variant.durationSeconds,
    tempoBpm: variant.tempoBpm,
    estimatedUsd: variant.estimatedUsd,
    prompt: variant.prompt,
  })),
};

writeFileSync(path.join(outDir, "prepared-variants.json"), JSON.stringify(quote, null, 2));

const gate = fase511MusicAllows({
  rows: readFase511MusicLedger(),
  nextUsd: quote.oneVariantUsd,
});

if (!gate.allowed) {
  console.log(JSON.stringify({ status: "PREPARED_NOT_GENERATED", reason: gate.reason, quote }, null, 2));
  process.exit(0);
}

console.log(JSON.stringify({ status: "BUDGET_RELEASED_BUT_SCRIPT_DOES_NOT_AUTOGENERATE", quote }, null, 2));
