/**
 * Turns separate references into one derived starting plate.
 * The original upload stays the identity. Motion never receives both photos as start and end.
 * This does not call an image provider.
 */

export type ReferenceProvenance = {
  assetId: string;
  role: "PRIMARY_CHARACTER" | "ENVIRONMENT_REFERENCE" | "CLOTHING_REFERENCE" | "PRODUCT_REFERENCE" | "DERIVED_PLATE";
  derivedFrom: string[];
  replacesIdentity: false;
};

export type ScenePreparationPlan = {
  route: "img2video" | "prepare_then_img2video" | "unsupported";
  directReference2Video: false;
  accountVerified: false;
  motionImageAssetId: string | null;
  sources: ReferenceProvenance[];
  derived: ReferenceProvenance | null;
  stillOperations: number;
  customerMessage: string;
};

export function planScenePreparation(input: {
  identityAssetId?: string | null;
  environmentAssetId?: string | null;
  clothingAssetId?: string | null;
  productAssetId?: string | null;
  identityAlreadyPrepared?: boolean;
}): ScenePreparationPlan {
  const sources: ReferenceProvenance[] = [];
  if (input.identityAssetId) {
    sources.push({
      assetId: input.identityAssetId,
      role: "PRIMARY_CHARACTER",
      derivedFrom: [],
      replacesIdentity: false,
    });
  }
  if (input.environmentAssetId) {
    sources.push({
      assetId: input.environmentAssetId,
      role: "ENVIRONMENT_REFERENCE",
      derivedFrom: [],
      replacesIdentity: false,
    });
  }
  if (input.clothingAssetId) {
    sources.push({
      assetId: input.clothingAssetId,
      role: "CLOTHING_REFERENCE",
      derivedFrom: [],
      replacesIdentity: false,
    });
  }
  if (input.productAssetId) {
    sources.push({
      assetId: input.productAssetId,
      role: "PRODUCT_REFERENCE",
      derivedFrom: [],
      replacesIdentity: false,
    });
  }

  const extras = sources.filter((row) => row.role !== "PRIMARY_CHARACTER");
  if (!input.identityAssetId && input.productAssetId && extras.length <= 1) {
    return {
      route: "img2video",
      directReference2Video: false,
      accountVerified: false,
      motionImageAssetId: input.productAssetId,
      sources,
      derived: null,
      stillOperations: 0,
      customerMessage: "Het productfoto blijft de bron. Er wordt geen extra beeld gemaakt.",
    };
  }
  if (input.identityAssetId && extras.length === 0 && input.identityAlreadyPrepared) {
    return {
      route: "img2video",
      directReference2Video: false,
      accountVerified: false,
      motionImageAssetId: input.identityAssetId,
      sources,
      derived: null,
      stillOperations: 0,
      customerMessage: "Je bestaande beeld kan de start zijn.",
    };
  }
  if (!input.identityAssetId && !input.productAssetId) {
    return {
      route: "unsupported",
      directReference2Video: false,
      accountVerified: false,
      motionImageAssetId: null,
      sources,
      derived: null,
      stillOperations: 0,
      customerMessage: "Er is nog geen bruikbare foto.",
    };
  }

  const parents = sources.map((row) => row.assetId);
  const derived: ReferenceProvenance = {
    assetId: `derived:${parents.join("+")}`,
    role: "DERIVED_PLATE",
    derivedFrom: parents,
    replacesIdentity: false,
  };
  return {
    route: "prepare_then_img2video",
    directReference2Video: false,
    accountVerified: false,
    motionImageAssetId: derived.assetId,
    sources,
    derived,
    stillOperations: 1,
    customerMessage: "We maken eerst één scène van je foto. De originele foto blijft bewaard.",
  };
}

export type TelevisionCrop = { x: number; y: number; width: number; height: number };

/** Automatic screen detection is not claimed. A crop is a customer decision. */
export function reviewTelevisionCrop(crop: TelevisionCrop | null): {
  automaticDetection: false;
  status: "needs_manual_crop" | "environment_reference" | "unsuitable";
  message: string;
} {
  if (!crop) {
    return {
      automaticDetection: false,
      status: "needs_manual_crop",
      message: "Sleep de uitsnede om het veld. Automatisch herkennen doen we niet.",
    };
  }
  if (crop.width < 0.2 || crop.height < 0.2 || crop.x < 0 || crop.y < 0) {
    return {
      automaticDetection: false,
      status: "unsuitable",
      message: "Gebruik een andere foto, of laat Studio een stadion maken.",
    };
  }
  return {
    automaticDetection: false,
    status: "environment_reference",
    message: "Deze uitsnede blijft een achtergrond. Spelers op het scherm worden niet jouw personage.",
  };
}
