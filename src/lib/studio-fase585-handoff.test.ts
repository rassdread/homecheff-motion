import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { studioLibraryMediaEditorHref } from "@/lib/studio-2-access";
import { customerThreadStorageKey, parseCustomerThread } from "@/lib/studio-2-customer-intent";
import { STUDIO_SELECTION_KEY } from "@/lib/studio-2-customer-draft";
import { kindForLibraryAsset, STUDIO_HOME_PICKS_KEY } from "@/lib/studio-2-library";
import { readChatMedia } from "@/lib/studio-chat-media";
import { bindStudioOwnerId, ensureProductionSessionId, startFreshProductionSession, studioChatSessionKey } from "@/lib/studio-chat-production-draft";
import { presetChatHandoff, readPresetChatId, startPresetChat, studioPresetProposalHref } from "@/lib/studio-preset-chat-handoff";
import { detectMotionActionPresetFromMessage } from "@/lib/motion-action-presets";

const preset = { id: "goal_celebration", title: "Doelpunt vieren", description: "Vier een doelpunt in een voetbalstadion" };
const uploads = [
  { field: "Jouw foto", assetId: "photo1", fileName: "ik.png" },
  { field: "Jouw foto", assetId: "photo2", fileName: "ik-2.png" },
  { field: "Sportkleding", assetId: "shirt", fileName: "shirt.png" },
];
const assets = uploads.map((item) => ({ id: item.assetId, title: item.fileName, mimeType: "image/png" }));

test("preset opens an isolated conversation with selected private media and its own preset ID", () => {
  const saved = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  };
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: { sessionStorage: storage }, configurable: true });
  try {
    bindStudioOwnerId("owner1");
    const oldSession = ensureProductionSessionId();
    storage.setItem(customerThreadStorageKey(null, oldSession), JSON.stringify([{ id: "old", text: "Old chat" }]));
    storage.setItem(STUDIO_SELECTION_KEY, "old-project");
    storage.setItem(STUDIO_HOME_PICKS_KEY, "old-picks");
    const handoff = presetChatHandoff({ preset, title: preset.title, businessName: "", uploads, assets, en: false });
    assert.ok(handoff);
    assert.equal(detectMotionActionPresetFromMessage(handoff.message), "goal_celebration");
    assert.equal(startPresetChat(handoff), "/studio/app/proposal?preset=goal_celebration");
    assert.equal(readPresetChatId(), preset.id);
    assert.equal(studioPresetProposalHref(), "/studio/app/proposal?preset=goal_celebration");
    assert.notEqual(ensureProductionSessionId(), oldSession);
    assert.equal(storage.getItem(STUDIO_SELECTION_KEY), null);
    assert.equal(storage.getItem(STUDIO_HOME_PICKS_KEY), null);
    assert.equal(parseCustomerThread(storage.getItem(customerThreadStorageKey(null, oldSession)))[0]?.text, "Old chat");
    assert.match(parseCustomerThread(storage.getItem(customerThreadStorageKey(null)))[0]?.text ?? "", /doelpuntviering[\s\S]*bijgevoegde foto/);
    assert.match(parseCustomerThread(storage.getItem(customerThreadStorageKey(null)))[0]?.text ?? "", /Viering: Armen wijd/);
    const cards = readChatMedia(storage, studioChatSessionKey("hc-studio-chat-media"));
    assert.deepEqual(cards.map(({ assetId, previewUrl, role }) => [assetId, previewUrl, role]), [
      ["photo1", "/api/studio/library/media/photo1", undefined],
      ["photo2", "/api/studio/library/media/photo2", undefined],
      ["shirt", "/api/studio/library/media/shirt", "outfit"],
    ]);
    startFreshProductionSession();
    assert.equal(readPresetChatId(), null);
    assert.deepEqual(readChatMedia(storage, studioChatSessionKey("hc-studio-chat-media")), []);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("an unavailable asset or a video substituted for the preset's photo cannot be handed off", () => {
  const input = { preset, title: "", businessName: "", uploads, en: true };
  assert.equal(presetChatHandoff({ ...input, assets: assets.slice(0, 2) }), null);
  assert.equal(presetChatHandoff({ ...input, assets: [{ ...assets[0]!, mimeType: "video/mp4" }, ...assets.slice(1)] }), null);
  const english = presetChatHandoff({ ...input, uploads: [], assets: [] })?.message ?? "";
  assert.equal(detectMotionActionPresetFromMessage(english), "goal_celebration");
});

test("library editor URLs preserve the canonical asset ID, not the upload identifier", () => {
  assert.equal(kindForLibraryAsset({ family: "upload", mimeType: "video/mp4" }), "video");
  assert.equal(studioLibraryMediaEditorHref("asset-id", "subtitle"), "/studio/app/library/media/asset-id/edit?focus=subtitle");
  assert.equal(studioLibraryMediaEditorHref("id/2"), "/studio/app/library/media/id%2F2/edit");
});

test("Studio Home provides a native, labelled new chat button with composer focus", () => {
  const home = readFileSync("src/app/studio/app/page.tsx", "utf8");
  assert.match(home, /<button type="button" className="s2-quiet" onClick=\{startNewChat\}>\{en \? "New chat" : "Nieuwe chat"\}/);
  assert.match(home, /function startNewChat\(\) \{\s+freshHomeSession\.current = resetStudioHomeChat\(\);[\s\S]*?composerRef\.current\?\.focus\(\)/);
});
