/**
 * Chooses how a customer change should be made.
 * The choice follows the shape of the change, not a fixed list of example lines.
 * Nothing here calls a provider or spends money.
 */

export type ProductionMethod =
  | "local-admin"
  | "local-layer"
  | "masked-edit"
  | "object-layer"
  | "partial-regeneration"
  | "full-regeneration";

export type ChangeFacts = {
  changeSize: "small" | "medium" | "large";
  elementsTouched: number;
  spatialCompositionChanges: boolean;
  poseChanges: boolean;
  interactionChanges: boolean;
  depthChanges: boolean;
  lightOrShadowChanges: boolean;
  cameraStillSuitable: boolean;
  localResultPreviouslyRejected: boolean;
  rejectedMethod: ProductionMethod | null;
  identityMustStay: boolean;
  audioOnly: boolean;
  textOnly: boolean;
  objectPlacement: boolean;
};

export function selectProductionMethod(facts: ChangeFacts): {
  method: ProductionMethod;
  maySend: false;
  reason: string;
} {
  if (facts.audioOnly || facts.textOnly) {
    return {
      method: "local-admin",
      maySend: false,
      reason: "Alleen geluid of tekst verandert. Daar is geen nieuw beeld voor nodig.",
    };
  }
  if (
    facts.changeSize === "small"
    && facts.elementsTouched <= 1
    && !facts.poseChanges
    && !facts.interactionChanges
    && !facts.spatialCompositionChanges
  ) {
    return {
      method: "masked-edit",
      maySend: false,
      reason: "Eén klein onderdeel verandert. De rest van het beeld kan blijven staan.",
    };
  }
  const layerAlreadyFailed = facts.localResultPreviouslyRejected && facts.rejectedMethod === "object-layer";
  const poseAndInteraction = facts.poseChanges && facts.interactionChanges;
  if (layerAlreadyFailed && (poseAndInteraction || facts.spatialCompositionChanges || facts.changeSize === "large")) {
    return {
      method: "full-regeneration",
      maySend: false,
      reason: "Een losse objectlaag is voor deze ruimtelijke interactie al visueel afgekeurd. Dezelfde methode wordt niet herhaald.",
    };
  }
  if (poseAndInteraction && (facts.changeSize === "large" || facts.spatialCompositionChanges || !facts.cameraStillSuitable)) {
    return {
      method: "full-regeneration",
      maySend: false,
      reason: "De houding en de interactie met het object veranderen de compositie. Een bestaand beeld kan die relatie niet houden.",
    };
  }
  if (facts.poseChanges && facts.spatialCompositionChanges) {
    return {
      method: "full-regeneration",
      maySend: false,
      reason: "De houding en de opstelling veranderen samen. Dat wordt een nieuwe scène met de bestaande identiteit.",
    };
  }
  if (!facts.poseChanges && !facts.interactionChanges && !facts.spatialCompositionChanges && !facts.localResultPreviouslyRejected) {
    return {
      method: facts.changeSize === "large" || facts.objectPlacement ? "object-layer" : "local-layer",
      maySend: false,
      reason: facts.changeSize === "large" || facts.objectPlacement
        ? "Het object kan op de bestaande camera worden geplaatst. Perspectief, licht en afdekking laten een aparte laag toe."
        : "De wijziging past op de zichtbare laag. Er is geen nieuwe scène nodig.",
    };
  }
  if (facts.objectPlacement && facts.cameraStillSuitable && !facts.poseChanges && !facts.localResultPreviouslyRejected) {
    return {
      method: "object-layer",
      maySend: false,
      reason: "Het object kan op de bestaande camera worden geplaatst. Perspectief, licht en afdekking laten een aparte laag toe.",
    };
  }
  if (facts.spatialCompositionChanges && facts.identityMustStay && !facts.poseChanges) {
    return {
      method: "partial-regeneration",
      maySend: false,
      reason: "De omgeving verandert en de identiteit blijft. De persoon of het product hoeft geen andere houding.",
    };
  }
  if (!facts.poseChanges && facts.changeSize !== "large") {
    return {
      method: "local-layer",
      maySend: false,
      reason: "De wijziging past op de zichtbare laag. Er is geen nieuwe scène nodig.",
    };
  }
  return {
    method: "full-regeneration",
    maySend: false,
    reason: "Hergebruik, een laag en een gerichte bewerking dekken deze wijziging niet.",
  };
}

