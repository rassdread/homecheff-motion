/**
 * Writes the proposal price export. Does not activate prices.
 */
import { writeFileSync } from "node:fs";
import { quoteAllPresets, subscriptionYields } from "../src/lib/studio-commercial-quote";

const rows = quoteAllPresets();
const loss = rows.filter((row) => row.lossMakingOnStudioGrant).length;

const header = [
  "id",
  "naam",
  "categorie",
  "doelgroep",
  "uploads",
  "gegenereerde_afbeeldingen",
  "hergebruikte_afbeeldingen",
  "scenes",
  "duur_seconden",
  "animatie_seconden",
  "lipsync",
  "voice_tekens",
  "muziek",
  "sfx",
  "qc",
  "basis_usd",
  "realistisch_usd",
  "conservatief_usd",
  "advies_hc",
  "indicatief_eur",
  "marge_pakket_1000",
  "marge_studio_grant",
  "besparing_hergebruik_usd",
  "abonnement",
  "verlies_op_studio_grant",
  "actief",
];

const csv = [
  header.join(","),
  ...rows.map((row) =>
    [
      row.id,
      JSON.stringify(row.name),
      row.category,
      JSON.stringify(row.audience),
      row.uploads,
      row.generatedImages,
      row.reusedImages,
      row.scenes,
      row.durationSeconds,
      row.animationSeconds,
      row.lipsyncShots,
      row.voiceCharacters,
      row.music,
      row.sfx ? "ja" : "nee",
      row.qcChecks,
      row.baseUsd,
      row.realisticUsd,
      row.conservativeUsd,
      row.advisedHc,
      row.indicativeEur,
      row.marginAtReferencePack,
      row.marginAtStudioGrant,
      row.reuseSavingUsd,
      row.subscription,
      row.lossMakingOnStudioGrant ? "ja" : "nee",
      "nee",
    ].join(","),
  ),
].join("\n");

const md = [
  "# Fase 5.34 — presetprijzen (voorstel, niet actief)",
  "",
  `Presets in deze export: ${rows.length}.`,
  `Verlieslatend als een Studio-klant de gepubliceerde 5.000 HC volledig gebruikt tegen het advies-HC: ${loss}.`,
  "",
  "De adviesprijs gebruikt het middelste HC-pakket, 1.000 HC voor €19,99, exclusief btw, met 65% marge na een geschatte betaalkost van 1,5% plus €0,25.",
  "De wisselkoers is de bestaande rekenkoers van €1 = $0,92. Dat is geen vandaag opgehaalde ECB-koers.",
  "Afbeeldingsherstel van 87,5% extra geldt alleen voor gegenereerde afbeeldingen, op basis van één steekproef van 16 gebruikte platen.",
  "Lipsync-herstel van 10% extra komt uit de fase 5.15-administratie: 1 extra shot op 10 gebruikte shots.",
  "Een fotomontage zonder animatie krijgt geen filmgeneratieprijs.",
  "Geen van deze prijzen is als klanttarief geactiveerd.",
  "",
  "Zie `docs/FASE-5.34-PRESET-PRIJZEN.csv` voor iedere preset.",
  "",
  "## Abonnementsopbrengst per HC bij volledig gebruik van de gepubliceerde catalogus",
  "",
  ...subscriptionYields().map(
    (plan) =>
      `- ${plan.plan}: €${plan.grossEur} per maand, ${plan.publishedMonthlyHc} HC, ${plan.storageGb} GB, €${plan.exVatEurPerHcAtFullUse.toFixed(5)} exclusief btw per HC bij 100% gebruik.`,
  ),
  "",
].join("\n");

writeFileSync("docs/FASE-5.34-PRESET-PRIJZEN.csv", `${csv}\n`);
writeFileSync("docs/FASE-5.34-PRESET-PRIJZEN.md", md);
console.log(JSON.stringify({ presets: rows.length, lossMakingOnStudioGrant: loss }, null, 2));
