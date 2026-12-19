import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { emptyNoteHistory, noteRemember, noteUndo, readContinuityRequest, threadAfterRedo, threadAfterUndo, threadMatchingNote } from "./studio-2-continuity";
import { buildGeminiEditBody, chooseImageProvider, comparisonBudget, GEMINI_ACCOUNT_IMAGE_MODELS, PREPARED_EDITS, PREPARED_GEMINI_MODEL } from "./studio-2-image-providers";
import { LAMP_MASKED_EDIT_CONTEXT, planMaskedCustomerEdit } from "./studio-2-masked-edit";
import { compositeRgba } from "./studio-2-pixel-protect";
import { geminiCredentialStatus, geminiImageGenerationAllowed } from "../server/studio/gemini-image-client";

test("keeps provider choice undecided and refuses a paid Gemini call", () => {
  assert.equal(chooseImageProvider().provider, null);
  assert.equal(chooseImageProvider().sent, false);
  assert.equal(geminiImageGenerationAllowed(true), false);
  assert.equal(buildGeminiEditBody({ model: PREPARED_GEMINI_MODEL, prompt: "x", aspectRatio: "2:3" }).sent, false);
  assert.equal(PREPARED_EDITS.every((edit) => edit.sent === false), true);
  assert.equal(GEMINI_ACCOUNT_IMAGE_MODELS.includes("gemini-nano-banana-3"), true);
  const status = geminiCredentialStatus({ GEMINI_API_KEY: "present", GOOGLE_API_KEY: "other" });
  assert.equal(status.present, true);
  assert.equal(status.usesGoogleApiKey, false);
  assert.equal(geminiCredentialStatus({}).present, false);
  const budget = comparisonBudget();
  assert.equal(budget.geminiOneUsd, 0.0336);
  assert.equal(budget.geminiFiveUsd, 0.168);
  assert.equal(budget.productionCostUsd, 0.94877);
  const plan = planMaskedCustomerEdit({
    message: "Haal dat gekleurde koksmutsje uit Rasta zijn haar. Laat de rest precies hetzelfde.",
    projectId: LAMP_MASKED_EDIT_CONTEXT.projectId,
    cast: LAMP_MASKED_EDIT_CONTEXT.cast,
    characters: LAMP_MASKED_EDIT_CONTEXT.characters,
    scenePreserve: [...LAMP_MASKED_EDIT_CONTEXT.scenePreserve],
    objectDescription: "the small green, yellow and red chef-hat-shaped hair accessory",
  });
  assert.equal(plan?.subject, "Rasta");
  assert.equal(plan?.thinkingLevel, "minimal");
  assert.equal(plan?.withinTrialCeiling, true);
  assert.match(plan?.instruction ?? "", /natural dark dreadlocks/);
  assert.equal(plan?.sent, false);
});

test("keeps protected pixels identical and syncs undo with the chat line", async () => {
  const width = 4;
  const height = 2;
  const original = new Uint8Array(width * height * 4);
  const edited = new Uint8Array(width * height * 4);
  const mask = new Uint8Array(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    original[index * 4] = 10;
    original[index * 4 + 1] = 20;
    original[index * 4 + 2] = 30;
    original[index * 4 + 3] = 255;
    edited[index * 4] = 200;
    edited[index * 4 + 1] = 10;
    edited[index * 4 + 2] = 10;
    edited[index * 4 + 3] = 255;
    const editable = index === 1;
    mask[index * 4] = editable ? 255 : 0;
    mask[index * 4 + 3] = 255;
  }
  const result = compositeRgba(original, edited, mask, width, height);
  assert.equal(result.report.protectedChanged, 0);
  assert.equal(result.report.allowedChanged, 1);
  assert.equal(result.image[0], 10);
  assert.equal(result.image[4], 200);

  const plate = ".local-media/orders/scene-plates/garden-water-repair/plate.png";
  if (existsSync(plate)) {
    const decoded = await sharp(plate).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const originalRaw = new Uint8Array(decoded.data);
    const painted = new Uint8Array(originalRaw);
    const plateMask = new Uint8Array(originalRaw.length);
    for (let index = 0; index < decoded.info.width * decoded.info.height; index += 1) {
      painted[index * 4] = 255;
      painted[index * 4 + 1] = 0;
      painted[index * 4 + 2] = 0;
      const x = index % decoded.info.width;
      const y = Math.floor(index / decoded.info.width);
      const editable = x >= 210 && x <= 260 && y >= 310 && y <= 370;
      plateMask[index * 4] = editable ? 255 : 0;
      plateMask[index * 4 + 3] = 255;
    }
    const protectedResult = compositeRgba(originalRaw, painted, plateMask, decoded.info.width, decoded.info.height);
    assert.equal(protectedResult.report.protectedChanged, 0);
    assert.ok(protectedResult.report.allowedChanged > 0);
    const proof = await sharp(Buffer.from(protectedResult.image), {
      raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 },
    }).png().toBuffer();
    assert.ok(proof.length > 1000);
    assert.equal(readFileSync(plate).length > 1000, true);
  }

  const history = noteUndo(noteRemember(noteRemember(emptyNoteHistory(), "eerste", "zin een"), "tweede", "zin twee"));
  assert.equal(history.current, "eerste");
  assert.equal(history.messageCurrent, "zin een");
  assert.deepEqual(threadAfterUndo(["oud", "zin een", "zin twee"], "zin twee"), ["oud", "zin een"]);
  assert.deepEqual(threadAfterRedo(["oud", "zin een"], "zin twee"), ["oud", "zin een", "zin twee"]);
  const cast = [{ name: "Rasta", kind: "man" as const }];
  const hair = "Dat ding in zijn haar moet weg.";
  const plants = "Waar zijn die planten ineens gebleven?";
  const hairNote = readContinuityRequest(hair, cast, [])?.summary ?? "";
  const aligned = threadMatchingNote(["oud", hair, plants], hairNote, (message, earlier) => readContinuityRequest(message, cast, earlier)?.summary ?? "");
  assert.deepEqual(aligned, ["oud", hair]);
});