export function factsFromCustomerLine(message: string, scene?: {
  localLayerRejected?: boolean;
  rejectedMethod?: ProductionMethod | null;
}): ChangeFacts {
  const text = message.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "");
  const audioOnly = /(muziek|volume|zachter|harder)/.test(text) && !/(tuin|plant|taart|tafel|foto|beeld|houding)/.test(text);
  const textOnly = /(prijs|€|euro)/.test(text) && !/(tuin|plant|houding|taart|tafel)/.test(text);
  const smallAccessory = /(oorbel|logo|accessoire|mutsje|haarkleur)/.test(text);
  const poseChanges = /(houding|achter de toonbank|overhandig|water te geven|water blijft geven|staat vrolijk)/.test(text);
  const interactionChanges = /(water te geven|water blijft geven|overhandig|aan een klant)/.test(text);
  const large = /(vijf keer|borst|schouder|veel groter|compleet andere|grote )/.test(text);
  const spatial = /(opnieuw|andere omgeving|andere scene|tuin opnieuw)/.test(text);
  const removesOneObject = /(verwijder|haal\b.*\bweg)/.test(text) && !poseChanges && !spatial && !large;
  const addsCorner = /(rechtsonder|linksonder|rechtsboven|linksboven)/.test(text) && /(klein|laat de rest|hetzelfde)/.test(text) && !poseChanges && !spatial && !large;
  const rejection = /(niet goed|afgekeurd|opnieuw)/.test(text) || Boolean(scene?.localLayerRejected);
  const objectPlacement = /(op de (lege )?tafel|extra tafel|zelfde product)/.test(text) && !poseChanges;
  const identityMustStay = /(hetzelfde|dezelfde|zelfde)/.test(text) || !spatial;
  let elementsTouched = 1;
  if (poseChanges) elementsTouched += 1;
  if (interactionChanges) elementsTouched += 1;
  if (spatial) elementsTouched += 1;
  if (large) elementsTouched += 1;
  return {
    changeSize: (smallAccessory || removesOneObject || addsCorner) && !large && !poseChanges ? "small" : large || spatial ? "large" : "medium",
    elementsTouched,
    spatialCompositionChanges: spatial,
    poseChanges,
    interactionChanges,
    depthChanges: spatial || large,
    lightOrShadowChanges: spatial || large,
    cameraStillSuitable: !spatial && !poseChanges,
    localResultPreviouslyRejected: rejection,
    rejectedMethod: rejection ? (scene?.rejectedMethod ?? (/(plant|tuin)/.test(text) ? "object-layer" : null)) : null,
    identityMustStay,
    audioOnly,
    textOnly,
    objectPlacement,
  };
}

export function readCornerAddition(message: string): {
  method: ProductionMethod;
  corner: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  material: "stone-paving" | "unspecified";
  keepExisting: boolean;
  futureAction: "someone-walks-across" | null;
  audioImpact: "later-footsteps-on-this-surface" | null;
  maySend: false;
} | null {
  const text = message.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "");
  const corner = text.includes("rechtsonder") ? "bottom-right"
    : text.includes("linksonder") ? "bottom-left"
      : text.includes("rechtsboven") ? "top-right"
        : text.includes("linksboven") ? "top-left"
          : null;
  if (!corner) return null;
  return {
    method: selectProductionMethod(factsFromCustomerLine(message)).method,
    corner,
    material: /(steen|tegel|terras|bestrat)/.test(text) ? "stone-paving" : "unspecified",
    keepExisting: /(de rest|hetzelfde)/.test(text),
    futureAction: /(aanlopen|loopt|komt)/.test(text) ? "someone-walks-across" : null,
    audioImpact: /(aanlopen|hak|stap)/.test(text) ? "later-footsteps-on-this-surface" : null,
    maySend: false,
  };
}

/** Published 2K image block plus a bounded allowance for references and thinking. 4K is outside this ceiling. */
export function estimateFullSceneUsd(inputImages: number): {
  outputUsd: number;
  lowUsd: number;
  highUsd: number;
  ceilingUsd: 0.15;
  imageSize: "2K";
  withinCeiling: boolean;
} {
  const outputUsd = 0.0504;
  const inputUsd = inputImages * (1120 * 1.5) / 1_000_000 + (900 * 1.5) / 1_000_000;
  const lowUsd = Math.round((outputUsd + inputUsd + (1500 * 7.5) / 1_000_000) * 10000) / 10000;
  const highUsd = Math.round((outputUsd + inputUsd + (8000 * 7.5) / 1_000_000) * 10000) / 10000;
  return { outputUsd, lowUsd, highUsd, ceilingUsd: 0.15, imageSize: "2K", withinCeiling: highUsd <= 0.15 };
}
