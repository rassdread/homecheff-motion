/**
 * Chooses an existing still workflow. Fusion stays for an explicit transfer.
 * A shared scene with separate identities uses the scene image edit.
 */
export type MultiCharacterStillWorkflow = "multi_reference_image_edit" | "existing_fusion";

export function selectMultiCharacterStillWorkflow(input: {
  explicitFusionIntent?: string | null;
  explicitTransformation?: boolean;
}): MultiCharacterStillWorkflow {
  if (input.explicitTransformation || (input.explicitFusionIntent ?? "").trim()) {
    return "existing_fusion";
  }
  return "multi_reference_image_edit";
}
