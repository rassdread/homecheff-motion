import assert from "node:assert/strict";
import test from "node:test";
import { chatRepliesForTurns, draftFromConversation, emptyChatProductionDraft } from "./studio-chat-production-draft";
import { readChatMedia, writeChatMedia, type ChatMediaCard } from "./studio-chat-media";

test("a saved prefix is not applied twice and a repeated instruction stays a separate turn", () => {
  const first = "Maak een korte commercial.";
  const change = "Maak de laatste scène korter.";
  const original = {
    ...emptyChatProductionDraft(),
    idea: first,
    conversation: [first],
    scenes: [{ id: "hero", action: "Product in beeld.", speaker: null, line: null }],
  };
  const edited = draftFromConversation([first, change], original);
  const refreshed = draftFromConversation([first, change], edited);
  assert.equal(refreshed.scenes[0]?.action, edited.scenes[0]?.action);
  const repeated = draftFromConversation([first, change, change], refreshed);
  assert.deepEqual(repeated.conversation, [first, change, change]);
});

test("a model suggestion cannot reintroduce music on the same turn as an explicit removal", () => {
  const draft = draftFromConversation(["Maak een parfumcommercial met elektronische muziek.", "Geen muziek."],
    undefined, { summary: "Een reclame voor parfum.", music: "Elektronisch" });
  assert.equal(draft.music, "Zonder muziek");
});

test("legacy unindexed replies are not incorrectly attached to early customer messages", () => {
  const conversation = ["Eerste opdracht", "Nieuwe keuze", "Laatste vraag"];
  assert.deepEqual(chatRepliesForTurns({ conversation, studioReplies: ["Een oud antwoord", "Laatste antwoord"] }),
    ["", "", "Laatste antwoord"]);
  assert.deepEqual(chatRepliesForTurns({ conversation, repliesByTurn: true, studioReplies: ["Eerste", "", "Laatste"] }),
    ["Eerste", "", "Laatste"]);
});

test("refresh restores ready attachments with their roles and scene links, without pending uploads", () => {
  const rows = new Map<string, string>();
  const storage = { getItem: (key: string) => rows.get(key) ?? null, setItem: (key: string, value: string) => void rows.set(key, value) };
  const original: ChatMediaCard = {
    assetId: "photo", fileName: "Parfum.png", kind: "image", progress: 100, durationSeconds: null,
    previewUrl: "/api/studio/library/media/photo", mimeType: "image/png", role: "start", segment: 2,
  };
  writeChatMedia(storage, "account:chat-1", [original, { ...original, assetId: "pending", progress: 64 }]);
  assert.deepEqual(readChatMedia(storage, "account:chat-1"), [original]);
  assert.deepEqual(readChatMedia(storage, "account:chat-2"), []);
});
