/**
 * Offline input fixtures. Vision fields are simulated metadata.
 * They are not the result of a local detector run.
 */

import type { AssetVisionAnalysis } from "@/types/studio-asset-vision-analysis";
import type { MotionUploadedReference } from "@/types/motion-preset-engine";
import type { ObjectDetection } from "@/server/animation-export/local-vision/object-detector-types";

export type InputFixtureId =
  | "portrait"
  | "full_body"
  | "stored_character"
  | "product"
  | "landscape"
  | "character_environment"
  | "two_characters"
  | "character_product"
  | "poor"
  | "no_subject"
  | "television"
  | "multiple_people"
  | "unanalyzed_identity";

export type InputFixture = {
  id: InputFixtureId;
  analysis: "simulated_metadata" | "unanalyzed";
  references: MotionUploadedReference[];
  detectionsByReferenceId?: Record<string, ObjectDetection[]>;
  imageRoles: string[];
  note: string;
};

function vision(partial: {
  objectType: AssetVisionAnalysis["objectType"];
  hints: string;
  confidence?: number;
  face?: string;
}): AssetVisionAnalysis {
  return {
    objectType: partial.objectType,
    objectTypeLabel: partial.objectType,
    visualStyle: "realistic",
    colors: [],
    shapeLanguage: [partial.hints],
    keyFeatures: partial.face ? ["face"] : [],
    brandIdentity: "",
    materialHints: "",
    environmentHints: partial.hints,
    suggestedPreserve: [],
    suggestedChange: [],
    suggestedForbidden: [],
    confidence: partial.confidence ?? 0.9,
    safetyNotes: [],
    assetFamily: "",
    characterLineage: "",
    brandRecognitionConfidence: 0,
    identityFingerprint: partial.face ? { faceStructure: partial.face, proportions: partial.hints } : {},
  };
}

const person = (id: string, hints: string, width: number, height: number, motionReady = false): MotionUploadedReference => ({
  id,
  role: "primary_identity",
  fileName: `${id}.jpg`,
  width,
  height,
  motionReady,
  visionAnalysis: vision({ objectType: "human", hints, face: "clear face" }),
  styleDna: motionReady
    ? {
        visualStyle: "realistic",
        colorTheme: "natural",
        shapeLanguage: "stored character",
        outfitHints: "",
        brandIdentity: "stored character",
        mascotTraits: "",
        confidence: 0.9,
      }
    : null,
});

export function buildInputFixture(id: InputFixtureId): InputFixture {
  switch (id) {
    case "portrait":
      return {
        id,
        analysis: "simulated_metadata",
        references: [person("portrait", "portrait head and shoulders", 800, 1000)],
        imageRoles: ["identity"],
        note: "Simulated portrait. Not a detector result.",
      };
    case "full_body":
      return {
        id,
        analysis: "simulated_metadata",
        references: [person("full-body", "full body standing full figure", 900, 1600)],
        imageRoles: ["identity"],
        note: "Simulated full-body photograph.",
      };
    case "stored_character":
      return {
        id,
        analysis: "simulated_metadata",
        references: [person("stored-character", "full body standing full figure", 900, 1600, true)],
        imageRoles: ["identity"],
        note: "Simulated approved Studio character. No live character record was read.",
      };
    case "product":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          {
            id: "product",
            role: "product",
            fileName: "product-bottle.jpg",
            visionAnalysis: vision({ objectType: "product", hints: "product bottle on a table" }),
          },
        ],
        imageRoles: ["product"],
        note: "Simulated product photograph.",
      };
    case "landscape":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          {
            id: "landscape",
            role: "environment",
            fileName: "hills.jpg",
            width: 1600,
            height: 900,
            visionAnalysis: vision({ objectType: "location", hints: "open landscape, no person" }),
          },
        ],
        imageRoles: ["location"],
        note: "Simulated landscape without a person.",
      };
    case "character_environment":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          person("person", "full body standing full figure", 900, 1600),
          {
            id: "stadium",
            role: "environment",
            fileName: "stadium.jpg",
            visionAnalysis: vision({ objectType: "location", hints: "football stadium" }),
          },
        ],
        imageRoles: ["identity", "location"],
        note: "Identity plus a place. Not a start and end pair.",
      };
    case "two_characters":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          person("person-a", "portrait head and shoulders", 800, 1000),
          { ...person("person-b", "portrait head and shoulders", 800, 1000), role: "secondary_identity" },
        ],
        imageRoles: ["identity", "identity"],
        note: "Two different people. The second must not replace the first.",
      };
    case "character_product":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          person("presenter", "portrait head and shoulders", 800, 1000),
          {
            id: "product",
            role: "product",
            fileName: "product.jpg",
            visionAnalysis: vision({ objectType: "product", hints: "packaged product" }),
          },
        ],
        imageRoles: ["identity", "product"],
        note: "A person presenting a product. The product does not replace the person.",
      };
    case "poor":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          {
            id: "poor",
            role: "primary_identity",
            fileName: "blur.jpg",
            visionAnalysis: vision({ objectType: "unknown", hints: "blurred and unreadable", confidence: 0.2 }),
          },
        ],
        imageRoles: ["identity"],
        note: "Simulated poor photograph.",
      };
    case "no_subject":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          {
            id: "empty",
            role: "environment",
            fileName: "empty.jpg",
            visionAnalysis: vision({ objectType: "unknown", hints: "no subject", confidence: 0.2 }),
          },
        ],
        imageRoles: ["unknown"],
        note: "Simulated image without a visible subject.",
      };
    case "television":
      return {
        id,
        analysis: "simulated_metadata",
        references: [
          person("viewer", "portrait head and shoulders", 800, 1000),
          {
            id: "tv",
            role: "environment",
            fileName: "television-football.jpg",
            visionAnalysis: vision({
              objectType: "environment",
              hints: "television screen showing a football pitch",
            }),
          },
        ],
        imageRoles: ["identity", "location"],
        note: "A television photograph. Pitch extraction is not implemented.",
      };
    case "multiple_people":
      return {
        id,
        analysis: "simulated_metadata",
        references: [person("group", "portrait head and shoulders group", 1200, 800)],
        detectionsByReferenceId: {
          group: [
            { label: "person", confidence: 0.9, box: { x: 0.1, y: 0.1, width: 0.3, height: 0.5 } },
            { label: "person", confidence: 0.88, box: { x: 0.5, y: 0.1, width: 0.3, height: 0.5 } },
          ],
        },
        imageRoles: ["identity"],
        note: "Simulated detections of two people. Not a live detector call.",
      };
    case "unanalyzed_identity":
      return {
        id,
        analysis: "unanalyzed",
        references: [{ id: "fixture-identity", role: "primary_identity" }],
        imageRoles: ["identity"],
        note: "The Phase 4A fixture. No analysis has run.",
      };
    default:
      return buildInputFixture("unanalyzed_identity");
  }
}
